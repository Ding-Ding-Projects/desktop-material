/* eslint-disable react/jsx-no-bind -- interactive controls update the selected kind */
import * as React from 'react'
import { getPersistedLanguageMode, personalizeText } from '../../lib/i18n'
import {
  defaultStep, easingCurves, emptyMotionEditor, IMotionEditor, IMotionStep,
  MotionKind, motionKinds, motionPreset, MotionProfile, NumericStepKey,
  readMotionProfile, stepBounds,
} from '../../models/motion-profile'
import { onSystemMotionPreferenceChanged, systemPrefersReducedMotion } from '../lib/motion-runtime'
import { Button } from '../lib/button'

const kindNames: Record<MotionKind, [string, string]> = {
  page: ['Page entry', '頁面進場'], list: ['List stagger', '清單逐項進場'], card: ['Cards', '卡片'],
  dialog: ['Dialogs', '對話框'], menu: ['Menus', '選單'], sheet: ['Sheets', '面板'],
  tooltip: ['Tooltips', '工具提示'], toast: ['Notifications', '通知'], switch: ['Switches', '開關'],
  chart: ['Charts', '圖表'], progress: ['Progress', '進度'], pulse: ['Live values', '即時數值'],
  tab: ['Tab changes', '分頁切換'], hover: ['Hover lift', '指向時浮起'],
}
const fieldNames: Record<NumericStepKey, [string, string]> = {
  duration: ['Duration (ms)', '時間（毫秒）'], delay: ['Delay (ms)', '延遲（毫秒）'],
  stagger: ['Stagger (ms)', '逐項間隔（毫秒）'], distance: ['Distance (px)', '距離（像素）'],
  scale: ['Starting scale', '起始比例'],
}
const presets = { calm: '平靜', standard: '標準', expressive: '生動', playful: '活潑' } as const
const easings = { standard: '標準', emphasized: '強調', spring: '彈簧', linear: '線性' } as const

function label(en: string, zh: string) {
  const mode = getPersistedLanguageMode()
  return personalizeText(mode === 'english' ? en : mode === 'cantonese' ? zh : en + ' / ' + zh)
}

