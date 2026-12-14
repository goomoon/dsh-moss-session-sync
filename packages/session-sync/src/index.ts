/**
 * Session sync service (`ctx.sessionSync`): keeps the sessions the user
 * explicitly selected in a git repo and pulls the other machines' selected
 * sessions back, placing each one in the local workspace whose title matches
 * the repo workspace's manifest name. An archived session is retired from git
 * — its repo artifact is deleted so archived sessions stop consuming repo
 * space — while only the grow-only mark in `archived.json` keeps travelling.
 *
 * The selection is this plugin's own state: `selection.json` under the harness
 * home is this machine's mirror, `state.json` is the anchor that separates a
 * local edit from a repo-side change, and the worktree's `sync.json` is the
 * cross-machine snapshot. Nothing about the harness pin set is read or
 * written. Configuration is the `session-sync` profile entry's live Config
 * (remote, branch, cadence, cleanup); the worktree lives under
 * `<harness home>/moss-session-sync/repo`. Automatic cycles run on a timer driven
 * by `intervalMinutes`, once shortly after startup, and on demand —
 * `syncNow()` from the settings page, or immediately after the user selects a
 * session from the row menu.
 *
 * Every cycle is contained: session-level failures are reported on the status
 * view, and only git failures reject the call. Imported sessions bypass the
 * live session store, so the engine pre-warms the harness projection cache
 * (when composed) after every import — list rows then carry their title and
 * other projection values immediately instead of only after the session is
 * opened. After a successful cycle the `session-sync/completed` event
 * publishes the outcome so transports can refresh the client's session list.
 * When the composition mounts a `webServer`, the plugin also registers its own
 * same-origin HTTP API (`/moss-session-sync/*`, see {@link ./routes.ts}) for the
 * browser half — no harness core package needs modification.
 *
 * Switch notice: every cycle that imports foreign events into a session arms
 * a one-shot mark for that session (persisted under the harness home, so a
 * restart keeps it). A `agent/pre-step` listener then folds this package's
 * `notice` message into the first user chat of a marked session — the first
 * chat after the machine switch — telling the model that the history came
 * from another machine and the local working directory is authoritative.
 * The mark is consumed on injection, so the same machine never injects
 * twice; the notice itself is a durable event that travels with the log, and
 * the next machine switch arms its own notice for its own first chat.
 *
 * Git-space cleanup: git never forgets deleted files — archived-session
 * artifacts stop occupying repo space only once the history carrying them is
 * rewritten. The optional cleanup truncates the shared history to the newest
 * `keepCommits` commits every `periodHours` hours (checked after each cycle,
 * so the sync cadence is the granularity) and right after a manual
 * `cleanupNow()` from the settings page. A synthetic-free rewrite replays
 * the kept commits onto a new root, so the newest tree — every current file
 * — is preserved exactly; other machines re-sync from the rewritten history
 * on their next cycle.
 * @module dsh-moss-session-sync
 */

