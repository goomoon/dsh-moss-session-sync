/**
 * Sidebar session-row status dot: the per-session synchronization state the
 * last cycle reached, rendered inline before the session title through the
 * `sidebar.session.row.leading` slot.
 *
 * Colors: green = the last cycle exported this session; yellow = the turn is
 * closed and waiting for the next cycle; blue = a turn is running right now
 * (the log is open, so nothing can be exported yet); purple = local and cloud
 * diverged and need a whole-version choice; red = the last cycle failed for
 * this session. The dot disappears for sessions outside the sync set — an
 * unselected session is none of this plugin's business.
 *
 * It never fetches on its own: the footer polls the status view and this
 * component renders off the same snapshot, so a sidebar with N rows still
 * costs one request per refresh.
 * @module dsh-moss-session-sync/client/SessionSyncDot
 */
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController, SyncSectionState } from './controller.ts';
import type { en } from './locales.ts';
/** Injected dependencies of {@link SessionSyncDot}. */
export interface SessionSyncDotInjected {
    /** The page controller (the same snapshot the Sync page renders). */
    controller: SyncSectionController;
    /** Bare snapshot source; the renderer binds it into the `useSnapshot` prop. */
    hooks: {
        snapshot: HostObservable<SyncSectionState>;
    };
    /** Row copy. */
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
    /** Raise the conflict dialog for one selected session. */
    requestConflict?: (sessionId: string, displayTitle: string) => void;
    /** Open the image confirmation dialog. */
    requestImages?: () => void;
}
/**
 * Props delivered by the slot outlet: the row's session id plus the inject
 * face. `session` is accepted as a fallback because the row slot's payload
 * shape is the sidebar's, not ours.
 */
export type SessionSyncDotProps = Partial<PropsRuntime<'sidebar.session.row.leading'>> & Partial<Omit<SessionSyncDotInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncDotInjected['hooks']>> & {
    sessionId?: string;
    session?: {
        id?: string;
        title?: string;
    };
};
/**
 * Render the per-session sync dot.
 * @param props - composed slot props (session id + injected face).
 * @returns the dot, or nothing when the session is outside the sync set.
 */
export declare function SessionSyncDot(props: SessionSyncDotProps): import("react").JSX.Element | null;
