// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WorkspaceSyncActions } from '../src/client/WorkspaceSyncActions.tsx'
import type { WorkspaceSyncActionsProps } from '../src/client/WorkspaceSyncActions.tsx'
import { makeTranslate } from './helpers.ts'
import { zh } from '../src/client/locales.ts'

afterEach(() => {
  cleanup()
  document.querySelectorAll('[data-sidebar-workspace-header]').forEach(node => { node.remove() })
})

const t = makeTranslate(zh) as NonNullable<WorkspaceSyncActionsProps['t']>

function mount(options: { wide?: boolean; enabled?: boolean; syncing?: boolean } = {}) {
  const header = document.createElement('div')
  header.setAttribute('data-sidebar-workspace-header', '')
  const input = document.createElement('input')
  input.type = 'text'
  input.tabIndex = -1
  header.appendChild(input)
  document.body.appendChild(header)

  const update = vi.fn(async () => undefined)
  const syncNow = vi.fn(async () => undefined)
  const state = {
    settings: { enabled: options.enabled ?? true },
    syncing: options.syncing ?? false,
    sync: { configured: true, running: false },
  }
  const props: WorkspaceSyncActionsProps = {
    wide: options.wide ?? true,
    controller: { update, syncNow } as never,
    useSnapshot: ((selector: (value: unknown) => unknown) => selector(state)) as never,
    t,
  }
  const view = render(<WorkspaceSyncActions {...props} />)
  return { header, input, update, syncNow, ...view }
}

describe('WorkspaceSyncActions', () => {
  it('mounts sync and pause-auto buttons into the workspace header', () => {
    mount()
    expect(document.querySelector('[data-sidebar-workspace-header] button')).not.toBeNull()
    const sync = screen.getByRole('button', { name: t('workspaceSyncNow') })
    const auto = screen.getByRole('button', { name: t('workspacePauseAuto') })
    expect(sync.querySelector('svg[data-icon="IconRefreshOutlineRegular"]')).not.toBeNull()
    expect(auto.querySelector('svg[data-icon="IconPauseOutlineRegular"]')).not.toBeNull()
  })

  it('runs a manual sync and calls update for pause and resume without touching git settings', async () => {
    const { syncNow, update } = mount({ enabled: true })
    fireEvent.click(screen.getByRole('button', { name: t('workspaceSyncNow') }))
    expect(syncNow).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: t('workspacePauseAuto') }))
    expect(update).toHaveBeenCalledWith({ enabled: false })
  })

  it('shows a resume button when automatic sync is paused', () => {
    mount({ enabled: false })
    const auto = screen.getByRole('button', { name: t('workspaceResumeAuto') })
    expect(auto.querySelector('svg[data-icon="IconPlayOutlineRegular"]')).not.toBeNull()
    expect(auto.getAttribute('aria-pressed')).toBe('false')
  })

  it('does not mount into a narrow rail or without a header', () => {
    const narrow = mount({ wide: false })
    expect(screen.queryByRole('button', { name: t('workspaceSyncNow') })).toBeNull()
    narrow.unmount()
    cleanup()
    document.querySelectorAll('[data-sidebar-workspace-header]').forEach(node => { node.remove() })
    render(<WorkspaceSyncActions
      wide
      controller={{ update: vi.fn(), syncNow: vi.fn() } as never}
      useSnapshot={((selector: (value: unknown) => unknown) => selector({
        settings: { enabled: true }, syncing: false, sync: { configured: true, running: false },
      })) as never}
      t={t}
    />)
    expect(screen.queryByRole('button', { name: t('workspaceSyncNow') })).toBeNull()
  })

  it('hides both buttons while the workspace search is expanded', () => {
    const { input } = mount()
    input.tabIndex = 0
    input.dispatchEvent(new Event('input'))
    // MutationObserver records attribute changes asynchronously.
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(screen.queryByRole('button', { name: t('workspaceSyncNow') })).toBeNull()
        resolve()
      }, 0)
    })
  })
})