import { Service } from '@deepseek-ai/cordis'
import type { Context, Fiber } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
// Type-only: applies the `ctx.sessions` Context merge (projection warm-up path).
import type {} from '@deepseek-ai/dsh-session-store'
// Type-only: `SessionData` is what `ctx.sessionData.open()` yields.
import type { SessionData } from '@deepseek-ai/dsh-session-data'
import z from '@deepseek-ai/schemastery'
import { mkdir, readFile, readdir, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
// Type-only: applies the `ctx.settings` Context merge.
import type {} from '@deepseek-ai/dsh-settings'
// Type-only: applies the Loader's `loader/volatile-update` event merge.
import type {} from '@deepseek-ai/cordis-plugin-loader'
// Type-only: applies the `ctx.sessionPersistence` Context merge.
import type {} from '@deepseek-ai/dsh-session-persistence'
// Type-only: applies the `ctx.workspaceRegistry` Context merge.
import type {} from '@deepseek-ai/dsh-workspace'
// Type-only: applies the `ctx.sessionProjectionCache` Context merge.
import type {} from '@deepseek-ai/dsh-session-projection-cache'
import {
  attachmentOriginalAvailable, compareLogs, foldTitle, pendingAttachmentConfirmation, runSyncCycle,
} from './engine.ts'
import type { SessionSyncState } from './api.ts'
import type { SyncEngineDeps, SyncFilesystem, SyncPersistence, SyncProjectionCache, SyncWorkspaceRegistry } from './engine.ts'
import {
  PENDING_DELETIONS_NAME, SESSION_ID_PATTERN, deletionsRepoPath, mergeDeletions, parseDeletions, parseLocalSelection,
  parsePortableSession, parseRecords, parseSelection, parseState, recordsRepoPath, selectionRepoPath,
  serializeDeletions,
  serializeLocalSelection, serializeState, sessionRepoPath,
} from './format.ts'
import type {
  LocalSelection, SessionDeletionEntry, SessionSyncRecord, SyncSelectionEntry, SyncState,
} from './format.ts'
import { buildSelectionView } from './selection.ts'
import type { SelectionTreeInput } from './selection.ts'
import { GitRepository } from './git.ts'
import { SyncLog } from './log.ts'
import type { SyncLogEntry } from './log.ts'
import {
  CONFIG_KEYS, Config, DEFAULT_STARTUP_SYNC_DELAY_MS, SESSION_SYNC_NAMESPACE,
  readSettings, validateSessionSyncSettings,
} from './settings.ts'
import type { ConfigInput, SessionSyncSettings } from './settings.ts'
import { withSwitchNotice } from './switch-notice.ts'
import { registerSessionSyncRoutes } from './routes.ts'
import type { SessionSyncWebServer } from './routes.ts'
import { readSessionConflict, resolveSessionConflict, ConflictBlockedError } from './conflict.ts'
import type { ResolveConflictInput, SessionConflictView } from './conflict.ts'
import {
  attachmentRepoPath, installLocalAttachmentObject, parseAttachmentDecisions, DECISIONS_PATH, PLACEHOLDER_PNG,
} from './attachments.ts'
import type { AttachmentDecisions, ImageRef } from './attachments.ts'
import type {
  SessionSyncAttachmentsView, SessionSyncConflictView, SessionSyncSessionActionView,
} from './api.ts'

export {
  Config, DEFAULT_BRANCH, DEFAULT_CLEANUP_KEEP_COMMITS, DEFAULT_CLEANUP_PERIOD_HOURS,
  DEFAULT_INTERVAL_MINUTES, DEFAULT_STARTUP_SYNC_DELAY_MS,
  SESSION_SYNC_NAMESPACE, readSettings, validateSessionSyncSettings,
} from './settings.ts'
export type { ConfigInput, SessionSyncCleanupSettings, SessionSyncSettings } from './settings.ts'
export { assignWorkspaceKey, compareLogs, decideSelectionSync, foldTitle, runSyncCycle } from './engine.ts'
export type {
  LogRelation, PendingWorkspace, SelectionDecision, SelectionInput, SyncEngineDeps, SyncFilesystem,
  SyncGit, SyncPersistence, SyncProjectionCache, SyncRunResult, SyncWorkspace, SyncWorkspaceRegistry,
} from './engine.ts'
export { buildSelectionView } from './selection.ts'
export type { SelectionTreeInput } from './selection.ts'
export { DEFAULT_GIT_RETRY, GitError, GitRepository } from './git.ts'
export type { GitRetryPolicy } from './git.ts'
export { SYNC_LOG_RETENTION_DAYS, SyncLog } from './log.ts'
export type { SyncLogEntry, SyncLogKind } from './log.ts'
export {
  CLEANUP_NOW_PATH, LOGS_PATH, SELECTION_PATH, SESSIONS_PATH, SETTINGS_PATH, STATUS_PATH,
  SYNC_NOW_PATH, parseSessionRoute, registerSessionSyncRoutes,
} from './routes.ts'
export type { SessionRoute, SessionSyncWebServer, SessionSyncRoutesService } from './routes.ts'
export { isSettingsPatch } from './api.ts'
export type {
  SessionSyncAttachmentsView, SessionSyncConflictSideView, SessionSyncConflictTurnView,
  SessionSyncConflictView, SessionSyncErrorView, SessionSyncLogsView, SessionSyncPendingImageView,
  SessionSyncPendingImageSessionView,
  SessionSyncPendingView, SessionSyncRecordsView,
  SessionSyncSessionActionView,
  SessionSyncSelectionSessionView, SessionSyncSelectionView, SessionSyncSelectionWorkspaceView,
  SessionSyncSettingsView, SessionSyncStatusView,
} from './api.ts'
export {
  MANIFEST_NAME, SELECTION_NAME, SYNC_ARTIFACT_VERSION, SYNC_RECORD_LIMIT, SYNC_SELECTION_VERSION,
  SYNC_STATE_VERSION, WORKSPACES_DIR, mergeRecords, parseManifest, parseSelection,
  serializeManifest, serializeSelection,
} from './format.ts'
export type {
  LocalSelection, SessionSyncRecord, SyncRecordDirection, SyncRecordResult, SyncSelection,
  SyncSelectionEntry, SyncState, WorkspaceManifest,
} from './format.ts'
export {
  SWITCH_NOTICE_PLUGIN, SWITCH_NOTICE_SUMMARY, SWITCH_NOTICE_TEXT,
  createSwitchNoticeMessage, withSwitchNotice,
} from './switch-notice.ts'
export type { SwitchNoticeDecision } from './switch-notice.ts'

/** Payload of the `session-sync/completed` event. */
export interface SessionSyncCompleted {
  /** Sessions imported (created or extended) by the completed cycle. */
  imported: number
  /** Sessions whose repo artifact the completed cycle updated. */
  pushed: number
  /** Permanent deletion tombstones known after this cycle. */
  tombstones: number
  /** Local sessions deleted after their tombstones were applied. */
  localDeleted: number
  /** Local sessions waiting for the user to close them before deletion. */
  localDeletePending: number
  /** Tombstoned sessions' repo artifacts deleted by the completed cycle. */
  deleted: number
  /** Repo artifacts the completed cycle retired because the selection dropped them. */
  deletedUnselected: number
  /** Repo selection entries the completed cycle mirrored into this machine's selection. */
  adopted: number
  /** Local entries the completed cycle removed because the repo's selection dropped them. */
  dropped: number
  /** Repo workspaces whose selected sessions the cycle could not place locally. */
  pending: number
  /** Repo-relative conflict-copy paths written by the completed cycle. */
  conflicts: string[]
  /** ISO-8601 instant the cycle finished. */
  lastSyncAt: string
}

declare module '@deepseek-ai/cordis' {
  interface Events {
    'moss-session-sync/completed'(completed: SessionSyncCompleted): void
  }

  interface Context {
    sessionSync: SessionSyncService
  }
}

/** Error message from any thrown value. */
function messageOf(error: unknown): string {
  /* v8 ignore next 2 -- cycle failures are always Error instances (git and engine both throw them); the fallback guards foreign throws */
  if (!(error instanceof Error)) return String(error)
  return error.message
}

/** Whether the settings hold a remote this machine can synchronize with; manual actions only need this. */
function hasRemote(settings: SessionSyncSettings): boolean {
  return settings.remote.trim().length > 0
}

/** Whether automatic synchronization is armed (the switch is on and a remote exists). */
function autoSyncArmed(settings: SessionSyncSettings): boolean {
  return settings.enabled && hasRemote(settings)
}

/**
 * Validate one session id from a web request before it reaches a file path.
 * `SESSION_ID_PATTERN` is imported from `./format.ts` rather than duplicated
 * here, so the web API and the repo reader can never disagree about which ids
 * are legal.
 * @param id - the raw request parameter.
 * @returns the branded id.
 */
function requireSessionId(id: string): SessionId {
  if (!SESSION_ID_PATTERN.test(id)) throw new Error(`dsh-moss-session-sync: invalid session id '${id}'`)
  return SessionId(id)
}

/** Whether a value is a plain data object the settings document merges field by field. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** Layer `over` onto `under` the way the settings document does: plain objects merge, every other value replaces. */
function mergeLayers(under: unknown, over: unknown): unknown {
  if (!isPlainObject(under) || !isPlainObject(over)) return over
  const merged: Record<string, unknown> = { ...under }
  for (const [key, value] of Object.entries(over)) merged[key] = mergeLayers(merged[key], value)
  return merged
}

/**
 * The service. Reads its live configuration from the `session-sync` profile
 * entry's Config, reschedules the automatic timer on every committed config
 * change, and serializes cycles through a single in-flight promise so a timer
 * tick and a manual request can never interleave two git sessions.
 */
export class SessionSyncService extends Service {
  static inject = ['settings', 'sessionPersistence']

  static Config: z<ConfigInput, Config> = Config

  private timer: ReturnType<typeof setInterval> | undefined
  private inflight: Promise<void> | undefined
  /** ISO-8601 start of the in-flight cycle, cleared when it settles. */
  private cycleStartedAt: string | undefined
  /** Per-session sync state shown by the sidebar row dot. */
  private readonly sessionStates = new Map<string, SessionSyncState>()
  /** In-flight git-space cleanup pass; cycles skip their due check while one runs. */
  private cleanupInflight: Promise<number> | undefined
  /**
   * This machine's selection, cached for the synchronous status view and the
   * row menu. Loaded lazily from `selection.json`; every mutation goes through
   * {@link persistSelection}, so the cache never lags a write.
   */
  private cachedSelection: Set<string> | undefined
  /** Lazy one-time selection load shared by concurrent readers. */
  private selectionLoaded: Promise<Set<string>> | undefined
  /** Serialized machine-local writes so concurrent edits cannot interleave. */
  private localWrite: Promise<void> = Promise.resolve()
  private repoReady = false
  private lastSyncAt: string | undefined
  private lastError: string | undefined
  private lastErrorAt: string | undefined
  private lastRun: import('./api.ts').SessionSyncStatusView['lastRun'] = {
    imported: 0, pushed: 0, tombstones: 0, localDeleted: 0, localDeletePending: 0,
    deleted: 0, deletedUnselected: 0, adopted: 0, dropped: 0, conflicts: [],
  }
  /** Repo workspaces whose selected sessions the last cycle could not place. */
  private pendingWorkspaces: import('./api.ts').SessionSyncPendingView[] = []
  /** Set when a selection edit lands mid-cycle, so one more pass publishes it. */
  private relaunchRequested = false
  /** Epoch ms of the last completed cleanup pass (drives the period check). */
  private lastCleanupAt: number | undefined
  /** Outcome of the last completed cleanup pass. */
  private lastCleanup: { at: string; dropped: number } | undefined
  /** Message of the last cleanup failure, when one occurred. */
  private cleanupError: string | undefined
  /** ISO-8601 instant the last cleanup failure occurred, when one did. */
  private cleanupErrorAt: string | undefined
  /**
   * This machine's session-sync directory under the harness home, resolved
   * once: the repository, the switch-notice marks, and the cycle log all live
   * under it, and a running service keeps the home it started in.
   */
  private readonly home = dshHomePath('moss-session-sync')
  /** The cycle log (per-day JSONL under the harness home, 3-day window). */
  private readonly syncLog = new SyncLog(join(this.home, 'logs'))
  /** Session ids this machine imported and has not noticed yet (switch-notice marks). */
  private readonly pendingSwitchNotices = new Set<string>()
  /** Lazy one-time load of the persisted marks file (awaited before the first review). */
  private marksLoaded: Promise<void> | undefined
  /** Serialized marks persistence so concurrent writes cannot interleave. */
  private marksWrite: Promise<void> = Promise.resolve()
  /** Image choices collected from the confirmation dialog for the next cycle. */
  private pendingAttachmentDecisions: AttachmentDecisions = { version: 1, images: {} }
  /** Image refs listed by the last pending-images call, used to guard preview reads. */
  private previewableAttachments = new Map<string, ImageRef>()

  /** @param ctx - plugin context. */
  constructor(ctx: Context, public config: Config) {
    super(ctx, 'sessionSync')
  }

  /** Validate the resolved config, arm the timer plus startup pull, and serve the web API when a web server exists. */
  protected [Service.init](): void {
    const fiber = this.ctx.fiber
    // Hook closures below outlive this call and must reach the activation
    // helper without depending on `this`.
    const service = this
    // A stored section the schema accepts but these rules reject fails the
    // plugin at load, the way the removed namespace registration did.
    validateSessionSyncSettings(this.getSettings())
    // This plugin ships its own settings page; suppress the generated one.
    this.ctx.effect(() => this.ctx.settings.configure({ auto: false }, fiber), 'sessionSync.settingsPage')
    // The browser page reaches status, manual actions, and the cycle log over
    // this plugin's own routes. `inject` waits for the optional web server, so
    // a composition that mounts one after this row still gets them; a headless
    // composition simply never runs the callback.
    this.ctx.inject(['webServer'], (child) => {
      const webServer = child.get('webServer') as SessionSyncWebServer | undefined
      /* v8 ignore next -- the injected fiber is created only while the service is available */
      if (webServer === undefined) return
      child.effect(() => registerSessionSyncRoutes(webServer, this), 'sessionSync.webApi')
    })
    // Switch notice: review every pre-step for the first real user chat of a
    // session this machine imported. The listener is disposed with the context.
    this.ctx.on('agent/pre-step', async ({ agent, messages, signal }, next): Promise<PreStepDecision> => {
      const decision = await next()
      if (decision.kind === 'reject' || signal.aborted) return decision
      // The moment a turn starts the log is open, so the row reads「回合进行中」.
      this.sessionStates.set(String(agent.session.id), 'unclosed')
      this.persistSessionStates()
      await this.marksReady()
      const reviewed = withSwitchNotice(this.pendingSwitchNotices, agent, messages, decision)
      if (reviewed.consumed) {
        this.pendingSwitchNotices.delete(String(agent.session.id))
        await this.persistSwitchMarks()
      }
      return reviewed.decision
    })
    // A closed turn is no longer「进行中」but its events are not in the repo yet.
    const anyCtx = this.ctx as unknown as {
      on(name: string, listener: (payload: { agent?: { session?: { id?: unknown } } }) => void): void
    }
    anyCtx.on('agent/turn-stopping', ({ agent }) => {
      const id = agent?.session?.id
      if (id !== undefined) {
        this.sessionStates.set(String(id), 'pending')
        this.persistSessionStates()
      }
    })
    // The Loader commits a live edit into the Config references without
    // remounting this plugin; the recomputed section re-arms the timers.
    this.ctx.on('loader/volatile-update', () => { this.activate(this.getSettings()) })
    // Every write path (the settings page, the profile document, the legacy
    // settings.yaml import) resolves the candidate config before persisting
    // it; the rules a schema cannot express are enforced here, so a refused
    // write never reaches the profile document. Once the write is accepted the
    // timers are re-armed from the committed section — that is what makes
    // flipping the master switch in the settings page start automatic syncing
    // without a restart.
    this.ctx.on('internal/config', function (_owner: unknown, next: () => unknown): unknown {
      const candidate = next()
      // The harness resolves every row's config through this waterfall without
      // handing the listener its own fiber, so identify this plugin's section
      // by shape: only a candidate whose keys all belong to this plugin's schema
      // is covered by these cross-field rules.
      if (candidate === null || typeof candidate !== 'object') return candidate
      const keys = Object.keys(candidate as Record<string, unknown>)
      if (keys.length === 0 || !keys.every(key => CONFIG_KEYS.has(key))) return candidate
      // The hook runs while the volatile references still hold the old values,
      // so the section this write produces is read from the candidate itself.
      const resolved = readSettings(Config(candidate as never))
      validateSessionSyncSettings(resolved)
      service.activate(resolved)
      return candidate
    })
    this.ctx.effect(() => {
      // Enforce the log retention window once at startup; later accesses re-prune.
      void this.syncLog.prune().catch(error => {
        /* v8 ignore next -- real prune faults warn and leave the window to the next access */
        this.ctx.logger.warn(`session sync: log prune failed: ${messageOf(error)}`)
      })
      this.activate(this.getSettings())
      const startup = setTimeout(() => {
        if (autoSyncArmed(this.getSettings())) this.launchIfIdle()
      }, this.config.startupSyncDelayMs)
      return () => {
        clearInterval(this.timer)
        clearTimeout(startup)
      }
    }, 'sessionSync.lifecycle')
  }

  /** Whether the mounted settings provider accepts writes (web API surface). */
  get settingsWritable(): boolean {
    return this.ctx.settings.writable
  }

  /** The resolved settings section (web API surface). */
  getSettings(): SessionSyncSettings {
    return readSettings(this.config)
  }

  /** Merge one plain-object patch into the settings section; the host re-validates and a refused write rejects (web API surface). */
  async updateSettings(patch: object): Promise<void> {
    // Schema first (types, ranges, defaults), then the cross-field rules, so a
    // malformed patch is refused with the schema's own message.
    const merged = mergeLayers(this.getSettings(), patch)
    validateSessionSyncSettings(readSettings(Config(merged as never)))
    await this.ctx.settings.update(SESSION_SYNC_NAMESPACE, patch)
  }

  /** Current status view (no I/O). */
  status(): import('./api.ts').SessionSyncStatusView {
    const settings = this.getSettings()
    return {
      configured: hasRemote(settings),
      repoReady: this.repoReady,
      running: this.inflight !== undefined,
      sessionStates: Object.fromEntries([...this.sessionStates].filter(([id]) => this.cachedSelection?.has(id) ?? false)),
      selectedIds: [...(this.cachedSelection ?? [])].map(String),
      ...this.cycleStartedAt !== undefined ? { cycleStartedAt: this.cycleStartedAt } : {},
      syncedCount: this.cachedSelection?.size ?? 0,
      pending: this.pendingWorkspaces.map(entry => ({ ...entry, sessionIds: [...entry.sessionIds] })),
      ...this.lastSyncAt !== undefined ? { lastSyncAt: this.lastSyncAt } : {},
      ...this.lastError !== undefined ? { lastError: this.lastError } : {},
      ...this.lastErrorAt !== undefined ? { lastErrorAt: this.lastErrorAt } : {},
      lastRun: { ...this.lastRun, conflicts: [...this.lastRun.conflicts] },
      ...this.lastCleanup !== undefined ? { lastCleanup: { ...this.lastCleanup } } : {},
      ...this.cleanupError !== undefined ? { cleanupError: this.cleanupError } : {},
      ...this.cleanupErrorAt !== undefined ? { cleanupErrorAt: this.cleanupErrorAt } : {},
    }
  }

  /**
   * Recent cycle-log records, newest first. Reading prunes the retention
   * window, so expired days never contribute records.
   * @param limit - maximum record count (web API surface).
   */
  async logs(limit = 200): Promise<SyncLogEntry[]> {
    return this.syncLog.read(limit)
  }

  /**
   * Run one cycle on demand. A cycle already in flight is awaited, not
   * duplicated; an unconfigured plugin records the reason on the status view
   * instead of running.
   * @returns the status view after the cycle settles.
   */
  async syncNow(imageDecisions?: Record<string, string>): Promise<import('./api.ts').SessionSyncStatusView> {
    if (imageDecisions !== undefined) {
      for (const [id, mode] of Object.entries(imageDecisions)) {
        if (mode === 'original' || mode === 'placeholder') {
          this.pendingAttachmentDecisions.images[id] = { mode }
        }
      }
    }
    if (!hasRemote(this.getSettings())) {
      this.lastError = 'session sync has no configured remote'
      this.lastErrorAt = new Date().toISOString()
      await this.logEntry({ time: this.lastErrorAt, kind: 'failure', error: this.lastError })
      return this.status()
    }
    this.launchIfIdle()
    await this.inflight
    return this.status()
  }

  /**
   * Read one selected session's local/cloud conflict preview.
   * @param id - session id (web API surface).
   */
  async conflict(id: string): Promise<SessionSyncConflictView> {
    if (this.inflight !== undefined) await this.inflight
    const key = await this.sessionKey(id)
    if (key === undefined) throw new ConflictBlockedError('该会话不在当前同步选择中')
    return readSessionConflict(this.engineDeps(), key, SessionId(id))
  }

  /**
   * Resolve one session conflict by keeping the whole local or cloud version.
   * @param id - session id (web API surface).
   * @param input - chosen side and the fingerprints of the previewed versions.
   */
  async resolveConflict(
    id: string,
    input: { choice: 'local' | 'cloud'; localFingerprint: string; remoteFingerprint: string },
  ): Promise<import('./conflict.ts').SessionConflictView> {
    if (this.inflight !== undefined) await this.inflight
    const key = await this.sessionKey(id)
    if (key === undefined) throw new ConflictBlockedError('该会话不在当前同步选择中')
    const result = await resolveSessionConflict(this.engineDeps(), {
      key, id: SessionId(id), choice: input.choice,
      localFingerprint: input.localFingerprint, remoteFingerprint: input.remoteFingerprint,
    })
    this.sessionStates.set(id, 'synced')
    this.lastRun = {
      ...this.lastRun,
      conflicts: this.lastRun.conflicts.filter(path => !path.includes(id)),
    }
    this.persistSessionStates()
    return result
  }

  /**
   * Images carried by selected local sessions that still have no recorded
   * original/placeholder decision. They are shown before a manual sync.
   */
  async pendingImages(): Promise<SessionSyncAttachmentsView> {
    if (this.inflight !== undefined) await this.inflight
    const ids = [...await this.selectionIds()]
    const entries = await this.readRepoSelection()
    const entryById = new Map(entries.map(entry => [String(entry.id), entry]))
    const repoText = await this.repoFilesystem().readRepoFile(DECISIONS_PATH)
    const decisions = parseAttachmentDecisions(repoText)
    const deps = this.engineDeps()
    const groups = new Map<string, import('./api.ts').SessionSyncPendingImageSessionView>()
    const sessionIdsByImage = new Map<string, string[]>()
    const previewable = new Map<string, ImageRef>()
    for (const id of ids) {
      let events
      try {
        const handle = await this.ctx.sessionPersistence.open(SessionId(id), 'read')
        try { events = (await handle.read()).events } finally { await handle.close() }
      } catch {
        continue
      }
      const entry = entryById.get(id)
      const key = entry?.key
      if (key === undefined) continue
      const remoteText = await this.repoFilesystem().readRepoFile(sessionRepoPath(key, SessionId(id)))
      if (remoteText !== undefined) {
        try {
          const relation = compareLogs(events as never, parsePortableSession(remoteText, key).events)
          // A cloud version that already equals or extends local needs no push.
          // Divergent sessions are included as well: resolving a conflict to
          // the local side re-uses these choices, and a missing decision must
          // never be silently defaulted during resolution.
          if (relation === 'equal' || relation === 'local-prefix') continue
        } catch {
          // An unparsable remote artifact is treated as export-needed.
        }
      }
      const refs = await pendingAttachmentConfirmation(deps, events as never, decisions)
      if (refs.length === 0) continue
      const images: import('./api.ts').SessionSyncPendingImageView[] = []
      for (const ref of refs) {
        previewable.set(ref.attachmentId, ref)
        const originalAvailable = await attachmentOriginalAvailable(deps, ref)
        const image: import('./api.ts').SessionSyncPendingImageView = {
          attachmentId: ref.attachmentId,
          ...ref.name !== undefined ? { name: ref.name } : {},
          mediaType: ref.mediaType,
          bytes: ref.bytes,
          placeholderBytes: PLACEHOLDER_PNG.byteLength,
          width: ref.width,
          height: ref.height,
          originalAvailable,
          sessionIds: [],
        }
        images.push(image)
        const owners = sessionIdsByImage.get(ref.attachmentId) ?? []
        if (!owners.includes(id)) owners.push(id)
        sessionIdsByImage.set(ref.attachmentId, owners)
      }
      groups.set(id, {
        sessionId: id,
        title: foldTitle(events as never) || entry?.title || '',
        images,
      })
    }
    for (const group of groups.values()) {
      for (const image of group.images) image.sessionIds = [...(sessionIdsByImage.get(image.attachmentId) ?? [group.sessionId])]
    }
    this.previewableAttachments = previewable
    // A pending-image session must not look green. Conflict keeps priority and
    // other confirmed sessions are left to the next cycle's outcome.
    for (const [id] of groups) {
      if (this.sessionStates.get(id) !== 'conflict') this.sessionStates.set(id, 'awaiting-images')
    }
    for (const [id, state] of this.sessionStates) {
      if (state === 'awaiting-images' && !groups.has(id) && ids.includes(id)) {
        this.sessionStates.set(id, 'pending')
      }
    }
    this.persistSessionStates()
    return { sessions: [...groups.values()] }
  }

  /**
   * Read a preview image for the attachment-confirmation dialog. Only images
   * listed by the most recent pending-images call are readable.
   * @param id - original attachment id.
   * @param variant - original bytes or the bundled placeholder image.
   * @returns image bytes and media type, or `undefined` when not permitted.
   */
  async attachmentPreview(
    id: string,
    variant: 'original' | 'placeholder',
  ): Promise<{ bytes: Uint8Array; mediaType: string } | undefined> {
    if (this.inflight !== undefined) await this.inflight
    const ref = this.previewableAttachments.get(id)
    if (ref === undefined) return undefined
    if (variant === 'placeholder') return { bytes: PLACEHOLDER_PNG, mediaType: 'image/png' }
    const fs = this.repoFilesystem()
    const local = await fs.readLocalAttachment(id)
    const bytes = local ?? await fs.readRepoBytes(attachmentRepoPath(id))
    if (bytes === undefined) return undefined
    return { bytes, mediaType: ref.mediaType }
  }

  /** Repo key for one selected session id. */
  private async sessionKey(id: string): Promise<string | undefined> {
    const entries = await this.readRepoSelection()
    return entries.find(entry => String(entry.id) === id)?.key
  }

  /** Build the engine dependency bundle shared by cycles and conflict resolution. */
  private engineDeps(): SyncEngineDeps {
    const settings = this.getSettings()
    const repository = new GitRepository(this.repoDir())
    const workspacePort = this.workspacePort()
    const projectionCachePort = this.projectionCachePort()
    return {
      settings,
      persistence: this.persistencePort(),
      ...workspacePort === undefined ? {} : { workspaces: workspacePort },
      ...projectionCachePort === undefined ? {} : { projectionCache: projectionCachePort },
      fs: this.repoFilesystem(),
      git: {
        ensure: () => repository.ensure(settings.remote, settings.branch),
        fetch: () => repository.fetch(settings.branch),
        resetHard: () => repository.resetHard(),
        addAll: () => repository.addAll(),
        commit: message => repository.commit(message),
        push: () => repository.push(settings.branch),
      },
      logger: this.ctx.logger,
      isSessionRunning: id => this.isSessionRunning(id),
    }
  }

  /** Whether the agent for one session is currently running a turn. */
  private isSessionRunning(id: SessionId): boolean {
    try {
      const agents = this.ctx.get('agents') as unknown as {
        get?: (sessionId: SessionId) => { status?: string } | undefined
      } | undefined
      return agents?.get?.(id)?.status === 'running'
    } catch {
      return false
    }
  }

  /**
   * Run one git-space cleanup pass on demand, answering the fresh status
   * view. A sync cycle in flight is awaited first (both drive the same
   * worktree); an unconfigured plugin records the reason instead of running.
   * @returns the status view after the pass settles.
   */
  async cleanupNow(): Promise<import('./api.ts').SessionSyncStatusView> {
    if (!hasRemote(this.getSettings())) {
      this.cleanupError = 'session sync has no configured remote'
      this.cleanupErrorAt = new Date().toISOString()
      await this.logEntry({ time: this.cleanupErrorAt, kind: 'failure', error: `git-space cleanup failed: ${this.cleanupError}` })
      return this.status()
    }
    if (this.inflight !== undefined) await this.inflight
    await this.runCleanupPass()
    return this.status()
  }

  /**
   * Arm or disarm every automatic entry from one resolved section: the cycle
   * timer follows the cadence, and the pin watchdog runs whenever automatic
   * sync is on. A plugin whose composition starts disabled arms nothing, so
   * this is also what a settings write calls — enabling the switch in the
   * page has to start automatic syncing, not wait for a restart.
   * @param settings - the resolved section to arm from.
   */
  private activate(settings: SessionSyncSettings): void {
    this.reschedule(settings)
    // Paint the sidebar dots from the last run's cache before the first cycle.
    void this.loadSessionStates()
  }

  /** Re-arm the automatic timer from the current settings. */
  private reschedule(settings: SessionSyncSettings): void {
    clearInterval(this.timer)
    this.timer = undefined
    if (!autoSyncArmed(settings)) return
    this.timer = setInterval(() => { this.launchIfIdle() }, settings.intervalMinutes * 60_000)
  }

  /** Path of the per-session state cache under the harness home. */
  private sessionStatesPath(): string {
    return join(this.home, 'session-states.json')
  }

  /** Read the cache written by the last run (missing file is not an error). */
  private async loadSessionStates(): Promise<void> {
    try {
      const raw = JSON.parse(await readFile(this.sessionStatesPath(), 'utf8')) as { states?: Record<string, unknown> }
      for (const [id, value] of Object.entries(raw.states ?? {})) {
        if (value === 'synced' || value === 'pending' || value === 'unclosed' || value === 'error'
          || value === 'conflict' || value === 'awaiting-images') {
          this.sessionStates.set(id, value)
        }
      }
    } catch {
      // A missing or unreadable cache only costs the first paint; the next cycle rewrites it.
    }
    await this.refreshConflictStates()
  }

  /**
   * Paint conflicts that already exist in the repo (for example after an
   * upgrade, or when another machine pushed while this one was closed) before
   * the next synchronization cycle runs.
   */
  private async refreshConflictStates(): Promise<void> {
    try {
      const entries = await this.readRepoSelection()
      if (entries.length === 0) return
      const root = join(this.repoDir(), 'conflicts')
      let changed = false
      for (const entry of entries) {
        const id = String(entry.id)
        const files = await readdir(join(root, entry.key)).catch(() => [])
        const hasCopy = files.some(name => name.startsWith(`${id}-`) && name.endsWith('.jsonl'))
        const wasConflict = this.sessionStates.get(id) === 'conflict'
        if (!hasCopy && !wasConflict) continue
        // A conflict copy alone is not proof of a conflict: the logs may have
        // converged since it was written. Re-compare before painting the state.
        const local = await this.persistencePort().inspect(SessionId(id))
        const remoteText = await this.repoFilesystem().readRepoFile(sessionRepoPath(entry.key, SessionId(id)))
        let relation: 'equal' | 'local-prefix' | 'remote-prefix' | 'divergent' | undefined
        if (local !== undefined && remoteText !== undefined) {
          try {
            const remote = parsePortableSession(remoteText, local.meta.cwd ?? '')
            relation = compareLogs(local.events, remote.events)
          } catch {
            relation = undefined
          }
        }
        if (relation === 'divergent') {
          this.sessionStates.set(id, 'conflict')
          changed = true
        } else if (wasConflict) {
          this.sessionStates.set(id, relation === 'equal' ? 'synced' : 'pending')
          changed = true
        }
      }
      if (changed) this.persistSessionStates()
    } catch {
      // Conflict state refresh is best-effort; the next cycle recomputes it.
    }
  }

  /** Persist the states so the next start paints before its first cycle. */
  private persistSessionStates(): void {
    const payload = JSON.stringify({ version: 1, states: Object.fromEntries(this.sessionStates) })
    void mkdir(this.home, { recursive: true })
      .then(() => writeFile(this.sessionStatesPath(), payload))
      .catch(() => { /* a failed cache write must never break a cycle */ })
  }

  /** Path of this machine's selection mirror under the harness home. */
  private selectionPath(): string {
    return join(this.home, 'selection.json')
  }

  /** Path of this machine's synchronization anchor under the harness home. */
  private statePath(): string {
    return join(this.home, 'state.json')
  }

  /** Path of this machine's not-yet-pushed deletion queue. */
  private pendingDeletionsPath(): string {
    return join(this.home, PENDING_DELETIONS_NAME)
  }

  /** Write one machine-local file, serializing concurrent writes (fail-soft). */
  private writeLocal(path: string, text: string): Promise<void> {
    this.localWrite = this.localWrite.then(async () => {
      try {
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, text, 'utf8')
      } catch (error) {
        /* v8 ignore next -- real filesystem faults warn and keep the in-memory state */
        this.ctx.logger.warn(`session sync: failed to persist ${path}: ${messageOf(error)}`)
      }
    })
    return this.localWrite
  }

  /** Write one machine-local file and surface failures to the caller (used for tombstones). */
  private writeLocalStrict(path: string, text: string): Promise<void> {
    const operation = this.localWrite.then(async () => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text, 'utf8')
    })
    this.localWrite = operation.catch(() => {})
    return operation
  }

  /** Read this machine's unsynced deletion tombstones. A corrupt queue is an error, not empty. */
  private async readPendingDeletions(): Promise<SessionDeletionEntry[]> {
    let text: string
    try {
      text = await readFile(this.pendingDeletionsPath(), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return parseDeletions(text)
  }

  /** Persist this machine's unsynced deletion tombstones. */
  private writePendingDeletions(entries: readonly SessionDeletionEntry[]): Promise<void> {
    return this.writeLocalStrict(this.pendingDeletionsPath(), serializeDeletions(entries))
  }

  /** Read one machine-local JSON file; a missing file is the ordinary fresh state. */
  private async readLocal<T>(path: string, parse: (text: string) => T): Promise<T | undefined> {
    try {
      return parse(await readFile(path, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
      this.ctx.logger.warn(`session sync: failed to load ${path}: ${messageOf(error)}`)
      return undefined
    }
  }

  /**
   * This machine's selection, from the in-memory cache when it is loaded.
   * Concurrent first readers share one load.
   * @returns the selected session ids.
   */
  private selectionIds(): Promise<Set<string>> {
    if (this.cachedSelection !== undefined) return Promise.resolve(this.cachedSelection)
    this.selectionLoaded ??= (async () => {
      const stored = await this.readLocal<LocalSelection>(this.selectionPath(), parseLocalSelection)
      const loaded = new Set((stored?.sessionIds ?? []).map(String))
      this.cachedSelection = loaded
      return loaded
    })()
    return this.selectionLoaded
  }

  /** Persist this machine's selection and refresh the cache (web API + engine surface). */
  private async persistSelection(ids: ReadonlySet<string>): Promise<void> {
    const sorted = [...ids].sort()
    this.cachedSelection = new Set(sorted)
    this.selectionLoaded = Promise.resolve(this.cachedSelection)
    await this.writeLocal(this.selectionPath(), serializeLocalSelection({
      sessionIds: sorted.map(raw => SessionId(raw)),
    }))
  }

  /** Read this machine's synchronization anchor (engine surface). */
  private readState(): Promise<SyncState | undefined> {
    return this.readLocal<SyncState>(this.statePath(), parseState)
  }

  /** Persist this machine's synchronization anchor (engine surface). */
  private writeState(state: SyncState): Promise<void> {
    return this.writeLocal(this.statePath(), serializeState(state))
  }

  /** Read this machine's selection mirror (engine surface). */
  private readLocalSelection(): Promise<LocalSelection | undefined> {
    return this.readLocal<LocalSelection>(this.selectionPath(), parseLocalSelection)
  }

  /**
   * Persist the selection the engine applied, keeping the in-memory cache in
   * step so the row menu and status view never lag the disk.
   * @param selection - the mirror to store.
   */
  private async writeLocalSelection(selection: LocalSelection): Promise<void> {
    this.cachedSelection = new Set(selection.sessionIds.map(String))
    this.selectionLoaded = Promise.resolve(this.cachedSelection)
    await this.writeLocal(this.selectionPath(), serializeLocalSelection(selection))
  }

  /** The repo's selection snapshot, when the worktree carries one. */
  private async readRepoSelection(): Promise<SyncSelectionEntry[]> {
    const text = await this.repoFilesystem().readRepoFile(selectionRepoPath())
    if (text === undefined) return []
    try {
      return parseSelection(text).entries
    } catch (error) {
      /* v8 ignore next 2 -- a malformed snapshot is reported by the next cycle; the view shows what it can */
      this.ctx.logger.warn(`session sync: failed to read the repo selection: ${messageOf(error)}`)
      return []
    }
  }

  /** One session's stored records, oldest first (empty when none or unreadable). */
  private async readRecords(key: string, id: string): Promise<readonly SessionSyncRecord[]> {
    const text = await this.repoFilesystem().readRepoFile(recordsRepoPath(key, SessionId(id)))
    if (text === undefined) return []
    try {
      return parseRecords(text).records
    } catch (error) {
      /* v8 ignore next 2 -- a malformed record file only costs the dialog its history */
      this.ctx.logger.warn(`session sync: failed to read records for ${id}: ${messageOf(error)}`)
      return []
    }
  }

  /** Titles read from the projection cache, keyed by session id (no log I/O). */
  private cachedTitles(headers: readonly import('@deepseek-ai/dsh-session').SessionHeader[]): Map<string, string> {
    const titles = new Map<string, string>()
    const projections = this.ctx.get('sessionProjections')
    if (projections === undefined) return titles
    for (const header of headers) {
      const values = projections.getProjectionsFromCache(header, ['title'] as never, {
        acceptLowerFormatVersion: true,
      })?.values as { title?: unknown } | undefined
      const title = values?.title
      if (typeof title === 'string' && title.length > 0) titles.set(String(header.id), title)
    }
    return titles
  }

  /**
   * The selection tree the settings page renders: workspaces → sessions, plus
   * the pending list. Built on demand from the worktree's snapshot, this
   * machine's selection, the workspace registry, and the projection cache —
   * never from the cycle's result, so it is correct before the first cycle.
   */
  async selection(): Promise<import('./api.ts').SessionSyncSelectionView> {
    const entries = await this.readRepoSelection()
    const localIds = [...await this.selectionIds()]
    const registry = this.ctx.get('workspaceRegistry')
    const workspaces = registry?.list() ?? []
    const headers = (await this.ctx.sessionPersistence.list()).map(snapshot => snapshot.header)
    const heldIds = new Set(headers.map(header => String(header.id)))
    const localTitles = this.cachedTitles(headers)

    const keyById = new Map(entries.map(entry => [String(entry.id), entry.key]))
    const recordsBySession = new Map<string, readonly SessionSyncRecord[]>()
    for (const id of new Set([...entries.map(entry => String(entry.id)), ...localIds])) {
      const key = keyById.get(id)
      if (key === undefined) continue
      recordsBySession.set(id, await this.readRecords(key, id))
    }

    // A locally selected session with no repo entry yet is grouped by the
    // local workspace that holds it, so it shows up before its first push.
    const localPlacement = new Map<string, string>()
    const known = new Set(keyById.keys())
    for (const id of localIds) {
      if (known.has(id)) continue
      const header = headers.find(candidate => String(candidate.id) === id)
      if (header?.cwd === undefined || registry === undefined) continue
      const workspace = await registry.resolveByPath(header.cwd)
      if (workspace !== undefined) localPlacement.set(id, workspace.title)
    }

    const input: SelectionTreeInput = {
      entries,
      localIds,
      workspaceTitles: workspaces.map(workspace => workspace.title),
      heldIds,
      localTitles,
      localPlacement,
      records: id => recordsBySession.get(id) ?? [],
    }
    return buildSelectionView(input)
  }

  /**
   * Select one session for synchronization and start a cycle at once, so the
   * user's click is the trigger instead of a timer tick.
   * @param id - the session id from the row menu.
   * @returns the fresh selection tree.
   */
  async selectSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView> {
    const sessionId = requireSessionId(id)
    if (await this.isTombstoned(sessionId)) {
      throw new Error(`session-sync: session '${id}' was permanently deleted and cannot be synchronized again`)
    }
    if (await this.ctx.sessionPersistence.stat(sessionId) === undefined) {
      throw new Error(`session-sync: this machine does not hold session '${id}'`)
    }
    const ids = new Set(await this.selectionIds())
    if (!ids.has(String(sessionId))) {
      ids.add(String(sessionId))
      await this.persistSelection(ids)
      if (hasRemote(this.getSettings())) this.requestCycle()
    }
    return this.selection()
  }

  /** Whether a permanent deletion tombstone (repo or local queue) forbids this id. */
  private async isTombstoned(id: SessionId): Promise<boolean> {
    const repoText = await this.repoFilesystem().readRepoFile(deletionsRepoPath())
    const repoEntries = repoText === undefined ? [] : parseDeletions(repoText)
    const pending = await this.readPendingDeletions()
    return mergeDeletions(repoEntries, pending).some(entry => String(entry.id) === String(id))
  }

  /**
   * Close synchronization for one session. It leaves the shared selection, so
   * every machine stops syncing it; the local session file is never touched.
   * @param id - the session id from the row menu.
   * @returns the fresh selection tree.
   */
  async closeSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView> {
    const sessionId = requireSessionId(id)
    const ids = new Set(await this.selectionIds())
    if (ids.has(String(sessionId))) {
      ids.delete(String(sessionId))
      await this.persistSelection(ids)
      if (hasRemote(this.getSettings())) this.requestCycle()
    }
    return this.selection()
  }

  /**
   * Remove one selected session from the shared synchronization collection.
   * The local conversation is kept; the shared snapshot removal teaches every
   * machine to drop the session from its own sync set, and the next cycles
   * clean the repo artifacts, records, conflicts, and exclusive attachments.
   * @param id - the session id from the row menu or selection tree.
   * @returns the action result, including whether the shared cleanup is pending.
   */
  async removeFromSync(id: string): Promise<SessionSyncSessionActionView> {
    const sessionId = requireSessionId(id)
    const localIds = await this.selectionIds()
    const entries = await this.readRepoSelection()
    const selected = localIds.has(String(sessionId))
      || entries.some(entry => String(entry.id) === String(sessionId))
    if (!selected) {
      throw new Error('session-sync: this session is not in the synchronization collection')
    }
    const ids = new Set(localIds)
    if (ids.delete(String(sessionId))) await this.persistSelection(ids)
    if (hasRemote(this.getSettings())) {
      this.requestCycle()
      await this.waitForCycles()
    }
    const remaining = await this.readRepoSelection()
    const pendingRemote = !hasRemote(this.getSettings())
      || remaining.some(entry => String(entry.id) === String(sessionId))
    return {
      id: String(sessionId),
      action: 'remove-sync',
      removed: true,
      deleted: false,
      localDeleted: false,
      localDeletePending: false,
      pendingRemote,
      tombstoneWritten: false,
    }
  }

  /**
   * Standard delete-session action. It always writes a durable tombstone, so a
   * session that is not currently in sync can still be deleted on another
   * machine whose sync set was stale. If the session is selected, it also
   * leaves the shared selection and lets the next cycle clean the repo; the
   * local session is deleted now when safe, or after it is closed.
   * @param id - the session id from the row menu or selection tree.
   * @returns the action result and any deferred-deletion reason.
   */
  async deleteSession(id: string): Promise<SessionSyncSessionActionView> {
    const sessionId = requireSessionId(id)
    const entries = await this.readRepoSelection()
    const localIds = await this.selectionIds()
    const entry = entries.find(candidate => String(candidate.id) === String(sessionId))
    const selected = localIds.has(String(sessionId)) || entry !== undefined
    const headers = (await this.ctx.sessionPersistence.list()).map(snapshot => snapshot.header)
    const header = headers.find(candidate => String(candidate.id) === String(sessionId))
    const title = header === undefined ? entry?.title : this.cachedTitles([header]).get(String(sessionId)) ?? entry?.title
    const existed = await this.hasLocalSession(sessionId)

    const pending = mergeDeletions(await this.readPendingDeletions(), [{
      id: sessionId,
      deletedAt: new Date().toISOString(),
      deletedBy: hostname(),
      ...(entry === undefined ? {} : { workspaceKey: entry.key, workspaceName: entry.workspaceName }),
      ...(title === undefined ? {} : { title }),
    }])
    await this.writePendingDeletions(pending)

    const ids = new Set(localIds)
    if (ids.delete(String(sessionId))) await this.persistSelection(ids)

    // Let an already-running cycle finish before touching the local directory;
    // then trigger one that sees the new tombstone.
    await this.waitForCycles()
    let deferredReason: SessionSyncSessionActionView['localDeferredReason']
    const local = await this.deleteLocalSessionSafely(sessionId)
    if (!local.done) deferredReason = local.reason
    if (hasRemote(this.getSettings())) {
      this.requestCycle()
      await this.waitForCycles()
    }

    const localPresent = await this.hasLocalSession(sessionId)
    if (localPresent && deferredReason === undefined) {
      deferredReason = this.ctx.get('sessions')?.get(sessionId) !== undefined
        ? 'session-open'
        : 'session-running'
    }
    const pendingAfter = await this.readPendingDeletions()
    const stillPendingRemote = pendingAfter.some(candidate => String(candidate.id) === String(sessionId))
    return {
      id: String(sessionId),
      action: 'delete-session',
      removed: selected,
      deleted: !localPresent,
      localDeleted: existed && !localPresent,
      localDeletePending: localPresent,
      pendingRemote: stillPendingRemote || !hasRemote(this.getSettings()),
      ...(deferredReason === undefined ? {} : { localDeferredReason: deferredReason }),
      tombstoneWritten: true,
    }
  }

  /** Whether this machine still stores a session with this id. */
  private async hasLocalSession(id: SessionId): Promise<boolean> {
    try {
      return await this.ctx.sessionPersistence.stat(id) !== undefined
    } catch {
      // An unreadable session is treated as present so the UI never claims a
      // deletion that could not be verified.
      return true
    }
  }

  /**
   * Delete one local session directory when it is neither open nor running.
   * @returns done=true when the session is gone, else the reason it was deferred.
   */
  private async deleteLocalSessionSafely(
    id: SessionId,
  ): Promise<{ done: boolean; reason?: 'session-open' | 'session-running' }> {
    if (this.ctx.get('sessions')?.get(id) !== undefined) return { done: false, reason: 'session-open' }
    if (this.isSessionRunning(id)) return { done: false, reason: 'session-running' }
    const outcome = await this.persistencePort().deleteSession?.(id)
    if (outcome === 'deleted' || outcome === 'absent') return { done: true }
    return {
      done: false,
      reason: this.ctx.get('sessions')?.get(id) !== undefined ? 'session-open' : 'session-running',
    }
  }

  /** Wait for cycles already launched (including a relaunch from a selection edit). */
  private async waitForCycles(): Promise<void> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const cycle = this.inflight
      if (cycle === undefined) {
        if (this.relaunchRequested) {
          this.launchIfIdle()
          await new Promise(resolve => setTimeout(resolve, 0))
          continue
        }
        return
      }
      try {
        await cycle
      } catch {
        // The cycle records its own failure in the status view.
      }
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  }

  /**
   * One session's synchronization records for the row menu's dialog.
   * @param id - the session id.
   * @returns its records, newest first.
   */
  async sessionRecords(id: string): Promise<SessionSyncRecord[]> {
    const sessionId = requireSessionId(id)
    const entries = await this.readRepoSelection()
    const key = entries.find(entry => String(entry.id) === String(sessionId))?.key
    if (key === undefined) return []
    return [...await this.readRecords(key, String(sessionId))].reverse()
  }

  /**
   * Run the periodic git-space cleanup when enabled and due. Called after
   * every completed cycle, so the sync cadence is the check granularity; a
   * cleanup pass already in flight is skipped (the next cycle re-checks).
   * @param settings - the resolved settings of the just-finished cycle.
   * @returns the number of commits the pass dropped (0 when it skipped or dropped nothing).
   */
  private async cleanupIfDue(settings: SessionSyncSettings): Promise<number> {
    if (!settings.cleanup.enabled) return 0
    /* v8 ignore next -- a pass in flight settles into the same fields; the next cycle's check observes them */
    if (this.cleanupInflight !== undefined) return 0
    const now = Date.now()
    if (this.lastCleanupAt !== undefined && now - this.lastCleanupAt < settings.cleanup.periodHours * 3_600_000) return 0
    return this.runCleanupPass()
  }

  /**
   * Serialized cleanup entry: concurrent requests (manual button, cycle-end
   * checks) share the single in-flight pass instead of racing on the
   * worktree.
   * @returns the number of commits the pass dropped.
   */
  private runCleanupPass(): Promise<number> {
    if (this.cleanupInflight !== undefined) return this.cleanupInflight
    const promise = this.cleanupPass()
    this.cleanupInflight = promise
    void promise.finally(() => {
      /* v8 ignore next -- a new pass cannot replace an unsettled one: callers share the in-flight promise */
      if (this.cleanupInflight === promise) this.cleanupInflight = undefined
    })
    return promise
  }

  /**
   * One cleanup pass: truncate the local history to the configured commit
   * budget, force-push when commits were dropped, and record the outcome on
   * the status view. Failures are contained — a sync already succeeded, and
   * a failed cleanup retries on the next due check — so the pass never
   * rejects.
   * @returns the number of commits dropped (0 when within budget or failed).
   */
  private async cleanupPass(): Promise<number> {
    const settings = this.getSettings()
    const repository = new GitRepository(this.repoDir())
    const startedAt = Date.now()
    try {
      await repository.ensure(settings.remote, settings.branch)
      const dropped = await repository.truncateHistory(settings.cleanup.keepCommits)
      if (dropped > 0) await repository.pushForce(settings.branch)
      const at = new Date().toISOString()
      this.lastCleanupAt = Date.now()
      this.lastCleanup = { at, dropped }
      this.cleanupError = undefined
      this.cleanupErrorAt = undefined
      if (dropped > 0) this.ctx.logger.info(`session sync: git-space cleanup dropped ${dropped} commit(s)`)
      return dropped
    } catch (error) {
      const at = new Date().toISOString()
      this.cleanupError = messageOf(error)
      this.cleanupErrorAt = at
      this.ctx.logger.warn(`session sync: git-space cleanup failed: ${this.cleanupError}`)
      await this.logEntry({
        time: at,
        kind: 'failure',
        durationMs: Date.now() - startedAt,
        error: `git-space cleanup failed: ${this.cleanupError}`,
      })
      return 0
    }
  }

  /** Marks file under the harness home (same directory as the repo worktree). */
  private switchMarksPath(): string {
    return join(this.home, 'switch-notices.json')
  }

  /** Await the lazily-started marks load (one small file read at boot). */
  private marksReady(): Promise<void> {
    if (this.marksLoaded === undefined) this.marksLoaded = this.loadSwitchMarks()
    return this.marksLoaded
  }

  /** Load persisted switch-notice marks; a missing or broken file leaves the set empty (fail-soft). */
  private async loadSwitchMarks(): Promise<void> {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.switchMarksPath(), 'utf8'))
      const ids = (parsed as { sessionIds?: unknown }).sessionIds
      if (!Array.isArray(ids)) throw new Error('switch-notices file: sessionIds is not an array')
      for (const id of ids) {
        if (typeof id === 'string' && id.length > 0) this.pendingSwitchNotices.add(id)
      }
    } catch (error) {
      /* v8 ignore next 2 -- a missing file is the common healthy case; only real faults warn */
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.ctx.logger.warn(`session sync: failed to load switch notices: ${messageOf(error)}`)
      }
    }
  }

  /** Persist the pending-notice set, serializing concurrent writes (fail-soft). */
  private persistSwitchMarks(): Promise<void> {
    const path = this.switchMarksPath()
    const snapshot = JSON.stringify({ sessionIds: [...this.pendingSwitchNotices].sort() }) + '\n'
    this.marksWrite = this.marksWrite.then(async () => {
      try {
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, snapshot, 'utf8')
      } catch (error) {
        /* v8 ignore next -- real filesystem faults warn and leave the mark in memory only */
        this.ctx.logger.warn(`session sync: failed to persist switch notices: ${messageOf(error)}`)
      }
    })
    return this.marksWrite
  }

  /** Launch a cycle unless one is already in flight (timer, startup, and manual entry share this guard). */
  private launchIfIdle(): void {
    if (this.inflight === undefined) this.startCycle()
  }

  /**
   * Launch a cycle for a user edit (selecting or closing a session). A cycle
   * already running read this machine's selection before the edit landed, so
   * one more pass is requested instead of dropping the edit until the next
   * timer tick.
   */
  private requestCycle(): void {
    if (this.inflight !== undefined) {
      this.relaunchRequested = true
      return
    }
    this.startCycle()
  }

  /** Begin one cycle, tracking its promise and settlement. */
  private startCycle(): void {
    this.cycleStartedAt = new Date().toISOString()
    const promise = this.cycle()
    this.inflight = promise
    void promise.finally(() => {
      /* v8 ignore next -- a new cycle cannot replace an unsettled in-flight promise: launch guards on it */
      if (this.inflight === promise) this.inflight = undefined
      this.cycleStartedAt = undefined
      // A selection edit that arrived mid-cycle needs one more pass to publish.
      if (this.relaunchRequested) {
        this.relaunchRequested = false
        this.launchIfIdle()
      }
    })
  }

  /** One contained cycle: engine over real services, status update, event emission. */
  private async cycle(): Promise<void> {
    const settings = this.getSettings()
    /* v8 ignore next 2 -- every launch path checks the settings first; the guard backs launchIfIdle against misuse */
    if (!hasRemote(settings)) return
    const startedAt = Date.now()
    await this.logEntry({ time: new Date().toISOString(), kind: 'start' })

    const deps = this.engineDeps()
    const repository = new GitRepository(this.repoDir())
    try {
      const result = await runSyncCycle(deps, { attachmentDecisions: this.pendingAttachmentDecisions })
      this.pendingAttachmentDecisions = { version: 1, images: {} }
      const finishedAt = new Date().toISOString()
      this.repoReady = true
      this.lastSyncAt = finishedAt
      this.lastError = undefined
      this.lastErrorAt = undefined
      this.lastRun = {
        imported: result.imported,
        pushed: result.pushed,
        tombstones: result.tombstones,
        localDeleted: result.localDeleted,
        localDeletePending: result.localDeletePending,
        deleted: result.deleted,
        deletedUnselected: result.deletedUnselected,
        adopted: result.adopted.length,
        dropped: result.dropped.length,
        conflicts: result.conflicts,
      }
      this.pendingWorkspaces = result.pending.map(entry => ({ ...entry, sessionIds: [...entry.sessionIds] }))
      // The LAST completed cycle owns the per-session dots.
      for (const [id, outcome] of Object.entries(result.sessionOutcomes)) this.sessionStates.set(id, outcome)
      this.persistSessionStates()
      // The periodic cleanup rides on the successful cycle: the worktree is
      // clean and freshly pushed, so the rewrite starts from the remote state.
      const cleanupDropped = await this.cleanupIfDue(settings)
      await this.logEntry({
        time: finishedAt,
        kind: 'success',
        durationMs: Date.now() - startedAt,
        imported: result.imported,
        pushed: result.pushed,
        tombstones: result.tombstones,
        localDeleted: result.localDeleted,
        localDeletePending: result.localDeletePending,
        deleted: result.deleted,
        deletedUnselected: result.deletedUnselected,
        adopted: result.adopted.length,
        dropped: result.dropped.length,
        pending: result.pending.length,
        conflicts: result.conflicts,
        ...result.errors.length > 0 ? { errors: result.errors } : {},
        ...cleanupDropped > 0 ? { cleanupDropped } : {},
      })
      if (result.importedIds.length > 0) {
        for (const id of result.importedIds) this.pendingSwitchNotices.add(id)
        await this.persistSwitchMarks()
      }
      this.ctx.emit('moss-session-sync/completed', {
        imported: result.imported,
        pushed: result.pushed,
        tombstones: result.tombstones,
        localDeleted: result.localDeleted,
        localDeletePending: result.localDeletePending,
        deleted: result.deleted,
        deletedUnselected: result.deletedUnselected,
        adopted: result.adopted.length,
        dropped: result.dropped.length,
        pending: result.pending.length,
        conflicts: result.conflicts,
        lastSyncAt: this.lastSyncAt,
      })
      if (result.errors.length > 0) {
        this.ctx.logger.warn(`session sync: cycle completed with ${result.errors.length} contained failure(s)`)
      }
    } catch (error) {
      const failedAt = new Date().toISOString()
      this.lastError = messageOf(error)
      this.lastErrorAt = failedAt
      this.repoReady = await repository.exists()
      this.ctx.logger.warn(`session sync: cycle failed: ${this.lastError}`)
      await this.logEntry({ time: failedAt, kind: 'failure', durationMs: Date.now() - startedAt, error: this.lastError })
    }
  }

  /** Append one record to the cycle log (fail-soft: logging never fails a cycle). */
  private async logEntry(entry: SyncLogEntry): Promise<void> {
    try {
      await this.syncLog.append(entry)
    } catch (error) {
      /* v8 ignore next -- real append faults warn and drop the record */
      this.ctx.logger.warn(`session sync: log append failed: ${messageOf(error)}`)
    }
  }

  /** Worktree directory under the harness home. */
  private repoDir(): string {
    return join(this.home, 'repo')
  }

  /**
   * The worktree filesystem port, bound to this service's machine-local
   * selection and anchor stores (which live outside the worktree, so they are
   * never committed).
   */
  private repoFilesystem(): RepoFilesystem {
    return new RepoFilesystem(this.repoDir(), {
      readState: () => this.readState(),
      writeState: state => this.writeState(state),
      readLocalSelection: () => this.readLocalSelection(),
      writeLocalSelection: selection => this.writeLocalSelection(selection),
      readPendingDeletions: () => this.readPendingDeletions(),
      writePendingDeletions: entries => this.writePendingDeletions(entries),
    }, dshHomePath('attachments', 'v1', 'objects'))
  }

  /** Persistence port over `ctx.sessionPersistence`. */
  private persistencePort(): SyncPersistence {
    const persistence = this.ctx.sessionPersistence
    return {
      inspect: async (id) => {
        if (await persistence.stat(id) === undefined) return undefined
        const handle = await persistence.open(id, 'read')
        try {
          const { events } = await handle.read()
          return {
            meta: handle.header,
            inheritedEventCount: handle.inheritedEventCount,
            events: [...events],
          }
        } finally {
          await handle.close()
        }
      },
      create: async (session) => {
        const handle = await persistence.create(session.meta, {
          inheritedEventCount: session.inheritedEventCount,
        })
        try {
          if (session.events.length > 0) await handle.append(session.events)
          await handle.flush()
        } finally {
          await handle.close()
        }
      },
      append: async (id, events) => {
        const handle = await persistence.open(id, 'write')
        try {
          await handle.append(events)
          await handle.flush()
        } finally {
          await handle.close()
        }
      },
      list: async () => (await persistence.list()).map(snapshot => snapshot.header),
      deleteSession: async (id) => {
        // `ctx.get` reads an optional service without requiring it in
        // `static inject`; direct `ctx.sessions` access throws in Cordis.
        const live = this.ctx.get('sessions')?.get(id)
        if (live !== undefined) return 'busy'
        const snapshot = await persistence.stat(id)
        if (snapshot === undefined) return 'absent'
        const location = snapshot.location
        if (location === undefined || location.kind !== 'jsonl') return 'busy'
        const dir = dirname(location.path)
        // Guard the recursive delete: the directory must be this session's
        // own storage directory, never a project/home subtree.
        if (basename(dir) !== String(id)) return 'busy'
        await rm(dir, { recursive: true, force: true })
        return await persistence.stat(id) === undefined ? 'deleted' : 'busy'
      },
      replace: async (session) => {
        const id = session.meta.id
        // `ctx.get` reads an optional service without requiring it in
        // `static inject`; direct `ctx.sessions` access throws in Cordis.
        const live = this.ctx.get('sessions')?.get(id)
        if (live !== undefined) {
          throw new ConflictBlockedError('该会话正在本机打开，请先关闭这个会话页面（无需退出整个应用）后再选择云端版本')
        }
        const snapshot = await persistence.stat(id)
        const location = snapshot?.location
        if (location === undefined || location.kind !== 'jsonl') {
          throw new ConflictBlockedError('当前版本的会话存储不支持原位覆盖，请先关闭会话并更新插件')
        }
        const path = location.path
        const backup = `${path}.sync-replace`
        await rename(path, backup)
        try {
          const handle = await persistence.create(session.meta, {
            inheritedEventCount: session.inheritedEventCount,
          })
          try {
            if (session.events.length > 0) await handle.append(session.events)
            await handle.flush()
          } finally {
            await handle.close()
          }
          await unlink(backup).catch(() => {})
        } catch (error) {
          await unlink(path).catch(() => {})
          await rename(backup, path).catch(() => {})
          throw error
        }
      },
    }
  }

  /** Workspace registry port; `undefined` when the composition mounts none. */
  private workspacePort(): SyncWorkspaceRegistry | undefined {
    const registry = this.ctx.get('workspaceRegistry')
    if (registry === undefined) return undefined
    return {
      // The registry list is the matching table: a repo workspace's manifest
      // name is resolved against these titles, and only a unique title places
      // its sessions.
      list: () => registry.list().map(workspace => ({
        id: String(workspace.id),
        title: workspace.title,
        path: workspace.path,
        attachSession: id => workspace.attachSession(id),
      })),
      resolveByPath: async (path) => {
        const workspace = await registry.resolveByPath(path)
        return workspace === undefined ? undefined : {
          id: String(workspace.id),
          title: workspace.title,
          path: workspace.path,
          attachSession: id => workspace.attachSession(id),
        }
      },
    }
  }

  /** Projection-cache port; `undefined` when the composition mounts none. */
  private projectionCachePort(): SyncProjectionCache | undefined {
    const cache = this.ctx.get('sessionProjectionCache')
    // A 0.2.x-shaped cache exposes `coldSnapshot`; 0.3.0 replaced it with
    // `write` and reads/writes through `sessionData` + `sessions`.
    const legacy = cache as unknown as {
      coldSnapshot?: (header: unknown, inherited: unknown, events: unknown) => void
      write?: unknown
    } | undefined
    if (legacy !== undefined && typeof legacy.write !== 'function' && typeof legacy.coldSnapshot === 'function') {
      const persistence = this.persistencePort()
      return {
        warm: async (id) => {
          const stored = await persistence.inspect(id)
          if (stored !== undefined) legacy.coldSnapshot!(stored.meta, stored.inheritedEventCount, [...stored.events])
        },
      }
    }
    const data = this.ctx.get('sessionData')
    const sessions = this.ctx.get('sessions')
    if (cache === undefined || data === undefined || sessions === undefined) return undefined
    return {
      warm: async (id) => {
        // Live session: its data already owns the log; write from its state.
        const live = sessions.get(id)
        if (live !== undefined) {
          await cache.write(live as never)
          return
        }
        const opened: SessionData = await data.open(id, { mode: 'write' })
        try {
          const session = sessions.prepare(opened, { mode: 'restore' })
          await opened.flush()
          await cache.write(session)
        } finally {
          await opened.close()
        }
      },
    }
  }
}

