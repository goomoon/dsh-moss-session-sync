/**
 * Sync engine: the one-cycle orchestration over the persistence and workspace
 * services, the repo filesystem, and git. Every cycle follows the same order —
 * fetch and reset to the remote state, read the repo selection (`sync.json`),
 * mirror it into this machine's own selection, import the selected artifacts
 * for workspaces this machine can match, export this machine's selected
 * sessions, publish the selection, sweep what it retired, then commit and
 * push. Per-session failures are contained and reported; only git failures
 * reject the cycle.
 *
 * Selection policy: **a session synchronizes because the user selected it in
 * the session row's "..." menu.** The selection is the plugin's own state — no
 * harness pin set is read or written — and `sync.json` carries it across
 * machines as a whole snapshot. Both directions run through that one gate: a
 * session the snapshot lists is exported by the machine that holds it and
 * imported by every machine that can place it.
 *
 * Placement policy: **a repo workspace is matched to a local one by name.**
 * Each `workspaces/<key>/manifest.json` records a stable key and the
 * workspace's display name; a machine resolves that name against its own
 * workspace titles and stamps the matched workspace's directory into the
 * imported session header, which is the only way the harness will attach a
 * session to a workspace (it validates the stored header `cwd` against the
 * workspace path, and neither is rewritable afterwards). Exactly one match
 * imports; zero matches (including a rename on either side — renames are not
 * adapted to) and several matches both defer the workspace's sessions to the
 * pending list, where they wait for the user to create a matching local
 * workspace. Nothing is ever imported without a placement.
 *
 * Selection convergence: `sync.json` is a whole-set snapshot because a union
 * could never express closing sync. Two rules make the snapshot convergent
 * without any oscillation:
 *
 * - **A local edit publishes; otherwise this machine adopts.** Each machine
 *   keeps a sync anchor (the selection it actually applied last cycle plus the
 *   ids it owns, under the harness home). When the local selection differs
 *   from that anchor the user edited it here, so this machine publishes its own
 *   set; when the local set still equals the anchor the repo changed
 *   elsewhere, so this machine adopts the repo's set. The publish keeps every
 *   id the repo holds that this machine never tracked — another machine's
 *   selection for a workspace this one does not have must not fall to a local
 *   edit — while the ids it did own and just dropped are exactly what leaves
 *   the repo. The anchor records what was applied and only after the push: a
 *   selection the remote never accepted is not held state, so the next cycle
 *   republishes it instead of reading its absence as a local removal.
 * - **Before its first completed cycle a machine only adopts.** An empty local
 *   selection on a fresh machine is not a deliberate "close everything", so it
 *   publishes nothing and sweeps nothing: the repo's selection stays
 *   authoritative until this machine has actually seen it. A selection such a
 *   machine already holds is the exception — it is a real local edit made
 *   before the plugin ever ran, so it publishes.
 *
 * Conflict policy: session logs are append-only event streams, so two
 * machines that both extended one session can diverge. When one log is a
 * prefix of the other the longer log wins (the append-only contract makes
 * the shared prefix authoritative); a true divergence preserves the remote
 * tail as a conflict copy and continues — no data is silently dropped.
 * A divergent export never overwrites the repo artifact: alternating
 * overwrites would destroy the repo's one stable log each cycle, so the
 * repo keeps the artifact it already holds and the divergent local tail
 * travels only into the conflict copy.
 *
 * Open-turn policy: a log that ends mid-turn (no closing `turn/end`) is
 * either live on its owning machine right now, or crashed and awaiting the
 * harness's interrupted-turn repair the next time it is loaded. Neither is a
 * safe artifact to publish or to consume: an exported mid-turn snapshot is a
 * truncated copy that a remote machine imports, loads, and has the harness
 * REPAIR (synthetic `step/end` + `turn/end {interrupted}` closers) —
 * permanently diverging its local log from the real continuation the owning
 * machine keeps writing. Exports therefore skip mid-turn logs (the closed
 * log ships on a later cycle), and imports skip mid-turn artifacts (they
 * are stale snapshots from an older plugin; the owning machine replaces them
 * with its closed log).
 *
 * Archive policy: harness archiving is a machine-local hide-only operation,
 * exactly like the harness default. The sync engine neither reads nor writes
 * `archived.json`; old archive files in the repo are left untouched and do
 * not affect selection, import, export, or cleanup.
 *
 * Record policy: every real transfer appends one record to the session's
 * `records.json` — which machine, when, which direction, how many events, how
 * it ended — so the dialog the row menu opens can show a per-session history
 * that includes other machines' transfers. Records are merged by
 * `(host, at, direction)` and capped, so re-reading a file never duplicates
 * them and the file stays a convergent CRDT like the archive list.
 *
 * Projection policy: session list rows render projection values (title,
 * subagent grouping, …) from the harness projection cache, which folds only
 * on live events and cold reads — the import path triggers neither. Every
 * import (create and extend) therefore pre-warms the cache for that session.
 * Warm-up is fail-soft: a lost warm-up costs a fallback title, never data.
 * @module dsh-moss-session-sync/engine
 */

import { createHash } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { SessionId, interruptedTurnClosers } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'
import {
  CONFLICTS_DIR, DELETIONS_NAME, MANIFEST_NAME, SYNC_RECORD_LIMIT, WORKSPACES_DIR,
  conflictRepoPath, deletionsRepoPath, manifestRepoPath, mergeDeletions, mergeRecords,
  parseDeletions, parseManifest, parsePortableSession, parseRecords, parseSelection,
  recordsRepoPath, selectionRepoPath, serializeDeletions, serializeManifest,
  serializePortableSession, serializeRecords, serializeSelection, sessionIdFromFilename,
  sessionRepoPath, workspaceRepoDir,
} from './format.ts'
import type {
  LocalSelection, PortableSession, SessionDeletionEntry, SessionSyncRecord, SyncSelectionEntry, SyncState,
} from './format.ts'
import type { SessionSyncSettings } from './settings.ts'
import {
  ATTACHMENTS_DIR, DECISIONS_PATH, PLACEHOLDER_ID, PLACEHOLDER_PNG,
  attachmentRepoPath, collectImageRefs, isPlaceholderRef, parseAttachmentDecisions,
  placeholderRef, repairAttachmentRepoPath, rewriteImageRefs, serializeAttachmentDecisions,
} from './attachments.ts'
import type { AttachmentDecisions, ImageRef } from './attachments.ts'

/** Persistence service surface the engine drives. */
export interface SyncPersistence {
  /** Inspect one complete logical session, or `undefined` when absent. */
  inspect(id: SessionId): Promise<PortableSession | undefined>
  /** Create and durably materialize one complete logical session. */
  create(session: PortableSession): Promise<void>
  /** Durably append one contiguous event batch. */
  append(id: SessionId, events: readonly SessionEvent[]): Promise<void>
  /** List every materialized session header. */
  list(): Promise<SessionHeader[]>
  /** Replace one stored session's whole log (used by conflict resolution). */
  replace?(session: PortableSession): Promise<void>
  /** Delete one stored session when it is safe to do so. */
  deleteSession?(id: SessionId): Promise<'deleted' | 'busy' | 'absent'>
}

/** Workspace entity surface the engine attaches imported sessions to. */
export interface SyncWorkspace {
  /** Stable local workspace id (the key-assignment table's join key). */
  readonly id: string
  /** Display title — the name a repo manifest is matched against. */
  readonly title: string
  /** Canonical directory path (stamped into an imported session's header). */
  readonly path: string
  /** Account one session in this workspace's durable order. */
  attachSession(id: SessionId): Promise<void>
}

/** Workspace registry surface the engine matches repo workspaces against. */
export interface SyncWorkspaceRegistry {
  /** Every locally registered workspace. */
  list(): SyncWorkspace[]
  /** Resolve an existing workspace by canonical path without creating one. */
  resolveByPath(path: string): Promise<SyncWorkspace | undefined>
  /** Legacy archive surface; the sync engine no longer reads or writes it. */
  archivedSessionIds?(): readonly SessionId[]
  /** Legacy archive surface; the sync engine no longer reads or writes it. */
  archiveSession?(id: SessionId): Promise<void>
}

/**
 * Projection-cache surface the engine pre-warms. Session list rows render
 * projection values (title, subagent grouping, …) from the harness
 * projection cache — a cold session's row reads the cache table only, never
 * the log. Imported sessions bypass the live session store, so nothing
 * folds their projections and no cache row exists until the session is
 * opened (cold read) — the list would show the fallback title. Pre-warming
 * after import folds the stored log into the cache so list rows carry the
 * values immediately.
 */
export interface SyncProjectionCache {
  /** Fold one persisted session's projections from its stored log and write the cache back. */
  warm(id: SessionId): Promise<void>
}

