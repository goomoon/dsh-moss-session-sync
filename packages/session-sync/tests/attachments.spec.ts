import { describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SESSION_FORMAT_VERSION, SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'
import {
  DECISIONS_PATH, PLACEHOLDER_ID, PLACEHOLDER_PNG, attachmentRepoPath, collectImageRefs,
  installLocalAttachmentObject, isPlaceholderRef, parseAttachmentDecisions, placeholderRef,
  rewriteImageRefs, serializeAttachmentDecisions,
} from '../src/attachments.ts'
import type { ImageRef } from '../src/attachments.ts'
import { AttachmentConfirmationRequiredError, ensureLocalAttachments, prepareExportSession } from '../src/engine.ts'
import type { SyncEngineDeps, SyncFilesystem } from '../src/engine.ts'
import type { PortableSession } from '../src/format.ts'

const original: ImageRef = {
  attachmentId: `sha256:${'c'.repeat(64)}`, mediaType: 'image/png', bytes: 3,
  width: 100, height: 50, name: 'photo.png',
}
const other: ImageRef = {
  attachmentId: `sha256:${'d'.repeat(64)}`, mediaType: 'image/jpeg', bytes: 5,
  width: 20, height: 10, name: 'other.jpg',
}

const events: SessionEvent[] = [
  { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } } as SessionEvent,
  {
    type: 'user/message', seq: 1, time: 2,
    data: { content: [{ type: 'image', attachment: original }, { type: 'text', text: 'look' }], role: 'user' },
  } as unknown as SessionEvent,
  {
    type: 'tool/result', seq: 2, time: 3,
    data: { content: [{ type: 'image', attachment: other }] },
  } as unknown as SessionEvent,
  { type: 'turn/end', seq: 3, time: 4, data: { turn: 1, reason: { kind: 'completed' } } } as SessionEvent,
]

function graph() {
  const repo = new Map<string, Uint8Array>()
  const local = new Map<string, Uint8Array>()
  const warnings: string[] = []
  const fs = {
    async readRepoBytes(rel: string) { return repo.get(rel) },
    async writeRepoBytes(rel: string, bytes: Uint8Array) { repo.set(rel, new Uint8Array(bytes)) },
    async readLocalAttachment(id: string) { return local.get(id) },
    async writeLocalAttachment(id: string, bytes: Uint8Array) { local.set(id, new Uint8Array(bytes)) },
  } as unknown as SyncFilesystem
  const deps = { fs, logger: { warn: (message: string) => { warnings.push(message) } } } as unknown as SyncEngineDeps
  return { deps, repo, local, warnings }
}

function portable(list: SessionEvent[] = events): PortableSession {
  const meta: SessionHeader = {
    version: SESSION_FORMAT_VERSION, id: SessionId('session-attachment'), createdAt: 1,
    cwd: '/work/demo', isSeeded: false, delegationDepth: 0,
  }
  return { meta, inheritedEventCount: SessionLogOffset(0), events: list }
}

describe('attachment helpers', () => {
  it('builds a placeholder that keeps the original identity and dimensions', () => {
    const placeholder = placeholderRef(original)
    expect(isPlaceholderRef(placeholder)).toBe(true)
    expect(placeholder).toMatchObject({
      attachmentId: PLACEHOLDER_ID, mediaType: 'image/png', width: 480, height: 270,
      name: 'photo.png', originalAttachmentId: original.attachmentId,
      originalDimensions: { width: 100, height: 50 },
      bytes: PLACEHOLDER_PNG.byteLength,
    })
    expect(placeholderRef(placeholder).originalAttachmentId).toBe(original.attachmentId)
  })

  it('collects distinct images from nested event data and rewrites only mapped refs', () => {
    expect(collectImageRefs(events).map(ref => ref.attachmentId)).toEqual([original.attachmentId, other.attachmentId])
    const replacement = placeholderRef(original)
    const next = rewriteImageRefs(events, new Map([[original.attachmentId, replacement]]))
    expect(collectImageRefs(next)[0]).toEqual(replacement)
    expect(collectImageRefs(next)[1]).toEqual(other)
    expect(rewriteImageRefs(events, new Map())).toEqual(events)
  })

  it('round-trips decisions and ignores malformed registries', () => {
    const serialized = serializeAttachmentDecisions({
      version: 1, images: { [original.attachmentId]: { mode: 'original' }, [other.attachmentId]: { mode: 'placeholder' } },
    })
    expect(parseAttachmentDecisions(serialized).images).toEqual({
      [original.attachmentId]: { mode: 'original' }, [other.attachmentId]: { mode: 'placeholder' },
    })
    expect(parseAttachmentDecisions('not json')).toEqual({ version: 1, images: {} })
    expect(parseAttachmentDecisions(JSON.stringify({ images: { x: { mode: 'invalid' } } }))).toEqual({ version: 1, images: {} })
  })

  it('creates deterministic repo paths without trusting a path prefix', () => {
    expect(attachmentRepoPath(original.attachmentId)).toBe(`attachments/objects/cc/${'c'.repeat(64)}`)
    expect(attachmentRepoPath(PLACEHOLDER_ID)).toContain('attachments/objects/')
    expect(DECISIONS_PATH).toBe('attachments/decisions.json')
  })
})

