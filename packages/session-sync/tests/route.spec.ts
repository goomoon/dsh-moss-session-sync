/** HTTP route layer: method gating, origin checks, body parsing, and service wiring. */
import { describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  ATTACHMENTS_PENDING_PATH, ATTACHMENTS_PREVIEW_PATH, CLEANUP_NOW_PATH, LOGS_PATH, SELECTION_PATH, SESSIONS_PATH,
  SETTINGS_PATH, STATUS_PATH,
  SYNC_NOW_PATH, parseSessionRoute, registerSessionSyncRoutes,
} from '../src/routes.ts'
import type { SessionSyncRoutesService, SessionSyncWebServer } from '../src/routes.ts'
import type { SessionSyncSettings } from '../src/settings.ts'
import type {
  SessionSyncSelectionView, SessionSyncSessionActionView, SessionSyncStatusView, SyncLogEntry,
} from '../src/api.ts'

/** A request the handlers can read: method, headers, and an async body. */
function request(options: {
  method?: string
  origin?: string
  host?: string
  body?: string
  url?: string
} = {}): IncomingMessage {
  const chunks = options.body === undefined ? [] : [Buffer.from(options.body)]
  return {
    method: options.method ?? 'GET',
    url: options.url,
    headers: {
      ...options.origin === undefined ? {} : { origin: options.origin },
      ...options.host === undefined ? {} : { host: options.host },
    },
    [Symbol.asyncIterator]: async function* () {
      for (const chunk of chunks) yield chunk
    },
  } as unknown as IncomingMessage
}

/** A response the handlers write into. */
function response(): ServerResponse & { statusCode: number; body: string } {
  const res = {
    statusCode: 0,
    body: '',
    writeHead(code: number) { res.statusCode = code },
    end(chunk: string) { res.body = chunk },
  }
  return res as never
}

/** A route ledger standing in for the webServer service. */
function fakeWebServer() {
  const routes = new Map<string, { handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>; dispose: () => void }>()
  const webServer: SessionSyncWebServer = {
    register: vi.fn((route) => {
      const record = { handler: route.handler, dispose: vi.fn() }
      routes.set(route.path, record)
      return record.dispose
    }),
  }
  return { webServer, routes }
}

const statusView: SessionSyncStatusView = {
  configured: true,
  repoReady: true,
  running: false,
  sessionStates: {},
  selectedIds: [],
  syncedCount: 2,
  pending: [{ key: 'ws-late', name: 'late', sessionIds: ['session-x'], matches: 0 }],
  lastSyncAt: '2026-08-16T00:00:00.000Z',
  lastRun: {
    imported: 1, pushed: 2, tombstones: 1, localDeleted: 2, localDeletePending: 1,
    deleted: 1, deletedUnselected: 1,
    adopted: 1, dropped: 1, conflicts: [],
  },
}

const settingsValue: SessionSyncSettings = {
  enabled: true,
  remote: 'git@example.com:team/repo.git',
  branch: 'main',
  intervalMinutes: 5,
  cleanup: { enabled: false, periodHours: 24, keepCommits: 200 },
}

const selectionView: SessionSyncSelectionView = {
  workspaces: [
    {
      key: 'ws-demo',
      name: 'demo',
      matched: true,
      matches: 1,
      sessions: [{ id: 'session-a', title: 'first', present: true, conflicts: 0 }],
    },
  ],
  pending: [],
  total: 1,
}

function fakeService(overrides: Partial<SessionSyncRoutesService> = {}): SessionSyncRoutesService {
  return {
    status: vi.fn(() => statusView),
    selection: vi.fn(() => Promise.resolve(selectionView)),
    selectSession: vi.fn(() => Promise.resolve(selectionView)),
    closeSession: vi.fn(() => Promise.resolve(selectionView)),
    removeFromSync: vi.fn((id): Promise<SessionSyncSessionActionView> => Promise.resolve({
      id, action: 'remove-sync', removed: true, deleted: false, localDeleted: false,
      localDeletePending: false, pendingRemote: false, tombstoneWritten: false,
    })),
    deleteSession: vi.fn((id): Promise<SessionSyncSessionActionView> => Promise.resolve({
      id, action: 'delete-session', removed: true, deleted: true, localDeleted: true,
      localDeletePending: false, pendingRemote: false, tombstoneWritten: true,
    })),
    sessionRecords: vi.fn(() => Promise.resolve([])),
    syncNow: vi.fn(() => Promise.resolve(statusView)),
    conflict: vi.fn(() => Promise.resolve({ id: 'session-abc', key: 'key', title: '', running: false, localFingerprint: '', remoteFingerprint: '', local: { events: 0 }, remote: { events: 0 } })),
    resolveConflict: vi.fn(() => Promise.resolve({ id: 'session-abc', key: 'key', title: '', running: false, localFingerprint: '', remoteFingerprint: '', local: { events: 0 }, remote: { events: 0 } })),
    pendingImages: vi.fn(() => Promise.resolve({ sessions: [] })),
    attachmentPreview: vi.fn(() => Promise.resolve(undefined)),
    cleanupNow: vi.fn(() => Promise.resolve(statusView)),
    logs: vi.fn(() => Promise.resolve([])),
    settingsWritable: true,
    getSettings: vi.fn(() => settingsValue),
    updateSettings: vi.fn(() => Promise.resolve()),
    ...overrides,
  }
}

