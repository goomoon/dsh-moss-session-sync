import { describe, expect, it } from 'vitest'
import { SESSION_FORMAT_VERSION, SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'
import {
  ConflictBlockedError, ConflictChangedError, buildSessionConflict, conflictFingerprint, latestCompleteTurn,
  readSessionConflict, resolveSessionConflict,
} from '../src/conflict.ts'
import { conflictRepoPath, parsePortableSession, serializePortableSession, sessionRepoPath } from '../src/format.ts'
import type { PortableSession } from '../src/format.ts'
import type { SyncEngineDeps, SyncFilesystem, SyncGit, SyncPersistence } from '../src/engine.ts'
import { DEFAULT_BRANCH, DEFAULT_INTERVAL_MINUTES } from '../src/settings.ts'

const ID = SessionId('session-conflict-1')
const OTHER = SessionId('session-conflict-2')
const KEY = 'ws-a'
const HOST = 'test-host'

function session(id: SessionId, user: string, assistant: string, count = 1): PortableSession {
  const events: SessionEvent[] = []
  for (let index = 0; index < count; index += 1) {
    const turn = index + 1
    events.push({ type: 'turn/start', seq: events.length, time: turn * 100, data: { turn } } as SessionEvent)
    events.push({
      type: 'user/message', seq: events.length, time: turn * 100 + 1,
      data: {
        content: [{ type: 'text', text: index === count - 1 ? user : `user-${turn}` }],
        source: { kind: 'user' }, role: 'user', id: `user-${turn}`,
      },
      surfaceOp: 'append',
    } as unknown as SessionEvent)
    events.push({
      type: 'assistant/message', seq: events.length, time: turn * 100 + 2,
      data: {
        turn, step: 1,
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: index === count - 1 ? assistant : `assistant-${turn}` }],
          source: { kind: 'model', provider: 'p', model: 'm' }, id: `assistant-${turn}`,
        },
      },
      surfaceOp: 'append',
    } as unknown as SessionEvent)
    events.push({
      type: 'turn/end', seq: events.length, time: turn * 100 + 3,
      data: { turn, reason: { kind: 'completed' } },
    } as SessionEvent)
  }
  const meta: SessionHeader = {
    version: SESSION_FORMAT_VERSION, id, createdAt: 1, cwd: '/work/demo', isSeeded: false, delegationDepth: 0,
  }
  return { meta, inheritedEventCount: SessionLogOffset(0), events }
}

class FakePersistence implements Pick<SyncPersistence, 'inspect' | 'replace'> {
  sessions = new Map<string, PortableSession>()
  replaced: string[] = []
  async inspect(id: SessionId) {
    const stored = this.sessions.get(String(id))
    return stored === undefined ? undefined : { ...stored, events: [...stored.events] }
  }
  async replace(value: PortableSession): Promise<void> {
    this.replaced.push(String(value.meta.id))
    this.sessions.set(String(value.meta.id), { ...value, events: [...value.events] })
  }
}

class FakeFs implements SyncFilesystem {
  readonly hostname = HOST
  files = new Map<string, string>()
  deleted: string[] = []
  async readRepoFile(rel: string) { return this.files.get(rel) }
  async writeRepoFile(rel: string, content: string) { this.files.set(rel, content) }
  async deleteRepoFile(rel: string) {
    const had = this.files.delete(rel)
    if (had) this.deleted.push(rel)
    return had
  }
  async deleteRepoDir(_rel: string) { return false }
  async listDirs(_rel: string) { return [] }
  async listFiles(rel: string) {
    const prefix = `${rel}/`
    return [...this.files.keys()]
      .filter(key => key.startsWith(prefix))
      .map(key => key.slice(prefix.length))
      .filter(name => !name.includes('/'))
  }
  async readState() { return undefined }
  async writeState() {}
  async readLocalSelection() { return undefined }
  async writeLocalSelection() {}
}

