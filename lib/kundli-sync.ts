import { create } from "zustand"
import type { AccountChart, AccountChartInput } from "./account/details"
import { cleanTags } from "./account/text"
import type { BirthChart } from "./astro/types"
import { ApiError, request } from "./services/http"
import { birthKey, chartKey, hasWaitingKundlis, useKundliStore, type SavedChart } from "./store"

/**
 * Kundli Cloud in the browser. A kundli made while signed in is shown at once from this browser and sent to the
 * account in the background. Until it has arrived it is marked `waiting`, so a lost connection or a closed tab only
 * delays it. A kundli without an owner (made as a guest, or before this existed) is never sent by itself: this browser
 * may have been used by somebody else.
 */
const PATH = "/api/account/charts"
/** Lists asked for within this time share one answer. */
const FRESH_MS = 10_000

type State = { userId: string | null; charts: AccountChart[]; failed: boolean; at: number; saving: boolean; problem: string | null }
export const useAccountChartsStore = create<State>(() => ({ userId: null, charts: [], failed: false, at: 0, saving: false, problem: null }))
const { getState: list, setState } = useAccountChartsStore

/** Put a saved or changed kundli in the list, newest first after the person's own. */
function put(userId: string, chart: AccountChart) {
  if (list().userId !== userId) return
  const others = list().charts.filter((c) => c.id !== chart.id)
  const own = others.filter((c) => c.isSelf)
  setState({ charts: chart.isSelf ? [chart, ...others] : [...own, chart, ...others.filter((c) => !c.isSelf)] })
}

let loading: { userId: string; work: Promise<void> } | null = null
/** Read the account's list. Kundlis deleted on another device leave this browser too. */
export function loadAccountCharts(userId: string, force = false): Promise<void> {
  if (loading?.userId === userId) return loading.work
  const s = list()
  if (!force && s.userId === userId && !s.failed && Date.now() - s.at < FRESH_MS) return Promise.resolve()
  // Only copies that were in the account before this question can be missing from its answer.
  const before = new Set(useKundliStore.getState().savedCharts.filter((c) => c.accountId === userId && !c.waiting).map((c) => c.id))
  const writes = written
  const work = request<{ charts: AccountChart[] }>(PATH, { cache: "no-store" })
    .then(({ charts }) => {
      // Something was saved or deleted meanwhile, so this answer may be too old.
      if (writes !== written && list().userId === userId) return
      setState({ userId, charts, failed: false, at: Date.now() })
      const known = new Set(charts.map((c) => birthKey(c.input, c.options)))
      useKundliStore.getState().dropCopies((c) => before.has(c.id) && c.accountId === userId && !c.waiting && !known.has(chartKey(c.chart)))
    })
    // Offline: what is already known still shows.
    .catch(() => setState({ failed: true }))
    .finally(() => (loading = null))
  loading = { userId, work }
  return work
}

/** Counts finished writes, so a list read before one is not taken for the present. */
let written = 0
const itemOf = ({ input, meta }: BirthChart): AccountChartInput => ({ input, options: { ayanamsa: meta.ayanamsa, nodeType: meta.nodeType, dashaYear: meta.dashaYear, sunrise: meta.sunrise } })

let sending: Promise<void> | null = null
/** Send what is waiting for this account, one at a time. Safe to call at any moment. */
export function syncKundlis(userId: string): Promise<void> {
  sending ??= send(userId).finally(() => {
    sending = null
    setState({ saving: false })
  })
  return sending
}
async function send(userId: string) {
  if (!hasWaitingKundlis()) return
  if (!useKundliStore.persist.hasHydrated()) await useKundliStore.persist.rehydrate()
  const tried = new Set<string>()
  for (;;) {
    const next = useKundliStore.getState().savedCharts.find((c) => c.waiting === userId && !tried.has(c.id))
    if (!next) return
    tried.add(next.id)
    setState({ saving: true })
    try {
      const { chart } = await request<{ chart: AccountChart }>(PATH, { method: "POST", body: JSON.stringify({ ...itemOf(next.chart), tags: cleanTags(next.tags) }), keepalive: true })
      written++
      useKundliStore.getState().mark(next.id, { accountId: userId, waiting: undefined })
      put(userId, chart)
      setState({ problem: null })
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0
      setState({ problem: status === 409 && e instanceof Error ? e.message : "Some kundlis aren't in your account yet. We'll keep trying." })
      // Refused for good: it stays in this browser only.
      if (status === 400) useKundliStore.getState().mark(next.id, { waiting: undefined })
      // Anything else would fail for the next one as well.
      else return
    }
  }
}

/** Open a new kundli and keep it in the account of the person who made it. */
export function openAndKeep(chart: BirthChart, userId: string | null | undefined) {
  const store = useKundliStore.getState()
  store.setCurrentKundli(chart)
  if (!userId) return
  const saved = useKundliStore.getState().savedCharts.find((c) => c.chart === chart)
  if (saved) store.mark(saved.id, { waiting: userId })
  void syncKundlis(userId)
}

/** The person says these are theirs: keep them in the account too. */
export function keepInAccount(charts: readonly SavedChart[], userId: string) {
  for (const c of charts) useKundliStore.getState().mark(c.id, { waiting: userId })
  return syncKundlis(userId)
}

export async function changeAccountChart(userId: string, id: string, change: { chart?: BirthChart; tags?: string[] }): Promise<AccountChart> {
  const { chart } = await request<{ chart: AccountChart }>(`${PATH}/${id}`, { method: "PATCH", body: JSON.stringify({ ...(change.chart && { chart: itemOf(change.chart) }), ...(change.tags && { tags: change.tags }) }) })
  written++
  put(userId, chart)
  return chart
}

export async function deleteAccountChart(id: string): Promise<void> {
  // Already gone, for example from another device: that is what was asked for.
  await request(`${PATH}/${id}`, { method: "DELETE" }).catch((e) => {
    if (!(e instanceof ApiError && e.status === 404)) throw e
  })
  written++
  setState({ charts: list().charts.filter((c) => c.id !== id) })
}