/** Repo worktree and machine-local filesystem surface. Repo paths use `/` separators. */
export interface SyncFilesystem {
  /** Hostname of this machine (names conflict copies, records, and publications). */
  hostname: string
  /** Read a repo-relative file's text; `undefined` when absent. */
  readRepoFile(rel: string): Promise<string | undefined>
  /** Write a repo-relative file's text, creating parent directories. */
  writeRepoFile(rel: string, content: string): Promise<void>
  /** Delete a repo-relative file; resolves whether a file was actually removed. */
  deleteRepoFile(rel: string): Promise<boolean>
  /** Delete a repo-relative directory; resolves whether a directory was actually removed. */
  deleteRepoDir(rel: string): Promise<boolean>
  /** List directory names inside a repo-relative directory; empty when absent. */
  listDirs(rel: string): Promise<string[]>
  /** List file names inside a repo-relative directory; empty when absent. */
  listFiles(rel: string): Promise<string[]>
  /** Read a repo-relative binary file; `undefined` when absent. */
  readRepoBytes?(rel: string): Promise<Uint8Array | undefined>
  /** Write a repo-relative binary file, creating parent directories. */
  writeRepoBytes?(rel: string, content: Uint8Array): Promise<void>
  /** Read this machine's stored attachment object; `undefined` when absent. */
  readLocalAttachment?(id: string): Promise<Uint8Array | undefined>
  /** Write this machine's stored attachment object. */
  writeLocalAttachment?(id: string, content: Uint8Array): Promise<void>
  /** Read this machine's sync anchor; `undefined` before its first cycle. */
  readState(): Promise<SyncState | undefined>
  /** Persist this machine's sync anchor (written after a successful push). */
  writeState(state: SyncState): Promise<void>
  /** Read this machine's selection mirror; `undefined` before the plugin ever ran. */
  readLocalSelection(): Promise<LocalSelection | undefined>
  /** Persist this machine's selection mirror (the user's own selection). */
  writeLocalSelection(selection: LocalSelection): Promise<void>
  /** Read this machine's unserialized deletion tombstones. */
  readPendingDeletions?(): Promise<SessionDeletionEntry[]>
  /** Persist this machine's unserialized deletion tombstones. */
  writePendingDeletions?(entries: readonly SessionDeletionEntry[]): Promise<void>
  /** Delete this machine's attachment object; missing objects are a no-op. */
  deleteLocalAttachment?(id: string): Promise<void>
}

/** Git surface of one cycle: ensure → fetch → reset → add → commit → push. */
export interface SyncGit {
  /** Clone or initialize the worktree. */
  ensure(): Promise<void>
  /** Fetch the remote branch (empty remote is a no-op). */
  fetch(): Promise<void>
  /** Reset the worktree to the fetched remote state. */
  resetHard(): Promise<void>
  /** Stage every worktree change. */
  addAll(): Promise<void>
  /** Commit staged changes (nothing staged is a no-op). */
  commit(message: string): Promise<void>
  /** Push the branch, creating it upstream on the first push. */
  push(): Promise<void>
}

/** Everything one cycle needs. */
export interface SyncEngineDeps {
  /** Resolved plugin settings. */
  settings: SessionSyncSettings
  /** Session persistence service. */
  persistence: SyncPersistence
  /** Workspace registry; without it nothing can be placed or exported. */
  workspaces?: SyncWorkspaceRegistry
  /** Projection cache; imports warm it when present (fail-soft either way). */
  projectionCache?: SyncProjectionCache
  /** Repo worktree and machine-local filesystem. */
  fs: SyncFilesystem
  /** Git command surface. */
  git: SyncGit
  /** Warning sink for contained failures. */
  logger: { warn(message: string): void }
  /** Clock, for selection timestamps and records; defaults to the system clock. */
  now?: () => Date
  /** Whether a session currently has a running agent on this machine. */
  isSessionRunning?: (id: SessionId) => boolean
}

/** One repo workspace whose sessions this machine could not place. */
export interface PendingWorkspace {
  /** Stable repo key of the workspace. */
  key: string
  /** Workspace display name no local workspace matched. */
  name: string
  /** Selected session ids waiting under that workspace. */
  sessionIds: string[]
  /** Local workspaces carrying that title; 0 means none, more than 1 is ambiguous. */
  matches: number
}

/** Outcome counters of one completed cycle. */
/** Outcome the export pass reached for one session this cycle. */
export type SyncRunResultState = 'synced' | 'unclosed' | 'error' | 'conflict' | 'awaiting-images'

export interface SyncRunResult {
  /** Sessions imported (created or extended) this cycle. */
  imported: number
  /**
   * Sessions whose log gained foreign events this cycle — the machine-switch
   * boundary. The service arms a one-shot switch notice for each (subagent
   * sessions excluded): the first user chat after this import tells the model
   * that history came from another machine and the local working directory is
   * authoritative.
   */
  importedIds: string[]
  /** Sessions whose repo artifact was updated from local state. */
  pushed: number
  /** Permanent tombstones known after merging the repo and this machine. */
  tombstones: number
  /** Local sessions deleted by this cycle after their tombstones were applied. */
  localDeleted: number
  /** Local sessions whose deletion is still waiting for the session to close. */
  localDeletePending: number
  /** Deleted sessions' repo artifacts removed this cycle. */
  deleted: number
  /** Repo artifacts deleted this cycle because the selection no longer covers them. */
  deletedUnselected: number
  /** Repo workspaces whose selected sessions this machine could not place. */
  pending: PendingWorkspace[]
  /** Repo entries this cycle mirrored into the local selection. */
  adopted: string[]
  /** Local entries this cycle removed from the local selection because the repo dropped them. */
  dropped: string[]
  /** Selection entries this cycle published to the repo (defined only when it published). */
  publishedSelection?: string[]
  /** Repo-relative conflict-copy paths written this cycle. */
  conflicts: string[]
  /** Contained per-session failure messages (never cycle-fatal). */
  errors: string[]
  /** Export outcome of this cycle per session id (absent = not held / not exported). */
  sessionOutcomes: Record<string, SyncRunResultState>
}

/** One cycle's selection decision: what this machine mirrors, publishes, and retires. */
export interface SelectionDecision {
  /** Whether this machine's own selection edits are published this cycle. */
  publish: boolean
  /** Whether this cycle retires artifacts from the repo. */
  canSweep: boolean
  /** The repo's selection (its whole entry list; empty when the repo has none). */
  selectedIds: string[]
  /** Session ids this machine mirrors into its local selection. */
  adoptedIds: string[]
  /** Session ids this machine drops from its local selection. */
  droppedIds: string[]
  /** Session ids the repo's selection holds after this cycle. */
  publishedIds: string[]
  /** Artifact session ids this cycle retires from git. */
  retiredIds: string[]
  /** Session ids this machine owns after this cycle (the next anchor's `ownedIds`). */
  ownedIds: string[]
}

/** What a cycle knows about the selection when it decides. */
export interface SelectionInput {
  /** This machine's current selection. */
  localIds: readonly string[]
  /** The repo's selected session ids, or `undefined` when the worktree carries none yet. */
  repoIds: readonly string[] | undefined
  /** This machine's anchor, or `undefined` before its first cycle. */
  anchor: SyncState | undefined
  /** Permanent deleted-session ids; these override selections and imports. */
  deletedIds?: readonly string[]
}

/** Ids from `ids` that are absent from `known`, in their original order. */
function absentFrom(ids: readonly string[], known: ReadonlySet<string>): string[] {
  return ids.filter(id => !known.has(id))
}

/** Ids from `ids` that this machine's anchor says it may remove. */
function removableOf(ids: readonly string[], owned: ReadonlySet<string>): string[] {
  return ids.filter(id => owned.has(id))
}

/** Compare two id lists as sets. */
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  const unique = new Set(right)
  if (unique.size !== new Set(left).size) return false
  return left.every(id => unique.has(id))
}

/**
 * Decide one cycle's selection work from the repo's snapshot, this machine's
 * selection, and the anchor they last agreed on. Pure and total: the cycle
 * feeds the decision to the mirror write and the repo writes, so the
 * convergence rules stay testable on their own.
 * @param input - the repo's ids, the local set, the anchor, and deletion tombstones.
 * @returns the selection this cycle mirrors, publishes, and retires.
 */
