"use client";

import React, { useMemo, useState } from "react";
import { m as motion } from "framer-motion";
import { Search } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

import AstroProfileCard, { AstroProfileProps } from "../../cards/AstroProfileCard";
import EditKundli from "./EditKundli";
import { useRouter } from "next/navigation";
import { SignInDialog } from "@/components/auth/sign-in-dialog";
import { deleteChartAction } from "@/lib/account/profile-actions";
import { forgetAccountChart, useAccountChartList } from "@/lib/account-charts";
import { ApiError } from "@/lib/services/http";
import { astroAPI } from "@/lib/api";
import type { SavedChart } from "@/lib/store";
import { birthKey, chartKey, useKundliStore, useStoreHydrated } from "@/lib/store";
import { useTr } from "@/lib/i18n"

function toProfile(s: SavedChart): AstroProfileProps {
  const c = s.chart;
  const moon = c.planets.find((p) => p.id === "Moon")!;
  return {
    id: s.id,
    name: c.input.name,
    dob: c.input.date,
    tob: c.input.time,
    place: c.input.place.name,
    gender: c.input.gender,
    rashi: moon.signName,
    nakshatra: moon.nakshatra,
    lagna: c.ascendant.signName,
    createdAt: s.savedAt,
    tags: s.tags,
  };
}

export function KundliDashboard() {
  const tr = useTr()
  const router = useRouter();
  const hydrated = useStoreHydrated();
  const savedCharts = useKundliStore((st) => st.savedCharts);
  const updateChartTags = useKundliStore((st) => st.updateChartTags);
  const saveChart = useKundliStore((st) => st.saveChart);
  const removeChart = useKundliStore((st) => st.removeChart);
  const setCurrentKundli = useKundliStore((st) => st.setCurrentKundli);
  const data = useMemo(() => (hydrated ? savedCharts.map(toProfile) : []), [hydrated, savedCharts]);
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"date" | "name" | "rashi">("date");

  const [editing, setEditing] = useState<null | { id: string; payload: Record<string, string> }>(null);

  // An edit that needs a new calculation, waiting for its owner to sign in.
  const [waiting, setWaiting] = useState<Record<string, string> | null>(null);
  const account = useAccountChartList();
  const accountCopy = (s: SavedChart | undefined) => s && account.charts.find((c) => birthKey(c.input, c.options) === chartKey(s.chart));

  async function onDelete(id: string): Promise<string | void> {
    const saved = savedCharts.find((x) => x.id === id);
    if (saved) {
      const stored = accountCopy(saved);
      // Deleting only this copy would let the account's one come back.
      if (!stored && saved.accountId && account.status !== "ready") {
        account.retry();
        return "Your account couldn't be reached. Please try again.";
      }
      if (stored) {
        const r = await deleteChartAction(stored.id).catch(() => null);
        if (!r?.ok) return r?.message ?? "Couldn't reach the server. Please try again.";
        forgetAccountChart(stored.id);
      }
      const { currentKundli, clearCurrentKundli } = useKundliStore.getState();
      if (currentKundli && chartKey(currentKundli) === chartKey(saved.chart)) clearCurrentKundli();
      removeChart(id);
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
    const saved = savedCharts.find((x) => x.id === updated.id);
    if (!saved) return;
    const tags = (updated.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean);
    const i = saved.chart.input;
    const gender = (["male", "female", "other"] as const).find((g) => g === (updated.gender ?? "").toLowerCase()) ?? i.gender;
    const next = { ...i, name: (updated.name ?? i.name).trim() || i.name, date: (updated.dob ?? i.date).trim(), time: (updated.tob ?? i.time).trim(), gender };
    if (next.name === i.name && next.date === i.date && next.time === i.time && next.gender === i.gender) {
      updateChartTags(saved.id, tags);
      return;
    }
    try {
      const chart = await astroAPI.generateChart(next, { ayanamsa: saved.chart.meta.ayanamsa, nodeType: saved.chart.meta.nodeType });
      removeChart(saved.id);
      saveChart(chart, tags);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return setWaiting(updated);
      alert(e instanceof Error ? e.message : "Could not recalculate this chart");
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
                {tr("No kundlis found. Try a different search or create a new kundli.")}
              </p>
            </div>
          )}

          {filtered.map((k) => (
            <motion.div
              key={k.id}
              layout
              whileHover={{ y: -4 }}
              className="transition-transform"
            >
              <AstroProfileCard
                {...k}
                onView={(id) => {
                  const saved = savedCharts.find((x) => x.id === id);
                  if (!saved) return;
                  setCurrentKundli(saved.chart);
                  router.push("/dashboard");
                }}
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
            inAccount={!!accountCopy(savedCharts.find((x) => x.id === editing.id))}
          />
        )}
        <SignInDialog
          open={!!waiting}
          next="/KundliCloud"
          onClose={() => setWaiting(null)}
          onSignedIn={() => {
            setWaiting(null);
            if (waiting) void onSave(waiting);
          }}
        />
      </div>
    </DashboardShell>
  );
}
