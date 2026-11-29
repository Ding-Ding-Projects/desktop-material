import * as React from 'react'
import { AppearanceLockControl } from '../appearance/appearance-lock-control'
import { appearanceLockTargetProps } from '../appearance/appearance-lock-gate'

const preferenceKey = 'drawing-studio:appearance:v1'
const changedEvent = 'drawing-studio-appearance-changed'
export const drawingSurfaceId = 'drawing-studio-surface'
export const drawingToolbarId = 'drawing-studio-toolbar'
const papers = { White: '#ffffff', Cream: '#fff8df', Slate: '#344350' }
type Paper = keyof typeof papers
type Theme = 'System' | 'Light' | 'Dark'
interface Preferences {
  paper: Paper
  theme: Theme
  animate: boolean
}
const defaults: Preferences = { paper: 'White', theme: 'System', animate: true }

function read(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}')
    return {
      paper: Object.prototype.hasOwnProperty.call(papers, data.paper)
        ? data.paper
        : 'White',
      theme: ['Light', 'Dark'].includes(data.theme) ? data.theme : 'System',
      animate: typeof data.animate === 'boolean' ? data.animate : true,
    }
  } catch {
    return defaults
  }
}

export function useDrawingAppearance() {
  const [value, setValue] = React.useState(read)
  React.useEffect(() => {
    const refresh = () => setValue(read())
    window.addEventListener(changedEvent, refresh)
    const fromStorage = (e: StorageEvent) => {
      if (e.key === preferenceKey || e.key === null) {
        refresh()
      }
    }
    window.addEventListener('storage', fromStorage)
    return () => {
      window.removeEventListener(changedEvent, refresh)
      window.removeEventListener('storage', fromStorage)
    }
  }, [])
  return { value, paperColor: papers[value.paper] }
}

export function DrawingAppearanceSettings() {
  const { value } = useDrawingAppearance()
  const [tab, setTab] = React.useState('Appearance')
  const [notice, setNotice] = React.useState('')
  function save(change: Partial<Preferences>) {
    try {
      localStorage.setItem(
        preferenceKey,
        JSON.stringify({ ...read(), ...change })
      )
      window.dispatchEvent(new Event(changedEvent))
      setNotice('')
    } catch {
      setNotice('Drawing preferences could not be saved.')
    }
  }
  return (
    <fieldset className="drawing-settings">
      <legend>Drawing appearance and locks</legend>
      <label>
        Settings section{' '}
        <select value={tab} onChange={e => setTab(e.currentTarget.value)}>
          <option>Appearance</option>
          <option>Animation and transition</option>
          <option>Element locks</option>
        </select>
      </label>
      {tab === 'Appearance' && (
        <>
          <label {...appearanceLockTargetProps(drawingSurfaceId)}>
            {' '}
            Paper{' '}
            <select
              value={value.paper}
              onChange={e => save({ paper: e.currentTarget.value as Paper })}
            >
              {Object.keys(papers).map(p => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label {...appearanceLockTargetProps(drawingToolbarId)}>
            {' '}
            Toolbar theme{' '}
            <select
              value={value.theme}
              onChange={e => save({ theme: e.currentTarget.value as Theme })}
            >
              {['System', 'Light', 'Dark'].map(t => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {tab === 'Animation and transition' && (
        <label {...appearanceLockTargetProps(drawingToolbarId)}>
          <input
            type="checkbox"
            checked={value.animate}
            onChange={e => save({ animate: e.currentTarget.checked })}
          />{' '}
          Animate toolbar changes when motion is enabled
        </label>
      )}
      {tab === 'Element locks' && (
        <>
          <AppearanceLockControl
            targetId={drawingSurfaceId}
            targetLabel="Drawing surface"
          />
          <AppearanceLockControl
            targetId={drawingToolbarId}
            targetLabel="Drawing toolbar"
          />
        </>
      )}
      <span role="status">{notice}</span>
    </fieldset>
  )
}
