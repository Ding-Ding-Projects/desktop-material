import * as React from 'react'
import { Mark, Sample } from '../../lib/drawing-record'
import { SketchInks } from '../../lib/sketch-pad'
import { Button } from '../lib/button'

// The guide strokes are the two published specimens on the drawing workspace board.
const samples = [
  { name: 'Pen curve', path: 'M180 340 Q390 35 470 215 T805 212', tool: 'Pen' },
  { name: 'Highlighter line', path: 'M495 351 L765 351', tool: 'Highlighter' },
] as const

export const defaultDrawingBrush = {
  tool: 'Pen',
  color: SketchInks[0],
  size: 4,
} as const

export function DrawingStarters(props: {
  add: (mark: Mark) => void
  empty: () => void
}) {
  const [choice, setChoice] = React.useState(0)
  const path = React.useRef<SVGPathElement>(null)
  const sample = samples[choice]
  const apply = () => {
    const element = path.current
    if (!element) {
      return
    }
    const length = element.getTotalLength()
    const segments = Math.max(1, Math.ceil(length / 8))
    const points: Sample[] = []
    for (let index = 0; index <= segments; index++) {
      const p = element.getPointAtLength((index * length) / segments)
      points.push([Math.round(p.x), Math.round(p.y), index * 16])
    }
    props.add({ ...defaultDrawingBrush, tool: sample.tool, points })
  }
  return (
    <details className="drawing-starters">
      <summary>Start a drawing</summary>
      <label>
        Workspace example{' '}
        <select
          value={choice}
          onChange={e => setChoice(Number(e.currentTarget.value))}
        >
          {samples.map((s, i) => (
            <option key={s.name} value={i}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <svg
        width="180"
        height="100"
        viewBox="0 0 1000 560"
        aria-label={sample.name}
      >
        <path
          ref={path}
          d={sample.path}
          stroke={defaultDrawingBrush.color}
          strokeWidth={sample.tool === 'Highlighter' ? 16 : 4}
          opacity={sample.tool === 'Highlighter' ? 0.36 : 1}
          fill="none"
        />
      </svg>
      <p>
        Add one {sample.tool.toLowerCase()} stroke with the standard black ink
        and width {defaultDrawingBrush.size}. Undo removes the example.
      </p>
      <Button onClick={apply}>Use this example</Button>
      <Button onClick={props.empty}>Start empty with the default pen</Button>
    </details>
  )
}
