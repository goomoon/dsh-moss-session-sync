import { SessionId } from '@deepseek-ai/dsh-session';
import type { SessionEvent } from '@deepseek-ai/dsh-session';
import type { SyncEngineDeps, SyncWorkspace } from './engine.ts';
import type { PortableSession } from './format.ts';
/** One side's latest complete turn, as shown in the conflict dialog. */
export interface ConflictTurnView {
    turn: number;
    startedAt?: string;
    endedAt?: string;
    userText: string;
    assistantText: string;
    imageCount: number;
    outcome?: string;
}
/** One side of a session conflict. */
export interface ConflictSideView {
    events: number;
    latestTurn?: ConflictTurnView;
}
/** Preview returned by GET /moss-session-sync/sessions/<id>/conflict. */
export interface SessionConflictView {
    id: string;
    key: string;
    title: string;
    /** Whether the session currently has a running agent on this machine. */
    running: boolean;
    localFingerprint: string;
    remoteFingerprint: string;
    local: ConflictSideView;
    remote: ConflictSideView;
}
/** Raised when a side changed after the preview was opened. */
export declare class ConflictChangedError extends Error {
    constructor();
}
/** Raised when the chosen local replacement cannot proceed safely. */
export declare class ConflictBlockedError extends Error {
}
/** Deterministic fingerprint of one portable version. */
export declare function conflictFingerprint(session: PortableSession, key: string): string;
/**
 * Extract the last complete turn: matching turn/start..turn/end, the user's
 * visible request and the last assistant text in that turn.
 * @param events - complete session events.
 */
export declare function latestCompleteTurn(events: readonly SessionEvent[]): ConflictTurnView | undefined;
/** Assemble a conflict preview from two parsed versions. */
export declare function buildSessionConflict(key: string, id: SessionId, local: PortableSession, remote: PortableSession, running?: boolean): SessionConflictView;
/** Read both sides for one conflict preview. */
export declare function readSessionConflict(deps: SyncEngineDeps, key: string, id: SessionId): Promise<SessionConflictView>;
/** Resolution request from the UI. */
export interface ResolveConflictInput {
    key: string;
    id: SessionId;
    choice: 'local' | 'cloud';
    localFingerprint: string;
    remoteFingerprint: string;
    workspace?: SyncWorkspace;
}
/**
 * Apply one whole-version choice. Local choice rewrites the repo artifact and
 * pushes; cloud choice replaces the local stored session (only when it is not
 * live) and pushes the conflict-copy cleanup. A failed push leaves the
 * conflict in place for retry.
 */
export declare function resolveSessionConflict(deps: SyncEngineDeps, input: ResolveConflictInput): Promise<SessionConflictView>;