class FakeGit implements SyncGit {
  calls: string[] = []
  failAt?: string
  private step(name: string) {
    this.calls.push(name)
    if (this.failAt === name) throw new Error(`${name} failed`)
  }
  async ensure() { this.step('ensure') }
  async fetch() { this.step('fetch') }
  async resetHard() { this.step('resetHard') }
  async addAll() { this.step('addAll') }
  async commit(message: string) { this.step(`commit:${message}`) }
  async push() { this.step('push') }
}

function setup(): {
  deps: SyncEngineDeps
  persistence: FakePersistence
  fs: FakeFs
  git: FakeGit
  local: PortableSession
  remote: PortableSession
  conflictPath: string
  otherConflict: string
} {
  const local = session(ID, 'local user latest', 'local assistant latest')
  const remote = session(ID, 'cloud user latest', 'cloud assistant latest')
  const other = session(OTHER, 'other local', 'other remote')
  const persistence = new FakePersistence()
  persistence.sessions.set(String(ID), local)
  const fs = new FakeFs()
  const conflictPath = conflictRepoPath(KEY, ID, 'home-host')
  const otherConflict = conflictRepoPath(KEY, OTHER, 'home-host')
  fs.files.set(sessionRepoPath(KEY, ID), serializePortableSession(remote, KEY))
  fs.files.set(conflictPath, serializePortableSession(remote, KEY))
  fs.files.set(otherConflict, serializePortableSession(other, KEY))
  const git = new FakeGit()
  const deps: SyncEngineDeps = {
    settings: {
      enabled: true,
      remote: 'git@example.com:x/y.git',
      branch: DEFAULT_BRANCH,
      intervalMinutes: DEFAULT_INTERVAL_MINUTES,
      cleanup: { enabled: false, periodHours: 24, keepCommits: 200 },
    },
    persistence: persistence as unknown as SyncPersistence,
    fs,
    git,
    logger: { warn: () => undefined },
  }
  return { deps, persistence, fs, git, local, remote, conflictPath, otherConflict }
}

describe('latestCompleteTurn', () => {
  it('reads the last complete turn and ignores a trailing incomplete turn', () => {
    const full = session(ID, 'latest question', 'latest answer', 2)
    const events = [
      ...full.events,
      { type: 'turn/start', seq: full.events.length, time: 999, data: { turn: 3 } } as SessionEvent,
    ]
    expect(latestCompleteTurn(events)).toMatchObject({
      turn: 2, userText: 'latest question', assistantText: 'latest answer', outcome: 'completed',
    })
    expect(latestCompleteTurn(events)?.endedAt).toBe(new Date(203).toISOString())
  })
})

describe('conflict preview', () => {
  it('reads two divergent versions with separate fingerprints and latest turns', async () => {
    const world = setup()
    const view = await readSessionConflict(world.deps, KEY, ID)
    expect(view).toMatchObject({
      id: String(ID),
      key: KEY,
      local: { events: 4, latestTurn: { userText: 'local user latest', assistantText: 'local assistant latest' } },
      remote: { events: 4, latestTurn: { userText: 'cloud user latest', assistantText: 'cloud assistant latest' } },
    })
    expect(view.localFingerprint).not.toBe(view.remoteFingerprint)
    expect(view.localFingerprint).toBe(conflictFingerprint(world.local, KEY))
  })

  it('reports a missing local session as blocked', async () => {
    const world = setup()
    world.persistence.sessions.delete(String(ID))
    await expect(readSessionConflict(world.deps, KEY, ID)).rejects.toThrow('本机没有这个会话的本地记录')
  })

  it('reports a missing cloud artifact as blocked', async () => {
    const world = setup()
    world.fs.files.delete(sessionRepoPath(KEY, ID))
    await expect(readSessionConflict(world.deps, KEY, ID)).rejects.toThrow('云端没有这个会话的记录')
  })

  it('marks a running session in the preview and refuses to resolve it', async () => {
    const world = setup()
    world.deps.isSessionRunning = () => true
    const view = await readSessionConflict(world.deps, KEY, ID)
    expect(view.running).toBe(true)
    await expect(resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'cloud',
      localFingerprint: conflictFingerprint(world.local, KEY),
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })).rejects.toBeInstanceOf(ConflictBlockedError)
    expect(world.git.calls).toEqual([])
    expect(world.persistence.replaced).toEqual([])
  })

  it('defaults a direct build to not running', () => {
    const local = session(ID, 'a', 'b')
    const remote = session(ID, 'c', 'd')
    expect(buildSessionConflict(KEY, ID, local, remote).running).toBe(false)
    expect(buildSessionConflict(KEY, ID, local, remote, true).running).toBe(true)
  })
})

