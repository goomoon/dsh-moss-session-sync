// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SessionSyncConflictDialog } from '../src/client/SessionSyncConflictDialog.tsx'
import type { SessionSyncConflictDialogProps } from '../src/client/SessionSyncConflictDialog.tsx'
import { makeTranslate } from './helpers.ts'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const t = makeTranslate(zh) as NonNullable<SessionSyncConflictDialogProps['t']>

function mount(overrides: Partial<SessionSyncConflictDialogProps> = {}, viewOverride?: Record<string, unknown>) {
  const request = { sessionId: 's1', displayTitle: 'Demo' }
  const controller = {
    getConflict: vi.fn(async () => viewOverride ?? ({
      id: 's1', key: 'key', title: 'Demo', running: false,
      localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp',
      local: {
        events: 10,
        latestTurn: {
          turn: 1, startedAt: '2026-09-29T10:00:00.000Z', endedAt: '2026-09-29T10:01:00.000Z',
          userText: '本机用户消息', assistantText: '本机助手回复', imageCount: 1,
        },
      },
      remote: {
        events: 12,
        latestTurn: {
          turn: 2, startedAt: '2026-09-29T11:00:00.000Z', endedAt: '2026-09-29T11:01:00.000Z',
          userText: '云端用户消息', assistantText: '云端助手回复', imageCount: 0,
        },
      },
    })),
    resolveConflict: vi.fn(async () => ({})),
  }
  const settleRequest = vi.fn()
  const props: SessionSyncConflictDialogProps = {
    controller: controller as never,
    useRequest: ((selector: (value: unknown) => unknown) => selector(request)) as never,
    settleRequest,
    t,
    ...overrides,
  }
  const result = render(<SessionSyncConflictDialog {...props} />)
  return { controller, settleRequest, ...result }
}

describe('SessionSyncConflictDialog', () => {
  it('renders the latest turn of each side side by side', async () => {
    const { controller } = mount()
    await waitFor(() => { expect(controller.getConflict).toHaveBeenCalledWith('s1') })
    expect(screen.getByText('本机用户消息')).toBeTruthy()
    expect(screen.getByText('云端助手回复')).toBeTruthy()
    expect(screen.getByText(t('conflictImages', { count: 1 }))).toBeTruthy()
    expect(screen.getByRole('button', { name: t('conflictChooseLocal') })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('conflictChooseCloud') })).toBeTruthy()
  })

  it('resolves the whole cloud version and closes the request', async () => {
    const { controller, settleRequest } = mount()
    await waitFor(() => { expect(controller.getConflict).toHaveBeenCalled() })
    fireEvent.click(screen.getByRole('button', { name: t('conflictChooseCloud') }))
    await waitFor(() => {
      expect(controller.resolveConflict).toHaveBeenCalledWith('s1', {
        choice: 'cloud', localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp',
      })
    })
    expect(settleRequest).toHaveBeenCalled()
  })

  it('keeps the dialog open and reports a failed resolution', async () => {
    const { controller } = mount()
    controller.resolveConflict.mockRejectedValue(new Error('blocked'))
    await waitFor(() => { expect(controller.getConflict).toHaveBeenCalled() })
    fireEvent.click(screen.getByRole('button', { name: t('conflictChooseLocal') }))
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('blocked') })
    expect(screen.getByRole('button', { name: t('conflictChooseLocal') })).toBeTruthy()
  })

  it('only warns when the session is running and does not lock the composer', async () => {
    const holdComposer = vi.fn(() => vi.fn())
    const { controller, unmount } = mount({ holdComposer }, {
      id: 's1', key: 'key', title: 'Demo', running: true,
      localFingerprint: 'local-fp', remoteFingerprint: 'remote-fp',
      local: { events: 1, latestTurn: { turn: 1, userText: 'a', assistantText: 'b', imageCount: 0 } },
      remote: { events: 2, latestTurn: { turn: 2, userText: 'c', assistantText: 'd', imageCount: 0 } },
    })
    await waitFor(() => { expect(controller.getConflict).toHaveBeenCalled() })
    expect(screen.getByRole('status').textContent).toBe(t('conflictRunning'))
    expect(screen.queryByRole('button', { name: t('conflictChooseLocal') })).toBeNull()
    expect(screen.queryByRole('button', { name: t('conflictChooseCloud') })).toBeNull()
    expect(holdComposer).not.toHaveBeenCalled()
    unmount()
  })

  it('locks an idle conflicted session composer until the dialog closes', async () => {
    const release = vi.fn()
    const holdComposer = vi.fn(() => release)
    const { controller, unmount } = mount({ holdComposer })
    await waitFor(() => { expect(controller.getConflict).toHaveBeenCalled() })
    await waitFor(() => { expect(holdComposer).toHaveBeenCalledWith('s1') })
    expect(release).not.toHaveBeenCalled()
    unmount()
    expect(release).toHaveBeenCalledTimes(1)
  })
})
