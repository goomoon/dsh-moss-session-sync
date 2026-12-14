/**
 * Session conflict preview and whole-version resolution. A preview shows the
 * last complete turn of each side; resolution replaces one side with the
 * other (never merges) and removes that session's conflict copies only after
 * both local and repo state agree and the push completed.
 * @module dsh-moss-session-sync/conflict
 */
import { createHash } from 'node:crypto'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { AttachmentConfirmationRequiredError, compareLogs, ensureLocalAttachments, prepareExportSession } from './engine.ts'
import type { SyncEngineDeps, SyncWorkspace } from './engine.ts'
import { DECISIONS_PATH, parseAttachmentDecisions } from './attachments.ts'
import {
  conflictRepoPath, parsePortableSession, serializePortableSession, sessionRepoPath,
} from './format.ts'
import type { PortableSession } from './format.ts'

/** One side's latest complete turn, as shown in the conflict dialog. */
export interface ConflictTurnView {
  turn: number
  startedAt?: string
  endedAt?: string
  userText: string
  assistantText: string
  imageCount: number
  outcome?: string
}

/** One side of a session conflict. */
export interface ConflictSideView {
  events: number
  latestTurn?: ConflictTurnView
}

/** Preview returned by GET /moss-session-sync/sessions/<id>/conflict. */
export interface SessionConflictView {
  id: string
  key: string
  title: string
  /** Whether the session currently has a running agent on this machine. */
  running: boolean
  localFingerprint: string
  remoteFingerprint: string
  local: ConflictSideView
  remote: ConflictSideView
}

/** Raised when a side changed after the preview was opened. */
export class ConflictChangedError extends Error {
  constructor() { super('会话内容已变化，请重新打开冲突窗口后再选择') }
}

/** Raised when the chosen local replacement cannot proceed safely. */
export class ConflictBlockedError extends Error {}

/** Deterministic fingerprint of one portable version. */
export function conflictFingerprint(session: PortableSession, key: string): string {
  return createHash('sha256').update(serializePortableSession(session, key)).digest('hex')
}

function textOfContent(content: unknown): string {
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const record = block as Record<string, unknown>
    if (record.type === 'text' && typeof record.text === 'string') parts.push(record.text)
  }
  return parts.join('').trim()
}

function isUserEvent(event: SessionEvent): boolean {
  const data = event.data as unknown as Record<string, unknown> | undefined
  if (data === undefined) return false
  const source = data.source as Record<string, unknown> | undefined
  return source?.kind === 'user' || source?.kind === 'user-file'
}

function imageCountOfEvent(event: SessionEvent): number {
  let count = 0
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) { for (const item of value) visit(item); return }
    if (typeof value !== 'object' || value === null) return
    const record = value as Record<string, unknown>
    if (record.type === 'image' && typeof record.attachment === 'object' && record.attachment !== null) count += 1
    else for (const child of Object.values(record)) visit(child)
  }
  visit(event.data)
  return count
}

function isoTime(time: unknown): string | undefined {
  return typeof time === 'number' && Number.isFinite(time) ? new Date(time).toISOString() : undefined
}

/**
 * Extract the last complete turn: matching turn/start..turn/end, the user's
 * visible request and the last assistant text in that turn.
 * @param events - complete session events.
 */