export function decideSelectionSync(input: SelectionInput): SelectionDecision {
  const deleted = new Set((input.deletedIds ?? []).map(String))
  const repoIds = (input.repoIds === undefined ? [] : [...input.repoIds]).filter(id => !deleted.has(String(id)))
  const repoSet = new Set(repoIds)
  const localIds = [...input.localIds].filter(id => !deleted.has(String(id)))
  const localSet = new Set(localIds)
  const anchorIds = (input.anchor?.syncedIds.map(String) ?? []).filter(id => !deleted.has(id))
  const anchorKnown = input.anchor !== undefined
  const owned = new Set((input.anchor?.ownedIds.map(String) ?? []).filter(id => !deleted.has(id)))
  // Selections this machine added here; after the cycle it owns them and may
  // drop them again (that is what makes a later "close sync" a publishable
  // removal).
  const ownedNext = [...new Set([...owned, ...localIds])]

  if (!anchorKnown) {
    // This machine has never completed a cycle, so an empty local selection is
    // not a statement about the repo's selection: it adopts the repo's list
    // and retires nothing. A selection it already holds, though, is a real
    // local edit made before the plugin ran — publishing it selects that
    // session everywhere instead of leaving it out of the selection this very
    // cycle would adopt.
    const unselected = absentFrom(localIds, repoSet)
    const adoptedIds = absentFrom(repoIds, localSet)
    const published = [...repoIds, ...unselected]
    return {
      publish: unselected.length > 0 && !sameIds(published, repoIds),
      canSweep: false,
      selectedIds: repoIds,
      adoptedIds,
      droppedIds: [],
      publishedIds: published,
      retiredIds: [],
      ownedIds: [...new Set([...ownedNext, ...repoIds])],
    }
  }

  const touchedLocally = !sameIds(localIds, anchorIds)
  // Mirroring only ever drops what the repo dropped: an id this machine still
  // selects stays until this machine is the one that drops it (then it
  // publishes instead), and an id it never owned is not its to drop.
  const droppedByRepo = removableOf(absentFrom(anchorIds, repoSet), owned)
  if (!touchedLocally) {
    // The local set still equals the anchor, so whatever moved, moved in the
    // repo: adopt it, and an id this machine cannot mirror stays in the repo's
    // selection for the machine that can.
    return {
      publish: false,
      canSweep: repoIds.length > 0,
      selectedIds: repoIds,
      adoptedIds: absentFrom(repoIds, localSet),
      droppedIds: droppedByRepo.filter(id => localSet.has(id)),
      publishedIds: repoIds,
      retiredIds: [],
      ownedIds: [...new Set([...ownedNext, ...repoIds])],
    }
  }

  // A local edit publishes: this machine's selections, plus the repo entries it
  // never held (another machine's, which a local edit must not remove). The entries it did hold and just dropped are exactly
  // what leaves the repo — recomputing them from the repo would undo the edit.
  const droppedLocally = removableOf(absentFrom(anchorIds, localSet), owned)
  const keptElsewhere = absentFrom(repoIds, new Set(anchorIds))
  const addedLocally = absentFrom(localIds, repoSet)
  const published = [...new Set([...localIds, ...keptElsewhere, ...addedLocally])]
  return {
    publish: true,
    canSweep: true,
    selectedIds: repoIds,
    adoptedIds: absentFrom(repoIds, localSet),
    droppedIds: [],
    publishedIds: published,
    // Retiring is exactly "this machine had it and dropped it": an id that
    // never entered the anchor was never this machine's to retire.
    retiredIds: droppedLocally,
    ownedIds: ownedNext,
  }
}

/** Relation between two candidate logs of one session. */
export type LogRelation = 'equal' | 'local-prefix' | 'remote-prefix' | 'divergent'

/** Canonical event form for content comparison: volatile seeds and placeholder refs are normalized. */
function canonicalEvent(event: SessionEvent): string {
  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(normalize)
    if (typeof value !== 'object' || value === null) return value
    const record = value as Record<string, unknown>
    if (record.type === 'image' && typeof record.attachment === 'object' && record.attachment !== null) {
      const ref = record.attachment as Record<string, unknown>
      if (ref.attachmentId === PLACEHOLDER_ID) {
        return {
          ...record,
          attachment: {
            canonicalId: typeof ref.originalAttachmentId === 'string'
              ? ref.originalAttachmentId
              : `placeholder:${String(ref.name ?? '')}`,
            name: ref.name ?? '',
            width: (ref.originalDimensions as Record<string, unknown> | undefined)?.width ?? ref.width,
            height: (ref.originalDimensions as Record<string, unknown> | undefined)?.height ?? ref.height,
          },
        }
      }
      if (typeof ref.attachmentId === 'string') {
        const originalDimensions = ref.originalDimensions as Record<string, unknown> | undefined
        return {
          ...record,
          attachment: {
            canonicalId: ref.attachmentId,
            name: ref.name ?? '',
            width: originalDimensions?.width ?? ref.width,
            height: originalDimensions?.height ?? ref.height,
          },
        }
      }
    }
    let changed = false
    const next: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(record)) {
      const normalized = normalize(child)
      next[key] = normalized
      if (normalized !== child) changed = true
    }
    return changed ? next : record
  }
  if (event.type === 'session/end-seed') {
    const { time: _time, ...rest } = event as unknown as Record<string, unknown>
    return JSON.stringify(normalize(rest))
  }
  return JSON.stringify(normalize(event))
}

/** Whether two decoded events carry identical sync content at one seq. */
function sameEvent(left: SessionEvent, right: SessionEvent): boolean {
  return canonicalEvent(left) === canonicalEvent(right)
}

/**
 * Compare two candidate logs of one session by the append-only contract.
 * @param local - this machine's decoded log.
 * @param remote - the repo artifact's decoded log.
 * @returns their relation.
 */
export function compareLogs(local: readonly SessionEvent[], remote: readonly SessionEvent[]): LogRelation {
  const shared = Math.min(local.length, remote.length)
  for (let index = 0; index < shared; index++) {
    const left = local[index]
    const right = remote[index]
    /* v8 ignore next -- the loop indexes below both lengths */
    if (left === undefined || right === undefined) break
    if (!sameEvent(left, right)) return 'divergent'
  }
  if (local.length === remote.length) return 'equal'
  return local.length > remote.length ? 'remote-prefix' : 'local-prefix'
}

/** Error message from any thrown value. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Remove every conflict copy of one session after its local and cloud logs
 * are no longer divergent. A copy can otherwise outlive the divergence it
 * recorded — for example after the other machine rewrote its placeholder
 * references — and keep painting a false conflict marker.
 */
async function clearConflictCopies(deps: SyncEngineDeps, key: string, id: SessionId): Promise<void> {
  const probe = conflictRepoPath(key, id, 'host')
  const dir = probe.slice(0, probe.lastIndexOf('/'))
  const prefix = `${String(id)}-`
  for (const filename of await deps.fs.listFiles(dir)) {
    if (filename.startsWith(prefix) && filename.endsWith('.jsonl')) {
      await deps.fs.deleteRepoFile(`${dir}/${filename}`)
    }
  }
}

/** Whether two directory spellings canonicalize to the same directory. */
async function samePath(left: string, right: string): Promise<boolean> {
  try {
    return await realpath(left) === await realpath(right)
  } catch {
    // A path that does not exist on this machine can only match by spelling.
    return left === right
  }
}

/**
 * This machine's most recent session title, folded from its own log. The
 * harness stores titles as `session/title` events rather than header fields,
 * so a selection entry's display title is derived here (structurally, without
 * importing the title package). Subagent sessions and sessions that were never
 * titled simply carry no title.
 * @param events - the session's logical log.
 * @returns the latest title text, or an empty string when the log carries none.
 */
export function foldTitle(events: readonly SessionEvent[]): string {
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index] as { type?: unknown; data?: unknown } | undefined
    if (event === undefined || event.type !== 'session/title') continue
    const data = event.data as { title?: unknown } | undefined
    if (data !== undefined && typeof data.title === 'string') return data.title
  }
  return ''
}

/**
 * Build the stable repo key of one local workspace. The key is minted once and
 * then remembered per workspace id, so renaming a workspace rewrites only its
 * manifest name and never moves its artifacts. A workspace this machine has
 * never exported either reuses the key the repo already publishes under its
 * current name (which is how two machines converge on one directory) or mints
 * a fresh, name-derived key.
 * @param input - local workspace id and title, remembered assignments, repo keys by name, the keys claimed by other workspaces this cycle, and every key the repo already holds.
 * @returns the key to use.
 */
export function assignWorkspaceKey(input: {
  workspaceId: string
  name: string
  remembered: ReadonlyMap<string, string>
  repoKeysByName: ReadonlyMap<string, string>
  claimed: ReadonlySet<string>
  existing: ReadonlySet<string>
}): string {
  const remembered = input.remembered.get(input.workspaceId)
  if (remembered !== undefined) return remembered
  // An existing repo directory carrying this name is the one to converge on —
  // `existing` holds it, so only a key another workspace claimed this cycle
  // disqualifies it.
  const published = input.repoKeysByName.get(input.name)
  if (published !== undefined && !input.claimed.has(published)) return published
  const base = `ws-${createHash('sha1').update(input.name).digest('hex').slice(0, 10)}`
  const free = (candidate: string): boolean => !input.claimed.has(candidate) && !input.existing.has(candidate)
  if (free(base)) return base
  for (let suffix = 2; ; suffix++) {
    const candidate = `${base}-${String(suffix)}`
    if (free(candidate)) return candidate
  }
}