async function call(handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>, req: IncomingMessage) {
  const res = response()
  await handler(req, res)
  return res
}

function json(res: ServerResponse & { body: string }): unknown {
  return JSON.parse(res.body)
}

describe('registerSessionSyncRoutes', () => {
  it('registers one route per endpoint, riding a single prefix for the session routes', () => {
    const { webServer } = fakeWebServer()
    const dispose = registerSessionSyncRoutes(webServer, fakeService())
    const calls = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
    expect(calls.map(call => (call[0] as { kind: string; path: string }).path).sort()).toEqual([
      ATTACHMENTS_PENDING_PATH, ATTACHMENTS_PREVIEW_PATH, CLEANUP_NOW_PATH, LOGS_PATH, SELECTION_PATH, SESSIONS_PATH,
      SETTINGS_PATH, STATUS_PATH, SYNC_NOW_PATH,
    ])
    // Fixed endpoints are exact; session routes and image previews share one
    // prefix each, because their ids are not fixed path segments.
    const kinds = new Map(calls.map(call => [
      (call[0] as { path: string }).path,
      (call[0] as { kind: string }).kind,
    ]))
    expect(kinds.get(SESSIONS_PATH)).toBe('prefix')
    expect(kinds.get(ATTACHMENTS_PREVIEW_PATH)).toBe('prefix')
    expect([...kinds].filter(([path]) => path !== SESSIONS_PATH && path !== ATTACHMENTS_PREVIEW_PATH)
      .every(([, kind]) => kind === 'exact')).toBe(true)

    dispose()
    expect(calls.every(call => call[0].handler)).toBe(true) // routes stayed mounted; the disposer owns removal
  })

  it('parses the session prefix routes and rejects anything else under them', () => {
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc`)).toEqual({ kind: 'session', id: 'session-abc' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc/records`)).toEqual({ kind: 'records', id: 'session-abc' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc/conflict`)).toEqual({ kind: 'conflict', id: 'session-abc' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc/remove-sync`)).toEqual({ kind: 'remove-sync', id: 'session-abc' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc/delete`)).toEqual({ kind: 'delete', id: 'session-abc' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/session-abc/other`)).toEqual({ kind: 'unknown' })
    expect(parseSessionRoute(`${SESSIONS_PATH}/`)).toEqual({ kind: 'unknown' })
    expect(parseSessionRoute(STATUS_PATH)).toEqual({ kind: 'unknown' })
  })

  it('answers the selection tree on GET selection', async () => {
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, fakeService())
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SELECTION_PATH)![0].handler
    const res = await call(handler, request({ url: SELECTION_PATH }))
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual(selectionView)
    const refused = await call(handler, request({ method: 'POST', url: SELECTION_PATH }))
    expect(refused.statusCode).toBe(405)
  })

  it('selects and closes a session through the prefix route, refusing other methods and origins', async () => {
    const service = fakeService()
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler
    const url = `${SESSIONS_PATH}/session-abc`

    const selected = await call(handler, request({ method: 'POST', url }))
    expect(selected.statusCode).toBe(200)
    expect(json(selected)).toEqual(selectionView)
    expect(service.selectSession).toHaveBeenCalledWith('session-abc')

    const closed = await call(handler, request({ method: 'DELETE', url }))
    expect(closed.statusCode).toBe(200)
    expect(service.closeSession).toHaveBeenCalledWith('session-abc')

    expect((await call(handler, request({ method: 'GET', url }))).statusCode).toBe(405)
    const crossOrigin = await call(handler, request({
      method: 'POST', url, origin: 'https://evil.example', host: 'localhost:3080',
    }))
    expect(crossOrigin.statusCode).toBe(403)
    expect((await call(handler, request({ method: 'POST', url: `${SESSIONS_PATH}/session-abc/other` }))).statusCode).toBe(404)
  })

  it('answers one session\u2019s records on GET, and reports a service refusal as 400', async () => {
    const records = [{ host: 'machine-a', at: '2026-09-29T10:00:00.000Z', direction: 'push' as const, events: 4, result: 'ok' as const }]
    const service = fakeService({
      sessionRecords: vi.fn(() => Promise.resolve(records)),
    })
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler

    const res = await call(handler, request({ url: `${SESSIONS_PATH}/session-abc/records` }))
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual({ records })
    expect((await call(handler, request({ method: 'POST', url: `${SESSIONS_PATH}/session-abc/records` }))).statusCode).toBe(405)

    const refusing = fakeService({
      selectSession: vi.fn(() => Promise.reject(new Error('dsh-moss-session-sync: invalid session id'))),
    })
    const second = fakeWebServer()
    registerSessionSyncRoutes(second.webServer, refusing)
    const secondHandler = (second.webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler
    const bad = await call(secondHandler, request({ method: 'POST', url: `${SESSIONS_PATH}/nope` }))
    expect(bad.statusCode).toBe(400)
    expect(json(bad)).toEqual({ error: 'dsh-moss-session-sync: invalid session id' })
  })

  it('removes from sync and deletes a session only through same-origin POST', async () => {
    const service = fakeService()
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler

    const removeUrl = `${SESSIONS_PATH}/session-abc/remove-sync`
    const removed = await call(handler, request({
      method: 'POST', url: removeUrl, host: 'localhost:3080',
    }))
    expect(removed.statusCode).toBe(200)
    expect(service.removeFromSync).toHaveBeenCalledWith('session-abc')
    expect(service.deleteSession).not.toHaveBeenCalled()
    expect((await call(handler, request({ url: removeUrl }))).statusCode).toBe(405)
    expect((await call(handler, request({
      method: 'POST', url: removeUrl, origin: 'https://evil.example', host: 'localhost:3080',
    }))).statusCode).toBe(403)

    const deleteUrl = `${SESSIONS_PATH}/session-abc/delete`
    const deleted = await call(handler, request({
      method: 'POST', url: deleteUrl, host: 'localhost:3080',
    }))
    expect(deleted.statusCode).toBe(200)
    expect(service.deleteSession).toHaveBeenCalledWith('session-abc')
    expect((await call(handler, request({ method: 'DELETE', url: deleteUrl }))).statusCode).toBe(405)

    const refusing = fakeService({
      removeFromSync: vi.fn(() => Promise.reject(new Error('session-sync: not selected'))),
    })
    const second = fakeWebServer()
    registerSessionSyncRoutes(second.webServer, refusing)
    const secondHandler = (second.webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler
    const bad = await call(secondHandler, request({
      method: 'POST', url: removeUrl, host: 'localhost:3080',
    }))
    expect(bad.statusCode).toBe(400)
    expect(json(bad)).toEqual({ error: 'session-sync: not selected' })
  })

  it('answers the status view on GET status', async () => {
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, fakeService())
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === STATUS_PATH)![0].handler
    const res = await call(handler, request())
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual(statusView)
  })

  it('runs a cycle and answers the fresh view on POST sync-now, rejecting other methods', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SYNC_NOW_PATH)![0].handler

    const res = await call(handler, request({ method: 'POST', host: 'localhost:3080' }))
    expect(res.statusCode).toBe(200)
    expect(service.syncNow).toHaveBeenCalled()
    expect(json(res)).toEqual(statusView)

    const refused = await call(handler, request({ method: 'GET' }))
    expect(refused.statusCode).toBe(405)
  })

  it('runs a cleanup and answers the fresh view on POST cleanup-now, rejecting other methods', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === CLEANUP_NOW_PATH)![0].handler

    const res = await call(handler, request({ method: 'POST', host: 'localhost:3080' }))
    expect(res.statusCode).toBe(200)
    expect(service.cleanupNow).toHaveBeenCalled()
    expect(json(res)).toEqual(statusView)

    const refused = await call(handler, request({ method: 'GET' }))
    expect(refused.statusCode).toBe(405)
  })

  it('refuses cross-origin writes on sync-now, cleanup-now, and settings', async () => {
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, fakeService())
    const syncNow = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SYNC_NOW_PATH)![0].handler
    const cleanupNow = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === CLEANUP_NOW_PATH)![0].handler
    const settings = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SETTINGS_PATH)![0].handler

    const evil = await call(syncNow, request({ method: 'POST', origin: 'https://evil.example', host: 'localhost:3080' }))
    expect(evil.statusCode).toBe(403)

    const evilCleanup = await call(cleanupNow, request({ method: 'POST', origin: 'https://evil.example', host: 'localhost:3080' }))
    expect(evilCleanup.statusCode).toBe(403)

    const evilSettings = await call(settings, request({
      method: 'POST', origin: 'https://evil.example', host: 'localhost:3080', body: '{"enabled":true}',
    }))
    expect(evilSettings.statusCode).toBe(403)
  })

  it('answers the settings view on GET settings', async () => {
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, fakeService())
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SETTINGS_PATH)![0].handler
    const res = await call(handler, request())
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual({ writable: true, settings: settingsValue })
  })

  it('merges a patch through the service on POST settings', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SETTINGS_PATH)![0].handler
    const res = await call(handler, request({ method: 'POST', host: 'localhost:3080', body: '{"enabled":true}' }))
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual({ ok: true })
    expect(service.updateSettings).toHaveBeenCalledWith({ enabled: true })
  })

  it('answers 400 with the host message when the service refuses a write', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService({
      updateSettings: vi.fn(() => Promise.reject(new Error('session-sync: remote is required when the plugin is enabled'))),
    })
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SETTINGS_PATH)![0].handler
    const res = await call(handler, request({ method: 'POST', host: 'localhost:3080', body: '{"enabled":true}' }))
    expect(res.statusCode).toBe(400)
    expect(json(res)).toEqual({ error: 'session-sync: remote is required when the plugin is enabled' })
  })

  it('rejects malformed bodies with 400', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SETTINGS_PATH)![0].handler

    for (const body of ['not json', '"string"', '[]']) {
      const res = await call(handler, request({ method: 'POST', host: 'localhost:3080', body }))
      expect(res.statusCode).toBe(400)
    }
    expect(service.updateSettings).not.toHaveBeenCalled()
  })

  it('answers the cycle log on GET logs, defaulting the limit', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService({
      logs: vi.fn(() => Promise.resolve([{ time: '2026-08-29T08:00:00.000Z', kind: 'start' } satisfies SyncLogEntry])),
    })
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === LOGS_PATH)![0].handler

    const res = await call(handler, request())
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual({ entries: [{ time: '2026-08-29T08:00:00.000Z', kind: 'start' }] })
    expect(service.logs).toHaveBeenCalledWith(200)
  })

  it('parses and clamps the limit query, and rejects other methods', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === LOGS_PATH)![0].handler

    const res = await call(handler, request({ url: '/moss-session-sync/logs?limit=50' }))
    expect(res.statusCode).toBe(200)
    expect(service.logs).toHaveBeenCalledWith(50)

    await call(handler, request({ url: '/moss-session-sync/logs?limit=99999' }))
    expect(service.logs).toHaveBeenCalledWith(500)

    await call(handler, request({ url: '/moss-session-sync/logs?limit=garbage' }))
    expect(service.logs).toHaveBeenCalledWith(200)

    const refused = await call(handler, request({ method: 'POST' }))
    expect(refused.statusCode).toBe(405)
  })

  it('answers 500 when the log read fails', async () => {
    const { webServer } = fakeWebServer()
    const service = fakeService({ logs: vi.fn(() => Promise.reject(new Error('log read fault'))) })
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === LOGS_PATH)![0].handler

    const res = await call(handler, request())
    expect(res.statusCode).toBe(500)
    expect(json(res)).toEqual({ error: 'log read fault' })
  })

  it('previews and resolves one session conflict', async () => {
    const view = {
      id: 'session-abc', key: 'key', title: 'demo',
      running: false,
      localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp',
      local: { events: 2 }, remote: { events: 3 },
    }
    const service = fakeService({
      conflict: vi.fn(() => Promise.resolve(view)),
      resolveConflict: vi.fn(() => Promise.resolve(view)),
    })
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SESSIONS_PATH)![0].handler
    const url = `${SESSIONS_PATH}/session-abc/conflict`

    const preview = await call(handler, request({ url }))
    expect(preview.statusCode).toBe(200)
    expect(json(preview)).toEqual(view)
    expect(service.conflict).toHaveBeenCalledWith('session-abc')

    const resolved = await call(handler, request({
      method: 'POST', url, host: 'localhost:3080',
      body: JSON.stringify({ choice: 'cloud', localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp' }),
    }))
    expect(resolved.statusCode).toBe(200)
    expect(service.resolveConflict).toHaveBeenCalledWith('session-abc', {
      choice: 'cloud', localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp',
    })

    expect((await call(handler, request({ method: 'PUT', url }))).statusCode).toBe(405)
    expect((await call(handler, request({
      method: 'POST', url, host: 'localhost:3080', body: '{"choice":"local"}',
    }))).statusCode).toBe(400)
  })

  it('answers pending images and accepts image decisions on sync-now', async () => {
    const images = {
      sessions: [{
        sessionId: 'session-abc', title: 'demo', images: [{
          attachmentId: 'sha256:a', mediaType: 'image/png', bytes: 10, placeholderBytes: 20,
          width: 1, height: 1, originalAvailable: true, sessionIds: ['session-abc'],
        }],
      }],
    }
    const service = fakeService({ pendingImages: vi.fn(() => Promise.resolve(images)) })
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const pending = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === ATTACHMENTS_PENDING_PATH)![0].handler
    expect(json(await call(pending, request()))).toEqual(images)
    expect((await call(pending, request({ method: 'POST' }))).statusCode).toBe(405)

    const syncNow = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === SYNC_NOW_PATH)![0].handler
    const body = JSON.stringify({ imageDecisions: { 'sha256:a': 'original', 'sha256:b': 'placeholder' } })
    expect((await call(syncNow, request({ method: 'POST', host: 'localhost:3080', body }))).statusCode).toBe(200)
    expect(service.syncNow).toHaveBeenLastCalledWith({ 'sha256:a': 'original', 'sha256:b': 'placeholder' })

    const invalid = await call(syncNow, request({
      method: 'POST', host: 'localhost:3080', body: JSON.stringify({ imageDecisions: { 'sha256:a': 'bogus' } }),
    }))
    expect(invalid.statusCode).toBe(400)
    expect(service.syncNow).toHaveBeenCalledTimes(1)
  })

  it('serves only whitelisted pending-image previews', async () => {
    const id = `sha256:${'a'.repeat(64)}`
    const service = fakeService({
      attachmentPreview: vi.fn((requested: string, variant: string) => Promise.resolve(
        requested === id && variant === 'original' ? { bytes: new Uint8Array([1, 2, 3]), mediaType: 'image/png' } : undefined,
      )),
    })
    const { webServer } = fakeWebServer()
    registerSessionSyncRoutes(webServer, service)
    const handler = (webServer.register as ReturnType<typeof vi.fn>).mock.calls
      .find(call => (call[0] as { path: string }).path === ATTACHMENTS_PREVIEW_PATH)![0].handler
    const binaryResponse = () => {
      const res = {
        statusCode: 0, body: Buffer.alloc(0), headers: {} as Record<string, string>,
        writeHead(code: number, headers: Record<string, string>) {
          res.statusCode = code
          res.headers = headers
        },
        end(chunk: Uint8Array) { res.body = Buffer.from(chunk) },
      }
      return res
    }

    const ok = binaryResponse()
    await handler(request({ url: `${ATTACHMENTS_PREVIEW_PATH}/${id}?variant=original` }), ok as never)
    expect(ok.statusCode).toBe(200)
    expect(ok.body).toEqual(Buffer.from([1, 2, 3]))
    expect(ok.headers['content-type']).toBe('image/png')
    expect(ok.headers['cache-control']).toBe('no-store')
    expect(service.attachmentPreview).toHaveBeenCalledWith(id, 'original')

    const missing = binaryResponse()
    await handler(request({ url: `${ATTACHMENTS_PREVIEW_PATH}/${id}?variant=placeholder` }), missing as never)
    expect(missing.statusCode).toBe(404)

    const invalid = binaryResponse()
    await handler(request({ url: `${ATTACHMENTS_PREVIEW_PATH}/not-an-id?variant=original` }), invalid as never)
    expect(invalid.statusCode).toBe(400)
    expect(service.attachmentPreview).toHaveBeenCalledTimes(2)
  })
})
