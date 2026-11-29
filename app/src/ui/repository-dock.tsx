import * as React from 'react'
import {
  DockviewApi,
  DockviewReact,
  DockviewReadyEvent,
  IDockviewPanelHeaderProps,
} from 'dockview-react'
import { t } from '../lib/i18n'

interface IPanes {
  readonly sidebar: React.ReactNode
  readonly detail: React.ReactNode
}

interface IRepositoryDockProps extends IPanes {
  readonly layoutKey: string
  readonly width: number
}

const Panes = React.createContext<IPanes>({ sidebar: null, detail: null })

const components = {
  sidebar: () => <Panes.Consumer>{panes => <div className="repository-dock-pane">{panes.sidebar}</div>}</Panes.Consumer>,
  detail: () => <Panes.Consumer>{panes => <div className="repository-dock-pane">{panes.detail}</div>}</Panes.Consumer>,
}

function PaneTab({ api }: IDockviewPanelHeaderProps) {
  return <span>{t(api.id === 'sidebar' ? 'dock.sidebar' : 'dock.detail')}</span>
}

export function RepositoryDock(props: IRepositoryDockProps) {
  const api = React.useRef<DockviewApi | null>(null)
  const subscription = React.useRef<{ dispose(): void } | null>(null)
  React.useEffect(() => () => subscription.current?.dispose(), [])

  const ready = ({ api: dock }: DockviewReadyEvent) => {
    api.current = dock
    try {
      const raw = localStorage.getItem(props.layoutKey)
      if (raw && raw.length < 32768) {
        const saved = JSON.parse(raw)
        // Only the two workspace panes can be restored in this host.
        if (Object.keys(saved.panels).sort().join(',') === 'detail,sidebar') {
          dock.fromJSON({
            grid: saved.grid,
            panels: {
              sidebar: { id: 'sidebar', contentComponent: 'sidebar' },
              detail: { id: 'detail', contentComponent: 'detail' },
            },
            activeGroup: saved.activeGroup,
          })
        }
      }
    } catch {
      // An unreadable layout falls back to the original split.
    }
    if (!dock.getPanel('sidebar') || !dock.getPanel('detail')) {
      dock.clear()
      dock.addPanel({ id: 'detail', component: 'detail' })
      dock.addPanel({
        id: 'sidebar',
        component: 'sidebar',
        position: { referencePanel: 'detail', direction: 'left' },
        initialWidth: props.width,
      })
    }
    subscription.current?.dispose()
    subscription.current = dock.onDidLayoutChange(() => {
      try {
        localStorage.setItem(props.layoutKey, JSON.stringify(dock.toJSON()))
      } catch {
        // Restricted or full profile storage still permits in-session arranging.
      }
    })
  }

  function arrange(position: 'right' | 'bottom' | 'center') {
    const detail = api.current?.getPanel('detail')
    const sidebar = api.current?.getPanel('sidebar')
    if (detail && sidebar) {
      detail.api.moveTo({ group: sidebar.group, position })
      detail.api.setActive()
    }
  }

  return (
    <Panes.Provider value={props}>
      <div className="repository-dock">
        <div className="repository-dock-layouts" role="group" aria-label={t('dock.toggle')}>
          <button type="button" onClick={() => arrange('right')}>{t('dock.right')}</button>
          <button type="button" onClick={() => arrange('bottom')}>{t('dock.below')}</button>
          <button type="button" onClick={() => arrange('center')}>{t('dock.tabs')}</button>
        </div>
        <div className="repository-dock-host dockview-theme-light">
          <DockviewReact
            components={components}
            defaultTabComponent={PaneTab}
            disableFloatingGroups={true}
            onReady={ready}
          />
        </div>
      </div>
    </Panes.Provider>
  )
}
