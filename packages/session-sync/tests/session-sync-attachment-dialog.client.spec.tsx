// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SessionSyncAttachmentDialog } from '../src/client/SessionSyncAttachmentDialog.tsx'
import type { SessionSyncAttachmentDialogProps } from '../src/client/SessionSyncAttachmentDialog.tsx'
import { makeTranslate } from './helpers.ts'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const t = makeTranslate(zh) as NonNullable<SessionSyncAttachmentDialogProps['t']>
const sessions = [
  {
    sessionId: 's1', title: '会话一', images: [
      {
        attachmentId: 'sha256:a', name: 'first.png', mediaType: 'image/png', bytes: 2048, placeholderBytes: 1900,
        width: 100, height: 80, originalAvailable: true, sessionIds: ['s1'],
      },
      {
        attachmentId: 'sha256:b', name: 'second.png', mediaType: 'image/png', bytes: 1024, placeholderBytes: 1900,
        width: 50, height: 40, originalAvailable: true, sessionIds: ['s1'],
      },
    ],
  },
  {
    sessionId: 's2', title: '会话二', images: [
      {
        attachmentId: 'sha256:c', name: 'third.png', mediaType: 'image/png', bytes: 4096, placeholderBytes: 1900,
        width: 200, height: 100, originalAvailable: false, sessionIds: ['s2'],
      },
    ],
  },
]

function mount() {
  const controller = {
    confirmImages: vi.fn(async () => undefined),
    dismissImages: vi.fn(),
  }
  const state = {
    attachmentPrompt: sessions,
    attachmentError: null as string | null,
  }
  const props: SessionSyncAttachmentDialogProps = {
    controller: controller as never,
    useSnapshot: ((selector: (value: typeof state) => unknown) => selector(state)) as never,
    t,
  }
  render(<SessionSyncAttachmentDialog {...props} />)
  return { controller }
}

describe('SessionSyncAttachmentDialog', () => {
  it('shows sessions and previews without preselecting a choice', () => {
    mount()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getAllByText('会话一').length).toBeGreaterThan(0)
    expect(screen.getByText('会话二')).toBeTruthy()
    expect(screen.getByText('2.0 KB · 100×80')).toBeTruthy()
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios.every(radio => !radio.checked)).toBe(true)
    const confirm = screen.getByRole('button', { name: t('imagesConfirm') }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    const previews = screen.getAllByRole('img')
    expect(previews.some(image => image.getAttribute('src')?.includes('variant=original'))).toBe(true)
    expect(previews.some(image => image.getAttribute('src')?.includes('variant=placeholder'))).toBe(true)
  })

  it('confirms every chosen image and keeps choices across sessions', async () => {
    const { controller } = mount()
    fireEvent.click(screen.getByRole('radio', { name: '原图: first.png' }))
    fireEvent.click(screen.getByRole('radio', { name: '占位图: second.png' }))
    fireEvent.click(screen.getByRole('button', { name: /会话二/ }))
    expect(screen.getByText('third.png')).toBeTruthy()
    expect(screen.getByText(t('imagesOriginalMissing'))).toBeTruthy()
    expect((screen.getByRole('radio', { name: '原图: third.png' }) as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /会话一/ }))
    expect((screen.getByRole('radio', { name: '原图: first.png' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('radio', { name: '占位图: second.png' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /会话二/ }))
    fireEvent.click(screen.getByRole('radio', { name: '占位图: third.png' }))
    const confirm = screen.getByRole('button', { name: t('imagesConfirm') }) as HTMLButtonElement
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await vi.waitFor(() => {
      expect(controller.confirmImages).toHaveBeenCalledWith({
        'sha256:a': 'original', 'sha256:b': 'placeholder', 'sha256:c': 'placeholder',
      })
    })
  })

  it('supports batch choices and clearing only the current session', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: t('imagesBatchOriginal') }))
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    const original = radios.filter(radio => radio.getAttribute('aria-label')?.startsWith('原图:'))
    expect(original.every(radio => radio.checked)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: t('imagesBatchClear') }))
    expect((screen.getAllByRole('radio') as HTMLInputElement[]).every(radio => !radio.checked)).toBe(true)
  })

  it('cancels without running a sync', () => {
    const { controller } = mount()
    fireEvent.click(screen.getByRole('button', { name: t('imagesCancel') }))
    expect(controller.dismissImages).toHaveBeenCalled()
    expect(controller.confirmImages).not.toHaveBeenCalled()
  })
})