describe('session conflict resolution', () => {
  it('keeps the whole local version, cleans only this session conflicts, and commits', async () => {
    const world = setup()
    await resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'local',
      localFingerprint: conflictFingerprint(world.local, KEY),
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })

    expect(world.persistence.replaced).toEqual([])
    const stored = parsePortableSession(world.fs.files.get(sessionRepoPath(KEY, ID))!, '')
    const reply = (stored.events[2]!.data as { message: { content: Array<{ text: string }> } }).message.content[0]!.text
    expect(reply).toBe('local assistant latest')
    expect(world.fs.files.has(world.conflictPath)).toBe(false)
    expect(world.fs.files.has(world.otherConflict)).toBe(true)
    expect(world.git.calls).toEqual([
      'ensure', 'fetch', 'resetHard', 'addAll', 'commit:resolve session sync conflict', 'push',
    ])
  })

  it('keeps the whole cloud version by replacing local storage and removes conflict copies', async () => {
    const world = setup()
    await resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'cloud',
      localFingerprint: conflictFingerprint(world.local, KEY),
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })

    expect(world.persistence.replaced).toEqual([String(ID)])
    expect(world.persistence.sessions.get(String(ID))!.events).toEqual(world.remote.events)
    expect(world.fs.files.has(world.conflictPath)).toBe(false)
    expect(world.fs.files.has(world.otherConflict)).toBe(true)
    expect(world.git.calls.at(-1)).toBe('push')
  })

  it('refuses a stale preview before changing anything', async () => {
    const world = setup()
    await expect(resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'local',
      localFingerprint: 'stale',
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })).rejects.toBeInstanceOf(ConflictChangedError)
    expect(world.persistence.replaced).toEqual([])
    expect(world.fs.files.has(world.conflictPath)).toBe(true)
    expect(world.git.calls).toEqual(['ensure', 'fetch', 'resetHard'])
  })

  it('blocks the cloud choice when the deployment has no safe local replacement', async () => {
    const world = setup()
    const persistence = world.deps.persistence as { replace?: unknown }
    persistence.replace = undefined
    await expect(resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'cloud',
      localFingerprint: conflictFingerprint(world.local, KEY),
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })).rejects.toThrow('当前版本不支持自动覆盖本机会话')
    expect(world.fs.files.has(world.conflictPath)).toBe(true)
  })

  it('propagates a failed push and restores the repo worktree', async () => {
    const world = setup()
    world.git.failAt = 'push'
    await expect(resolveSessionConflict(world.deps, {
      key: KEY,
      id: ID,
      choice: 'local',
      localFingerprint: conflictFingerprint(world.local, KEY),
      remoteFingerprint: conflictFingerprint(world.remote, KEY),
    })).rejects.toThrow('push failed')
    expect(world.git.calls.slice(-3)).toEqual(['push', 'fetch', 'resetHard'])
  })
})

describe('buildSessionConflict', () => {
  it('uses the local title first and falls back to the session id', () => {
    const local = session(ID, 'a', 'b')
    const remote = session(ID, 'c', 'd')
    expect(buildSessionConflict(KEY, ID, local, remote).title).toBe(String(ID))
    const withTitle = {
      ...local,
      events: [
        ...local.events,
        {
          type: 'session/title', seq: local.events.length, time: 999,
          data: { title: 'My title', messageSeqs: [], source: { kind: 'user' } },
        } as unknown as SessionEvent,
      ],
    }
    expect(buildSessionConflict(KEY, ID, withTitle, remote).title).toBe('My title')
  })
})
