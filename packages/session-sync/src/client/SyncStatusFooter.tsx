/**
 * Sync status footer action: a compact status dot beside the sidebar
 * Settings trigger showing the session-sync health (normal / abnormal /
 * syncing) plus the last sync instant. Rendered only while the plugin is
 * configured — an unconfigured plugin takes no sidebar space. The page
 * controller supplies the snapshot; this component owns its own periodic
 * refresh (the host pushes no periodic status frames).
 */

import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { SyncSectionController, SyncSectionState } from './controller.ts'
import type { en } from './locales.ts'
import { WorkspaceSyncActions } from './WorkspaceSyncActions.tsx'
import css from './SyncStatusFooter.module.css'

/** Refresh cadence for the footer status dot. */
const STATUS_REFRESH_MS = 15_000

/** Faster cadence while a cycle runs, so the elapsed suffix stays live. */
const STATUS_ACTIVE_REFRESH_MS = 1_500

/** How long the「同步完成」label lingers after a cycle settles. */
const STATUS_DONE_WINDOW_MS = 30_000

/** Injected dependencies of {@link SyncStatusFooter} (slot `inject`). */
export interface SyncStatusFooterInjected {
  /** The page controller (the same snapshot the Sync page renders). */
  controller: SyncSectionController
  /** Bare snapshot source; the renderer binds it into the `useSnapshot` prop. */
  hooks: { snapshot: HostObservable<SyncSectionState> }
  /** Footer copy. */
  t: (key: keyof typeof en, params?: Record<string, unknown>) => string
}

/**
 * Props delivered by the slot outlet: the wide flag plus the inject face,
 * whose reserved `hooks` compartment arrives as the bound `useSnapshot` hook.
 */
export type SyncStatusFooterProps = Partial<PropsRuntime<'sidebar.footer.action'>>
  & Partial<Omit<SyncStatusFooterInjected, 'hooks'>>
  & Partial<PropsHooks<SyncStatusFooterInjected['hooks']>>

/** A human-readable clock instant for the last-sync line. */
function displayTime(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

/** The health category the dot renders. */
type SyncHealth = 'normal' | 'abnormal' | 'syncing'

/** Health from the host status view. */
function healthOf(state: SyncSectionState): SyncHealth | undefined {
  if (state.sync?.configured !== true) return undefined
  if (state.sync.running) return 'syncing'
  if (state.sync.lastError !== undefined) return 'abnormal'
  return 'normal'
}

/**
 * Render the sync status beside Settings.
 * @param props - composed slot props (wide flag + injected face).
 * @returns the status row, or nothing while the plugin is unconfigured.
 */
export function SyncStatusFooter({
  wide,
  controller,
  useSnapshot,
  t,
}: SyncStatusFooterProps) {
  // The outlet can render before the slot's inject face lands.
  if (controller === undefined || useSnapshot === undefined || t === undefined) return null
  const state = useSnapshot((selection: SyncSectionState) => selection)
  const running = state.sync?.running === true

  // A running cycle needs second-level feedback; an idle plugin needs none.
  useEffect(() => {
    void controller.load()
    const timer = setInterval(
      () => { void controller.load() },
      running ? STATUS_ACTIVE_REFRESH_MS : STATUS_REFRESH_MS,
    )
    return () => { clearInterval(timer) }
  }, [controller, running])

  // Remember the running→idle edge so the footer can say「同步完成」for a short
  // window instead of dropping straight back to the idle label.
  const previousRunning = useRef(false)
  const [finishedAt, setFinishedAt] = useState<number | null>(null)
  useEffect(() => {
    if (previousRunning.current && !running) setFinishedAt(Date.now())
    previousRunning.current = running
  }, [running])

  const health = healthOf(state)
  const sync = state.sync
  if (health === undefined || sync === undefined) return null

  const recentlyFinished = !running
    && sync.lastError === undefined
    && finishedAt !== null
    && Date.now() - finishedAt < STATUS_DONE_WINDOW_MS

  const elapsed = running ? secondsSince(sync.cycleStartedAt) : undefined
  const syncTime = sync.lastSyncAt === undefined ? '—' : displayTime(sync.lastSyncAt)
  const errorTime = sync.lastErrorAt === undefined ? '—' : displayTime(sync.lastErrorAt)
  const count = sync.syncedCount

  // The dot carries the状态; the inline line only carries what the dot cannot:
  // the current cycle's progress, the last run summary, and the sync time.
  const inline: string[] = []
  if (running) inline.push(t('syncingInline', { seconds: elapsed ?? 0 }))
  else if (health === 'abnormal') inline.push(t('syncFailedInline', { time: errorTime }))
  else if (recentlyFinished) inline.push(t('runSummary', { pushed: sync.lastRun.pushed, imported: sync.lastRun.imported }))
  inline.push(t('syncedCount', { count }))
  if (!running && health === 'normal' && !recentlyFinished) inline.push(t('lastSyncAt', { time: syncTime }))
  const detail = inline.join(' · ')

  const tooltip = health === 'abnormal'
    ? t('footerError', { time: errorTime, message: sync.lastError ?? '' })
    : running
      ? t('footerSyncing', { seconds: elapsed ?? 0, count })
      : recentlyFinished
        ? t('footerDone', { pushed: sync.lastRun.pushed, imported: sync.lastRun.imported, time: syncTime })
        : t('footerNormal', { time: syncTime, count })

  // The tooltip rides the whole status segment (dot + text), not just the dot,
  // and a 300 ms delay beats the browser's ~700 ms native `title` by a lot.
  return (
    <>
      <Tooltip label={tooltip} side="top" align="center" delayMs={300} portal>
        <button
          type="button"
          className={clsx(css.status, !wide && css.rail)}
          aria-label={tooltip}
        >
          <span className={clsx(css.dot, css[health])} aria-hidden="true" />
          {wide && <span className={css.label}>{detail}</span>}
        </button>
      </Tooltip>
      <WorkspaceSyncActions
        wide={wide}
        controller={controller}
        useSnapshot={useSnapshot}
        t={t}
      />
    </>
  )
}

/** Whole seconds since an ISO instant, for the running-cycle suffix. */
function secondsSince(iso: string | undefined): number | undefined {
  if (iso === undefined) return undefined
  const started = new Date(iso).getTime()
  if (Number.isNaN(started)) return undefined
  return Math.max(0, Math.round((Date.now() - started) / 1000))
}

