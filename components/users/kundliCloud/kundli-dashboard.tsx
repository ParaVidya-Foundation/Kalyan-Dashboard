"use client";

import React, { useMemo, useState } from "react";
import { m as motion } from "framer-motion";
import { Search } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

import AstroProfileCard, { AstroProfileProps } from "../../cards/AstroProfileCard";
import EditKundli from "./EditKundli";
import { useRouter } from "next/navigation";
import { SignInDialog } from "@/components/auth/lazy-sign-in-dialog";
import { TermsNote } from "@/components/account/profile-fields";
import { useAuth } from "@/components/auth/auth-provider";
import type { AccountChart } from "@/lib/account/details";
import { cleanTags } from "@/lib/account/text";
import { useAccountChartList, useOpenAccountChart } from "@/lib/account-charts";
import { changeAccountChart, deleteAccountChart, keepInAccount, syncKundlis, useAccountChartsStore } from "@/lib/kundli-sync";
import { ApiError } from "@/lib/services/http";
import { astroAPI } from "@/lib/api";
import type { ChartOptions } from "@/lib/astro/types";
import type { SavedChart } from "@/lib/store";
import { birthKey, chartKey, useKundliStore, useStoreHydrated } from "@/lib/store";
import { useTr } from "@/lib/i18n"

/** One kundli: this browser's copy, the account's, or both. */
type Item = { card: AstroProfileProps; local?: SavedChart; stored?: AccountChart };

function fromBrowser(s: SavedChart, stored?: AccountChart): Item {
  const c = s.chart;
  const moon = c.planets.find((p) => p.id === "Moon")!;
  // The account's folders count, unless this copy has some that never reached it.
  const tags = stored?.tags && (stored.tags.length || s.accountId) ? stored.tags : s.tags;
  return {
    local: s,
    stored,
    card: { id: s.id, name: c.input.name, dob: c.input.date, tob: c.input.time, place: c.input.place.name, gender: c.input.gender, rashi: moon.signName, nakshatra: moon.nakshatra, lagna: c.ascendant.signName, createdAt: stored && stored.savedAt > s.savedAt ? stored.savedAt : s.savedAt, tags },
  };
}
const fromAccount = (c: AccountChart): Item => ({
  stored: c,
  card: { id: c.id, name: c.input.name, dob: c.input.date, tob: c.input.time, place: c.input.place.name, gender: c.input.gender, rashi: c.summary?.moonSign ?? "", nakshatra: c.summary?.nakshatra ?? "", lagna: c.summary?.lagna ?? "", createdAt: c.savedAt, tags: c.tags ?? [] },
});

/** Cards shown at first, and added by "Show more". */
const PAGE = 24;
const NOTE = "mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-3 text-sm";
const NOTE_BUTTON = "min-h-10 rounded-xl border border-yellow-200 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-yellow-50 disabled:opacity-60";

