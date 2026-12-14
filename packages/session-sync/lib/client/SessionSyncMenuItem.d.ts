/**
 * The session row's "..." menu entry (slot
 * `sidebar.workspaces.session.menu.item`, id `session-sync.toggle`, order
 * 500, i.e. after ui-workspace's shipped pin/rename/fork/archive rows).
 *
 * 「同步会话」 for a session this machine has not selected: the click lands an
 * optimistic local delta, POSTs the selection, and closes the menu — the host
 * starts a cycle with the request. 「会话同步中」 for a session already in the
 * shared selection: the click asks the frame-wide overlay for that session's
 * records instead. A selected session also offers 「移除同步」; every session
 * this machine holds offers the standard 「删除会话」 action. Both ask the
 * frame-wide overlay to confirm before changing anything.
 *
 * The entry renders nothing at all when the plugin is not configured, and
 * nothing for a selected session this machine does not hold: the repo
 * snapshot names it, but there is no local log to sync from.
 */
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncMenuState } from './controller.ts';
import type { en } from './locales.ts';
/** Injected dependencies of {@link SessionSyncMenuItem} (slot `inject`). */
export interface SessionSyncMenuItemInjected {
    /** Bare menu-state source; the renderer binds it into the `useMenu` prop. */
    hooks: {
        menu: HostObservable<SyncMenuState>;
    };
    /** Add one session to the shared selection and start a cycle (optimistic locally). */
    selectSession: (sessionId: string) => void;
    /** Ask the frame-wide overlay for one session's sync records. */
    requestRecords: (sessionId: string, displayTitle: string) => void;
    /** Ask the frame-wide overlay to confirm a remove-sync/delete-session action. */
    requestAction: (sessionId: string, displayTitle: string, action: 'remove-sync' | 'delete-session', synced: boolean) => void;
    /** Menu copy. */
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
/**
 * Props delivered by the slot outlet: the owner share (`sessionId`,
 * `displayTitle`), the slot-level `useMenuOpenState`, the inject face, and its
 * bound `useMenu` selector hook.
 */
export type SessionSyncMenuItemProps = Partial<PropsRuntime<'sidebar.workspaces.session.menu.item'>> & Partial<Omit<SessionSyncMenuItemInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncMenuItemInjected['hooks']>>;
/**
 * Render the session-sync row menu entry.
 * @param props - composed slot props (owner share + inject face).
 * @returns the menu row, or nothing when it does not apply to this session.
 */
export declare function SessionSyncMenuItem(props: SessionSyncMenuItemProps): import("react").JSX.Element | null;
