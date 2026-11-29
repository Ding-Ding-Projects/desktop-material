import * as React from 'react'
import { createHash } from 'crypto'
import { Button } from '../lib/button'
import { Dialog } from '../dialog'
import { SketchPad } from './sketch-pad'

export function AnnotationAction(props: {
  label: string
  snapshot: () => string
}) {
  const [image, setImage] = React.useState<{ src: string; key: string } | null>(
    null
  )
  const [notice, setNotice] = React.useState('')
  return (
    <>
      <Button
        onClick={() => {
          try {
            const src = props.snapshot()
            const key =
              'drawing-studio:image:' +
              createHash('sha256').update(src).digest('hex')
            setImage({ src, key })
            setNotice('')
          } catch {
            setNotice(
              'This preview cannot be read locally. No annotation has been saved.'
            )
          }
        }}
      >
        {props.label}
      </Button>
      {notice && <span role="status">{notice}</span>}
      {image && (
        <Dialog
          className="sketch-pad-dialog"
          title={props.label}
          onDismissed={() => setImage(null)}
        >
          <SketchPad background={image.src} storageKey={image.key} />
        </Dialog>
      )}
    </>
  )
}

/** Composite only the two decoded image layers, excluding unrelated window contents. */
export function comparisonFrame(
  root: HTMLElement,
  mode: 'swipe' | 'opacity' | 'difference',
  fraction: number
) {
  const box = root.getBoundingClientRect()
  const ratio = Math.min(1, 2048 / Math.max(box.width, box.height))
  if (!Number.isFinite(ratio) || box.width < 1 || box.height < 1) {
    throw new Error('Preview has no dimensions')
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(box.width * ratio))
  canvas.height = Math.max(1, Math.round(box.height * ratio))
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas unavailable')
  }
  ctx.scale(ratio, ratio)
  const modes = ['previous', 'current'] as const
  for (const version of modes) {
    const img = root.querySelector<HTMLImageElement>(
      '.image-diff-' + version + ' img'
    )
    if (!img?.complete || !img.naturalWidth) {
      throw new Error('Image unavailable')
    }
    const r = img.getBoundingClientRect()
    ctx.save()
    if (mode === 'swipe') {
      const split = box.width * fraction
      ctx.beginPath()
      ctx.rect(
        version === 'previous' ? 0 : split,
        0,
        version === 'previous' ? split : box.width - split,
        box.height
      )
      ctx.clip()
    }
    if (version === 'current') {
      if (mode === 'opacity') {
        ctx.globalAlpha = fraction
      }
      if (mode === 'difference') {
        ctx.globalCompositeOperation = 'difference'
      }
    }
    ctx.drawImage(img, r.left - box.left, r.top - box.top, r.width, r.height)
    ctx.restore()
  }
  return canvas.toDataURL('image/png')
}

/** Rasterize a selected passage or a text page without inserting document HTML in the host. */
function pageOfText(lines: ReadonlyArray<string>, page: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 560
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas unavailable')
  }
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 1000, 560)
  ctx.font = '20px sans-serif'
  ctx.fillStyle = '#20252a'
  lines
    .slice(page * 18, page * 18 + 18)
    .forEach((line, i) => ctx.fillText(line, 28, 40 + i * 28, 944))
  return canvas.toDataURL('image/png')
}

export function DocumentAnnotation(props: {
  getDocument: () => Document | null
}) {
  const [lines, setLines] = React.useState<ReadonlyArray<string>>([])
  const [page, setPage] = React.useState(0)
  const [notice, setNotice] = React.useState('')
  const [media, setMedia] = React.useState<
    ReadonlyArray<HTMLImageElement | HTMLVideoElement>
  >([])
  function choose() {
    const doc = props.getDocument()
    const text = doc?.getSelection()?.toString() || doc?.body?.innerText || ''
    if (text.length > 200000) {
      setNotice('Select a shorter passage before annotating.')
      return
    }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!doc || !ctx) {
      setNotice('Document is unavailable.')
      return
    }
    const split: string[] = []
    ctx.font = '20px sans-serif'
    for (const paragraph of text.split(/\r?\n/)) {
      let line = ''
      let width = 0
      for (const char of paragraph) {
        const advance = ctx.measureText(char).width
        if (width + advance > 930 && line) {
          split.push(line)
          line = ''
          width = 0
        }
        line += char
        width += advance
      }
      split.push(line)
    }
    setLines(text.trim() ? split : [])
    setPage(0)
    const items = Array.from(
      doc.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img,video')
    ).filter(
      el => el.tagName === 'VIDEO' || (el as HTMLImageElement).naturalWidth > 0
    )
    setMedia(items)
    setNotice(
      !text.trim() && !items.length ? 'No content available to annotate.' : ''
    )
  }
  return (
    <div className="sketch-pad-toolbar">
      <Button onClick={choose}>Choose an annotation target</Button>
      {lines.length > 0 && (
        <>
          <label>
            Text page{' '}
            <input
              type="number"
              min={1}
              max={Math.ceil(lines.length / 18)}
              value={page + 1}
              onChange={e =>
                setPage(
                  Math.max(
                    0,
                    Math.min(
                      Math.ceil(lines.length / 18) - 1,
                      (e.currentTarget.valueAsNumber || 1) - 1
                    )
                  )
                )
              }
            />
          </label>
          <span>of {Math.ceil(lines.length / 18)}</span>
          <AnnotationAction
            label="Annotate reflowed text page"
            snapshot={() => pageOfText(lines, page)}
          />
        </>
      )}
      {media.map((el, index) => (
        <AnnotationAction
          key={index}
          label={
            (el.tagName === 'VIDEO'
              ? 'Annotate video frame '
              : 'Annotate image ') +
            (index + 1)
          }
          snapshot={() => {
            if (!el.isConnected || el.ownerDocument !== props.getDocument()) {
              throw new Error('Document changed')
            }
            const video = el.tagName === 'VIDEO'
            const w = video
              ? (el as HTMLVideoElement).videoWidth
              : (el as HTMLImageElement).naturalWidth
            const h = video
              ? (el as HTMLVideoElement).videoHeight
              : (el as HTMLImageElement).naturalHeight
            if (!w || !h) {
              throw new Error('Media unavailable')
            }
            const ratio = Math.min(1, 2048 / Math.max(w, h))
            const c = document.createElement('canvas')
            c.width = Math.max(1, Math.round(w * ratio))
            c.height = Math.max(1, Math.round(h * ratio))
            const ctx = c.getContext('2d')
            if (!ctx) {
              throw new Error('Canvas unavailable')
            }
            ctx.drawImage(el, 0, 0, c.width, c.height)
            return c.toDataURL('image/png')
          }}
        />
      ))}
      {notice && <span role="status">{notice}</span>}
    </div>
  )
}
