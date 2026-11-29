import * as React from 'react'
import { Button } from '../lib/button'
import {
  cancelWorldGeneration,
  generateMinecraftWorld,
  readWorldGeneration,
} from '../main-process-proxy'

export function WorldGeneration({ serverId }: { readonly serverId: string }) {
  const [width, setWidth] = React.useState(100)
  const [depth, setDepth] = React.useState(100)
  const [seed, setSeed] = React.useState('')
  const [format, setFormat] = React.useState<'folder' | 'zip'>('folder')
  const [running, setRunning] = React.useState(false)
  const [status, setStatus] = React.useState('')
  const submitting = React.useRef(false)
  React.useEffect(() => {
    let active = true
    const poll = async () => {
      try {
        const message = await readWorldGeneration(serverId)
        if (active && message) {
          setRunning(true)
          setStatus(message)
        }
        if (active && !message && !submitting.current) {
          setRunning(false)
        }
      } catch {
        /* The initiating call reports generation errors. */
      }
    }
    void poll()
    const timer = window.setInterval(poll, 1500)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [serverId])
  const start = async () => {
    submitting.current = true
    setRunning(true)
    setStatus('Choose an output folder.')
    try {
      const destination = await generateMinecraftWorld(serverId, {
        width,
        depth,
        seed,
        format,
      })
      setStatus(
        destination
          ? 'Saved and verified: ' + destination
          : 'Folder selection cancelled.'
      )
    } catch (error) {
      setStatus((error as Error).message)
    } finally {
      submitting.current = false
      setRunning(false)
    }
  }
  return (
    <details>
      <summary>Generate and export world</summary>
      <p>
        Official Java 1.21.4, with Java 21 and an accepted EULA. Generates
        terrain around chunk (0, 0) in a separate local server.
      </p>
      <fieldset disabled={running}>
        <legend>Generation area</legend>
        <label>
          Width (chunks){' '}
          <input
            type="number"
            min={1}
            max={100}
            value={width}
            onChange={e => setWidth(Number(e.target.value))}
          />
        </label>
        <label>
          Depth (chunks){' '}
          <input
            type="number"
            min={1}
            max={100}
            value={depth}
            onChange={e => setDepth(Number(e.target.value))}
          />
        </label>
        <p>
          {width * 16} × {depth * 16} blocks, {width * depth} chunks.
        </p>
        <label>
          Seed (optional){' '}
          <input
            value={seed}
            maxLength={64}
            onChange={e => setSeed(e.target.value)}
          />
        </label>
        <label>
          Output{' '}
          <select
            value={format}
            onChange={e =>
              setFormat(e.target.value === 'zip' ? 'zip' : 'folder')
            }
          >
            <option value="folder">Folder</option>
            <option value="zip">ZIP</option>
          </select>
        </label>
      </fieldset>
      <Button
        disabled={
          running ||
          ![width, depth].every(n => Number.isInteger(n) && n >= 1 && n <= 100)
        }
        onClick={start}
      >
        Browse and generate
      </Button>
      {running && (
        <Button onClick={() => cancelWorldGeneration(serverId)}>
          Cancel generation
        </Button>
      )}
      <p role="status">{status}</p>
    </details>
  )
}