export function KundliDashboard() {
  const tr = useTr()
  const router = useRouter();
  const { user, status: signedIn } = useAuth();
  const hydrated = useStoreHydrated();
  const savedCharts = useKundliStore((st) => st.savedCharts);
  const { updateChartTags, saveChart, removeChart, setCurrentKundli, mark } = useKundliStore.getState();
  const account = useAccountChartList();
  const openStored = useOpenAccountChart();
  const saving = useAccountChartsStore((st) => st.saving);
  const problem = useAccountChartsStore((st) => st.problem);

  /** Everything in this browser and in the account, each kundli once. */
  const items = useMemo(() => {
    if (!hydrated) return [];
    const stored = new Map(account.charts.map((c) => [birthKey(c.input, c.options), c]));
    const here = savedCharts.map((s) => {
      const key = chartKey(s.chart);
      const item = fromBrowser(s, stored.get(key));
      stored.delete(key);
      return item;
    });
    return [...here, ...[...stored.values()].map(fromAccount)];
  }, [hydrated, savedCharts, account.charts]);
  const data = useMemo(() => items.map((i) => i.card), [items]);
  const itemOf = (id: string | undefined) => items.find((i) => i.card.id === id);
  /** Made before kundlis were kept by themselves, or by somebody else on this computer: only its owner can say. */
  const loose = account.status === "ready" ? items.filter((i) => i.local && !i.stored && !i.local.accountId && !i.local.waiting) : [];

  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"date" | "name" | "rashi">("date");
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const [editing, setEditing] = useState<null | { id: string; payload: Record<string, string> }>(null);

  // An edit that needs a new calculation, waiting for its owner to sign in.
  const [waiting, setWaiting] = useState<Record<string, string> | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  async function onView(id: string) {
    const item = itemOf(id);
    if (!item || opening) return;
    if (item.local) {
      setCurrentKundli(item.local.chart);
      return router.push("/dashboard");
    }
    setOpening(id);
    setError(null);
    await openStored(item.stored!).catch(() => setError("That kundli couldn't be opened. Please try again."));
    setOpening(null);
  }

  async function onDelete(id: string): Promise<string | void> {
    const item = itemOf(id);
    if (item) {
      const { local, stored } = item;
      // Deleting only this copy would let the account's one come back.
      if (!stored && local?.accountId && account.status !== "ready") {
        account.retry();
        return "Your account couldn't be reached. Please try again.";
      }
      if (stored) {
        try {
          await deleteAccountChart(stored.id);
        } catch (e) {
          return e instanceof ApiError ? e.message : "Couldn't reach the server. Please try again.";
        }
      }
      if (local) useKundliStore.getState().dropCopies((c) => c.id === local.id);
    }
    setEditing(null);
  }

  // TAG LIST
  const allTags = useMemo(() => {
    const t = new Set<string>();
    data.forEach((d) => (d.tags || []).forEach((tag) => t.add(tag)));
    return Array.from(t);
  }, [data]);

  async function onSave(updated: Record<string, string>) {
    const item = itemOf(updated.id);
    if (!item) return;
    const { local, stored } = item;
    const i = local?.chart.input ?? stored!.input;
    const from: ChartOptions | undefined = local?.chart.meta ?? stored!.options;
    const tags = cleanTags((updated.tags ?? "").split(","));
    const gender = (["male", "female", "other"] as const).find((g) => g === (updated.gender ?? "").toLowerCase()) ?? i.gender;
    const next = { ...i, name: (updated.name ?? i.name).trim() || i.name, date: (updated.dob ?? i.date).trim(), time: (updated.tob ?? i.time).trim(), gender };
    const same = next.name === i.name && next.date === i.date && next.time === i.time && next.gender === i.gender;
    setError(null);
    try {
      const chart = same ? undefined : await astroAPI.generateChart(next, { ayanamsa: from?.ayanamsa, nodeType: from?.nodeType, dashaYear: from?.dashaYear, sunrise: from?.sunrise });
      // The account first: if it says no, nothing has changed here either.
      if (stored && user) await changeAccountChart(user.id, stored.id, { chart, tags });
      if (!local) return;
      if (!chart) return updateChartTags(local.id, tags);
      const { currentKundli } = useKundliStore.getState();
      const wasOpen = currentKundli && chartKey(currentKundli) === chartKey(local.chart);
      removeChart(local.id);
      const id = saveChart(chart, tags);
      mark(id, { accountId: stored ? user?.id : local.accountId, waiting: local.waiting });
      if (wasOpen) setCurrentKundli(chart);
      if (local.waiting && user) void syncKundlis(user.id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return setWaiting(updated);
      setError(e instanceof ApiError ? e.message : "Couldn't reach the server. Please try again.");
    }
  }

  // FILTER + SORT (fully optimized)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    let list = data.filter((d) => {
      const matchesQuery =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.place.toLowerCase().includes(q) ||
        d.rashi.toLowerCase().includes(q);

      const matchesTag = !selectedTag || (d.tags || []).includes(selectedTag);

      return matchesQuery && matchesTag;
    });

    if (sortBy === "date") list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "rashi") list.sort((a, b) => a.rashi.localeCompare(b.rashi));

    return list;
  }, [data, query, selectedTag, sortBy]);

  return (
    <DashboardShell>
      <div className="@container w-full">

        {/* Header */}
        <div className="flex flex-col @4xl:flex-row @4xl:items-center @4xl:justify-between gap-4 mb-6">
          {/* Title */}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-mono font-semibold text-gray-900">
              {tr("Kundli Cloud Storage")}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {tr("All stored charts — search, sort and tag them.")}
            </p>
          </div>

          {/* SEARCH + SORT */}
          <div className="flex w-full flex-col items-stretch gap-3 @lg:flex-row @lg:items-center @4xl:w-auto">
            {/* Search */}
            <div className="relative min-w-0 flex-1 @4xl:w-72 @4xl:flex-none">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Search name, place, rashi...")}
                className="w-full rounded-xl border border-yellow-100 py-2 pl-3 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
              />
              <Search className="absolute right-3 top-2.5 h-4 w-4 text-gray-400" />
            </div>

            {/* Sort */}
            <select
              title={tr("Sort by")}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="rounded-xl border border-yellow-100 bg-white px-3 py-2 text-sm w-full @lg:w-auto"
            >
              <option value="date">{tr("Sort: Newest")}</option>
              <option value="name">{tr("Sort: Name")}</option>
              <option value="rashi">{tr("Sort: Rashi")}</option>
            </select>

            {/* Reset */}
            <button
              onClick={() => {
                setSelectedTag(null);
                setQuery("");
              }}
              className="rounded-xl border border-yellow-100 bg-white px-3 py-2 text-sm"
            >
              {tr("Reset")}
            </button>
          </div>
        </div>

        {/* Where these kundlis are kept */}
        {signedIn === "guest" && (
          <div className={`${NOTE} border-yellow-200 bg-yellow-50/70 text-gray-800`}>
            <p className="min-w-0 flex-1">{tr("Sign in to keep your kundlis safe and open them on any device.")}</p>
            <button type="button" className={NOTE_BUTTON} onClick={() => setSigningIn(true)}>{tr("Sign in")}</button>
          </div>
        )}
        {account.status === "failed" && (
          <div role="alert" className={`${NOTE} border-red-200 bg-red-50 text-red-900`}>
            <p className="min-w-0 flex-1">{tr("Your account couldn't be reached. Please try again.")}</p>
            <button type="button" className={NOTE_BUTTON} onClick={account.retry}>{tr("Try again")}</button>
          </div>
        )}
        {account.status === "ready" && loose.length > 0 && (
          <div className={`${NOTE} border-yellow-200 bg-yellow-50/70 text-gray-800`}>
            <div className="min-w-0 flex-1">
              <p>{tr("{count} of these are only in this browser. Are they yours?", { count: loose.length })}</p>
              <TermsNote />
            </div>
            <button type="button" className={NOTE_BUTTON} disabled={saving} onClick={() => user && void keepInAccount(loose.map((i) => i.local!), user.id)}>{tr("Save them to my account")}</button>
          </div>
        )}
        <p aria-live="polite" className="mb-4 text-sm text-gray-600 empty:hidden">
          {account.status === "ready" ? (saving ? tr("Saving to your account…") : problem ? tr(problem) : data.length > loose.length ? tr("Saved to your account. Sign in on any device to open them.") : null) : null}
        </p>
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{tr(error)}</p>}

        {/* TAGS */}
        <div className="mb-6 flex flex-wrap gap-2 items-center">
          <span className="text-xs text-gray-500 uppercase tracking-wide w-full sm:w-auto">
            {tr("Folders")}
          </span>

          {/* All Btn */}
          <button
            onClick={() => setSelectedTag(null)}
            className={`rounded-full px-3 py-1 text-sm ${
              !selectedTag
                ? "bg-yellow-100 text-yellow-900"
                : "bg-white border border-yellow-100 text-gray-700"
            }`}
          >
            {tr("All")}
          </button>

          {/* Tag Buttons */}
          {allTags.map((t) => (
            <button
              key={t}
              onClick={() => setSelectedTag(t)}
              className={`rounded-full px-3 py-1 text-sm ${
                selectedTag === t
                  ? "bg-yellow-100 text-yellow-900"
                  : "bg-white border border-yellow-100 text-gray-700"
              }`}
            >
              {tr(t)}
            </button>
          ))}
        </div>

        {/* GRID */}
        <motion.div
          layout
          className="grid grid-cols-1 gap-5 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4"
        >
          {filtered.length === 0 && (
            <div className="col-span-full rounded-2xl border border-yellow-100 bg-white p-8 text-center">
              <p className="text-gray-600">
                {!hydrated || account.status === "loading" ? tr("Loading your kundlis…") : tr("No kundlis found. Try a different search or create a new kundli.")}
              </p>
            </div>
          )}

          {filtered.slice(0, shown).map((k) => (
            <motion.div
              key={k.id}
              layout
              whileHover={{ y: -4 }}
              className={`transition-transform ${opening === k.id ? "animate-pulse" : ""}`}
              aria-busy={opening === k.id || undefined}
            >
              <AstroProfileCard
                {...k}
                onView={(id) => void onView(id)}
                onEdit={(id) => {
                  const payload = data.find((d) => d.id === id)!;
                  const { onView: _onView, onEdit: _onEdit, ...rest } = payload as AstroProfileProps & {
                    onView?: (id: string) => void;
                    onEdit?: (id: string) => void;
                  };

                  setEditing({
                    id,
                    payload: {
                      ...rest,
                      tags: (payload.tags || []).join(", "),
                    },
                  });
                }}
              />
            </motion.div>
          ))}
        </motion.div>

        {filtered.length > shown && (
          <div className="mt-6 text-center">
            <button type="button" className={NOTE_BUTTON} onClick={() => setShown((n) => n + PAGE)}>{tr("Show more")}</button>
          </div>
        )}

        {/* EDIT MODAL */}
        {editing && (
          <EditKundli
            open={true}
            onClose={() => setEditing(null)}
            data={editing.payload}
            onSave={(updated) => {
              onSave({ ...updated, id: editing.id });
              setEditing(null);
            }}
            onDelete={() => onDelete(editing.id)}
            inAccount={!!itemOf(editing.id)?.stored}
          />
        )}
        <SignInDialog
          open={!!waiting || signingIn}
          next="/KundliCloud"
          onClose={() => {
            setWaiting(null);
            setSigningIn(false);
          }}
          onSignedIn={() => {
            setWaiting(null);
            setSigningIn(false);
            if (waiting) void onSave(waiting);
          }}
        />
      </div>
    </DashboardShell>
  );
}
