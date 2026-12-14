/**
 * HTTP surface of the session-sync plugin: same-origin routes on the harness
 * web server (registered through the open `webServer` service, so this plugin
 * needs no harness core changes):
 *
 * - `GET    /moss-session-sync/status`            — the read-only status view
 * - `GET    /moss-session-sync/selection`         — the selection tree (workspaces → sessions)
 * - `POST   /moss-session-sync/sessions/<id>`     — select a session for synchronization
 * - `DELETE /moss-session-sync/sessions/<id>`     — close sync for a session
 * - `POST   /moss-session-sync/sessions/<id>/remove-sync` — remove a selected session from sync
 * - `POST   /moss-session-sync/sessions/<id>/delete`      — delete a session (all devices when synced)
 * - `GET    /moss-session-sync/sessions/<id>/records` — that session's sync records (newest first)
 * - `POST   /moss-session-sync/sync-now`          — run one cycle, answer the fresh status view
 * - `POST   /moss-session-sync/cleanup-now`       — run one git-space cleanup, answer the fresh view
 * - `GET    /moss-session-sync/settings`          — the settings view (writable + section)
 * - `POST   /moss-session-sync/settings`          — merge a patch into the settings section
 * - `GET    /moss-session-sync/logs`              — recent cycle-log records (newest first)
 *
 * The session routes ride one prefix registration (`/moss-session-sync/sessions`),
 * because a session id is not a fixed path segment.
 *
 * Write routes reject cross-origin requests (the Origin header must name this
 * server's own host) and refuse malformed bodies; the settings service
 * re-validates every merged section, so a refused write answers 400 with the
 * host's validation message and nothing is persisted. The browser half calls
 * these routes with same-origin `fetch`, bypassing the apiproxy RPC table a
 * third-party plugin cannot extend.
 * @module dsh-moss-session-sync/routes
 */

import type { IncomingMessage, ServerResponse } from 'node:http'

import { isSettingsPatch } from './api.ts'
import type { SessionSyncLogsView, SyncLogEntry } from './api.ts'

/** Maximum accepted request body size, in bytes. */
const MAX_BODY_BYTES = 1024 * 1024

/** Default and maximum record counts for the log route. */
const DEFAULT_LOG_LIMIT = 200
const MAX_LOG_LIMIT = 500

/** Route pathnames the plugin registers. */
export const STATUS_PATH = '/moss-session-sync/status'
export const SELECTION_PATH = '/moss-session-sync/selection'
export const SESSIONS_PATH = '/moss-session-sync/sessions'
export const SYNC_NOW_PATH = '/moss-session-sync/sync-now'
export const CLEANUP_NOW_PATH = '/moss-session-sync/cleanup-now'
export const SETTINGS_PATH = '/moss-session-sync/settings'
export const LOGS_PATH = '/moss-session-sync/logs'
export const ATTACHMENTS_PENDING_PATH = '/moss-session-sync/attachments/pending'
export const ATTACHMENTS_PREVIEW_PATH = '/moss-session-sync/attachments/preview'

/** One session route parsed out of the prefix registration. */
export type SessionRoute =
  | { kind: 'session'; id: string }
  | { kind: 'records'; id: string }
  | { kind: 'conflict'; id: string }
  | { kind: 'remove-sync'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'unknown' }

/**
 * Parse the pathname tail of one `/moss-session-sync/sessions/...` request.
 * @param pathname - the request's pathname.
 * @returns the parsed session route.
 */
export function parseSessionRoute(pathname: string): SessionRoute {
  if (!pathname.startsWith(`${SESSIONS_PATH}/`)) return { kind: 'unknown' }
  const tail = pathname.slice(SESSIONS_PATH.length + 1)
  const segments = tail.split('/')
  if (segments.length === 1 && segments[0] !== undefined && segments[0].length > 0) {
    return { kind: 'session', id: decodeURIComponent(segments[0]) }
  }
  if (segments.length === 2 && segments[0] !== undefined && segments[0].length > 0 && segments[1] === 'records') {
    return { kind: 'records', id: decodeURIComponent(segments[0]) }
  }
  if (segments.length === 2 && segments[0] !== undefined && segments[0].length > 0 && segments[1] === 'conflict') {
    return { kind: 'conflict', id: decodeURIComponent(segments[0]) }
  }
  if (segments.length === 2 && segments[0] !== undefined && segments[0].length > 0 && segments[1] === 'remove-sync') {
    return { kind: 'remove-sync', id: decodeURIComponent(segments[0]) }
  }
  if (segments.length === 2 && segments[0] !== undefined && segments[0].length > 0 && segments[1] === 'delete') {
    return { kind: 'delete', id: decodeURIComponent(segments[0]) }
  }
  return { kind: 'unknown' }
}

