import { SketchHeight, SketchInks, SketchWidth } from './sketch-pad'

export const drawingTools = [
  'Pencil',
  'Pen',
  'Fineliner',
  'Marker',
  'Highlighter',
  'Brush',
  'Fountain Pen',
  'Eraser',
] as const
export type DrawingTool = (typeof drawingTools)[number]
export const toolKeys = ['p', 'n', 'f', 'm', 'h', 'b', 'i', 'e']
export type Sample = readonly [number, number, number]
export interface Mark {
  tool: DrawingTool
  color: string
  size: number
  points: ReadonlyArray<Sample>
}
export interface DrawingRecord {
  marks: ReadonlyArray<Mark | null>
  cursor: number
}
export const blankDrawing: DrawingRecord = { marks: [], cursor: 0 }
export const maxMarks = 500
export const maxSamples = 2000

export function loadDrawing(key: string): DrawingRecord {
  const raw = localStorage.getItem(key)
  if (raw === null) {
    return blankDrawing
  }
  if (raw.length > 4000000) {
    throw new Error('Drawing exceeds storage limit')
  }
  const record: unknown = JSON.parse(raw)
  if (!isDrawingRecord(record)) {
    throw new Error('Unreadable drawing')
  }
  return record
}

export function isDrawingRecord(value: unknown): value is DrawingRecord {
  if (value === null || typeof value !== 'object') {
    return false
  }
  const record = value as DrawingRecord
  return !(
    !Array.isArray(record.marks) ||
    record.marks.length > maxMarks ||
    !Number.isInteger(record.cursor) ||
    record.cursor < 0 ||
    record.cursor > record.marks.length ||
    !record.marks.every(
      (m: Mark | null) =>
        m === null ||
        (m &&
          drawingTools.includes(m.tool) &&
          SketchInks.some(c => c === m.color) &&
          Number.isFinite(m.size) &&
          m.size >= 1 &&
          m.size <= 60 &&
          Array.isArray(m.points) &&
          m.points.length > 0 &&
          m.points.length <= maxSamples &&
          m.points.every(
            p =>
              Array.isArray(p) &&
              p.length === 3 &&
              p.every(Number.isFinite) &&
              p[0] >= 0 &&
              p[0] <= SketchWidth &&
              p[1] >= 0 &&
              p[1] <= SketchHeight &&
              p[2] >= 0 &&
              p[2] <= 1e12
          ))
    )
  )
}

export function visibleMarks(record: DrawingRecord): ReadonlyArray<Mark> {
  const marks = record.marks.slice(0, record.cursor)
  return marks.slice(marks.lastIndexOf(null) + 1) as ReadonlyArray<Mark>
}

function segmentWidth(mark: Mark, a: Sample, b: Sample) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const speed = Math.hypot(dx, dy) / Math.max(1, b[2] - a[2])
  switch (mark.tool) {
    case 'Pencil':
      return (mark.size * 0.65) / (1 + Math.min(speed, 4) * 0.24)
    case 'Pen':
      return mark.size / (1 + Math.min(speed, 4) * 0.18)
    case 'Brush':
      return (mark.size * 2.4) / (1 + Math.min(speed, 4) * 0.5)
    case 'Fountain Pen':
      return (
        mark.size *
        (0.35 + 1.65 * Math.abs(Math.sin(Math.atan2(dy, dx) - Math.PI / 4)))
      )
    case 'Fineliner':
      return mark.size * 0.5
    case 'Marker':
      return mark.size * 2
    case 'Highlighter':
      return mark.size * 4
    case 'Eraser':
      return mark.size * 5
  }
}

/** Only validated numeric samples and fixed inks are used as SVG markup. */
function markSvg(mark: Mark): string {
  const segments = mark.points
    .map((point, index) => {
      const prior = mark.points[Math.max(0, index - 1)]
      const width = segmentWidth(mark, prior, point).toFixed(2)
      return `<path d="M${prior[0]} ${prior[1]}L${point[0]} ${point[1]}" stroke-width="${width}"/>`
    })
    .join('')
  const color = mark.tool === 'Eraser' ? 'black' : mark.color
  return `<g stroke="${color}" stroke-linecap="round" opacity="${mark.tool === 'Highlighter' ? 0.36 : 1}">${segments}</g>`
}

export function drawingLayer(
  marks: ReadonlyArray<Mark>,
  prefix: string
): string {
  let layer = ''
  const masks: string[] = []
  marks.forEach((mark, index) => {
    if (mark.tool !== 'Eraser') {
      layer += markSvg(mark)
      return
    }
    const id = `${prefix}-erase-${index}`
    masks.push(
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${SketchWidth}" height="${SketchHeight}"><rect width="100%" height="100%" fill="white"/>${markSvg(mark)}</mask>`
    )
    layer = `<g mask="url(#${id})">${layer}</g>`
  })
  return `<defs>${masks.join('')}</defs>${layer}`
}
