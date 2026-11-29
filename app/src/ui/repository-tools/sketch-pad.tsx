import * as React from 'react'
import { DrawingStarters, defaultDrawingBrush } from './drawing-starters'
import { createHash } from 'crypto'
import { DrawingChange, DrawingHistory } from '../../lib/drawing-history'
import {
  DrawingRecord,
  DrawingTool,
  Mark,
  Sample,
  blankDrawing,
  drawingLayer,
  drawingTools,
  loadDrawing,
  maxMarks,
  maxSamples,
  toolKeys,
  visibleMarks,
} from '../../lib/drawing-record'
import {
  SketchHeight,
  SketchInkNames,
  SketchInks,
  SketchWidth,
} from '../../lib/sketch-pad'
import { Md3DestructiveGate } from '../md3/md3-destructive-gate'
import {
  DrawingAppearanceSettings,
  drawingSurfaceId,
  drawingToolbarId,
  useDrawingAppearance,
} from './drawing-appearance'
import {
  appearanceLockTargetProps,
  isAppearanceTargetBlocked,
} from '../appearance/appearance-lock-gate'
import { Button } from '../lib/button'

let nextSurface = 0
interface Props {
  readonly copyText?: (text: string) => void
  readonly storageKey?: string
  readonly background?: string
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function SketchPad(props: Props) {
  const [image, setImage] = React.useState<{ key: string; src: string } | null>(
    null
  )
  const [notice, setNotice] = React.useState('')
  const sequence = React.useRef(0)
  React.useEffect(
    () => () => {
      sequence.current++
    },
    []
  )
  const open = async (file?: File) => {
    const ticket = ++sequence.current
    if (!file) {
      return
    }
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 16 * 1024 * 1024
    ) {
      setNotice('Choose a PNG, JPEG or WebP image under 16 MiB.')
      return
    }
    try {
      const bytes = Buffer.from(await file.arrayBuffer())
      const src = 'data:' + file.type + ';base64,' + bytes.toString('base64')
      const decoded = new Image()
      decoded.src = src
      await decoded.decode()
      if (ticket !== sequence.current) {
        return
      }
      setImage({
        key:
          'drawing-studio:image:' +
          createHash('sha256').update(src).digest('hex'),
        src,
      })
      setNotice('')
    } catch {
      if (ticket === sequence.current) {
        setNotice('This file could not be opened as an image.')
      }
    }
  }
  return (
    <>
      {!props.background && (
        <div className="sketch-pad-toolbar">
          <label>
            Annotate a local image{' '}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={e => {
                void open(e.currentTarget.files?.[0])
                e.currentTarget.value = ''
              }}
            />
          </label>
          {image && (
            <Button
              onClick={() => {
                sequence.current++
                setImage(null)
                setNotice('')
              }}
            >
              Blank board
            </Button>
          )}
          {notice && <span role="status">{notice}</span>}
        </div>
      )}
      <DrawingBoard
        {...props}
        key={image?.key ?? props.storageKey ?? 'blank'}
        storageKey={image?.key ?? props.storageKey}
        background={image?.src ?? props.background}
      />
    </>
  )
}

function preference(key: string, fallback: string) {
  try {
    return localStorage.getItem('drawing-studio:toolbar:' + key) ?? fallback
  } catch {
    return fallback
  }
}