/** The `webServer` route registration face this plugin consumes (a structural slice of the service). */
export interface SessionSyncWebServer {
  /** Register one route; the disposer removes it. */
  register(route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

/** The service face the routes call. */
export interface SessionSyncRoutesService {
  /** The read-only status view. */
  status(): import('./api.ts').SessionSyncStatusView
  /** The selection tree (workspaces → sessions) plus the pending list. */
  selection(): Promise<import('./api.ts').SessionSyncSelectionView>
  /** Select one session for synchronization; answers the fresh selection tree. */
  selectSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>
  /** Close sync for one session; answers the fresh selection tree. */
  closeSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>
  /** Remove one selected session from sync without deleting its local logs. */
  removeFromSync(id: string): Promise<import('./api.ts').SessionSyncSessionActionView>
  /** Delete one session, locally and, when selected, across synced machines. */
  deleteSession(id: string): Promise<import('./api.ts').SessionSyncSessionActionView>
  /** One session's synchronization records, newest first. */
  sessionRecords(id: string): Promise<import('./format.ts').SessionSyncRecord[]>
  /** Run one cycle on demand, answering the fresh status view. */
  syncNow(imageDecisions?: Record<string, string>): Promise<import('./api.ts').SessionSyncStatusView>
  /** One selected session's conflict preview. */
  conflict(id: string): Promise<import('./api.ts').SessionSyncConflictView>
  /** Resolve one conflict by keeping the whole local or cloud version. */
  resolveConflict(
    id: string,
    input: { choice: 'local' | 'cloud'; localFingerprint: string; remoteFingerprint: string },
  ): Promise<import('./api.ts').SessionSyncConflictView>
  /** Images awaiting an original/placeholder choice. */
  pendingImages(): Promise<import('./api.ts').SessionSyncAttachmentsView>
  /** Read an original or placeholder preview for one pending image id. */
  attachmentPreview(
    id: string,
    variant: 'original' | 'placeholder',
  ): Promise<{ bytes: Uint8Array; mediaType: string } | undefined>
  /** Run one git-space cleanup on demand, answering the fresh status view. */
  cleanupNow(): Promise<import('./api.ts').SessionSyncStatusView>
  /** Recent cycle-log records, newest first, bounded by `limit`. */
  logs(limit?: number): Promise<SyncLogEntry[]>
  /** Whether the mounted settings provider accepts writes. */
  readonly settingsWritable: boolean
  /** The resolved `session-sync` settings section. */
  getSettings(): import('./settings.ts').SessionSyncSettings
  /** Merge one plain-object patch into the settings section (host validates). */
  updateSettings(patch: object): Promise<void>
}

/** Write a JSON response and end the request. */
function sendJson(res: ServerResponse, code: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
  res.end(body)
}

/** Read and parse the request body; `undefined` when absent, empty, or malformed. */
async function readJson(req: IncomingMessage): Promise<unknown | undefined> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    const buffer = chunk as Buffer
    size += buffer.byteLength
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(buffer)
  }
  if (chunks.length === 0) return undefined
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    return undefined
  }
}

/**
 * Whether a request is same-origin: an absent Origin header rides a
 * non-CORS fetch from this page, and a present one must name the Host the
 * request itself was sent to. Write routes use this to refuse cross-site
 * requests a hostile page could fire at the local server.
 */