/**
 * Attach one imported session to the workspace its name matched (fail-soft).
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param workspace - the matched local workspace.
 * @param id - the imported session id.
 * @param result - the cycle outcome.
 */
async function attachSession(
  deps: SyncEngineDeps,
  workspace: SyncWorkspace,
  id: SessionId,
  result: SyncRunResult,
): Promise<void> {
  try {
    await workspace.attachSession(id)
  } catch (error) {
    result.errors.push(`attach ${String(id)} to "${workspace.path}" failed: ${messageOf(error)}`)
    deps.logger.warn(`session sync: attach "${id}" failed: ${messageOf(error)}`)
  }
}

/**
 * Pre-warm one session's projection cache from its stored log (fail-soft).
 * The cache row is display data, never part of import correctness: a failed
 * warm-up leaves the list row on its fallback title until the session is
 * opened (the cold read then writes the row back), so the failure is a
 * warning, not a reported error. Called after every actual import — create
 * AND extend — because a cache row that exists from an earlier log tail
 * cannot know about a title event the newly appended tail carries.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param id - the imported session id.
 */
async function warmSession(deps: SyncEngineDeps, id: SessionId): Promise<void> {
  if (deps.projectionCache === undefined) return
  try {
    await deps.projectionCache.warm(id)
  } catch (error) {
    deps.logger.warn(`session sync: projection warm-up for "${id}" failed: ${messageOf(error)}`)
  }
}

/**
 * Append one transfer record to a session's repo-side history (fail-soft).
 * Records are display data for the dialog the row menu opens; a failed write
 * must never fail the transfer it describes.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param key - workspace key owning the session.
 * @param id - the session id.
 * @param record - the transfer to record.
 * @param result - the cycle outcome.
 */
async function recordTransfer(
  deps: SyncEngineDeps,
  key: string,
  id: SessionId,
  record: SessionSyncRecord,
  result: SyncRunResult,
): Promise<void> {
  const path = recordsRepoPath(key, id)
  try {
    let existing: SessionSyncRecord[] = []
    const text = await deps.fs.readRepoFile(path)
    if (text !== undefined) {
      try {
        existing = parseRecords(text).records
      } catch (error) {
        result.errors.push(`${path}: repo records unparsable, replacing (${messageOf(error)})`)
        deps.logger.warn(`session sync: replacing unparsable records ${path}: ${messageOf(error)}`)
      }
    }
    const merged = mergeRecords(existing, [record])
    /* v8 ignore next -- mergeRecords always returns at least the new record */
    if (merged.length === 0) return
    await deps.fs.writeRepoFile(path, serializeRecords({ records: merged }))
  } catch (error) {
    result.errors.push(`${path}: ${messageOf(error)}`)
    deps.logger.warn(`session sync: recording ${record.direction} for ${key}/${String(id)} failed: ${messageOf(error)}`)
  }
}

/**
 * Arm a switch notice for one session this machine just imported. The notice
 * targets the user's own chat, so subagent sessions (whose turns carry no
 * real user message) are skipped.
 * @param result - the cycle outcome collecting imported ids.
 * @param portable - the imported artifact (its header carries the origin).
 * @param id - the imported session's id.
 */
function recordSwitchImport(result: SyncRunResult, portable: PortableSession, id: SessionId): void {
  if (portable.meta.origin === 'subagent') return
  result.importedIds.push(String(id))
}

/**
 * Import one repo artifact into this machine, applying the conflict policy.
 * The artifact's header `cwd` is stamped with the matched local workspace's
 * path, which is what lets the harness attach the session to it.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param key - repo key owning the artifact.
 * @param workspace - the local workspace its manifest name matched.
 * @param id - the artifact's session id.
 * @param result - the cycle outcome.
 * @param recordConflict - conflict-path collector.
 * @returns whether the artifact was actually imported (created or extended).
 */
async function importSession(
  deps: SyncEngineDeps,
  key: string,
  workspace: SyncWorkspace,
  id: SessionId,
  result: SyncRunResult,
  recordConflict: (path: string) => void,
): Promise<boolean> {
  const repoPath = sessionRepoPath(key, id)
  const remoteText = await deps.fs.readRepoFile(repoPath)
  if (remoteText === undefined) return false
  let portable
  try {
    portable = parsePortableSession(remoteText, workspace.path)
  } catch (error) {
    result.errors.push(`${key}/${String(id)}: ${messageOf(error)}`)
    deps.logger.warn(`session sync: skipping unparsable artifact ${key}/${String(id)}: ${messageOf(error)}`)
    return false
  }
  // Open-turn guard: an artifact ending mid-turn is a stale snapshot an older
  // plugin exported from a live session. Importing it would leave this
  // machine with a log the harness repairs on load (synthetic interrupted
  // closers), diverging it from the real continuation — the exact corruption
  // this policy prevents. Skip until the owning machine publishes its closed
  // log; meanwhile this machine's own closed log, when longer, still heals
  // the artifact on export.
  if (interruptedTurnClosers(portable.events).length > 0) {
    result.errors.push(`${key}/${String(id)}: artifact ends mid-turn; skipping until the owning machine publishes a closed log`)
    deps.logger.warn(`session sync: skipping mid-turn artifact ${key}/${String(id)}`)
    return false
  }
  const now = (deps.now?.() ?? new Date()).toISOString()
  const host = deps.fs.hostname
  const local = await deps.persistence.inspect(id)
  if (local === undefined) {
    await ensureLocalAttachments(deps, portable.events)
    await deps.persistence.create(portable)
    await attachSession(deps, workspace, id, result)
    await warmSession(deps, id)
    result.imported += 1
    recordSwitchImport(result, portable, id)
    await recordTransfer(deps, key, id, {
      host, at: now, direction: 'pull', events: portable.events.length, result: 'ok',
    }, result)
    return true
  }
  const localEvents = local.events
  const relation = compareLogs(localEvents, portable.events)
  if (relation === 'divergent') {
    const conflictPath = conflictRepoPath(key, id, deps.fs.hostname)
    await deps.fs.writeRepoFile(conflictPath, remoteText)
    recordConflict(conflictPath)
    result.sessionOutcomes[String(id)] = 'conflict'
    deps.logger.warn(`session sync: divergent logs for ${key}/${String(id)} preserved at ${conflictPath}`)
    await recordTransfer(deps, key, id, {
      host, at: now, direction: 'pull', events: 0, result: 'conflict',
    }, result)
    return false
  }
  if (relation === 'local-prefix') {
    const appended = portable.events.slice(localEvents.length)
    await ensureLocalAttachments(deps, portable.events)
    await deps.persistence.append(id, appended)
    await clearConflictCopies(deps, key, id)
    await attachSession(deps, workspace, id, result)
    await warmSession(deps, id)
    result.imported += 1
    recordSwitchImport(result, portable, id)
    await recordTransfer(deps, key, id, {
      host, at: now, direction: 'pull', events: appended.length, result: 'ok',
    }, result)
    return true
  }
  // equal or remote-prefix: local state already carries everything the repo has.
  await clearConflictCopies(deps, key, id)
  return false
}

/**
 * Delete one session's repo files: its artifact and its record history.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param key - repo workspace key.
 * @param id - the session id.
 * @param result - the cycle outcome.
 * @param counter - which counter a successful artifact delete increments.
 */
async function removeArtifact(
  deps: SyncEngineDeps,
  key: string,
  id: SessionId,
  result: SyncRunResult,
  counter: 'deleted' | 'deletedUnselected',
): Promise<void> {
  try {
    if (await deps.fs.deleteRepoFile(sessionRepoPath(key, id))) result[counter] += 1
    await deps.fs.deleteRepoFile(recordsRepoPath(key, id))
  } catch (error) {
    result.errors.push(`${key}/${String(id)}: ${messageOf(error)}`)
    deps.logger.warn(`session sync: delete ${key}/${String(id)} failed: ${messageOf(error)}`)
  }
}

/** Attachment ids (including placeholder originals) referenced by a log. */
function attachmentKeysOf(events: readonly SessionEvent[]): Set<string> {
  const keys = new Set<string>()
  for (const ref of collectImageRefs(events)) {
    keys.add(ref.attachmentId)
    if (ref.originalAttachmentId !== undefined) keys.add(ref.originalAttachmentId)
  }
  return keys
}

/** Remove every conflict copy of one session across all workspace directories. */
async function clearAllConflictCopies(deps: SyncEngineDeps, id: SessionId): Promise<void> {
  const prefix = `${String(id)}-`
  for (const key of await deps.fs.listDirs(CONFLICTS_DIR)) {
    const dir = `${CONFLICTS_DIR}/${key}`
    for (const filename of await deps.fs.listFiles(dir)) {
      if (filename.startsWith(prefix) && filename.endsWith('.jsonl')) {
        await deps.fs.deleteRepoFile(`${dir}/${filename}`)
      }
    }
  }
}

