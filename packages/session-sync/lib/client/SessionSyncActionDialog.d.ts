import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController } from './controller.ts';
import type { en } from './locales.ts';
/** One remove/delete dialog request. */
export interface SyncActionRequest {
    sessionId: string;
    displayTitle: string;
    action: 'remove-sync' | 'delete-session';
    /** Whether the session is still in the shared sync set. */
    synced: boolean;
}
/** Injected dependencies of {@link SessionSyncActionDialog}. */
export interface SessionSyncActionDialogInjected {
    controller: SyncSectionController;
    hooks: {
        request: HostObservable<SyncActionRequest | null>;
    };
    settleRequest: () => void;
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
export type SessionSyncActionDialogProps = Partial<PropsRuntime<'shell.overlay'>> & Partial<Omit<SessionSyncActionDialogInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncActionDialogInjected['hooks']>>;
/** Render the action dialog, or nothing while no request is pending. */
export declare function SessionSyncActionDialog(props: SessionSyncActionDialogProps): import("react").JSX.Element | null;
