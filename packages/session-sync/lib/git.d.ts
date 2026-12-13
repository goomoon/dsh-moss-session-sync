/**
 * Git transport for session sync: a thin, testable wrapper over the `git`
 * binary. Every command runs with a bounded timeout and a
 * first-use-accepting SSH command so an unattended clone of a new host key
 * records it into `~/.ssh/known_hosts` instead of prompting on stdin. The
 * repository is a pure sync medium: each cycle fetches, hard-resets the
 * worktree to the remote state, rewrites it from this machine's DSH truth,
 * then commits and pushes — so no git merge conflict can ever arise.
 *
 * Remote-touching commands (`ls-remote`, `fetch`, `push`) run through a
 * bounded retry with exponential backoff, so a transient transport failure
 * (a corrupted SSH packet, a dropped connection) no longer blanks a whole
 * cycle. The branch-existence probe runs once per cycle — `fetch` records
 * whether it actually fetched, and `resetHard` trusts that flag instead of
 * probing the remote a second time.
 *
 * Git-space cleanup lives here too: {@link GitRepository.truncateHistory}
 * rewrites the branch to its newest commits (preserving their trees and
 * metadata), {@link GitRepository.gc} prunes the dropped objects, and
 * {@link GitRepository.pushForce} publishes the truncated history through a
 * lease-guarded force push.
 * @module dsh-moss-session-sync/git
 */
/** Retry policy for remote-touching git commands. */
export interface GitRetryPolicy {
    /** Total attempts per command (1 disables retries). */
    attempts: number;
    /** Backoff base: the delay before retry n is `baseDelayMs * 2^(n-1)` with ±25% jitter. */
    baseDelayMs: number;
}
/** Default retry policy: up to two retries with exponential backoff. */
export declare const DEFAULT_GIT_RETRY: GitRetryPolicy;
/** A git command failed: exit code plus the captured stderr. */
export declare class GitError extends Error {
    /** Exit code of the failed command. */
    readonly code: number;
    /** @param command - the git argv that failed (for the message). */
    constructor(command: string, code: number, stderr: string);
}
/** A local git worktree under one directory. */
export declare class GitRepository {
    private readonly dir;
    private readonly retry;
    /**
     * Whether the most recent {@link fetch} actually fetched (a remote branch
     * existed). `resetHard` resets only when this is true — the engine calls
     * fetch immediately before it, so no second remote probe is needed.
     */
    private fetched;
    /**
     * @param dir - worktree directory (created by {@link ensure} when absent).
     * @param retry - retry policy for remote-touching commands.
     */
    constructor(dir: string, retry?: GitRetryPolicy);
    /**
     * Run one remote-touching command with the retry policy: a failed attempt
     * retries after an exponential, jittered backoff until the attempt budget
     * runs out. Non-git failures (missing binary, spawn faults) are never
     * retried.
     * @param args - git argv.
     * @returns the command output.
     */
    private runRemote;
    /** Jittered exponential backoff before retry `attempt` (1-based). */
    private backoffMs;
    /** Whether a `.git` directory exists at the worktree root. */
    exists(): Promise<boolean>;
    /**
     * Prepare the worktree. An absent worktree is initialized: the configured
     * URL becomes the `origin` remote, the configured branch is created
     * locally (a freshly fetched empty remote has no branch at all), and the
     * commit identity is set for the plugin's own commits. A present worktree
     * is reused and its `origin` is re-pointed to the configured URL, so a
     * `remote` edit in settings takes effect on the next cycle instead of
     * silently pushing to the old remote.
     * @param url - git remote URL.
     * @param branch - configured remote branch.
     */
    ensure(url: string, branch: string): Promise<void>;
    /** Point `origin` at the configured URL, creating the remote when absent. */
    private reconcileRemote;
    /**
     * Fetch the configured branch. An empty remote (no such ref) is a no-op,
     * not an error — the first push will create the branch. The ref existence
     * probe keeps this decision independent of git's localized stderr. The
     * fetch records its own outcome so {@link resetHard} resets exactly when a
     * fetch actually ran.
     * @param branch - remote branch to fetch.
     */
    fetch(branch: string): Promise<void>;
    /** Whether the remote already carries the configured branch. */
    remoteBranchExists(branch: string): Promise<boolean>;
    /**
     * Reset the worktree to the state the preceding {@link fetch} materialized
     * as `FETCH_HEAD`. A no-op when that fetch skipped (empty remote) or never
     * ran — the engine always calls fetch immediately before, so the fetch
     * outcome flag is authoritative and no second remote probe is needed.
     */
    resetHard(): Promise<void>;
    /** Stage every worktree change. */
    addAll(): Promise<void>;
    /**
     * Commit staged changes. A worktree with nothing staged is a no-op,
     * decided from `status --porcelain` so git's localized commit output never
     * needs parsing.
     * @param message - commit message.
     */
    commit(message: string): Promise<void>;
    /**
     * Push the configured branch. The first push sets upstream so later pushes
     * run without `-u`; a non-fast-forward rejection surfaces as a GitError and
     * the next cycle refetches and retries.
     *
     * An unborn branch is a no-op rather than a failure: a cycle that had nothing
     * to write — a freshly enabled machine whose selection is still empty —
     * leaves the worktree without a commit, and `push -u origin <branch>` would
     * fail on a refspec that does not exist yet. Nothing is publishable in that
     * state, so the cycle ends clean instead of reporting a spurious error.
     * @param branch - branch to push.
     */
    push(branch: string): Promise<void>;
    /**
     * Force-push the configured branch after a history rewrite. The lease
     * (`--force-with-lease`) still guards the push: when another machine pushed
     * between this worktree's last fetch and the rewrite, the push fails
     * instead of clobbering that machine's newer commits, and the next cleanup
     * retries from the refetched state.
     * @param branch - branch to push.
     */
    pushForce(branch: string): Promise<void>;
    /** How many commits the current branch holds (0 for an unborn branch). */
    commitCount(): Promise<number>;
    /**
     * Rewrite the current branch to keep only the newest `keep` commits,
     * dropping every older commit from history (and therefore their blobs from
     * the object store). The newest commit's tree — the full current worktree
     * state — is preserved exactly: the kept commits replay their own diffs
     * onto the identical base trees, so the rewritten tip carries the same
     * files as before the rewrite. The dropped history is pruned from the local
     * object store immediately; the remote follows once {@link pushForce} runs.
     * @param keep - number of newest commits to keep (minimum 1).
     * @returns the number of commits dropped (0 when history is already within budget).
     */
    truncateHistory(keep: number): Promise<number>;
    /**
     * Expire every reflog entry and prune all unreachable objects, so a
     * rewritten history actually shrinks the local object store instead of
     * only the branch pointer.
     */
    gc(): Promise<void>;
}