/**
 * Delete local sessions whose tombstones are known and still stored here.
 * A session another user has open is left for a later cycle. Attachments are
 * removed only when every remaining local session was readable and none of
 * them references the object.
 */
async function deleteTombstonedLocalSessions(
  deps: SyncEngineDeps,
  entries: readonly SessionDeletionEntry[],
  result: SyncRunResult,
): Promise<void> {
  if (entries.length === 0) return
  const headers = await deps.persistence.list()
  const held = new Set(headers.map(header => String(header.id)))
  const targets = entries.filter(entry => held.has(String(entry.id)))
  if (targets.length === 0) return
  if (deps.persistence.deleteSession === undefined) {
    result.localDeletePending += targets.length
    return
  }
  const refsBySession = new Map<string, Set<string>>()
  let refsComplete = deps.fs.deleteLocalAttachment !== undefined
  if (refsComplete) {
    for (const header of headers) {
      try {
        const portable = await deps.persistence.inspect(header.id)
        if (portable === undefined) continue
        refsBySession.set(String(header.id), attachmentKeysOf(portable.events))
      } catch (error) {
        if (!targets.some(entry => String(entry.id) === String(header.id))) {
          refsComplete = false
          result.errors.push(`delete ${String(header.id)}: cannot verify local attachment references (${messageOf(error)})`)
          break
        }
      }
    }
  }
  const actuallyDeleted = new Set<string>()
  for (const entry of targets) {
    const raw = String(entry.id)
    try {
      const outcome = await deps.persistence.deleteSession(SessionId(raw))
      if (outcome === 'deleted') {
        result.localDeleted += 1
        actuallyDeleted.add(raw)
      } else if (outcome === 'busy') {
        result.localDeletePending += 1
      }
    } catch (error) {
      result.localDeletePending += 1
      result.errors.push(`delete local session ${raw} failed: ${messageOf(error)}`)
      deps.logger.warn(`session sync: delete local session ${raw} failed: ${messageOf(error)}`)
    }
  }
  if (!refsComplete || actuallyDeleted.size === 0 || deps.fs.deleteLocalAttachment === undefined) return
  const removed = new Set<string>()
  for (const id of actuallyDeleted) {
    for (const key of refsBySession.get(id) ?? []) removed.add(key)
  }
  const kept = new Set<string>()
  for (const header of headers) {
    if (actuallyDeleted.has(String(header.id))) continue
    for (const key of refsBySession.get(String(header.id)) ?? []) kept.add(key)
  }
  for (const key of removed) {
    if (kept.has(key) || key === PLACEHOLDER_ID) continue
    try {
      await deps.fs.deleteLocalAttachment(key)
    } catch (error) {
      result.errors.push(`delete local attachment ${key} failed: ${messageOf(error)}`)
    }
  }
}

/** Whether a conflict-copy filename belongs to one of the deleted session ids. */
function conflictCopyBelongsToDead(filename: string, dead: ReadonlySet<string>): boolean {
  if (!filename.endsWith('.jsonl')) return false
  for (const id of dead) {
    if (filename.startsWith(`${id}-`)) return true
  }
  return false
}

/**
 * Remove repo artifacts, records, conflict copies, and exclusively-referenced
 * attachments for selected-away sessions and permanent tombstones.
 */
async function sweepRemovedResources(
  deps: SyncEngineDeps,
  decision: SelectionDecision,
  tombstones: ReadonlySet<string>,
  result: SyncRunResult,
  decisions: AttachmentDecisions,
): Promise<void> {
  const retired = new Set(decision.canSweep ? decision.retiredIds : [])
  const dead = new Set([...retired, ...tombstones])
  if (dead.size === 0) return

  const removedRefs = new Set<string>()
  for (const key of await deps.fs.listDirs(WORKSPACES_DIR)) {
    const files = await deps.fs.listFiles(workspaceRepoDir(key))
    for (const filename of files) {
      const id = sessionIdFromFilename(filename)
      if (id === undefined || !dead.has(String(id))) continue
      if (filename.endsWith('.jsonl')) {
        const text = await deps.fs.readRepoFile(sessionRepoPath(key, id))
        if (text !== undefined) {
          try {
            const refs = attachmentKeysOf(parsePortableSession(text, key).events)
            for (const ref of refs) removedRefs.add(ref)
          } catch {
            // An unreadable artifact can still have its file removed safely.
          }
        }
      }
    }
  }
  // Conflict copies are kept out of the workspace listing. A dead session's
  // copies also carry image references that must be considered before the
  // copies are cleared, or an attachment referenced only there would leak.
  for (const key of await deps.fs.listDirs(CONFLICTS_DIR)) {
    for (const filename of await deps.fs.listFiles(`${CONFLICTS_DIR}/${key}`)) {
      if (!conflictCopyBelongsToDead(filename, dead)) continue
      const text = await deps.fs.readRepoFile(`${CONFLICTS_DIR}/${key}/${filename}`)
      if (text === undefined) continue
      try {
        for (const ref of attachmentKeysOf(parsePortableSession(text, key).events)) removedRefs.add(ref)
      } catch {
        // An unreadable dead conflict copy can still be removed; its
        // unreferenced attachments are handled by the normal cleanup.
      }
    }
  }
  // Collect kept references from every artifact and non-dead conflict copy.
  const keptRefs = new Set<string>()
  let refsComplete = true
  for (const key of await deps.fs.listDirs(WORKSPACES_DIR)) {
    for (const filename of await deps.fs.listFiles(workspaceRepoDir(key))) {
      const id = sessionIdFromFilename(filename)
      if (id === undefined || filename === MANIFEST_NAME || dead.has(String(id))) continue
      if (!filename.endsWith('.jsonl')) continue
      const text = await deps.fs.readRepoFile(sessionRepoPath(key, id))
      if (text === undefined) continue
      try {
        for (const ref of attachmentKeysOf(parsePortableSession(text, key).events)) keptRefs.add(ref)
      } catch {
        // An unreadable remaining session could reference any attachment.
        refsComplete = false
      }
    }
    for (const filename of await deps.fs.listFiles(`${CONFLICTS_DIR}/${key}`)) {
      if (!filename.endsWith('.jsonl') || conflictCopyBelongsToDead(filename, dead)) continue
      const text = await deps.fs.readRepoFile(`${CONFLICTS_DIR}/${key}/${filename}`)
      if (text === undefined) continue
      try {
        for (const ref of attachmentKeysOf(parsePortableSession(text, key).events)) keptRefs.add(ref)
      } catch {
        // A kept conflict copy that cannot be read may reference any attachment.
        refsComplete = false
      }
    }
  }
  for (const id of dead) {
    await clearAllConflictCopies(deps, SessionId(id))
  }
  for (const key of await deps.fs.listDirs(WORKSPACES_DIR)) {
    const files = await deps.fs.listFiles(workspaceRepoDir(key))
    const ids = new Set<string>()
    for (const filename of files) {
      const id = sessionIdFromFilename(filename)
      if (id !== undefined && dead.has(String(id))) ids.add(String(id))
    }
    for (const id of ids) {
      await removeArtifact(deps, key, SessionId(id), result, tombstones.has(id) ? 'deleted' : 'deletedUnselected')
    }
    const remaining = await deps.fs.listFiles(workspaceRepoDir(key))
    if (!remaining.every(name => name === MANIFEST_NAME)) continue
    try {
      await deps.fs.deleteRepoFile(manifestRepoPath(key))
      await deps.fs.deleteRepoDir(workspaceRepoDir(key))
    } catch (error) {
      result.errors.push(`${workspaceRepoDir(key)}: ${messageOf(error)}`)
    }
  }
  if (!refsComplete) return
  let decisionsChanged = false
  for (const id of removedRefs) {
    if (keptRefs.has(id) || id === PLACEHOLDER_ID) continue
    try {
      await deps.fs.deleteRepoFile(attachmentRepoPath(id))
      await deps.fs.deleteRepoFile(repairAttachmentRepoPath(id))
      if (decisions.images[id] !== undefined) {
        delete decisions.images[id]
        decisionsChanged = true
      }
    } catch (error) {
      result.errors.push(`delete repo attachment ${id} failed: ${messageOf(error)}`)
    }
  }
  if (decisionsChanged) {
    await deps.fs.writeRepoFile(DECISIONS_PATH, serializeAttachmentDecisions(decisions))
  }
}

/**
 * Export one local session into the repo under its workspace key. Only called
 * for sessions the selection covers and this machine holds: an unselected
 * session never publishes, which is what keeps it out of git.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param key - repo workspace key.
 * @param header - the local session header.
 * @param local - the local session's decoded log.
 * @param result - the cycle outcome.
 * @param recordConflict - conflict-path collector.
 * @returns whether the repo artifact was written this cycle.
 */
