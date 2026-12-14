// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SessionSyncDot } from '../src/client/SessionSyncDot.tsx'
import type { SessionSyncDotProps } from '../src/client/SessionSyncDot.tsx'
import { makeTranslate } from './helpers.ts'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const t = makeTranslate(zh) as NonNullable<SessionSyncDotProps['t']>

function mount(overrides: Partial<SessionSyncDotProps> = {}) {
  const controller = { load: vi.fn(async () => undefined) }
  const state = {
    sync: {
      selectedIds: ['s1'],
      sessionStates: { s1: 'conflict' },
      lastSyncAt: undefined,
      lastError: undefined,
    },
  }
  const requestConflict = vi.fn()
  const parentClick = vi.fn()
  const props: SessionSyncDotProps = {
    controller: controller as never,
    useSnapshot: ((selector: (value: unknown) => unknown) => selector(state)) as never,
    t,
    sessionId: 's1' as SessionSyncDotProps['sessionId'],
    session: { id: 's1', title: 'Demo' },
    requestConflict,
    ...overrides,
  }
  const view = render(<div onClick={parentClick}><SessionSyncDot {...props} /></div>)
  return { controller, requestConflict, parentClick, ...view }
}

describe('SessionSyncDot conflict control', () => {
  it('renders a single conflict icon without a trailing dot', () => {
    const { requestConflict, parentClick } = mount()
    expect(screen.queryByRole('img', { name: t('dotConflict') })).toBeNull()
    const button = screen.getByRole('button', { name: t('resolveConflict') })
    expect(button.textContent).toBe('')
    expect(button.querySelector('svg[data-icon="IconBranchOutlineRegular"]')).not.toBeNull()
    fireEvent.click(button)
    expect(requestConflict).toHaveBeenCalledWith('s1', 'Demo')
    expect(parentClick).not.toHaveBeenCalled()
  })
})
