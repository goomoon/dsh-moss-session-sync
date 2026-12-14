import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController } from './controller.ts';
import type { en } from './locales.ts';
/** One conflict dialog request. */
export interface SyncConflictRequest {
    sessionId: string;
    displayTitle: string;
}
/** Injected dependencies of {@link SessionSyncConflictDialog}. */
export interface SessionSyncConflictDialogInjected {
    controller: SyncSectionController;
    hooks: {
        request: HostObservable<SyncConflictRequest | null>;
    };
    settleRequest: () => void;
    /** Disable the session's composer while a non-running conflict is open. */
    holdComposer?: (sessionId: string) => () => void;
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
export type SessionSyncConflictDialogProps = Partial<PropsRuntime<'shell.overlay'>> & Partial<Omit<SessionSyncConflictDialogInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncConflictDialogInjected['hooks']>>;
/** Render the conflict dialog, or nothing while no request is pending. */
export declare function SessionSyncConflictDialog(props: SessionSyncConflictDialogProps): import("react").JSX.Element | null;
