/**
 * Image-attachment decisions and placeholder rendering helpers for session
 * sync. Placeholder bytes are a tiny valid PNG shipped with the plugin; every
 * placeholder ref shares that content hash while the original file name and
 * dimensions stay on the ref for display.
 * @module dsh-moss-session-sync/attachments
 */
import { createHash, randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { SessionEvent } from '@deepseek-ai/dsh-session'

/** DSH image media types accepted by the attachment service. */
export type ImageMediaType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'

/** Structural image attachment reference used in session event content. */
export interface ImageRef {
  attachmentId: string
  mediaType: ImageMediaType
  bytes: number
  width: number
  height: number
  name?: string
  originalDimensions?: { width: number; height: number }
  /** Original content id, set only on a sync placeholder so it can be matched to its source image. */
  originalAttachmentId?: string
}

/** A user's choice for one source image. */
export interface AttachmentDecision {
  mode: 'original' | 'placeholder'
}

/** Repo-stored image decisions, keyed by original attachment id. */
export interface AttachmentDecisions {
  version: 1
  images: Record<string, AttachmentDecision>
}

/** Repo-relative directory holding image objects. */
export const ATTACHMENTS_DIR = 'attachments'
/** Repo-relative decision registry. */
export const DECISIONS_PATH = 'attachments/decisions.json'

/** 480x270 placeholder PNG (1.9 kB) shipped as a base64 constant. */
export const PLACEHOLDER_PNG = Buffer.from(
  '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',
  'base64',
)

const PLACEHOLDER_SHA = createHash('sha256').update(PLACEHOLDER_PNG).digest('hex')
/** Content id of the bundled placeholder image. */
export const PLACEHOLDER_ID = `sha256:${PLACEHOLDER_SHA}`

/** Build the placeholder ref for one original image. */
export function placeholderRef(original: ImageRef): ImageRef {
  return {
    attachmentId: PLACEHOLDER_ID,
    mediaType: 'image/png',
    bytes: PLACEHOLDER_PNG.byteLength,
    width: 480,
    height: 270,
    ...original.name !== undefined ? { name: original.name } : {},
    originalAttachmentId: original.originalAttachmentId ?? original.attachmentId,
    ...original.originalDimensions !== undefined
      ? { originalDimensions: { ...original.originalDimensions } }
      : { originalDimensions: { width: original.width, height: original.height } },
  }
}

/** Whether a ref points at the bundled placeholder. */
export function isPlaceholderRef(ref: ImageRef): boolean {
  return ref.attachmentId === PLACEHOLDER_ID
}

function isImageRef(value: unknown): value is ImageRef {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return typeof record.attachmentId === 'string'
    && typeof record.mediaType === 'string'
    && typeof record.bytes === 'number'
    && typeof record.width === 'number'
    && typeof record.height === 'number'
}

/** Visit every image content block inside arbitrary event data. */
function visitImageBlocks(value: unknown, visit: (block: Record<string, unknown>, ref: ImageRef) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) visitImageBlocks(item, visit)
    return
  }
  if (typeof value !== 'object' || value === null) return
  const record = value as Record<string, unknown>
  if (record.type === 'image' && isImageRef(record.attachment)) {
    visit(record, record.attachment)
    return
  }
  for (const child of Object.values(record)) visitImageBlocks(child, visit)
}

/** Every distinct image ref carried by one event list. */
export function collectImageRefs(events: readonly SessionEvent[]): ImageRef[] {
  const byId = new Map<string, ImageRef>()
  for (const event of events) {
    visitImageBlocks(event, (_block, ref) => {
      if (!byId.has(ref.attachmentId)) byId.set(ref.attachmentId, ref)
    })
  }
  return [...byId.values()]
}

/** Recursively replace image blocks whose attachment id has a mapping. */
export function rewriteImageRefs<T extends SessionEvent>(
  events: readonly T[],
  replacements: ReadonlyMap<string, ImageRef>,
): T[] {
  if (replacements.size === 0) return [...events]
  const replace = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(replace)
    if (typeof value !== 'object' || value === null) return value
    const record = value as Record<string, unknown>
    if (record.type === 'image' && isImageRef(record.attachment)) {
      const replacement = replacements.get(record.attachment.attachmentId)
      return replacement === undefined ? record : { ...record, attachment: { ...replacement } }
    }
    let changed = false
    const next: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(record)) {
      const replaced = replace(child)
      next[key] = replaced
      if (replaced !== child) changed = true
    }
    return changed ? next : record
  }
  return events.map(event => replace(event) as T)
}

/** Parse the repo decision registry; an absent/malformed registry is empty. */
export function parseAttachmentDecisions(text: string | undefined): AttachmentDecisions {
  if (text === undefined) return { version: 1, images: {} }
  try {
    const parsed = JSON.parse(text) as unknown
    if (typeof parsed !== 'object' || parsed === null) return { version: 1, images: {} }
    const record = parsed as { images?: unknown }
    if (typeof record.images !== 'object' || record.images === null) return { version: 1, images: {} }
    const images: Record<string, AttachmentDecision> = {}
    for (const [id, value] of Object.entries(record.images as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue
      const mode = (value as { mode?: unknown }).mode
      if (mode === 'original' || mode === 'placeholder') images[id] = { mode }
    }
    return { version: 1, images }
  } catch {
    return { version: 1, images: {} }
  }
}

/** Serialize the decision registry deterministically. */
export function serializeAttachmentDecisions(decisions: AttachmentDecisions): string {
  const images = Object.fromEntries(Object.entries(decisions.images).sort(([a], [b]) => a.localeCompare(b)))
  return JSON.stringify({ version: 1, images }, null, 2) + '\n'
}

/** Repo-relative path of one image object, mirroring the local object store. */
export function attachmentRepoPath(id: string): string {
  const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id
  return `${ATTACHMENTS_DIR}/objects/${sha.slice(0, 2)}/${sha}`
}

/** Legacy repair-commit location some older session artifacts still reference. */
export function repairAttachmentRepoPath(id: string): string {
  const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id
  return `repair/attachments/v1/objects/${sha.slice(0, 2)}/${sha}`
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false
  }
  return true
}

/**
 * Install one image object into the local content-addressed store.
 *
 * DSH stores objects read-only (0444), so opening an existing object for
 * writing fails with EACCES. An existing object with the right bytes is reused
 * as is; otherwise the bytes are staged beside the target and moved into place
 * atomically, which never requires opening the old read-only file for writing.
 */
export async function installLocalAttachmentObject(
  root: string,
  id: string,
  content: Uint8Array,
): Promise<void> {
  const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id
  if (!/^[0-9a-f]{64}$/i.test(sha)) throw new Error(`Invalid image attachment id: ${id}`)
  const abs = join(root, sha.slice(0, 2), sha)
  await mkdir(dirname(abs), { recursive: true })

  let existing: Uint8Array | undefined
  try {
    existing = await readFile(abs)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (existing !== undefined && bytesEqual(existing, content)) return

  const temp = `${abs}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, content, { mode: 0o600, flag: 'wx' })
    await chmod(temp, 0o444)
    try {
      await rename(temp, abs)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (existing === undefined || (code !== 'EEXIST' && code !== 'EPERM' && code !== 'EACCES')) throw error
      // Windows refuses to replace a read-only destination; make the old file
      // writable just for the replacement, then put the read-only copy in place.
      await chmod(abs, 0o644)
      await rename(temp, abs)
    }
  } finally {
    await unlink(temp).catch(() => {})
  }
}
