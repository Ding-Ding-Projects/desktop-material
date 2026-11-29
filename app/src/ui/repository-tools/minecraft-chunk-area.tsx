import * as React from 'react'

export interface IChunkArea {
  readonly x: number
  readonly z: number
  readonly width: number
  readonly depth: number
}

const size = 256
const bound = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max))

export function boundArea(area: IChunkArea): IChunkArea {
  const width = bound(area.width, 1, 100)
  const depth = bound(area.depth, 1, 100)
  return {
    width,
    depth,
    x: bound(area.x, -128, 128 - width),
    z: bound(area.z, -128, 128 - depth),
  }
}

export function ChunkAreaEditor({
  area,
  disabled,
  change,
}: {
  readonly area: IChunkArea
  readonly disabled: boolean
  readonly change: (area: IChunkArea) => void
}) {
  const ref = React.useRef<HTMLCanvasElement>(null)
  const drag = React.useRef<{
    x: number
    z: number
    start: IChunkArea
    mode: 'draw' | 'move' | 'resize'
  } | null>(null)
  React.useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) {
      return
    }
    const ink = getComputedStyle(canvas).color
    ctx.clearRect(0, 0, size, size)
    ctx.strokeStyle = ink
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.2
    for (let i = 0; i <= size; i += 8) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, size)
      ctx.moveTo(0, i)
      ctx.lineTo(size, i)
      ctx.stroke()
    }
    ctx.fillRect(area.x + 128, area.z + 128, area.width, area.depth)
    ctx.globalAlpha = 1
    ctx.strokeRect(area.x + 128, area.z + 128, area.width, area.depth)
    ctx.fillRect(
      area.x + 128 + area.width - 3,
      area.z + 128 + area.depth - 3,
      3,
      3
    )
  }, [area])
  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: bound(
        Math.floor(((event.clientX - rect.left) / rect.width) * size) - 128,
        -128,
        127
      ),
      z: bound(
        Math.floor(((event.clientY - rect.top) / rect.height) * size) - 128,
        -128,
        127
      ),
    }
  }
  return (
    <>
      <p>
        Drag outside the rectangle to draw, inside to move, or from its lower
        right corner to resize. Arrow keys move one chunk. Shift and an arrow
        resize.
      </p>
      <canvas
        ref={ref}
        width={size}
        height={size}
        style={{
          width: 'min(100%, 256px)',
          height: 'auto',
          touchAction: 'none',
        }}
        tabIndex={disabled ? -1 : 0}
        aria-label={
          'Generation rectangle at chunk ' +
          area.x +
          ', ' +
          area.z +
          ', ' +
          area.width +
          ' by ' +
          area.depth
        }
        onPointerDown={e => {
          if (disabled || e.button !== 0) {
            return
          }
          const { x, z } = point(e)
          const inside =
            x >= area.x &&
            x < area.x + area.width &&
            z >= area.z &&
            z < area.z + area.depth
          const corner =
            inside &&
            x >= area.x + area.width - 4 &&
            z >= area.z + area.depth - 4
          drag.current = {
            x,
            z,
            start: area,
            mode: corner ? 'resize' : inside ? 'move' : 'draw',
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          if (!inside) {
            change({ x, z, width: 1, depth: 1 })
          }
        }}
        onPointerMove={e => {
          const d = drag.current
          if (disabled || !d) {
            return
          }
          const { x, z } = point(e),
            dx = x - d.x,
            dz = z - d.z
          if (d.mode === 'move') {
            change(
              boundArea({ ...d.start, x: d.start.x + dx, z: d.start.z + dz })
            )
          } else if (d.mode === 'resize') {
            change(
              boundArea({
                ...d.start,
                width: Math.min(128 - d.start.x, d.start.width + dx),
                depth: Math.min(128 - d.start.z, d.start.depth + dz),
              })
            )
          } else {
            change(
              boundArea({
                x: Math.min(x, d.x),
                z: Math.min(z, d.z),
                width: Math.abs(dx) + 1,
                depth: Math.abs(dz) + 1,
              })
            )
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onKeyDown={e => {
          if (
            disabled ||
            !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
          ) {
            return
          }
          e.preventDefault()
          const dx =
            Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
          const dz = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
          change(
            boundArea(
              e.shiftKey
                ? { ...area, width: area.width + dx, depth: area.depth + dz }
                : { ...area, x: area.x + dx, z: area.z + dz }
            )
          )
        }}
      />
      <p>
        First chunk {area.x}, {area.z}. Last chunk {area.x + area.width - 1},{' '}
        {area.z + area.depth - 1}.
      </p>
    </>
  )
}
