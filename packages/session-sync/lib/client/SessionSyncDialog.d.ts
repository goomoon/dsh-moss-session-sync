/**
 * The `shell.overlay` entry (id `session-sync.dialog`, order 0): one session's
 * synchronization records, raised when the row menu's 「会话同步中」 is chosen.
 *
 * The dialog lives in the frame-wide overlay because the row menu — and the
 * row with it — unmount the moment the menu closes; the request reaches this
 * entry through the plugin's own apply-closure observable, the same pattern
 * ui-workspace uses for its rename dialog (no React context crosses the slot
 * boundary, and no state outlives the apply).
 *
 * `shell.overlay` is click-through, so the surface opts back into pointer
 * events through the ui-primitives `Modal`, whose full-viewport layer sets
 * `pointer-events: auto` on its own root.
 */
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController } from './controller.ts';
import type { en } from './locales.ts';
/** One records dialog the row menu asked for. */
export interface SyncRecordsRequest {
    /** Session whose records the dialog shows. */
    sessionId: string;
    /** Row title; an empty one falls back to the session id as the heading. */
    displayTitle: string;
}
/** Injected dependencies of {@link SessionSyncDialog} (slot `inject`). */
export interface SessionSyncDialogInjected {
    /** The page controller: records, 立即同步, and 关闭同步 ride its wire face. */
    controller: SyncSectionController;
    /** Bare request source; the renderer binds it into the `useRequest` prop. */
    hooks: {
        request: HostObservable<SyncRecordsRequest | null>;
    };
    /** Take the pending request down (the dialog's own 关闭). */
    settleRequest: () => void;
    /** Dialog copy. */
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
/**
 * Props delivered by the slot outlet: the runtime share, the inject face, and
 * its bound `useRequest` selector hook.
 */
export type SessionSyncDialogProps = Partial<PropsRuntime<'shell.overlay'>> & Partial<Omit<SessionSyncDialogInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncDialogInjected['hooks']>>;
/**
 * Render the sync-records dialog.
 * @param props - composed slot props (runtime share + injected face).
 * @returns the open dialog, or nothing while no request is pending.
 */
export declare function SessionSyncDialog(props: SessionSyncDialogProps): import("react").JSX.Element | null;