async function exportSession(
  deps: SyncEngineDeps,
  key: string,
  header: SessionHeader,
  local: PortableSession,
  result: SyncRunResult,
  recordConflict: (path: string) => void,
  decisions: AttachmentDecisions,
): Promise<boolean> {
  const localEvents = local.events
  const repoPath = sessionRepoPath(key, header.id)
  const remoteText = await deps.fs.readRepoFile(repoPath)
  const writeLocal = async (): Promise<boolean> => {
    let syncLocal: PortableSession
    try {
      syncLocal = await prepareExportSession(deps, local, decisions, result.errors)
    } catch (error) {
      if (error instanceof AttachmentConfirmationRequiredError) {
        result.sessionOutcomes[String(header.id)] = 'awaiting-images'
        return false
      }
      throw error
    }
    await deps.fs.writeRepoFile(repoPath, serializePortableSession(syncLocal, key))
    result.pushed += 1
    return true
  }
  if (remoteText === undefined) return writeLocal()
  let remoteEvents: SessionEvent[] | undefined
  try {
    remoteEvents = parsePortableSession(remoteText, key).events
  } catch (error) {
    result.errors.push(`${key}/${String(header.id)}: repo artifact unparsable, overwriting (${messageOf(error)})`)
    remoteEvents = undefined
  }
  if (remoteEvents === undefined) return writeLocal()
  const relation = compareLogs(localEvents, remoteEvents)
  switch (relation) {
    case 'equal':
    case 'local-prefix':
      // The repo already equals or extends local state; nothing to write.
      await clearConflictCopies(deps, key, header.id)
      return false
    case 'remote-prefix':
      await clearConflictCopies(deps, key, header.id)
      return writeLocal()
    case 'divergent': {
      // Never overwrite the repo artifact on divergence: alternating
      // overwrites would destroy the repo's one stable log every cycle, and
      // a divergent local that merely carries the harness's interrupted-turn
      // repair tail would keep replacing the real continuation. Preserve the
      // remote tail as this machine's conflict copy and leave the repo file
      // as it is; the local tail stays on this machine.
      const conflictPath = conflictRepoPath(key, header.id, deps.fs.hostname)
      await deps.fs.writeRepoFile(conflictPath, remoteText)
      recordConflict(conflictPath)
      result.sessionOutcomes[String(header.id)] = 'conflict'
      return false
    }
  }
}

/**
 * Record this machine's selection edit in the repo. The decision is reported
 * whenever this machine published (that is the user-visible outcome), while
 * the file itself is written only when it would actually differ — a selection
 * that already matches, including an empty one, needs no commit.
 *
 * Entries this machine already saw keep their original key, workspace name,
 * title, and `addedAt`/`addedBy`: republishing must not restamp another
 * machine's addition. Entries this machine added take the metadata the export
 * pass resolved; an id that could not be described is dropped from the
 * publication with an error rather than published unplaceable.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @param decision - this cycle's selection decision.
 * @param repoEntries - the repo's entries as read, when it had a selection.
 * @param described - workspace placement resolved per exported session.
 * @param result - the cycle outcome.
 * @param nowIso - this cycle's timestamp.
 */
async function publishSelection(
  deps: SyncEngineDeps,
  decision: SelectionDecision,
  repoEntries: readonly SyncSelectionEntry[] | undefined,
  described: ReadonlyMap<string, DescribedSession>,
  result: SyncRunResult,
  nowIso: string,
): Promise<void> {
  if (!decision.publish) return
  const known = new Map((repoEntries ?? []).map(entry => [String(entry.id), entry]))
  const entries: SyncSelectionEntry[] = []
  for (const raw of decision.publishedIds) {
    const existing = known.get(raw)
    if (existing !== undefined) {
      // Republishing another machine's entry must not restamp its provenance.
      entries.push(existing)
      continue
    }
    const placement = described.get(raw)
    if (placement === undefined) {
      result.errors.push(`selection: cannot publish ${raw} — this machine cannot describe its workspace`)
      continue
    }
    entries.push({
      id: SessionId(raw),
      key: placement.key,
      workspaceName: placement.name,
      title: placement.title,
      addedAt: nowIso,
      addedBy: deps.fs.hostname,
    })
  }
  result.publishedSelection = entries.map(entry => String(entry.id))
  const repoIds = repoEntries?.map(entry => String(entry.id))
  if (repoIds !== undefined && sameIds(result.publishedSelection, repoIds)) return
  await deps.fs.writeRepoFile(selectionRepoPath(), serializeSelection({
    host: deps.fs.hostname,
    updatedAt: nowIso,
    entries,
  }))
}

async function writeDecisions(
  deps: SyncEngineDeps,
  decisions: AttachmentDecisions,
  repoDecisions: AttachmentDecisions,
): Promise<void> {
  if (serializeAttachmentDecisions(decisions) === serializeAttachmentDecisions(repoDecisions)) return
  await deps.fs.writeRepoFile(DECISIONS_PATH, serializeAttachmentDecisions(decisions))
}

/** Raised when an export needs the user to choose how images are transferred. */
export class AttachmentConfirmationRequiredError extends Error {
  /** The image references that still need an explicit choice. */
  readonly refs: ImageRef[]

  /** @param refs - image refs that have neither a recorded choice nor a repo copy. */
  constructor(refs: ImageRef[]) {
    super('image transfer confirmation is required')
    this.name = 'AttachmentConfirmationRequiredError'
    this.refs = refs
  }
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false
  }
  return true
}

/** Whether an image object already exists in the cloud repo as an original upload. */
async function repoHasOriginal(deps: SyncEngineDeps, ref: ImageRef): Promise<boolean> {
  if (deps.fs.readRepoBytes === undefined) return false
  const bytes = await deps.fs.readRepoBytes(attachmentRepoPath(ref.attachmentId))
  if (bytes === undefined) return false
  // A placeholder mistakenly stored under the original id is not an original upload.
  return !sameBytes(bytes, PLACEHOLDER_PNG)
}

/** Whether either this machine or the cloud repo holds the original bytes. */
export async function attachmentOriginalAvailable(deps: SyncEngineDeps, ref: ImageRef): Promise<boolean> {
  if (deps.fs.readLocalAttachment !== undefined) {
    try {
      if (await deps.fs.readLocalAttachment(ref.attachmentId) !== undefined) return true
    } catch { /* fall through to the repo copy */ }
  }
  return repoHasOriginal(deps, ref)
}

/**
 * Image references that must be explicitly confirmed before a session can be
 * exported. A recorded placeholder choice, a recorded original choice whose
 * bytes are available, and an original already present in the repo all count
 * as confirmed. Everything else (including a missing local original, which
 * must still be explicitly turned into a placeholder) needs a user choice.
 * @param deps - sync engine surfaces.
 * @param events - the local session's events.
 * @param decisions - decisions already recorded in the repo.
 */
export async function pendingAttachmentConfirmation(
  deps: SyncEngineDeps,
  events: readonly SessionEvent[],
  decisions: AttachmentDecisions,
): Promise<ImageRef[]> {
  if (deps.fs.writeRepoBytes === undefined) return []
  const pending: ImageRef[] = []
  for (const ref of collectImageRefs(events)) {
    if (isPlaceholderRef(ref)) continue
    const decided = decisions.images[ref.attachmentId]?.mode
    if (decided === 'placeholder') continue
    if (await repoHasOriginal(deps, ref)) continue
    if (decided === 'original') {
      if (deps.fs.readLocalAttachment !== undefined
        && await deps.fs.readLocalAttachment(ref.attachmentId) !== undefined) continue
    }
    pending.push(ref)
  }
  return pending
}

export async function prepareExportSession(
  deps: SyncEngineDeps,
  local: PortableSession,
  decisions: AttachmentDecisions,
  errors: string[],
): Promise<PortableSession> {
  const refs = collectImageRefs(local.events)
  if (refs.length === 0) return local
  if (deps.fs.writeRepoBytes === undefined) return local
  const pending = await pendingAttachmentConfirmation(deps, local.events, decisions)
  if (pending.length > 0) throw new AttachmentConfirmationRequiredError(pending)
  const replacements = new Map<string, ImageRef>()
  for (const ref of refs) {
    if (isPlaceholderRef(ref)) {
      await deps.fs.writeRepoBytes(attachmentRepoPath(PLACEHOLDER_ID), PLACEHOLDER_PNG)
      continue
    }
    const decided = decisions.images[ref.attachmentId]?.mode
    if (decided === 'placeholder') {
      await deps.fs.writeRepoBytes(attachmentRepoPath(PLACEHOLDER_ID), PLACEHOLDER_PNG)
      replacements.set(ref.attachmentId, placeholderRef(ref))
      continue
    }
    // Everything else was either explicitly kept as original or already has
    // an original in the repo (checked by pendingAttachmentConfirmation).
    const keepOriginal = true
    if (keepOriginal) {
      if (deps.fs.readLocalAttachment === undefined) {
        errors.push(`attachment ${ref.attachmentId}: local image reader is unavailable; keeping the existing reference`)
        continue
      }
      const bytes = await deps.fs.readLocalAttachment(ref.attachmentId)
      if (bytes !== undefined) {
        await deps.fs.writeRepoBytes(attachmentRepoPath(ref.attachmentId), bytes)
        continue
      }
      if (await repoHasOriginal(deps, ref)) continue
      // pendingAttachmentConfirmation guarantees this is unreachable; keep the
      // guard so a changing filesystem can never silently produce a placeholder.
      throw new AttachmentConfirmationRequiredError([ref])
    }
  }
  if (replacements.size === 0) return local
  return { ...local, events: rewriteImageRefs(local.events, replacements) }
}