function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  if (origin === undefined) return true
  try {
    const host = req.headers.host ?? ''
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** Pathname of a request, without its query string. */
function pathnameOf(req: IncomingMessage): string {
  return new URL(req.url ?? '', 'http://localhost').pathname
}

/**
 * Register the plugin's routes on the active web server.
 * @param webServer - the `webServer` service slice (absent deployments register nothing).
 * @param service - the session-sync service answering the routes.
 * @returns the disposer removing every registered route.
 */
export function registerSessionSyncRoutes(
  webServer: SessionSyncWebServer,
  service: SessionSyncRoutesService,
): () => void {
  const dispose = [
    webServer.register({
      kind: 'exact',
      path: STATUS_PATH,
      handler: (_req, res) => { sendJson(res, 200, service.status()) },
    }),
    webServer.register({
      kind: 'exact',
      path: SELECTION_PATH,
      handler: async (req, res) => {
        if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return }
        try {
          sendJson(res, 200, await service.selection())
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'prefix',
      path: SESSIONS_PATH,
      handler: async (req, res) => {
        const route = parseSessionRoute(pathnameOf(req))
        if (route.kind === 'unknown') { sendJson(res, 404, { error: 'unknown session route' }); return }
        if (route.kind === 'records') {
          if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return }
          try {
            sendJson(res, 200, { records: await service.sessionRecords(route.id) })
          } catch (error) {
            sendJson(res, 500, { error: messageOf(error) })
          }
          return
        }
        if (route.kind === 'conflict') {
          if (req.method === 'GET') {
            try {
              sendJson(res, 200, await service.conflict(route.id))
            } catch (error) {
              sendJson(res, 400, { error: messageOf(error) })
            }
            return
          }
          if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return }
          if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
          const body = await readJson(req)
          const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : undefined
          if (record === undefined
            || (record.choice !== 'local' && record.choice !== 'cloud')
            || typeof record.localFingerprint !== 'string'
            || typeof record.remoteFingerprint !== 'string') {
            sendJson(res, 400, { error: 'request body must name a choice and both fingerprints' })
            return
          }
          try {
            sendJson(res, 200, await service.resolveConflict(route.id, {
              choice: record.choice,
              localFingerprint: record.localFingerprint,
              remoteFingerprint: record.remoteFingerprint,
            }))
          } catch (error) {
            sendJson(res, 409, { error: messageOf(error) })
          }
          return
        }
        if (route.kind === 'remove-sync' || route.kind === 'delete') {
          if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return }
          if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
          try {
            sendJson(res, 200, route.kind === 'remove-sync'
              ? await service.removeFromSync(route.id)
              : await service.deleteSession(route.id))
          } catch (error) {
            sendJson(res, 400, { error: messageOf(error) })
          }
          return
        }
        if (req.method !== 'POST' && req.method !== 'DELETE') {
          sendJson(res, 405, { error: 'method not allowed' })
          return
        }
        if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
        try {
          sendJson(res, 200, req.method === 'POST'
            ? await service.selectSession(route.id)
            : await service.closeSession(route.id))
        } catch (error) {
          sendJson(res, 400, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'exact',
      path: SYNC_NOW_PATH,
      handler: async (req, res) => {
        if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return }
        if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
        try {
          const body = await readJson(req)
          let decisions: Record<string, string> | undefined
          if (body !== undefined) {
            const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : undefined
            const images = record?.imageDecisions
            if (images === undefined) {
              decisions = undefined
            } else if (typeof images === 'object' && images !== null && !Array.isArray(images)
              && Object.values(images).every(value => value === 'original' || value === 'placeholder')) {
              decisions = images as Record<string, string>
            } else {
              sendJson(res, 400, { error: 'imageDecisions must map image ids to original or placeholder' })
              return
            }
          }
          sendJson(res, 200, await service.syncNow(decisions))
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'exact',
      path: CLEANUP_NOW_PATH,
      handler: async (req, res) => {
        if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return }
        if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
        try {
          sendJson(res, 200, await service.cleanupNow())
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'exact',
      path: SETTINGS_PATH,
      handler: async (req, res) => {
        if (req.method === 'GET') {
          sendJson(res, 200, { writable: service.settingsWritable, settings: service.getSettings() })
          return
        }
        if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return }
        if (!sameOrigin(req)) { sendJson(res, 403, { error: 'cross-origin request refused' }); return }
        const body = await readJson(req)
        if (!isSettingsPatch(body)) { sendJson(res, 400, { error: 'request body must be one JSON object' }); return }
        try {
          await service.updateSettings(body)
          sendJson(res, 200, { ok: true })
        } catch (error) {
          sendJson(res, 400, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'exact',
      path: ATTACHMENTS_PENDING_PATH,
      handler: async (req, res) => {
        if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return }
        try {
          sendJson(res, 200, await service.pendingImages())
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'prefix',
      path: ATTACHMENTS_PREVIEW_PATH,
      handler: async (req, res) => {
        if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return }
        const url = new URL(req.url ?? '', 'http://localhost')
        const tail = url.pathname.slice(ATTACHMENTS_PREVIEW_PATH.length + 1)
        const imageId = tail.includes('/') ? '' : decodeURIComponent(tail)
        const variant = url.searchParams.get('variant') ?? 'original'
        if (!/^sha256:[0-9a-f]{64}$/i.test(imageId) || (variant !== 'original' && variant !== 'placeholder')) {
          sendJson(res, 400, { error: 'invalid attachment preview request' })
          return
        }
        try {
          const image = await service.attachmentPreview(imageId, variant)
          if (image === undefined) { sendJson(res, 404, { error: 'attachment preview not available' }); return }
          const body = Buffer.from(image.bytes)
          res.writeHead(200, {
            'content-type': image.mediaType,
            'content-length': body.byteLength,
            'cache-control': 'no-store',
          })
          res.end(body)
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
    webServer.register({
      kind: 'exact',
      path: LOGS_PATH,
      handler: async (req, res) => {
        if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return }
        try {
          const parsed = Number(new URL(req.url ?? '', 'http://localhost').searchParams.get('limit') ?? Number.NaN)
          const limit = Number.isFinite(parsed)
            ? Math.min(Math.max(Math.floor(parsed), 1), MAX_LOG_LIMIT)
            : DEFAULT_LOG_LIMIT
          const view: SessionSyncLogsView = { entries: await service.logs(limit) }
          sendJson(res, 200, view)
        } catch (error) {
          sendJson(res, 500, { error: messageOf(error) })
        }
      },
    }),
  ]
  return () => { for (const remove of dispose) remove() }
}

/** Error message from any thrown value. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