export function MotionProfileEditor(props: {
  readonly value?: IMotionEditor
  readonly reduced: boolean
  readonly speed: number
  readonly onChange: (value: IMotionEditor) => void
}): JSX.Element {
  const value = props.value ?? emptyMotionEditor
  const latest = React.useRef({ value, onChange: props.onChange })
  latest.current = { value, onChange: props.onChange }
  const [open, setOpen] = React.useState(false)
  const [kind, setKind] = React.useState<MotionKind>('page')
  const [name, setName] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [revision, replay] = React.useState(0)
  const [systemReduced, setSystemReduced] = React.useState(systemPrefersReducedMotion)
  React.useEffect(() => onSystemMotionPreferenceChanged(() => setSystemReduced(systemPrefersReducedMotion())), [])
  const reduced = props.reduced || systemReduced
  const step = value.active[kind] ?? defaultStep
  const change = (active: MotionProfile) => props.onChange({ ...value, active })
  const patch = (update: Partial<IMotionStep>) => change({ ...value.active, [kind]: { ...step, ...update } })
  const preview = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const node = preview.current
    if (!open || !node || reduced || !step.enabled || typeof Element.prototype.animate !== 'function') { return }
    const animations = Array.from(node.children).map((child, i) => child.animate([
      { opacity: 0.25, transform: 'translateY(' + step.distance + 'px) scale(' + step.scale + ')' },
      { opacity: 1, transform: 'none' },
    ], {
      duration: step.duration / props.speed, delay: (step.delay + i * step.stagger) / props.speed,
      easing: 'cubic-bezier(' + step.curve.join(',') + ')', fill: 'backwards',
    }))
    return () => animations.forEach(animation => animation.cancel())
  }, [open, kind, step, revision, reduced, props.speed])

  const importFile = (file: File | undefined) => {
    if (!file) { return }
    const invalid = () => setNotice(label('Invalid motion profile.', '動態設定檔無效。'))
    if (file.size > 32768) { invalid(); return }
    const reader = new FileReader()
    reader.onerror = invalid
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result))
        const profile = data && data.version === 1 && readMotionProfile(data.steps)
        if (!profile) { invalid(); return }
        latest.current.onChange({ ...latest.current.value, active: profile })
        setNotice(label('Profile imported.', '已匯入設定檔。'))
      } catch { invalid() }
    }
    reader.readAsText(file)
  }
  const exportFile = () => {
    const data = JSON.stringify({ version: 1, steps: value.active }, null, 2)
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'motion-profile.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <details className="motion-profile-editor" onToggle={e => setOpen(e.currentTarget.hasAttribute('open'))}>
    <summary>{label('Animation and transition editor', '動畫及轉場編輯器')}</summary>
    {reduced && <p role="status">{label('Reduced motion is active. Previews are paused.', '已啟用減少動態，預覽已暫停。')}</p>}
    <label>{label('Animated element', '動畫元素')}
      <select value={kind} onChange={e => setKind(e.currentTarget.value as MotionKind)}>
        {motionKinds.map(k => <option value={k} key={k}>{label(...kindNames[k])}</option>)}
      </select>
    </label>
    <label><input type="checkbox" checked={step.enabled} onChange={e => patch({ enabled: e.currentTarget.checked })} />
      {label('Animate this element', '為此元素播放動畫')}</label>
    {(Object.keys(fieldNames) as NumericStepKey[]).map(k => <label key={k}>{label(...fieldNames[k])}
      <input type="range" min={stepBounds[k][0]} max={stepBounds[k][1]} step={stepBounds[k][2]}
        value={step[k]} onChange={e => patch({ [k]: Number(e.currentTarget.value) })} />
      <output>{step[k]}</output>
    </label>)}
    <fieldset><legend>{label('Easing curve', '緩動曲線')}</legend>
      <div className="motion-profile-controls">{(Object.keys(easings) as (keyof typeof easings)[]).map(k =>
        <Button key={k} onClick={() => patch({ curve: easingCurves[k] })}>{label(k, easings[k])}</Button>)}</div>
      <svg viewBox="0 -100 100 300" width="100" height="100" aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="3"
          d={`M0 100 C ${step.curve[0] * 100} ${100 - step.curve[1] * 100}, ${step.curve[2] * 100} ${100 - step.curve[3] * 100}, 100 0`} />
      </svg>
      {step.curve.map((n, i) => <label key={i}>{['X1','Y1','X2','Y2'][i]}
        <input type="range" min={i % 2 ? -2 : 0} max={i % 2 ? 3 : 1} step={0.01}
          value={n} onChange={e => patch({ curve: step.curve.map((old, j) => i === j ? Number(e.currentTarget.value) : old) })} />
        <output>{n}</output>
      </label>)}
    </fieldset>
    <div className="motion-profile-preview" aria-hidden="true" ref={preview}><span/><span/><span/></div>
    <div className="motion-profile-controls">
      <Button disabled={reduced || !step.enabled} onClick={() => replay(revision + 1)}>{label('Replay preview', '再播預覽')}</Button>
      <Button onClick={() => { const active = { ...value.active }; delete active[kind]; change(active) }}>{label('Reset element', '重設此元素')}</Button>
      <Button onClick={() => change({})}>{label('Reset all elements', '重設所有元素')}</Button>
    </div>
    <fieldset><legend>{label('Motion profiles', '動態設定檔')}</legend>
      <div className="motion-profile-controls">{(Object.keys(presets) as (keyof typeof presets)[]).map(p =>
        <Button key={p} onClick={() => change(motionPreset(p))}>{label(p, presets[p])}</Button>)}</div>
      <label>{label('New profile name', '新設定檔名稱')}<input value={name} maxLength={64} onChange={e => setName(e.currentTarget.value)} /></label>
      <Button disabled={!name.trim() || value.saved.length >= 24 || value.saved.some(p => p.name === name.trim())}
        onClick={() => { props.onChange({ ...value, saved: [...value.saved, { name: name.trim(), steps: value.active }] }); setName('') }}>
        {label('Save profile', '儲存設定檔')}</Button>
      {value.saved.map(p => <Button key={p.name} onClick={() => change(p.steps)}>{p.name}</Button>)}
      <label>{label('Import JSON', '匯入 JSON')}<input type="file" accept=".json,application/json"
        onChange={e => { importFile(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label>
      <Button onClick={exportFile}>{label('Export JSON', '匯出 JSON')}</Button>
      <output role="status">{notice}</output>
    </fieldset>
  </details>
}
