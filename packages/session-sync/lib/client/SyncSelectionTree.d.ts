/**
 * The synced-session collection tree: the read-only workspace → session view of
 * the shared selection, built to the sidebar session tree's anatomy (32px
 * session rows, a 16px leading slot, a trailing relative time that yields to
 * the row's "…" menu on hover, a 34px workspace row whose folder glyph swaps to
 * the expand arrow, and the same 0.5px-free hover-fill language).
 *
 * The tree is deliberately read-only: a session joins the selection from the
 * sidebar row's "…" menu, and a row's verbs are viewing its sync records,
 * removing it from the sync set, and deleting it. Workspaces the repo records
 * but this machine cannot resolve appear in place as unmatched groups — the remedy is creating a
 * same-named workspace, so the group names the situation and states the remedy
 * instead of offering a binding action.
 *
 * `selection.pending` is the host's projection of exactly those unmatched
 * groups, so it is not rendered as a second list: one workspace appears once,
 * with its sessions, its warning, and the remedy.
 *
 * Every color resolves through a `--dsw-alias-*` token, and the primitives used
 * here (icons, StateDot, Menu, Tag, relativeTime) are the same ones the sidebar
 * tree renders with, so the two surfaces cannot drift apart by plugin-local
 * restyling.
 *
 * @module dsh-moss-session-sync/client/SyncSelectionTree
 */
import type { SessionSyncSelectionView } from '../api.ts';
import type { en } from './locales.ts';
/** The section's bound translate. */
type Translate = (key: keyof typeof en, params?: Record<string, unknown>) => string;
/** Injected dependencies of {@link SyncSelectionTree}. */
export interface SyncSelectionTreeProps {
    /** The shared selection, already loaded. */
    selection: SessionSyncSelectionView;
    /** Session id whose 关闭同步 write is in flight, if any. */
    closing: string | null;
    /** Remove one session from the shared selection, keeping its local logs. */
    onRemoveSync: (id: string, displayTitle: string) => void;
    /** Delete one session (locally and, when selected, across synced machines). */
    onDeleteSession: (id: string, displayTitle: string) => void;
    /** Open the per-session sync records dialog. */
    onOpenRecords: (id: string, displayTitle: string) => void;
    /** Section copy. */
    t: Translate;
}
/**
 * Render the collection tree.
 * @param props - the loaded selection, the in-flight session, its row actions, and copy.
 * @returns the empty state, or the workspace groups with their session rows.
 */
export declare function SyncSelectionTree({ selection, closing, onRemoveSync, onDeleteSession, onOpenRecords, t, }: SyncSelectionTreeProps): import("react").JSX.Element;
export {};
