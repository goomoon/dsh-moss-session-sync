/**
 * Selection tree projection: the Sync settings page's "selection" view —
 * workspaces → sessions, plus the pending list of repo workspaces whose name
 * no local workspace carries. Pure and total over data the caller has already
 * read, so the grouping rules stay testable without a worktree, a registry, or
 * session logs.
 *
 * Two sources feed one tree. The repo snapshot (`sync.json`) is authoritative
 * for a session's workspace key, workspace name, and provenance; a session
 * this machine selected but has not published yet has no entry there, so it is
 * grouped by the local workspace that holds it. When a locally added session's
 * workspace name matches exactly one repo group, it joins that group rather
 * than forking a second group with the same name.
 *
 * `matched` / `matches` are derived from the local workspace titles alone:
 * a repo group with no local carrier (0) or several (more than 1) cannot be
 * imported, which is what puts its sessions on the pending list. Matching is
 * by exactly-equal title — a renamed workspace simply does not match.
 *
 * @module dsh-moss-session-sync/selection
 */
import type { SessionSyncRecord, SyncSelectionEntry } from './format.ts';
import type { SessionSyncSelectionView } from './api.ts';
/** Everything the tree projection reads. */
export interface SelectionTreeInput {
    /** The repo snapshot's entries (`sync.json`). */
    entries: readonly SyncSelectionEntry[];
    /** This machine's own selection ids. */
    localIds: readonly string[];
    /** Every local workspace title (duplicates allowed — they make a match ambiguous). */
    workspaceTitles: readonly string[];
    /** Sessions this machine actually holds. */
    heldIds: ReadonlySet<string>;
    /** Titles read from the projection cache for the sessions this machine holds. */
    localTitles: ReadonlyMap<string, string>;
    /** Local workspace title per locally selected session that has no repo entry yet. */
    localPlacement: ReadonlyMap<string, string>;
    /** Every stored record for one session. */
    records: (id: string) => readonly SessionSyncRecord[];
}
/**
 * Project the selection tree.
 * @param input - the repo snapshot, the local selection, and the local facts.
 * @returns the view the settings page renders.
 */
export declare function buildSelectionView(input: SelectionTreeInput): SessionSyncSelectionView;
