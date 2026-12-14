/**
 * Cycle log for session sync: append-only JSONL records under one file per
 * local calendar day (`sync-YYYY-MM-DD.jsonl`), pruned to a rolling retention
 * window (3 days by default) whenever the log is appended or read. Records
 * describe one sync cycle's lifecycle — start, success (with counters and
 * contained failures), or failure (with the cycle-level error) — so the
 * settings page can show the recent history behind the status line.
 * @module dsh-moss-session-sync/log
 */
/** Lifecycle stage of the cycle a record belongs to. */
export type SyncLogKind = 'start' | 'success' | 'failure';
/** One sync-log record (one line of one day file). */
export interface SyncLogEntry {
    /** ISO-8601 instant the record was written. */
    time: string;
    /** Cycle stage. */
    kind: SyncLogKind;
    /** Cycle duration in milliseconds (success and failure records). */
    durationMs?: number;
    /** Sessions imported by the completed cycle (success). */
    imported?: number;
    /** Sessions whose repo artifact the completed cycle updated (success). */
    pushed?: number;
    /** Permanent deletion tombstones known after the cycle (success). */
    tombstones?: number;
    /** Local sessions deleted after their tombstones were applied (success). */
    localDeleted?: number;
    /** Local sessions waiting for the user to close before deletion (success). */
    localDeletePending?: number;
    /** Tombstoned sessions' repo artifacts deleted by the completed cycle (success). */
    deleted?: number;
    /** Repo artifacts the completed cycle retired because the selection dropped them (success). */
    deletedUnselected?: number;
    /** Repo selection entries the completed cycle mirrored into this machine's selection (success). */
    adopted?: number;
    /** Local entries the completed cycle removed because the repo's selection dropped them (success). */
    dropped?: number;
    /** Repo workspaces whose selected sessions the cycle could not place locally (success). */
    pending?: number;
    /** Commits the git-space cleanup dropped right after the cycle (success). */
    cleanupDropped?: number;
    /** Conflict-copy paths the completed cycle wrote (success). */
    conflicts?: string[];
    /** Contained per-session failure messages (success). */
    errors?: string[];
    /** Cycle-level failure message (failure). */
    error?: string;
}
/** Rolling retention window for sync log files, in calendar days. */
export declare const SYNC_LOG_RETENTION_DAYS = 3;
/**
 * Append-only cycle log under one directory, with a rolling retention window.
 * Day files make the window cheap to enforce: pruning only has to compare
 * file names against the cutoff day.
 */
export declare class SyncLog {
    private readonly dir;
    private readonly retentionDays;
    private readonly now;
    /**
     * @param dir - log directory (created on first append).
     * @param retentionDays - calendar days kept (today plus the previous days).
     * @param now - clock override for tests.
     */
    constructor(dir: string, retentionDays?: number, now?: () => Date);
    /** Append one record to today's file, then enforce the retention window. */
    append(entry: SyncLogEntry): Promise<void>;
    /**
     * Delete log files outside the retention window. A missing directory is
     * the healthy empty state; unrecognized files are left alone.
     */
    prune(): Promise<void>;
    /**
     * Read recent records, newest first, bounded by `limit`. Malformed lines
     * are skipped, never fatal; the read prunes the window first so expired
     * days never contribute records.
     * @param limit - maximum record count.
     * @returns the newest records within the window.
     */
    read(limit?: number): Promise<SyncLogEntry[]>;
    /** Prune without failing: retention is best-effort next to the access it guards. */
    private pruneQuiet;
    /** Today's log file absolute path. */
    private dayFilePath;
}
