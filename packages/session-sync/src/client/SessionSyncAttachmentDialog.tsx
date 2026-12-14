/**
 * Image confirmation dialog shown when a manual sync finds sessions with
 * images that still need an explicit original/placeholder choice. The left
 * column lists sessions; the right column shows each image's original and
 * placeholder previews with their sizes and a radio choice. Nothing is
 * preselected and sync stays disabled until every image has a choice.
 */
import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionSyncPendingImageSessionView, SessionSyncPendingImageView } from '../api.ts'
import type { SyncSectionController, SyncSectionState } from './controller.ts'
import type { en } from './locales.ts'
import css from './SessionSyncAttachmentDialog.module.css'

export interface SessionSyncAttachmentDialogInjected {
  controller: SyncSectionController
  hooks: { snapshot: HostObservable<SyncSectionState> }
  t: (key: keyof typeof en, params?: Record<string, unknown>) => string
}

export type SessionSyncAttachmentDialogProps = Partial<PropsRuntime<'shell.overlay'>>
  & Partial<Omit<SessionSyncAttachmentDialogInjected, 'hooks'>>
  & Partial<PropsHooks<SessionSyncAttachmentDialogInjected['hooks']>>

type Choice = 'original' | 'placeholder'
type Choices = Record<string, Choice>

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function previewSrc(attachmentId: string, variant: 'original' | 'placeholder'): string {
  return `/moss-session-sync/attachments/preview/${encodeURIComponent(attachmentId)}?variant=${variant}`
}

function uniqueImageIds(session: SessionSyncPendingImageSessionView): string[] {
  return [...new Set(session.images.map(image => image.attachmentId))]
}

/** Render the image confirmation dialog when the controller raised a prompt. */
export function SessionSyncAttachmentDialog(props: SessionSyncAttachmentDialogProps) {
  const { useSnapshot, controller, t } = props
  if (useSnapshot === undefined || controller === undefined || t === undefined) return null
  return <RequestedImages useSnapshot={useSnapshot} controller={controller} t={t} />
}

function RequestedImages({ useSnapshot, controller, t }: {
  useSnapshot: NonNullable<SessionSyncAttachmentDialogProps['useSnapshot']>
  controller: SyncSectionController
  t: SessionSyncAttachmentDialogInjected['t']
}) {
  const sessions = useSnapshot((state: SyncSectionState) => state.attachmentPrompt) as SessionSyncPendingImageSessionView[] | null
  const error = useSnapshot((state: SyncSectionState) => state.attachmentError) as string | null
  if (sessions === null || sessions.length === 0) return null
  const key = sessions.map(session => session.sessionId).join('|')
  return <ImagePrompt key={key} sessions={sessions} error={error} controller={controller} t={t} />
}