/** Filesystem port over the repo worktree. */
class RepoFilesystem implements SyncFilesystem {
  readonly hostname: string

  /**
   * @param root - absolute worktree directory.
   * @param local - machine-local stores (outside the worktree, so they are
   * never committed): the selection mirror the engine applies the repo's
   * snapshot to, and the anchor that tells a local edit from a repo-side
   * change.
   */
  constructor(
    private readonly root: string,
    private readonly local: {
      readState(): Promise<SyncState | undefined>
      writeState(state: SyncState): Promise<void>
      readLocalSelection(): Promise<LocalSelection | undefined>
      writeLocalSelection(selection: LocalSelection): Promise<void>
      readPendingDeletions(): Promise<SessionDeletionEntry[]>
      writePendingDeletions(entries: readonly SessionDeletionEntry[]): Promise<void>
    },
    private readonly attachmentRoot: string,
  ) {
    this.hostname = hostname()
  }

  /** Absolute path of a repo-relative path (repo paths use `/`). */
  private abs(rel: string): string {
    return join(this.root, ...rel.split('/'))
  }

  async readRepoFile(rel: string): Promise<string | undefined> {
    try {
      return await readFile(this.abs(rel), 'utf8')
    } catch (error) {
      /* v8 ignore next 2 -- non-ENOENT read failures surface only under real permission/IO faults */
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return undefined
    }
  }

