import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController, SyncSectionState } from './controller.ts';
import type { en } from './locales.ts';
export interface SessionSyncAttachmentDialogInjected {
    controller: SyncSectionController;
    hooks: {
        snapshot: HostObservable<SyncSectionState>;
    };
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
export type SessionSyncAttachmentDialogProps = Partial<PropsRuntime<'shell.overlay'>> & Partial<Omit<SessionSyncAttachmentDialogInjected, 'hooks'>> & Partial<PropsHooks<SessionSyncAttachmentDialogInjected['hooks']>>;
/** Render the image confirmation dialog when the controller raised a prompt. */
export declare function SessionSyncAttachmentDialog(props: SessionSyncAttachmentDialogProps): import("react").JSX.Element | null;