function ImagePrompt({ sessions, error, controller, t }: {
  sessions: SessionSyncPendingImageSessionView[]
  error: string | null
  controller: SyncSectionController
  t: SessionSyncAttachmentDialogInjected['t']
}) {
  const [selectedId, setSelectedId] = useState(sessions[0]!.sessionId)
  const [choices, setChoices] = useState<Choices>({})
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const current = sessions.find(session => session.sessionId === selectedId) ?? sessions[0]!

  const sessionDone = (session: SessionSyncPendingImageSessionView): boolean =>
    uniqueImageIds(session).every(id => choices[id] !== undefined)
  const sessionProgress = (session: SessionSyncPendingImageSessionView): { done: number; total: number } => {
    const ids = uniqueImageIds(session)
    return { done: ids.filter(id => choices[id] !== undefined).length, total: ids.length }
  }
  const doneSessions = sessions.filter(sessionDone).length
  const allImageIds = [...new Set(sessions.flatMap(session => uniqueImageIds(session)))]
  const unconfirmed = allImageIds.filter(id => choices[id] === undefined).length
  const allChosen = unconfirmed === 0

  function setChoice(id: string, choice: Choice): void {
    setChoices(prev => ({ ...prev, [id]: choice }))
  }

  function setBatch(choice: Choice | undefined): void {
    const ids = uniqueImageIds(current)
    setChoices(prev => {
      const next = { ...prev }
      for (const id of ids) {
        const image = current.images.find(item => item.attachmentId === id)
        if (choice === undefined) delete next[id]
        else if (choice === 'original' && image?.originalAvailable === false) continue
        else next[id] = choice
      }
      return next
    })
  }

  async function confirm(): Promise<void> {
    if (!allChosen || busy) return
    setBusy(true)
    setFailure(null)
    const decisions: Choices = {}
    for (const id of allImageIds) decisions[id] = choices[id]!
    const message = await controller.confirmImages(decisions)
    if (message !== undefined) setFailure(message)
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : () => controller.dismissImages()}
      closeLabel={t('close')}
      title={t('imagesTitle')}
      className={css.dialog}
      contentClassName={css.content}
      footer={(
        <>
          <span className={css.footerStatus} role="status">
            {allChosen ? t('imagesAllChosen', { count: allImageIds.length }) : t('imagesUnconfirmed', { count: unconfirmed })}
          </span>
          <Button variant="outline" disabled={busy} onClick={() => controller.dismissImages()}>{t('imagesCancel')}</Button>
          <Button variant="primary" disabled={busy || !allChosen} onClick={() => { void confirm() }}>
            {busy ? t('syncing') : t('imagesConfirm')}
          </Button>
        </>
      )}
    >
      <p className={css.hint}>{t('imagesHint')}</p>
      {(failure ?? error) !== null && <p className={css.error} role="alert">{failure ?? error}</p>}
      <div className={css.body}>
        <aside className={css.sessions} aria-label={t('imagesSessionsLabel')}>
          <p className={css.meta}>{t('imagesSessions', { count: sessions.length })}</p>
          <ul className={css.sessionList}>
            {sessions.map(session => {
              const progress = sessionProgress(session)
              const done = progress.done === progress.total
              return (
                <li key={session.sessionId}>
                  <button
                    type="button"
                    className={css.sessionButton}
                    data-selected={session.sessionId === current.sessionId ? 'true' : 'false'}
                    onClick={() => setSelectedId(session.sessionId)}
                  >
                    <span className={css.sessionCheck} aria-hidden="true">{done ? '✓' : ''}</span>
                    <span className={css.sessionName}>{session.title || session.sessionId}</span>
                    <span className={css.sessionCount}>{progress.done}/{progress.total}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>
        <section className={css.panel} aria-label={t('imagesSessionPanel', { title: current.title || current.sessionId })}>
          <div className={css.panelHead}>
            <div className={css.panelTitle}>
              <h3 className={css.heading}>{current.title || current.sessionId}</h3>
              <p className={css.meta}>{t('imagesSessionPending', { count: current.images.length })}</p>
            </div>
            <div className={css.batch}>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setBatch('original')}>{t('imagesBatchOriginal')}</Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setBatch('placeholder')}>{t('imagesBatchPlaceholder')}</Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setBatch(undefined)}>{t('imagesBatchClear')}</Button>
            </div>
          </div>
          <div className={css.imageList}>
            {current.images.map(image => (
              <ImageChoice
                key={`${current.sessionId}:${image.attachmentId}`}
                image={image}
                choice={choices[image.attachmentId]}
                busy={busy}
                onChoose={setChoice}
                t={t}
              />
            ))}
          </div>
        </section>
      </div>
    </Modal>
  )
}

function ImageChoice({ image, choice, busy, onChoose, t }: {
  image: SessionSyncPendingImageView
  choice: Choice | undefined
  busy: boolean
  onChoose: (id: string, choice: Choice) => void
  t: SessionSyncAttachmentDialogInjected['t']
}) {
  return (
    <div className={css.imageRow} data-chosen={choice === undefined ? 'false' : 'true'}>
      <p className={css.imageName}>{image.name ?? image.attachmentId.slice(0, 18)}</p>
      <div className={css.pair}>
        <OptionCard
          image={image}
          variant="original"
          label={t('imagesOriginalLabel')}
          size={formatBytes(image.bytes)}
          selected={choice === 'original'}
          disabled={busy || !image.originalAvailable}
          onSelect={() => onChoose(image.attachmentId, 'original')}
          t={t}
        />
        <OptionCard
          image={image}
          variant="placeholder"
          label={t('imagesPlaceholderLabel')}
          size={formatBytes(image.placeholderBytes)}
          selected={choice === 'placeholder'}
          disabled={busy}
          onSelect={() => onChoose(image.attachmentId, 'placeholder')}
          t={t}
        />
      </div>
    </div>
  )
}

function OptionCard({ image, variant, label, size, selected, disabled, onSelect, t }: {
  image: SessionSyncPendingImageView
  variant: Choice
  label: string
  size: string
  selected: boolean
  disabled: boolean
  onSelect: () => void
  t: SessionSyncAttachmentDialogInjected['t']
}) {
  const missing = variant === 'original' && !image.originalAvailable
  return (
    <label className={css.option} data-selected={selected ? 'true' : 'false'} data-disabled={disabled ? 'true' : 'false'}>
      <input
        type="radio"
        name={`attachment:${image.attachmentId}`}
        aria-label={`${label}: ${image.name ?? image.attachmentId}`}
        checked={selected}
        disabled={disabled}
        onChange={onSelect}
      />
      <div className={css.optionBody}>
        {missing ? (
          <div className={css.missing}>{t('imagesOriginalMissing')}</div>
        ) : (
          <img
            className={css.thumbnail}
            src={previewSrc(image.attachmentId, variant)}
            alt={`${label}: ${image.name ?? image.attachmentId}`}
            loading="lazy"
            draggable={false}
          />
        )}
        <div className={css.optionText}>
          <span className={css.optionLabel}>{label}</span>
          <span className={css.meta}>{size}{image.width > 0 && image.height > 0 ? ` · ${image.width}×${image.height}` : ''}</span>
        </div>
      </div>
    </label>
  )
}