  async writeRepoFile(rel: string, content: string): Promise<void> {
    const abs = this.abs(rel)
    await mkdir(dirname(abs), { recursive: true })
    await writeFile(abs, content, 'utf8')
  }

  async readRepoBytes(rel: string): Promise<Uint8Array | undefined> {
    try {
      return await readFile(this.abs(rel))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return undefined
    }
  }

  async writeRepoBytes(rel: string, content: Uint8Array): Promise<void> {
    const abs = this.abs(rel)
    await mkdir(dirname(abs), { recursive: true })
    await writeFile(abs, content)
  }

  async readLocalAttachment(id: string): Promise<Uint8Array | undefined> {
    const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id
    try {
      return await readFile(join(this.attachmentRoot, sha.slice(0, 2), sha))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return undefined
    }
  }

  async writeLocalAttachment(id: string, content: Uint8Array): Promise<void> {
    await installLocalAttachmentObject(this.attachmentRoot, id, content)
  }

  async deleteLocalAttachment(id: string): Promise<void> {
    const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id
    try {
      await unlink(join(this.attachmentRoot, sha.slice(0, 2), sha))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  async deleteRepoFile(rel: string): Promise<boolean> {
    try {
      await unlink(this.abs(rel))
      return true
    } catch (error) {
      /* v8 ignore next 2 -- non-ENOENT failures surface only under real permission/IO faults */
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return false
    }
  }

  async deleteRepoDir(rel: string): Promise<boolean> {
    try {
      await rmdir(this.abs(rel))
      return true
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      // Gone already, or something landed in it since the sweep listed it:
      // both mean the directory was not removed, which is not a failure.
      if (code === 'ENOENT' || code === 'ENOTEMPTY' || code === 'EEXIST') return false
      throw error
    }
  }

  async listDirs(rel: string): Promise<string[]> {
    return this.listEntries(rel, true)
  }

  async listFiles(rel: string): Promise<string[]> {
    return this.listEntries(rel, false)
  }

  readState(): Promise<SyncState | undefined> {
    return this.local.readState()
  }

  writeState(state: SyncState): Promise<void> {
    return this.local.writeState(state)
  }

  readLocalSelection(): Promise<LocalSelection | undefined> {
    return this.local.readLocalSelection()
  }

  writeLocalSelection(selection: LocalSelection): Promise<void> {
    return this.local.writeLocalSelection(selection)
  }

  readPendingDeletions(): Promise<SessionDeletionEntry[]> {
    return this.local.readPendingDeletions()
  }

  writePendingDeletions(entries: readonly SessionDeletionEntry[]): Promise<void> {
    return this.local.writePendingDeletions(entries)
  }

  /** Directory or file names inside one repo-relative directory. */
  private async listEntries(rel: string, directories: boolean): Promise<string[]> {
    let entries
    try {
      entries = await readdir(this.abs(rel), { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return entries
      .filter(entry => entry.isDirectory() === directories)
      .map(entry => entry.name)
  }
}

export default SessionSyncService
