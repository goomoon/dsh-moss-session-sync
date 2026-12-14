// @vitest-environment jsdom
/**
 * Destructive-action dialog: remove-from-sync and delete-session confirmation,
 * service errors, deferred local deletion, and result messages.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FakeConfigForm, fakeSyncApi, makeTranslate } from './helpers.ts'
import { SessionSyncActionDialog } from '../src/client/SessionSyncActionDialog.tsx'
import type { SessionSyncActionDialogProps, SyncActionRequest } from '../src/client/SessionSyncActionDialog.tsx'
import { SyncSectionController } from '../src/client/controller.ts'
import type { SyncSettingsDraft } from '../src/client/controller.ts'
import type { SyncApi } from '../src/client/api.ts'
import type { SessionSyncSessionActionView } from '../src/api.ts'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const t = makeTranslate(zh) as NonNullable<SessionSyncActionDialogProps['t']>

const settings: SyncSettingsDraft = {
  enabled: true,
  remote: 'git@example.com:team/repo.git',
  branch: 'main',
  intervalMinutes: 5,
  cleanup: { enabled: false, periodHours: 24, keepCommits: 200 },
}

/** Mount the dialog over one injected request and action result. */
function mount(
  request: SyncActionRequest | null,
  action?: SessionSyncSessionActionView,
  error?: string,
) {
  const api = fakeSyncApi({ sessionAction: action, actionError: error })
  const controller = new SyncSectionController(
    api as unknown as SyncApi,
    new FakeConfigForm<SyncSettingsDraft>({ value: settings }),
  )
  const settleRequest = vi.fn()
  const props: SessionSyncActionDialogProps = {
    controller,
    useRequest: ((selector: (value: SyncActionRequest | null) => unknown) => selector(request)) as never,
    settleRequest,
    t,
  }
  render(<SessionSyncActionDialog {...props} />)
  return { api, controller, settleRequest }
}

describe('SessionSyncActionDialog', () => {
  it('renders nothing without dependencies or without a pending request', () => {
    render(<SessionSyncActionDialog />)
    expect(document.body.textContent).toBe('')
    cleanup()
    mount(null)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('confirms remove-sync, keeps the dialog for the result, and reports pending cloud cleanup', async () => {
    const { api, settleRequest } = mount(
      { sessionId: 's1', displayTitle: 'Demo session', action: 'remove-sync', synced: true },
      {
        id: 's1', action: 'remove-sync', removed: true, deleted: false, localDeleted: false,
        localDeletePending: false, pendingRemote: true, tombstoneWritten: false,
      },
    )
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(t('actionRemoveTitle'))
    expect(screen.getByText(t('actionRemoveBody'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: t('actionConfirm') }))
    await waitFor(() => { expect(screen.getByText(t('actionRemoveDone'))).toBeTruthy() })
    expect(api.removeFromSync).toHaveBeenCalledWith('s1')
    expect(api.deleteSession).not.toHaveBeenCalled()
    expect(screen.getByText(t('actionRemovePending'))).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: t('actionClose') }).at(-1)!)
    expect(settleRequest).toHaveBeenCalledTimes(1)
  })

  it('reports a deferred delete for an open session and the shared-set cleanup', async () => {
    const { api } = mount(
      { sessionId: 's1', displayTitle: 'Demo session', action: 'delete-session', synced: true },
      {
        id: 's1', action: 'delete-session', removed: true, deleted: false, localDeleted: false,
        localDeletePending: true, pendingRemote: true, tombstoneWritten: true,
        localDeferredReason: 'session-open',
      },
    )
    expect(screen.getByText(t('actionDeleteBodySynced'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: t('actionConfirm') }))
    await waitFor(() => { expect(screen.getByText(t('actionDeleteLocalPendingOpen'))).toBeTruthy() })
    expect(api.deleteSession).toHaveBeenCalledWith('s1')
    expect(screen.getByText(t('actionDeleteSharedRemoved'))).toBeTruthy()
    expect(screen.getByText(t('actionDeletePendingRemote'))).toBeTruthy()
    expect(screen.getByText(t('actionTombstoneSaved'))).toBeTruthy()
  })

  it('shows an action error and allows closing', async () => {
    const { settleRequest } = mount(
      { sessionId: 's1', displayTitle: '', action: 'delete-session', synced: false },
      undefined,
      'local delete refused',
    )
    fireEvent.click(screen.getByRole('button', { name: t('actionConfirm') }))
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(t('actionFailed', { message: 'local delete refused' }))
    })
    expect(screen.getByRole('button', { name: t('actionConfirm') })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: t('actionCancel') }))
    expect(settleRequest).toHaveBeenCalledTimes(1)
  })

  it('uses local-only delete copy for an unsynchronized session', () => {
    mount({ sessionId: 's1', displayTitle: 'Local session', action: 'delete-session', synced: false })
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(t('actionDeleteTitleLocal'))
    expect(screen.getByText(t('actionDeleteBodyLocal'))).toBeTruthy()
  })
})