export async function ensureLocalAttachments(deps: SyncEngineDeps, events: readonly SessionEvent[]): Promise<void> {
  for (const ref of collectImageRefs(events)) {
    if (deps.fs.writeLocalAttachment === undefined) return
    if (isPlaceholderRef(ref)) {
      await deps.fs.writeLocalAttachment(ref.attachmentId, PLACEHOLDER_PNG)
      continue
    }
    const bytes = await deps.fs.readRepoBytes?.(attachmentRepoPath(ref.attachmentId))
      ?? await deps.fs.readRepoBytes?.(repairAttachmentRepoPath(ref.attachmentId))
    if (bytes !== undefined) await deps.fs.writeLocalAttachment(ref.attachmentId, bytes)
    else deps.logger.warn(`session sync: attachment ${ref.attachmentId} is missing from the repo; the image will be unavailable locally`)
  }
}

/** One exported session's resolved placement, used to publish its entry. */
interface DescribedSession {
  /** Repo workspace key holding its artifact. */
  key: string
  /** Local workspace title, matched by name on other machines. */
  name: string
  /** Latest local title, for rendering the selection tree without a local read. */
  title: string
  /** The local workspace the session was placed in this cycle. */
  workspace: SyncWorkspace
}

/**
 * Run one complete sync cycle and report what it changed. Git failures
 * reject the cycle (the caller records them on the status view); per-session
 * failures land in {@link SyncRunResult.errors} and never stop the rest.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @returns the cycle's outcome counters.
 */
/** Optional input supplied by a manual sync confirmation. */
export interface SyncCycleInput {
  /** Image choices collected before the cycle; merged into the repo registry. */
  attachmentDecisions?: AttachmentDecisions
}

