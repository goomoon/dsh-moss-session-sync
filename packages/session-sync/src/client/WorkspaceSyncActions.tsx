/**
 * Workspace-header quick actions: Sync now and pause/resume automatic sync.
 *
 * The workspace tree does not publish a header-action slot, so the buttons are
 * portaled into its section header. The header is host DOM, not ours: the
 * portal fails soft when it is absent (for example in a narrow rail or an
 * older host), and is re-attached when the host replaces the header.
 */

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { IconPauseOutlineRegular, IconPlayOutlineRegular, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SyncSectionController, SyncSectionState } from './controller.ts'
import type { en } from './locales.ts'
import css from './WorkspaceSyncActions.module.css'

const HEADER_SELECTOR = '[data-sidebar-workspace-header]'
const ERROR_CLEAR_MS = 6_000

/** Props handed down by the footer, which owns the injected controller face. */
export interface WorkspaceSyncActionsProps {
  wide?: boolean
  controller?: SyncSectionController
  useSnapshot?: (selector: (state: SyncSectionState) => SyncSectionState) => SyncSectionState
  t?: (key: keyof typeof en, params?: Record<string, unknown>) => string
}

/**
 * Render the workspace-header actions through a portal into the host header.
 * @param props - controller, snapshot hook, translator, and sidebar width flag.
 * @returns the portal when the wide sidebar header exists, otherwise null.
 */
export function WorkspaceSyncActions({ wide, controller, useSnapshot, t }: WorkspaceSyncActionsProps) {
  const [container] = useState(() => {
    const element = document.createElement('span')
    element.className = css.portal
    return element
  })
  const [searchExpanded, setSearchExpanded] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [toggleError, setToggleError] = useState<string | null>(null)

  useEffect(() => {
    if (wide !== true) {
      container.remove()
      return
    }
    const mount = (): void => {
      const header = document.querySelector<HTMLElement>(HEADER_SELECTOR)
      if (header === null) {
        container.remove()
        return
      }
      if (container.parentElement !== header) header.appendChild(container)
      const input = header.querySelector<HTMLInputElement>('input[type="text"]')
      setSearchExpanded(input !== null && input.tabIndex >= 0)
    }
    mount()
    const observer = new MutationObserver(mount)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['tabindex'],
    })
    return () => {
      observer.disconnect()
      container.remove()
    }
  }, [container, wide])

  useEffect(() => {
    if (toggleError === null) return
    const timer = setTimeout(() => { setToggleError(null) }, ERROR_CLEAR_MS)
    return () => { clearTimeout(timer) }
  }, [toggleError])

  if (controller === undefined || useSnapshot === undefined || t === undefined) return null

  const state = useSnapshot((snapshot: SyncSectionState) => snapshot)
  if (wide !== true) return null
  const sync = state.sync
  if (sync?.configured !== true) return null
  const autoEnabled = state.settings?.enabled === true
  const running = state.syncing || sync.running
  const syncLabel = running ? t('syncing') : t('workspaceSyncNow')
  const autoLabel = autoEnabled ? t('workspacePauseAuto') : t('workspaceResumeAuto')
  const autoTooltip = toggleError === null
    ? autoLabel
    : t('workspaceActionFailed', { message: toggleError })

  const runSync = (): void => {
    if (running) return
    void controller.syncNow()
  }
  const toggleAuto = (): void => {
    if (running || toggling) return
    setToggleError(null)
    setToggling(true)
    void controller.update({ enabled: !autoEnabled }).then((failure) => {
      if (failure !== undefined) setToggleError(failure)
    }).finally(() => { setToggling(false) })
  }

  return createPortal(
    searchExpanded ? null : (
      <>
        <Tooltip label={syncLabel} side="bottom" delayMs={300} portal>
          <button
            type="button"
            className={css.button}
            aria-label={syncLabel}
            aria-busy={running}
            disabled={running}
            onClick={runSync}
          >
            <IconRefreshOutlineRegular size={14} />
          </button>
        </Tooltip>
        <Tooltip label={autoTooltip} side="bottom" delayMs={300} portal>
          <button
            type="button"
            className={css.button}
            aria-label={autoLabel}
            aria-pressed={autoEnabled}
            disabled={running || toggling}
            onClick={toggleAuto}
          >
            {autoEnabled ? <IconPauseOutlineRegular size={14} /> : <IconPlayOutlineRegular size={14} />}
          </button>
        </Tooltip>
      </>
    ),
    container,
  )
}