describe('prepareExportSession', () => {
  it('refuses to export an undecided image instead of defaulting to placeholder', async () => {
    const world = graph()
    const input = portable()
    const failure = await prepareExportSession(world.deps, input, { version: 1, images: {} }, [])
      .then(() => undefined, (error: unknown) => error)
    expect(failure).toBeInstanceOf(AttachmentConfirmationRequiredError)
    expect((failure as AttachmentConfirmationRequiredError).refs.map(ref => ref.attachmentId))
      .toEqual([original.attachmentId, other.attachmentId])
    expect(world.repo.size).toBe(0)
  })

  it('replaces only the image the user chose to send as a placeholder', async () => {
    const world = graph()
    world.local.set(original.attachmentId, new Uint8Array([1, 2, 3]))
    const result = await prepareExportSession(world.deps, portable(), {
      version: 1, images: {
        [original.attachmentId]: { mode: 'original' },
        [other.attachmentId]: { mode: 'placeholder' },
      },
    }, [])
    expect(collectImageRefs(result.events)[0]).toEqual(original)
    expect(world.repo.get(attachmentRepoPath(original.attachmentId))).toEqual(new Uint8Array([1, 2, 3]))
    const placeholder = collectImageRefs(result.events)[1]!
    expect(placeholder).toMatchObject({
      attachmentId: PLACEHOLDER_ID, originalAttachmentId: other.attachmentId,
      originalDimensions: { width: 20, height: 10 },
    })
    expect(world.repo.get(attachmentRepoPath(PLACEHOLDER_ID))).toEqual(new Uint8Array(PLACEHOLDER_PNG))
  })

  it('preserves images already stored in the repo without asking again', async () => {
    const world = graph()
    world.repo.set(attachmentRepoPath(original.attachmentId), new Uint8Array([9]))
    world.repo.set(attachmentRepoPath(other.attachmentId), new Uint8Array([8]))
    const result = await prepareExportSession(world.deps, portable(), { version: 1, images: {} }, [])
    expect(collectImageRefs(result.events)[0]).toEqual(original)
    expect(collectImageRefs(result.events)[1]).toEqual(other)
  })

  it('keeps asking when the chosen original is missing instead of silently using a placeholder', async () => {
    const world = graph()
    const errors: string[] = []
    await expect(prepareExportSession(world.deps, portable(), {
      version: 1, images: {
        [original.attachmentId]: { mode: 'original' },
        [other.attachmentId]: { mode: 'placeholder' },
      },
    }, errors)).rejects.toBeInstanceOf(AttachmentConfirmationRequiredError)
    expect(errors).toEqual([])
    expect(world.warnings).toEqual([])
  })

  it('leaves refs untouched when binary repo support is unavailable', async () => {
    const unavailable = {
      async readRepoBytes() { return undefined },
      async readLocalAttachment() { return undefined },
    } as unknown as SyncFilesystem
    const deps = { fs: unavailable, logger: { warn: () => undefined } } as unknown as SyncEngineDeps
    const input = portable()
    await expect(prepareExportSession(deps, input, { version: 1, images: {} }, [])).resolves.toBe(input)
  })
})

describe('ensureLocalAttachments', () => {
  it('copies repo originals and the placeholder into the local store', async () => {
    const world = graph()
    world.repo.set(attachmentRepoPath(original.attachmentId), new Uint8Array([4, 5]))
    const placeholder = placeholderRef(other)
    await ensureLocalAttachments(world.deps, [
      ...events,
      {
        type: 'tool/result', seq: 4, time: 5,
        data: { content: [{ type: 'image', attachment: placeholder }] },
      } as unknown as SessionEvent,
    ])
    expect(world.local.get(original.attachmentId)).toEqual(new Uint8Array([4, 5]))
    expect(world.local.get(PLACEHOLDER_ID)).toEqual(new Uint8Array(PLACEHOLDER_PNG))
  })

  it('warns when an original referenced by the session is absent from the repo', async () => {
    const world = graph()
    await ensureLocalAttachments(world.deps, events)
    expect(world.warnings).toHaveLength(2)
    expect(world.warnings[0]).toContain('missing from the repo')
  })
})


describe('installLocalAttachmentObject', () => {
  async function withStore(run: (root: string) => Promise<void>): Promise<void> {
    const root = await mkdtemp(join(tmpdir(), 'dsh-sync-attachments-'))
    try {
      await run(root)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  }

  function objectPath(root: string, ref: ImageRef): string {
    const sha = ref.attachmentId.slice('sha256:'.length)
    return join(root, sha.slice(0, 2), sha)
  }

  it('reuses an existing read-only object with identical bytes', async () => {
    await withStore(async (root) => {
      const target = objectPath(root, original)
      await mkdir(join(target, '..'), { recursive: true })
      await writeFile(target, new Uint8Array([1, 2, 3]), { mode: 0o444 })
      await expect(installLocalAttachmentObject(root, original.attachmentId, new Uint8Array([1, 2, 3])))
        .resolves.toBeUndefined()
      expect(new Uint8Array(await readFile(target))).toEqual(new Uint8Array([1, 2, 3]))
    })
  })

  it('atomically replaces a read-only object with different bytes', async () => {
    await withStore(async (root) => {
      const target = objectPath(root, original)
      await mkdir(join(target, '..'), { recursive: true })
      await writeFile(target, new Uint8Array([1, 2]), { mode: 0o444 })
      await expect(installLocalAttachmentObject(root, original.attachmentId, new Uint8Array([9, 8, 7])))
        .resolves.toBeUndefined()
      expect(new Uint8Array(await readFile(target))).toEqual(new Uint8Array([9, 8, 7]))
      expect((await stat(target)).mode & 0o777).toBe(0o444)
    })
  })
})
