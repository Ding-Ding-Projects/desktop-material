import * as React from 'react'
import { IGenerationCatalog } from '../../lib/minecraft/world-generation'
import { ChunkAreaEditor, boundArea } from './minecraft-chunk-area'
import { Button } from '../lib/button'
import {
  readGenerationCatalog,
  cancelWorldGeneration,
  generateMinecraftWorld,
  readWorldGeneration,
} from '../main-process-proxy'

export function WorldGeneration({ serverId }: { readonly serverId: string }) {
  const [area, setArea] = React.useState({
    x: -50,
    z: -50,
    width: 100,
    depth: 100,
  })
  const { width, depth } = area
  const [catalog, setCatalog] = React.useState<IGenerationCatalog | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [preset, setPreset] = React.useState('')
  const [flatPreset, setFlatPreset] = React.useState('')
  const [biome, setBiome] = React.useState('')
  const [difficulty, setDifficulty] = React.useState('normal')
  const [mode, setMode] = React.useState('survival')
  const [hardcore, setHardcore] = React.useState(false)
  const [structures, setStructures] = React.useState(true)
  const inspect = async () => {
    setLoading(true)
    try {
      const found = await readGenerationCatalog(serverId)
      setCatalog(found)
      setPreset(found.presets.includes('normal') ? 'normal' : found.presets[0])
      setFlatPreset('')
      setBiome('')
      setStatus('Read generation settings from the verified local server.')
    } catch (error) {
      setCatalog(null)
      setStatus((error as Error).message)
    } finally {
      setLoading(false)
    }
  }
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
    if (!catalog) {
      return
    }
    submitting.current = true
    setRunning(true)
    setStatus('Choose an output folder.')
    try {
      const destination = await generateMinecraftWorld(serverId, {
        ...area,
        version: catalog.version,
        preset,
        flatPreset,
        biome,
        difficulty,
        mode,
        structures,
        hardcore,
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
        Read the registered server jar to load its world presets. Official Java
        Edition releases from 1.19.4 through 1.21.8 are supported. Generation
        requires the server EULA.
      </p>
      <Button disabled={running || loading} onClick={inspect}>
        {loading ? 'Reading server…' : 'Read server presets'}
      </Button>
      {catalog && (
        <p>
          Java Edition {catalog.version} · Java {catalog.java}
        </p>
      )}
      <fieldset disabled={running || !catalog}>
        <legend>Generation area</legend>
        <ChunkAreaEditor area={area} change={setArea} disabled={running} />
        <label>
          Width (chunks){' '}
          <input
            type="number"
            min={1}
            max={100}
            value={width}
            onChange={e =>
              setArea(boundArea({ ...area, width: Number(e.target.value) }))
            }
          />
        </label>
        <label>
          Depth (chunks){' '}
          <input
            type="number"
            min={1}
            max={100}
            value={depth}
            onChange={e =>
              setArea(boundArea({ ...area, depth: Number(e.target.value) }))
            }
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
        {catalog && (
          <>
            <label>
              World preset{' '}
              <select
                value={preset}
                onChange={e => {
                  setPreset(e.target.value)
                  setFlatPreset('')
                  setBiome('')
                }}
              >
                {catalog.presets.map(id => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            {preset === 'flat' && (
              <label>
                Flat layers{' '}
                <select
                  value={flatPreset}
                  onChange={e => setFlatPreset(e.target.value)}
                >
                  <option value="">Preset default</option>
                  {catalog.flatPresets.map(id => (
                    <option key={id}>{id}</option>
                  ))}
                </select>
              </label>
            )}
            {preset !== 'debug_all_block_states' && (
              <label>
                Biome{' '}
                <select value={biome} onChange={e => setBiome(e.target.value)}>
                  <option value="">Use preset biome source</option>
                  {catalog.biomes.map(id => (
                    <option key={id}>{id}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Difficulty{' '}
              <select
                value={difficulty}
                onChange={e => setDifficulty(e.target.value)}
              >
                {['peaceful', 'easy', 'normal', 'hard'].map(id => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label>
              Game mode{' '}
              <select value={mode} onChange={e => setMode(e.target.value)}>
                {['survival', 'creative', 'adventure', 'spectator'].map(id => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={hardcore}
                onChange={e => setHardcore(e.target.checked)}
              />{' '}
              Hardcore
            </label>
            <label>
              <input
                type="checkbox"
                checked={structures}
                onChange={e => setStructures(e.target.checked)}
              />{' '}
              Generate structures
            </label>
          </>
        )}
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
          loading ||
          !catalog ||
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
