import type { SessionEvent } from '@deepseek-ai/dsh-session';
/** DSH image media types accepted by the attachment service. */
export type ImageMediaType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
/** Structural image attachment reference used in session event content. */
export interface ImageRef {
    attachmentId: string;
    mediaType: ImageMediaType;
    bytes: number;
    width: number;
    height: number;
    name?: string;
    originalDimensions?: {
        width: number;
        height: number;
    };
    /** Original content id, set only on a sync placeholder so it can be matched to its source image. */
    originalAttachmentId?: string;
}
/** A user's choice for one source image. */
export interface AttachmentDecision {
    mode: 'original' | 'placeholder';
}
/** Repo-stored image decisions, keyed by original attachment id. */
export interface AttachmentDecisions {
    version: 1;
    images: Record<string, AttachmentDecision>;
}
/** Repo-relative directory holding image objects. */
export declare const ATTACHMENTS_DIR = "attachments";
/** Repo-relative decision registry. */
export declare const DECISIONS_PATH = "attachments/decisions.json";
/** 480x270 placeholder PNG (1.9 kB) shipped as a base64 constant. */
export declare const PLACEHOLDER_PNG: Buffer<ArrayBuffer>;
/** Content id of the bundled placeholder image. */
export declare const PLACEHOLDER_ID: string;
/** Build the placeholder ref for one original image. */
export declare function placeholderRef(original: ImageRef): ImageRef;
/** Whether a ref points at the bundled placeholder. */
export declare function isPlaceholderRef(ref: ImageRef): boolean;
/** Every distinct image ref carried by one event list. */
export declare function collectImageRefs(events: readonly SessionEvent[]): ImageRef[];
/** Recursively replace image blocks whose attachment id has a mapping. */
export declare function rewriteImageRefs<T extends SessionEvent>(events: readonly T[], replacements: ReadonlyMap<string, ImageRef>): T[];
/** Parse the repo decision registry; an absent/malformed registry is empty. */
export declare function parseAttachmentDecisions(text: string | undefined): AttachmentDecisions;
/** Serialize the decision registry deterministically. */
export declare function serializeAttachmentDecisions(decisions: AttachmentDecisions): string;
/** Repo-relative path of one image object, mirroring the local object store. */
export declare function attachmentRepoPath(id: string): string;
/** Legacy repair-commit location some older session artifacts still reference. */
export declare function repairAttachmentRepoPath(id: string): string;
/**
 * Install one image object into the local content-addressed store.
 *
 * DSH stores objects read-only (0444), so opening an existing object for
 * writing fails with EACCES. An existing object with the right bytes is reused
 * as is; otherwise the bytes are staged beside the target and moved into place
 * atomically, which never requires opening the old read-only file for writing.
 */
export declare function installLocalAttachmentObject(root: string, id: string, content: Uint8Array): Promise<void>;
