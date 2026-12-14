/**
 * Confirmation and result dialog for destructive sync actions:
 * 「移除同步」 and 「删除会话」. The row menu and the selection tree raise the
 * request; the dialog lives in the frame-wide overlay so it outlives the row.
 */
import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionSyncSessionActionView } from '../api.ts'
import type { SyncSectionController } from './controller.ts'
import type { en } from './locales.ts'
import css from './SessionSyncActionDialog.module.css'

/** One remove/delete dialog request. */
export interface SyncActionRequest {
  sessionId: string
  displayTitle: string
  action: 'remove-sync' | 'delete-session'
  /** Whether the session is still in the shared sync set. */
  synced: boolean
}

/** Injected dependencies of {@link SessionSyncActionDialog}. */
export interface SessionSyncActionDialogInjected {
  controller: SyncSectionController
  hooks: { request: HostObservable<SyncActionRequest | null> }
  settleRequest: () => void
  t: (key: keyof typeof en, params?: Record<string, unknown>) => string
}

export type SessionSyncActionDialogProps = Partial<PropsRuntime<'shell.overlay'>>
  & Partial<Omit<SessionSyncActionDialogInjected, 'hooks'>>
  & Partial<PropsHooks<SessionSyncActionDialogInjected['hooks']>>

/** Render the action dialog, or nothing while no request is pending. */
export function SessionSyncActionDialog(props: SessionSyncActionDialogProps) {
  const { useRequest, settleRequest, controller, t } = props
  if (useRequest === undefined || settleRequest === undefined || controller === undefined || t === undefined) {
    return null
  }
  return <RequestedAction useRequest={useRequest} settleRequest={settleRequest} controller={controller} t={t} />
}

function RequestedAction({ useRequest, settleRequest, controller, t }: {
  useRequest: NonNullable<SessionSyncActionDialogProps['useRequest']>
  settleRequest: SessionSyncActionDialogInjected['settleRequest']
  controller: SyncSectionController
  t: SessionSyncActionDialogInjected['t']
}) {
  const request = useRequest((current: SyncActionRequest | null) => current)
  if (request === null) return null
  return <ActionBody key={`${request.sessionId}:${request.action}:${request.synced}`} request={request}
    settleRequest={settleRequest} controller={controller} t={t} />
}

function resultMessages(
  result: SessionSyncSessionActionView,
  t: SessionSyncActionDialogInjected['t'],
): string[] {
  const messages: string[] = []
  if (result.action === 'remove-sync') {
    messages.push(t('actionRemoveDone'))
    if (result.pendingRemote) messages.push(t('actionRemovePending'))
    return messages
  }
  messages.push(result.localDeleted
    ? t('actionDeleteLocalDone')
    : result.deleted ? t('actionDeleteAlreadyAbsent')
      : result.localDeferredReason === 'session-open' ? t('actionDeleteLocalPendingOpen')
        : result.localDeferredReason === 'session-running' ? t('actionDeleteLocalPendingRunning')
          : t('actionDeleteLocalPendingOpen'))
  if (result.removed) messages.push(t('actionDeleteSharedRemoved'))
  if (result.pendingRemote) messages.push(t('actionDeletePendingRemote'))
  if (result.tombstoneWritten) messages.push(t('actionTombstoneSaved'))
  return messages
}

function ActionBody({ request, settleRequest, controller, t }: {
  request: SyncActionRequest
  settleRequest: SessionSyncActionDialogInjected['settleRequest']
  controller: SyncSectionController
  t: SessionSyncActionDialogInjected['t']
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SessionSyncSessionActionView | undefined>(undefined)
  const title = request.displayTitle.length > 0 ? request.displayTitle : request.sessionId
  const actionLabel = request.action === 'remove-sync' ? t('removeSync') : t('deleteSession')
  const dialogTitle = request.action === 'remove-sync'
    ? t('actionRemoveTitle')
    : request.synced ? t('actionDeleteTitleSynced') : t('actionDeleteTitleLocal')
  const dialogBody = request.action === 'remove-sync'
    ? t('actionRemoveBody')
    : request.synced ? t('actionDeleteBodySynced') : t('actionDeleteBodyLocal')

  async function run(): Promise<void> {
    setBusy(true)
    setError(null)
    const response = request.action === 'remove-sync'
      ? await controller.removeFromSync(request.sessionId)
      : await controller.deleteSession(request.sessionId)
    setBusy(false)
    if (response.error !== undefined) {
      setError(response.error)
      return
    }
    setResult(response.result)
  }

  return (
    <Modal
      open
      onClose={settleRequest}
      closeLabel={t('actionClose')}
      title={dialogTitle}
      className={css.dialog}
      contentClassName={css.content}
    >
      <p className={css.target}>{actionLabel} · {title}</p>
      {result === undefined && (
        <p className={css.body}>{dialogBody}</p>
      )}
      {error !== null && <p className={css.error} role="alert">{t('actionFailed', { message: error })}</p>}
      {result !== undefined && (
        <div className={css.result}>
          <p className={css.resultTitle}>{t('actionResultTitle')}</p>
          <ul className={css.resultList}>
            {resultMessages(result, t).map(message => <li key={message}>{message}</li>)}
          </ul>
        </div>
      )}
      <div className={css.actions}>
        {result === undefined && (
          <>
            <Button disabled={busy} onClick={settleRequest}>{t('actionCancel')}</Button>
            <Button variant="primary" disabled={busy} onClick={() => { void run() }}>
              {busy ? t('actionWorking') : t('actionConfirm')}
            </Button>
          </>
        )}
        {result !== undefined && (
          <Button variant="primary" onClick={settleRequest}>{t('actionClose')}</Button>
        )}
      </div>
    </Modal>
  )
}