export function latestCompleteTurn(events: readonly SessionEvent[]): ConflictTurnView | undefined {
  for (let endIndex = events.length - 1; endIndex >= 0; endIndex -= 1) {
    const end = events[endIndex]!
    if (end.type !== 'turn/end') continue
    const data = end.data as unknown as { turn?: unknown; reason?: { kind?: unknown; error?: { message?: unknown } } }
    const turn = typeof data.turn === 'number' ? data.turn : undefined
    if (turn === undefined) continue
    let startIndex = -1
    for (let i = endIndex - 1; i >= 0; i -= 1) {
      const candidate = events[i]!
      if (candidate.type !== 'turn/start') continue
      const startData = candidate.data as unknown as { turn?: unknown }
      if (startData.turn === turn) { startIndex = i; break }
    }
    if (startIndex < 0) continue
    const slice = events.slice(startIndex, endIndex + 1)
    let userText = ''
    let assistantText = ''
    let imageCount = 0
    for (const event of slice) {
      imageCount += imageCountOfEvent(event)
      const eventData = event.data as unknown as Record<string, unknown>
      if (event.type === 'user/message' && isUserEvent(event)) {
        const text = textOfContent(eventData.content)
        if (text.length > 0) userText = text
      } else if (event.type === 'assistant/message') {
        const message = eventData.message as Record<string, unknown> | undefined
        const text = textOfContent(message?.content)
        if (text.length > 0) assistantText = text
      }
    }
    const reason = data.reason
    const outcome = typeof reason?.kind === 'string'
      ? reason.kind === 'error' && typeof reason.error?.message === 'string'
        ? `${reason.kind}: ${reason.error.message}`
        : reason.kind
      : undefined
    return {
      turn,
      ...isoTime(events[startIndex]!.time) === undefined ? {} : { startedAt: isoTime(events[startIndex]!.time)! },
      ...isoTime(end.time) === undefined ? {} : { endedAt: isoTime(end.time)! },
      userText,
      assistantText,
      imageCount,
      ...outcome === undefined ? {} : { outcome },
    }
  }
  return undefined
}

function sideOf(session: PortableSession): ConflictSideView {
  return {
    events: session.events.length,
    ...latestCompleteTurn(session.events) === undefined ? {} : { latestTurn: latestCompleteTurn(session.events)! },
  }
}

function titleOf(events: readonly SessionEvent[], fallback: string): string {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i] as unknown as { type?: unknown; data?: unknown }
    if (event.type !== 'session/title') continue
    const data = (event.data ?? {}) as { title?: unknown }
    if (typeof data.title === 'string' && data.title.trim().length > 0) return data.title.trim()
  }
  return fallback
}

/** Assemble a conflict preview from two parsed versions. */
export function buildSessionConflict(
  key: string,
  id: SessionId,
  local: PortableSession,
  remote: PortableSession,
  running = false,
): SessionConflictView {
  return {
    id: String(id),
    key,
    title: titleOf(local.events, titleOf(remote.events, String(id))),
    running,
    localFingerprint: conflictFingerprint(local, key),
    remoteFingerprint: conflictFingerprint(remote, key),
    local: sideOf(local),
    remote: sideOf(remote),
  }
}

/** Read both sides for one conflict preview. */
export async function readSessionConflict(
  deps: SyncEngineDeps,
  key: string,
  id: SessionId,
): Promise<SessionConflictView> {
  const local = await deps.persistence.inspect(id)
  if (local === undefined) throw new ConflictBlockedError('本机没有这个会话的本地记录')
  const remoteText = await deps.fs.readRepoFile(sessionRepoPath(key, id))
  if (remoteText === undefined) throw new ConflictBlockedError('云端没有这个会话的记录')
  let remote: PortableSession
  try {
    remote = parsePortableSession(remoteText, local.meta.cwd ?? '')
  } catch (error) {
    throw new ConflictBlockedError(`云端会话记录无法读取：${error instanceof Error ? error.message : String(error)}`)
  }
  return buildSessionConflict(key, id, local, remote, deps.isSessionRunning?.(id) ?? false)
}

/** Resolution request from the UI. */
export interface ResolveConflictInput {
  key: string
  id: SessionId
  choice: 'local' | 'cloud'
  localFingerprint: string
  remoteFingerprint: string
  workspace?: SyncWorkspace
}