function DrawingBoard({
  copyText,
  storageKey = 'drawing-studio:blank:v1',
  background,
}: Props) {
  const { value: appearance, paperColor } = useDrawingAppearance()
  const [editAppearance, setEditAppearance] = React.useState(false)
  const initial = React.useMemo(() => {
    try {
      return { record: loadDrawing(storageKey), locked: false }
    } catch {
      return { record: blankDrawing, locked: true }
    }
  }, [storageKey])
  const [record, setRecord] = React.useState(initial.record)
  const [pending, setPending] = React.useState<Mark | null>(null)
  const active = React.useRef<{ id: number; mark: Mark } | null>(null)
  const [tool, setTool] = React.useState<DrawingTool>(defaultDrawingBrush.tool)
  const [color, setColor] = React.useState<string>(defaultDrawingBrush.color)
  const [size, setSize] = React.useState<number>(defaultDrawingBrush.size)
  const [panel, setPanel] = React.useState(() =>
    preference('minimized', 'false') === 'true' ? 'Minimized' : 'Tools'
  )
  const [dock, setDock] = React.useState(() =>
    preference('dock', 'top') === 'bottom' ? 'bottom' : 'top'
  )
  const [menu, setMenu] = React.useState<DrawingTool | null>(null)
  const persisted = React.useRef(initial.record)
  const history = React.useMemo(
    () => new DrawingHistory(storageKey),
    [storageKey]
  )
  function storePreference(key: string, value: string) {
    try {
      localStorage.setItem('drawing-studio:toolbar:' + key, value)
    } catch {
      setMessage('Toolbar preference applies to this session only.')
    }
  }
  function dockToolbar(position: string) {
    setDock(position)
    storePreference('dock', position)
  }
  const [emptyChosen, chooseEmpty] = React.useState(false)
  const [confirm, setConfirm] = React.useState(false)
  const [message, setMessage] = React.useState(
    initial.locked
      ? 'Stored drawing could not be opened. Editing is disabled to preserve it.'
      : ''
  )
  const [id] = React.useState(() => 'drawing-' + ++nextSurface)
  const surface = React.useRef<SVGSVGElement>(null)
  const marks = React.useMemo(() => visibleMarks(record), [record])
  const layer = React.useMemo(() => drawingLayer(marks, id), [marks, id])
  const displayed =
    pending?.tool === 'Eraser'
      ? drawingLayer([...marks, pending], id)
      : layer + (pending ? drawingLayer([pending], id + '-live') : '')
  const description =
    marks.length === 0
      ? 'Empty sketch. Drag to draw.'
      : `Sketch with ${marks.length} ${marks.length === 1 ? 'stroke' : 'strokes'}.`
  function save(next: DrawingRecord, action: DrawingChange) {
    if (isAppearanceTargetBlocked(drawingSurfaceId)) {
      setMessage('Unlock the drawing surface before editing.')
      return
    }
    if (initial.locked) {
      return
    }
    setRecord(next)
    setConfirm(false)
    try {
      const encoded = JSON.stringify(next)
      if (encoded.length > 4000000) {
        throw new Error('Full')
      }
      const saved = loadDrawing(storageKey)
      if (JSON.stringify(saved) !== JSON.stringify(persisted.current)) {
        setMessage(
          'This drawing changed in another view. Export this version before reopening.'
        )
        return
      }
      localStorage.setItem(storageKey, encoded)
      const previous = persisted.current
      persisted.current = next
      history.record(previous, next, action)
      setMessage('')
    } catch {
      setMessage('Drawing is in memory only. Export before closing.')
    }
  }
  function append(mark: Mark | null) {
    if (record.cursor >= maxMarks) {
      setMessage('Drawing history is full. Undo before drawing again.')
      return
    }
    save(
      {
        marks: [...record.marks.slice(0, record.cursor), mark],
        cursor: record.cursor + 1,
      },
      mark === null ? 'Clear drawing' : 'Add drawing stroke'
    )
  }
  function sample(
    e: React.PointerEvent<SVGSVGElement>,
    origin?: Sample
  ): Sample {
    const box = e.currentTarget.getBoundingClientRect()
    let x = ((e.clientX - box.left) * SketchWidth) / (box.width || 1)
    let y = ((e.clientY - box.top) * SketchHeight) / (box.height || 1)
    if (origin && e.shiftKey) {
      const dx = x - origin[0],
        dy = y - origin[1]
      const angle =
        (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4
      const length = Math.hypot(dx, dy)
      x = origin[0] + length * Math.cos(angle)
      y = origin[1] + length * Math.sin(angle)
    }
    return [
      Math.round(Math.max(0, Math.min(SketchWidth, x))),
      Math.round(Math.max(0, Math.min(SketchHeight, y))),
      Math.round(performance.now()),
    ]
  }
  function extend(e: React.PointerEvent<SVGSVGElement>) {
    const current = active.current
    if (
      !current ||
      current.id !== e.pointerId ||
      current.mark.points.length >= maxSamples
    ) {
      return
    }
    const points = current.mark.points
    const point = sample(e, points[0])
    const last = points[points.length - 1]
    if (point[0] === last[0] && point[1] === last[1]) {
      return
    }
    current.mark = { ...current.mark, points: [...points, point] }
    setPending(current.mark)
  }
  async function output(format: 'copy' | 'svg' | 'png', scale = 1) {
    if (!surface.current) {
      return
    }
    const svg = surface.current.cloneNode(true) as SVGSVGElement
    svg.removeAttribute('class')
    svg.setAttribute('width', String(SketchWidth))
    svg.setAttribute('height', String(SketchHeight))
    const text = new XMLSerializer().serializeToString(svg)
    try {
      if (format === 'copy') {
        if (copyText) {
          copyText(text)
        } else {
          await navigator.clipboard.writeText(text)
        }
        setMessage('Copied as SVG.')
        return
      }
      const blob = new Blob([text], { type: 'image/svg+xml' })
      if (format === 'svg') {
        download(blob, 'annotation.svg')
        return
      }
      const url = URL.createObjectURL(blob)
      try {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = SketchWidth * scale
        canvas.height = SketchHeight * scale
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          throw new Error('Canvas unavailable')
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        const png = await new Promise<Blob | null>(resolve =>
          canvas.toBlob(resolve, 'image/png')
        )
        if (!png) {
          throw new Error('PNG unavailable')
        }
        download(png, `annotation-${scale}x.png`)
      } finally {
        URL.revokeObjectURL(url)
      }
    } catch {
      setMessage('Export could not finish. Your drawing is still open.')
    }
  }
  const undo = () => {
    if (record.cursor > 0) {
      save({ ...record, cursor: record.cursor - 1 }, 'Undo drawing edit')
    }
  }
  const redo = () => {
    if (record.cursor < record.marks.length) {
      save({ ...record, cursor: record.cursor + 1 }, 'Redo drawing edit')
    }
  }
  return (
    <section
      className={[
        'sketch-pad',
        'sketch-pad-dock-' + dock,
        'sketch-pad-theme-' + appearance.theme.toLowerCase(),
        appearance.animate ? '' : 'sketch-pad-no-motion',
      ].join(' ')}
      aria-label="Sketch pad"
      onContextMenu={e => {
        if (e.defaultPrevented) {
          return
        }
        e.preventDefault()
        setEditAppearance(true)
      }}
      onDragOver={e => {
        if (e.dataTransfer.types.includes('application/x-drawing-toolbar')) {
          e.preventDefault()
        }
      }}
      onDrop={e => {
        if (e.dataTransfer.getData('application/x-drawing-toolbar') !== id) {
          return
        }
        e.preventDefault()
        const box = e.currentTarget.getBoundingClientRect()
        dockToolbar(e.clientY < box.top + box.height / 2 ? 'top' : 'bottom')
      }}
      onKeyDown={e => {
        if (e.target instanceof HTMLInputElement || e.altKey || e.repeat) {
          return
        }
        if (
          isAppearanceTargetBlocked(drawingToolbarId) ||
          isAppearanceTargetBlocked(drawingSurfaceId)
        ) {
          return
        }
        const key = e.key.toLowerCase()
        if ((e.ctrlKey || e.metaKey) && key === 'z') {
          e.preventDefault()
          e.shiftKey ? redo() : undo()
          return
        }
        if (e.metaKey || e.ctrlKey) {
          return
        }
        const index = toolKeys.indexOf(key)
        if (index >= 0) {
          setTool(drawingTools[index])
          e.preventDefault()
        }
      }}
    >
      {!background && !initial.locked && marks.length === 0 && !emptyChosen && <DrawingStarters add={append} empty={() => {
        setTool(defaultDrawingBrush.tool); setColor(defaultDrawingBrush.color); setSize(defaultDrawingBrush.size); chooseEmpty(true); surface.current?.focus()
      }} />}
      <div
        className="sketch-pad-toolbar"
        role="group"
        aria-label="Drawing tools"
        {...appearanceLockTargetProps(drawingToolbarId)}
      >
        <Button
          onClick={() => {
            storePreference('minimized', String(panel !== 'Minimized'))
            setPanel(panel === 'Minimized' ? 'Tools' : 'Minimized')
          }}
        >
          {panel === 'Minimized' ? tool : 'Minimize'}
        </Button>
        {panel !== 'Minimized' && (
          <>
            <Button
              onClick={() => dockToolbar(dock === 'top' ? 'bottom' : 'top')}
            >
              Dock {dock === 'top' ? 'below' : 'above'}
            </Button>
            <span
              draggable
              onDragStart={e =>
                e.dataTransfer.setData('application/x-drawing-toolbar', id)
              }
            >
              Drag toolbar
            </span>
            {['Tools', 'Ink', 'Size'].map(name => (
              <Button key={name} onClick={() => setPanel(name)}>
                {name}
              </Button>
            ))}
            {panel === 'Tools' &&
              drawingTools.map((name, i) => (
                <Button
                  key={name}
                  tooltip={name + ' (' + toolKeys[i].toUpperCase() + ')'}
                  onContextMenu={e => {
                    e.preventDefault()
                    setMenu(name)
                  }}
                  onClick={() => setTool(name)}
                >
                  {name === tool ? '✓ ' : ''}
                  {name}
                </Button>
              ))}
            {menu && (
              <div role="group" aria-label="Tool shortcut">
                <Button
                  onClick={() => {
                    setTool(menu)
                    setMenu(null)
                  }}
                >
                  Select {menu} (
                  {toolKeys[drawingTools.indexOf(menu)].toUpperCase()})
                </Button>
                <Button onClick={() => setMenu(null)}>Close</Button>
              </div>
            )}
            {panel === 'Ink' &&
              SketchInks.map(ink => (
                <label key={ink}>
                  <input
                    type="radio"
                    checked={color === ink}
                    name={id + '-ink'}
                    onChange={() => setColor(ink)}
                  />
                  {SketchInkNames[ink]}
                </label>
              ))}
            {panel === 'Size' && (
              <label>
                Width {size}
                <input
                  type="range"
                  min="1"
                  max="60"
                  value={size}
                  onChange={e => setSize(Number(e.currentTarget.value))}
                />
              </label>
            )}
          </>
        )}
      </div>
      <div
        {...appearanceLockTargetProps(drawingSurfaceId)}
        className="drawing-paper"
      >
        <svg
          ref={surface}
          className="sketch-pad-surface"
          viewBox={`0 0 ${SketchWidth} ${SketchHeight}`}
          preserveAspectRatio="none"
          role="img"
          tabIndex={0}
          aria-label={description}
          onPointerDown={e => {
            if (
              active.current ||
              initial.locked ||
              (e.button !== undefined && e.button !== 0)
            ) {
              return
            }
            if (record.cursor >= maxMarks) {
              setMessage('Drawing history is full. Undo before drawing again.')
              return
            }
            e.currentTarget.setPointerCapture?.(e.pointerId)
            const mark = { tool, color, size, points: [sample(e)] }
            active.current = { id: e.pointerId, mark }
            setPending(mark)
          }}
          onPointerMove={extend}
          onPointerUp={e => {
            if (!active.current || active.current.id !== e.pointerId) {
              return
            }
            extend(e)
            append(active.current.mark)
            active.current = null
            setPending(null)
          }}
          onPointerCancel={() => {
            active.current = null
            setPending(null)
          }}
        >
          <rect width="100%" height="100%" fill={paperColor} />
          {background && (
            <image
              href={background}
              width={SketchWidth}
              height={SketchHeight}
              preserveAspectRatio="xMidYMid meet"
            />
          )}
          <g dangerouslySetInnerHTML={{ __html: displayed }} />
        </svg>
      </div>
      <Button onClick={() => setEditAppearance(!editAppearance)}>
        Edit drawing appearance
      </Button>
      {editAppearance && <DrawingAppearanceSettings />}
      <div className="sketch-pad-toolbar">
        <Button disabled={record.cursor === 0} onClick={undo}>
          Undo
        </Button>
        <Button disabled={record.cursor === record.marks.length} onClick={redo}>
          Redo
        </Button>
        <Button disabled={marks.length === 0} onClick={() => setConfirm(true)}>
          Clear
        </Button>
        {confirm && (
          <Md3DestructiveGate
            actionId="clear-drawing"
            title="Clear drawing?"
            summary={description}
            irreversible="The board will be cleared. Undo restores this revision."
            targetKeyLabel="Select this board"
            effectKeyLabel="Clear its annotations"
            confirmLabel="Clear drawing"
            onConfirm={() => append(null)}
            onDismissed={() => setConfirm(false)}
          />
        )}
        <Button disabled={!marks.length} onClick={() => output('copy')}>
          Copy as SVG
        </Button>
        <Button disabled={!marks.length} onClick={() => output('svg')}>
          Save SVG
        </Button>
        {[1, 2, 3].map(n => (
          <Button
            key={n}
            disabled={!marks.length}
            onClick={() => output('png', n)}
          >
            PNG {n}×
          </Button>
        ))}
      </div>
      <p className="sketch-pad-status" role="status">
        {message || description}
      </p>
    </section>
  )
}
