/**
 * Sync-conflict dialog: shows the latest completed turn from this device and
 * from the cloud side by side, and resolves the whole session in one click.
 */
import { useCallback, useEffect, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionSyncConflictSideView, SessionSyncConflictView } from '../api.ts'
import type { SyncSectionController } from './controller.ts'
import type { en } from './locales.ts'
import css from './SessionSyncConflictDialog.module.css'

/** One conflict dialog request. */
export interface SyncConflictRequest {
  sessionId: string
  displayTitle: string
}

/** Injected dependencies of {@link SessionSyncConflictDialog}. */
export interface SessionSyncConflictDialogInjected {
  controller: SyncSectionController
  hooks: { request: HostObservable<SyncConflictRequest | null> }
  settleRequest: () => void
  /** Disable the session's composer while a non-running conflict is open. */
  holdComposer?: (sessionId: string) => () => void
  t: (key: keyof typeof en, params?: Record<string, unknown>) => string
}

export type SessionSyncConflictDialogProps = Partial<PropsRuntime<'shell.overlay'>>
  & Partial<Omit<SessionSyncConflictDialogInjected, 'hooks'>>
  & Partial<PropsHooks<SessionSyncConflictDialogInjected['hooks']>>

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function displayTime(iso: string | undefined): string {
  if (iso === undefined) return ''
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString()
}

/** Render the conflict dialog, or nothing while no request is pending. */
export function SessionSyncConflictDialog(props: SessionSyncConflictDialogProps) {
  const { useRequest, settleRequest, controller, holdComposer, t } = props
  if (useRequest === undefined || settleRequest === undefined || controller === undefined || t === undefined) return null
  return <RequestedConflict useRequest={useRequest} settleRequest={settleRequest}
    controller={controller} holdComposer={holdComposer} t={t} />
}

function RequestedConflict({ useRequest, settleRequest, controller, holdComposer, t }: {
  useRequest: NonNullable<SessionSyncConflictDialogProps['useRequest']>
  settleRequest: SessionSyncConflictDialogInjected['settleRequest']
  controller: SyncSectionController
  holdComposer: SessionSyncConflictDialogInjected['holdComposer']
  t: SessionSyncConflictDialogInjected['t']
}) {
  const request = useRequest((current: SyncConflictRequest | null) => current)
  if (request === null) return null
  return <ConflictBody key={`${request.sessionId}:${request.displayTitle}`} request={request}
    settleRequest={settleRequest} controller={controller} holdComposer={holdComposer} t={t} />
}

function ConflictBody({ request, settleRequest, controller, holdComposer, t }: {
  request: SyncConflictRequest
  settleRequest: SessionSyncConflictDialogInjected['settleRequest']
  controller: SyncSectionController
  holdComposer: SessionSyncConflictDialogInjected['holdComposer']
  t: SessionSyncConflictDialogInjected['t']
}) {
  const [view, setView] = useState<SessionSyncConflictView | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'local' | 'cloud' | null>(null)
  const { sessionId } = request

  const load = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      setView(await controller.getConflict(sessionId))
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setLoading(false)
    }
  }, [controller, sessionId])

  useEffect(() => { void load() }, [load])

  // A conflict preview fetched while the session is idle locks its composer
  // until the dialog closes. Running sessions are only reported back.
  useEffect(() => {
    if (view === undefined || view.running || holdComposer === undefined) return
    return holdComposer(sessionId)
  }, [holdComposer, sessionId, view])

  async function choose(choice: 'local' | 'cloud'): Promise<void> {
    if (view === undefined || view.running) return
    setBusy(choice)
    setError(null)
    try {
      await controller.resolveConflict(sessionId, {
        choice, localFingerprint: view.localFingerprint, remoteFingerprint: view.remoteFingerprint,
      })
      settleRequest()
    } catch (cause) {
      setError(t('conflictFailed', { message: messageOf(cause) }))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      onClose={settleRequest}
      closeLabel={t('close')}
      title={t('conflictTitle')}
      className={css.dialog}
      contentClassName={css.content}
    >
      {error !== null && <p className={css.error} role="alert">{error}</p>}
      {loading && <p className={css.hint}>{t('dialogLoading')}</p>}
      {!loading && view !== undefined && (
        <>
          <p className={css.hint}>{t('conflictSession', { title: view.title || request.displayTitle })}</p>
          {view.running ? (
            <p className={css.notice} role="status">{t('conflictRunning')}</p>
          ) : (
            <>
              <p className={css.hint}>{t('conflictHint')}</p>
              <div className={css.columns}>
                <Side
                  sideId="local"
                  heading={t('conflictLocal')}
                  side={view.local}
                  busy={busy}
                  chooseLabel={t('conflictChooseLocal')}
                  onChoose={() => { void choose('local') }}
                  t={t}
                />
                <Side
                  sideId="cloud"
                  heading={t('conflictCloud')}
                  side={view.remote}
                  busy={busy}
                  chooseLabel={t('conflictChooseCloud')}
                  onChoose={() => { void choose('cloud') }}
                  t={t}
                />
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  )
}

function Side({ sideId, heading, side, busy, chooseLabel, onChoose, t }: {
  sideId: string
  heading: string
  side: SessionSyncConflictSideView
  busy: 'local' | 'cloud' | null
  chooseLabel: string
  onChoose: () => void
  t: SessionSyncConflictDialogInjected['t']
}) {
  const turn = side.latestTurn
  return (
    <section className={css.side} aria-label={heading} data-side={sideId}>
      <h3 className={css.heading}>{heading}</h3>
      <div className={css.scroll}>
        <p className={css.meta}>{t('conflictEvents', { count: side.events })}</p>
        {turn === undefined ? (
          <p className={css.hint}>{t('conflictNoTurn')}</p>
        ) : (
          <div className={css.turn}>
            <p className={css.meta}>{t('conflictTurn', { time: displayTime(turn.endedAt ?? turn.startedAt) })}</p>
            <p className={css.label}>{t('conflictUser')}</p>
            <p className={css.text}>{turn.userText.length > 0 ? turn.userText : t('conflictEmpty')}</p>
            <p className={css.label}>{t('conflictAssistant')}</p>
            <p className={css.text}>{turn.assistantText.length > 0 ? turn.assistantText : t('conflictEmpty')}</p>
            {turn.imageCount > 0 && <p className={css.meta}>{t('conflictImages', { count: turn.imageCount })}</p>}
          </div>
        )}
      </div>
      <div className={css.actions}>
        <Button variant="primary" disabled={busy !== null} onClick={onChoose}>
          {busy === (sideId === 'local' ? 'local' : 'cloud') ? t('conflictResolving') : chooseLabel}
        </Button>
      </div>
    </section>
  )
}