export async function runSyncCycle(deps: SyncEngineDeps, input?: SyncCycleInput): Promise<SyncRunResult> {
  const result: SyncRunResult = {
    imported: 0, importedIds: [], pushed: 0, tombstones: 0, localDeleted: 0, localDeletePending: 0,
    deleted: 0, deletedUnselected: 0,
    pending: [], adopted: [], dropped: [], conflicts: [], errors: [], sessionOutcomes: {},
  }
  const conflictPaths = new Set<string>()
  const recordConflict = (path: string): void => { conflictPaths.add(path) }
  const nowIso = (deps.now?.() ?? new Date()).toISOString()
  const host = deps.fs.hostname
  await deps.git.ensure()
  await deps.git.fetch()
  await deps.git.resetHard()

  const repoDecisions = parseAttachmentDecisions(await deps.fs.readRepoFile(DECISIONS_PATH))
  const decisions: AttachmentDecisions = { version: 1, images: { ...repoDecisions.images, ...input?.attachmentDecisions?.images } }
  await writeDecisions(deps, decisions, repoDecisions)

  // Permanent deletion tombstones are merged before the selection is read:
  // a tombstone outranks every selection, import, or export decision.
  const deletionsText = await deps.fs.readRepoFile(deletionsRepoPath())
  let repoDeletions: SessionDeletionEntry[] = []
  let deletionsReadable = deletionsText === undefined
  if (deletionsText !== undefined) {
    try {
      repoDeletions = parseDeletions(deletionsText)
      deletionsReadable = true
    } catch (error) {
      result.errors.push(`${DELETIONS_NAME}: ${messageOf(error)}`)
      deps.logger.warn(`session sync: unparsable deletion tombstones: ${messageOf(error)}`)
    }
  }
  let localPendingDeletions: SessionDeletionEntry[] = []
  try {
    localPendingDeletions = await deps.fs.readPendingDeletions?.() ?? []
  } catch (error) {
    result.errors.push(`pending deletions: ${messageOf(error)}`)
  }
  const deletions = mergeDeletions(repoDeletions, localPendingDeletions)
  const deletedIds = new Set(deletions.map(entry => String(entry.id)))
  result.tombstones = deletions.length
  if (deletionsReadable && deletions.length > 0) {
    const serialized = serializeDeletions(deletions)
    if (deletionsText === undefined || serialized !== deletionsText) {
      await deps.fs.writeRepoFile(deletionsRepoPath(), serialized)
    }
  }

  // The repo selection is read before anything else, so this cycle's imports
  // and exports both gate on the same set. An unparsable snapshot is treated
  // as absent for gating but kept out of the publish decision — a machine that
  // cannot read the selection must not overwrite it.
  const selectionText = await deps.fs.readRepoFile(selectionRepoPath())
  let repoEntries: SyncSelectionEntry[] | undefined
  // An absent file and an unreadable one are NOT the same thing: absence is a
  // repository that has no selection yet (publishing one is how the first
  // machine creates it), while an unreadable file is a selection this machine
  // must neither converge on nor overwrite.
  let selectionReadable = selectionText === undefined
  if (selectionText !== undefined) {
    try {
      repoEntries = parseSelection(selectionText).entries
      selectionReadable = true
    } catch (error) {
      result.errors.push(`${selectionRepoPath()}: ${messageOf(error)}`)
      deps.logger.warn(`session sync: skipping unparsable selection: ${messageOf(error)}`)
    }
  }
  const repoIds = repoEntries === undefined ? undefined : repoEntries.map(entry => String(entry.id))
  // A v1 repository carries `pinned.json` and `projects/` instead of `sync.json`
  // and `workspaces/`. Say so once instead of silently syncing nothing: the
  // formats are deliberately not compatible.
  if (repoEntries === undefined && await deps.fs.readRepoFile('pinned.json') !== undefined) {
    result.errors.push('this repository holds a v1 layout (pinned.json/projects/) — v0.5 requires a new repository and does not migrate')
    deps.logger.warn('session sync: v1 repository layout detected; refusing to guess')
  }

  // Repo workspaces: every directory carrying a manifest, with the name that
  // decides where its sessions land on this machine.
  const repoWorkspaces: { key: string; name: string }[] = []
  const repoKeysByName = new Map<string, string>()
  for (const key of await deps.fs.listDirs(WORKSPACES_DIR)) {
    const text = await deps.fs.readRepoFile(manifestRepoPath(key))
    if (text === undefined) {
      // Every workspace directory this plugin writes carries a manifest; one
      // without it is foreign or truncated, and guessing a name would place its
      // sessions in an arbitrary local workspace.
      result.errors.push(`${workspaceRepoDir(key)}: no ${MANIFEST_NAME}; skipping this workspace`)
      deps.logger.warn(`session sync: workspace ${key} has no manifest; skipping`)
      continue
    }
    try {
      const manifest = parseManifest(text, key)
      repoWorkspaces.push({ key, name: manifest.name })
      if (!repoKeysByName.has(manifest.name)) repoKeysByName.set(manifest.name, key)
    } catch (error) {
      result.errors.push(`${manifestRepoPath(key)}: ${messageOf(error)}`)
      deps.logger.warn(`session sync: skipping unparsable manifest ${key}: ${messageOf(error)}`)
    }
  }

  // Local workspaces grouped by title: the matching table.
  const byName = new Map<string, SyncWorkspace[]>()
  for (const workspace of deps.workspaces?.list() ?? []) {
    const bucket = byName.get(workspace.title)
    if (bucket === undefined) byName.set(workspace.title, [workspace])
    else bucket.push(workspace)
  }

  const state = await deps.fs.readState()
  const localSelection = await deps.fs.readLocalSelection()
  const localIds = (localSelection?.sessionIds ?? []).map(String)
  const decision = decideSelectionSync({
    localIds,
    repoIds,
    anchor: state,
    deletedIds: [...deletedIds],
  })
  await deleteTombstonedLocalSessions(deps, deletions, result)

  const selected = new Set((repoIds ?? []).filter(id => !deletedIds.has(String(id))))
  /** Sessions this cycle actually imported; they are never re-exported. */
  const importedIds = new Set<string>()
  // Import: a selected artifact is admitted only through a workspace this
  // machine can place by name. A workspace with no match (or an ambiguous one)
  // contributes its waiting ids to the pending list instead — nothing is
  // imported into a guessed location, because the header cwd is not rewritable
  // after creation.
  for (const { key, name } of repoWorkspaces) {
    const candidates = byName.get(name) ?? []
    const workspace = candidates.length === 1 ? candidates[0] : undefined
    if (workspace === undefined) {
      const waiting: string[] = []
      for (const filename of await deps.fs.listFiles(workspaceRepoDir(key))) {
        const id = sessionIdFromFilename(filename)
        if (id === undefined) continue
        const raw = String(id)
        if (!selected.has(raw)) continue
        waiting.push(raw)
      }
      if (waiting.length > 0) {
        result.pending.push({ key, name, sessionIds: waiting.sort(), matches: candidates.length })
      }
      continue
    }
    for (const filename of await deps.fs.listFiles(workspaceRepoDir(key))) {
      if (filename === MANIFEST_NAME) continue
      const id = sessionIdFromFilename(filename)
      if (id === undefined) continue
      const raw = String(id)
      if (!selected.has(raw)) continue // not selected anywhere: stays out of this machine
      try {
        if (await importSession(deps, key, workspace, id, result, recordConflict)) importedIds.add(raw)
      } catch (error) {
        result.errors.push(`${key}/${raw}: ${messageOf(error)}`)
        deps.logger.warn(`session sync: import ${key}/${raw} failed: ${messageOf(error)}`)
      }
    }
  }

  // Mirror the selection into this machine's own selection before exporting:
  // an id the repo adopted is this machine's to keep and to close later. The
  // deltas are applied to the mirror as it stands NOW, not to the snapshot this
  // cycle read: the user can select or close a session from the row menu while
  // a cycle runs, and a whole-set write would silently discard that click.
  const current = (await deps.fs.readLocalSelection())?.sessionIds.map(String) ?? localIds
  const dropped = new Set(decision.droppedIds)
  const appliedIds = [...new Set([
    ...current.filter(id => !dropped.has(id) && !deletedIds.has(String(id))),
    ...decision.adoptedIds.filter(id => !deletedIds.has(String(id))),
  ])]
  result.adopted = [...decision.adoptedIds]
  result.dropped = [...decision.droppedIds]
  if (!sameIds(appliedIds, current)) {
    await deps.fs.writeLocalSelection({ sessionIds: appliedIds.map(raw => SessionId(raw)) })
  }

  // Export: this machine's selected sessions, placed by their own header cwd.
  // A session whose content this cycle just imported is skipped — its artifact
  // is already the source it came from, so re-writing it would only risk a
  // divergence.
  const exportIds = new Set([...appliedIds, ...selected].filter(id => !deletedIds.has(String(id))))
  const headers = await deps.persistence.list()
  const headerById = new Map(headers.map(header => [String(header.id), header]))
  const described = new Map<string, DescribedSession>()
  const remembered = new Map((state?.workspaceKeys ?? []).map(entry => [entry.workspaceId, entry.key]))
  const assignments = new Map(remembered)
  const existingKeys = new Set(repoWorkspaces.map(entry => entry.key))
  const claimedKeys = new Set<string>()
  const manifestNames = new Map(repoWorkspaces.map(entry => [entry.key, entry.name]))

  for (const raw of exportIds) {
    if (importedIds.has(raw)) continue // just imported: the artifact is the source
    const header = headerById.get(raw)
    if (header === undefined) continue // not held here: nothing to export
    if (header.cwd === undefined) {
      result.errors.push(`export ${raw}: session header carries no cwd`)
      result.sessionOutcomes[raw] = 'error'
      continue
    }
    const workspace = deps.workspaces === undefined
      ? undefined
      : await deps.workspaces.resolveByPath(header.cwd)
    if (workspace === undefined) {
      result.errors.push(`export ${raw}: session is not in any local workspace`)
      result.sessionOutcomes[raw] = 'error'
      continue
    }
    const key = assignWorkspaceKey({
      workspaceId: workspace.id,
      name: workspace.title,
      // `assignments`, not the anchor's table: a workspace exported earlier in
      // THIS cycle must keep the key it was just given, or its second session
      // would mint a second directory for the same workspace.
      remembered: assignments,
      repoKeysByName,
      claimed: claimedKeys,
      existing: existingKeys,
    })
    assignments.set(workspace.id, key)
    claimedKeys.add(key)
    let local
    try {
      local = await deps.persistence.inspect(header.id)
    } catch (error) {
      result.errors.push(`export ${raw}: reading the local log failed (${messageOf(error)})`)
      result.sessionOutcomes[raw] = 'error'
      continue
    }
    if (local === undefined) continue
    // Open-turn guard: a log ending mid-turn is either live on this machine
    // right now or crashed and awaiting the harness's interrupted-turn repair.
    // Publishing it would export a truncated snapshot that poisons the repo
    // and every importing machine. The closed log ships on a later cycle.
    if (interruptedTurnClosers(local.events).length > 0) {
      result.sessionOutcomes[raw] = 'unclosed'
      continue
    }
    described.set(raw, { key, name: workspace.title, title: foldTitle(local.events), workspace })

    const manifest = serializeManifest({ key, name: workspace.title, updatedAt: nowIso })
    if (manifestNames.get(key) !== workspace.title) {
      await deps.fs.writeRepoFile(manifestRepoPath(key), manifest)
      manifestNames.set(key, workspace.title)
    }
    const pushed = await exportSession(deps, key, header, local, result, recordConflict, decisions)
    if (result.sessionOutcomes[raw] === undefined) result.sessionOutcomes[raw] = 'synced'
    if (pushed) {
      await recordTransfer(deps, key, header.id, {
        host, at: nowIso, direction: 'push', events: local.events.length, result: 'ok',
      }, result)
    }
  }

  // Publish this machine's selection edits, then retire what it dropped. An
  // unreadable repo snapshot blocks the publish (not the retirement): the
  // sweep only acts on ids this machine itself dropped, but writing a whole
  // snapshot would destroy a selection this machine failed to understand.
  if (selectionReadable) {
    const repoSelectionHasTombstone = repoEntries !== undefined
      && repoEntries.some(entry => deletedIds.has(String(entry.id)))
    const publishDecision = repoSelectionHasTombstone ? { ...decision, publish: true } : decision
    await publishSelection(deps, publishDecision, repoEntries, described, result, nowIso)
  } else if (decision.publish) {
    result.errors.push(`${selectionRepoPath()}: refusing to publish over an unreadable selection`)
    deps.logger.warn('session sync: refusing to publish over an unreadable selection')
  }
  await sweepRemovedResources(deps, decision, deletedIds, result, decisions)

  await deps.git.addAll()
  await deps.git.commit('dsh session sync')
  await deps.git.push()

  // The tombstones this cycle merged are now durable in the repo. Drop only
  // the local pending entries that were part of that merge; a deletion the
  // user queued while this cycle ran must survive for the next one.
  if (deletionsReadable) {
    try {
      const currentPending = await deps.fs.readPendingDeletions?.() ?? []
      const mergedIds = new Set(deletions.map(entry => String(entry.id)))
      const remainingPending = currentPending.filter(entry => !mergedIds.has(String(entry.id)))
      if (remainingPending.length !== currentPending.length) {
        await deps.fs.writePendingDeletions?.(remainingPending)
      }
    } catch (error) {
      result.errors.push(`pending deletions: ${messageOf(error)}`)
      deps.logger.warn(`session sync: clearing pending deletions failed: ${messageOf(error)}`)
    }
  }

  // The anchor for the next cycle: the selection this machine actually holds
  // after mirroring the repo's, plus the ids it now owns (so a later close
  // reads as a local removal). Writing only after the push keeps a selection
  // the remote never accepted out of the anchor too, so the next cycle
  // republishes it instead of adopting the missing ids as repo-side removals.
  const applied = (await deps.fs.readLocalSelection())?.sessionIds.map(String) ?? appliedIds
  const workspaceKeys = [...assignments].map(([workspaceId, key]) => ({ workspaceId, key }))
  const stale = state === undefined
    || !sameIds(state.syncedIds.map(String), applied)
    || !sameIds(state.ownedIds.map(String), decision.ownedIds)
    || !sameAssignments(state.workspaceKeys, workspaceKeys)
  if (stale) {
    await deps.fs.writeState({
      firstSeen: true,
      syncedIds: applied.map(raw => SessionId(raw)),
      ownedIds: decision.ownedIds.map(raw => SessionId(raw)),
      workspaceKeys,
      updatedAt: nowIso,
      host,
    })
  }

  result.conflicts = [...conflictPaths]
  return result
}

/** Whether two workspace-key tables agree, ignoring order. */
function sameAssignments(
  left: readonly { workspaceId: string; key: string }[],
  right: readonly { workspaceId: string; key: string }[],
): boolean {
  if (left.length !== right.length) return false
  const table = new Map(right.map(entry => [entry.workspaceId, entry.key]))
  return left.every(entry => table.get(entry.workspaceId) === entry.key)
}

/** Re-export the repo layout vocabulary for consumers of the engine's results. */
export { ARCHIVE_NAME, MANIFEST_NAME, SYNC_RECORD_LIMIT, WORKSPACES_DIR } from './format.ts'