async function attachAndWarm(deps: SyncEngineDeps, workspace: SyncWorkspace | undefined, id: SessionId): Promise<void> {
  if (workspace !== undefined) {
    try { await workspace.attachSession(id) } catch (error) {
      deps.logger.warn(`session sync: attach ${String(id)} after conflict resolution failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (deps.projectionCache !== undefined) {
    try { await deps.projectionCache.warm(id) } catch { /* fail-soft */ }
  }
}

/**
 * Apply one whole-version choice. Local choice rewrites the repo artifact and
 * pushes; cloud choice replaces the local stored session (only when it is not
 * live) and pushes the conflict-copy cleanup. A failed push leaves the
 * conflict in place for retry.
 */
export async function resolveSessionConflict(
  deps: SyncEngineDeps,
  input: ResolveConflictInput,
): Promise<SessionConflictView> {
  const { key, id } = input
  if (deps.isSessionRunning?.(id) === true) {
    throw new ConflictBlockedError('该会话正在运行，请等当前回合结束后再解决同步冲突')
  }
  await deps.git.ensure()
  await deps.git.fetch()
  await deps.git.resetHard()
  if (deps.isSessionRunning?.(id) === true) {
    throw new ConflictBlockedError('该会话正在运行，请等当前回合结束后再解决同步冲突')
  }
  const local = await deps.persistence.inspect(id)
  if (local === undefined) throw new ConflictBlockedError('本机没有这个会话的本地记录')
  const repoPath = sessionRepoPath(key, id)
  const remoteText = await deps.fs.readRepoFile(repoPath)
  if (remoteText === undefined) throw new ConflictBlockedError('云端没有这个会话的记录')
  let remote: PortableSession
  try {
    remote = parsePortableSession(remoteText, local.meta.cwd ?? '')
  } catch (error) {
    throw new ConflictBlockedError(`云端会话记录无法读取：${error instanceof Error ? error.message : String(error)}`)
  }
  if (conflictFingerprint(local, key) !== input.localFingerprint || conflictFingerprint(remote, key) !== input.remoteFingerprint) {
    throw new ConflictChangedError()
  }
  const relation = compareLogs(local.events, remote.events)
  if (relation !== 'equal') {
    if (input.choice === 'local') {
      const decisions = parseAttachmentDecisions(await deps.fs.readRepoFile(DECISIONS_PATH))
      const errors: string[] = []
      let syncLocal
      try {
        syncLocal = await prepareExportSession(deps, local, decisions, errors)
      } catch (error) {
        if (error instanceof AttachmentConfirmationRequiredError) {
          throw new ConflictBlockedError('该会话还有图片需要确认传输方式，请先确认图片后再解决冲突')
        }
        throw error
      }
      for (const message of errors) deps.logger.warn(`session sync: ${message}`)
      await deps.fs.writeRepoFile(repoPath, serializePortableSession(syncLocal, key))
      await attachAndWarm(deps, input.workspace, id)
    } else {
      if (deps.persistence.replace === undefined) {
        throw new ConflictBlockedError('当前版本不支持自动覆盖本机会话，请先关闭该会话并更新插件')
      }
      await ensureLocalAttachments(deps, remote.events)
      await deps.persistence.replace(remote)
      await attachAndWarm(deps, input.workspace, id)
    }
  }
  const cleanupPaths: string[] = []
  const probe = conflictRepoPath(key, id, 'host')
  const slash = probe.lastIndexOf('/')
  const dir = probe.slice(0, slash)
  const prefix = String(id) + '-'
  for (const filename of await deps.fs.listFiles(dir)) {
    if (!filename.startsWith(prefix) || !filename.endsWith('.jsonl')) continue
    cleanupPaths.push(`${dir}/${filename}`)
  }
  for (const path of cleanupPaths) await deps.fs.deleteRepoFile(path)
  try {
    await deps.git.addAll()
    await deps.git.commit('resolve session sync conflict')
    await deps.git.push()
  } catch (error) {
    // Revert the repo worktree to remote; the conflict stays visible and can
    // be retried. Local cloud-choice replacement is not rolled back.
    try { await deps.git.fetch(); await deps.git.resetHard() } catch { /* keep original error */ }
    throw error
  }
  return buildSessionConflict(
    key,
    id,
    input.choice === 'local' ? local : remote,
    input.choice === 'local' ? local : remote,
    deps.isSessionRunning?.(id) ?? false,
  )
}
