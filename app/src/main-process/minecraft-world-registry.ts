import { createHash } from 'crypto'
import { open, mkdir, writeFile } from 'fs/promises'
import * as Path from 'path'
import { fromBuffer } from 'yauzl'
import releases from '../lib/minecraft/generation-releases.json'
import {
  IGenerationCatalog,
  IWorldGeneration,
} from '../lib/minecraft/world-generation'

interface IRegistryData {
  readonly catalog: IGenerationCatalog
  readonly packFormat: number
  readonly presets: ReadonlyMap<string, string>
  readonly flatPresets: ReadonlyMap<string, string>
}

const cache = new Map<string, IRegistryData>()

/** Only called after checking the complete distribution against official metadata. */
function entries(
  bytes: Buffer,
  select: (name: string) => boolean,
  limit: number
): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true }, (error, archive) => {
      if (error || !archive) {
        reject(error || new Error('Cannot read archive.'))
        return
      }
      const result = new Map<string, Buffer>()
      let total = 0
      const fail = (cause: Error) => {
        archive.close()
        reject(cause)
      }
      archive.once('error', fail)
      archive.once('end', () => {
        archive.close()
        resolve(result)
      })
      archive.on('entry', entry => {
        if (!select(entry.fileName)) {
          archive.readEntry()
          return
        }
        total += entry.uncompressedSize
        if (total > limit || result.has(entry.fileName)) {
          fail(new Error('Invalid registry archive.'))
          return
        }
        archive.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(streamError || new Error('Cannot open registry entry.'))
            return
          }
          const chunks: Buffer[] = []
          stream.once('error', fail)
          stream.on('data', chunk => chunks.push(chunk))
          stream.once('end', () => {
            result.set(entry.fileName, Buffer.concat(chunks))
            archive.readEntry()
          })
        })
      })
      archive.readEntry()
    })
  })
}

export async function readGenerationRegistry(
  jar: string
): Promise<IRegistryData> {
  const input = await open(jar, 'r')
  let bytes: Buffer
  try {
    const size = (await input.stat()).size
    if (!releases.some(release => release.size === size)) {
      throw new Error(
        'Choose an official Java release server jar from 1.19.4 through 1.21.8. Other distributions are unavailable for this generator.'
      )
    }
    bytes = Buffer.allocUnsafe(size)
    let offset = 0
    while (offset < size) {
      const { bytesRead } = await input.read(
        bytes,
        offset,
        size - offset,
        offset
      )
      if (!bytesRead) {
        throw new Error('The server jar changed during inspection.')
      }
      offset += bytesRead
    }
    if ((await input.stat()).size !== size) {
      throw new Error('The server jar changed during inspection.')
    }
  } finally {
    await input.close()
  }
  const sha1 = createHash('sha1').update(bytes).digest('hex')
  const release = releases.find(
    row => row.sha1 === sha1 && row.size === bytes.length
  )
  if (!release) {
    throw new Error(
      'The local server jar does not match Mojang release metadata.'
    )
  }
  if (
    release.id === '1.21.4' &&
    createHash('sha256').update(bytes).digest('hex') !==
      '1066970b09e9c671844572291c4a871cc1ac2b85838bf7004fa0e778e10f1358'
  ) {
    throw new Error('Java 1.21.4 SHA-256 verification failed.')
  }
  const cached = cache.get(sha1)
  if (cached) {
    return cached
  }
  const innerName =
    'META-INF/versions/' + release.id + '/server-' + release.id + '.jar'
  const inner = (
    await entries(bytes, name => name === innerName, 64 * 1024 * 1024)
  ).get(innerName)
  if (!inner) {
    throw new Error('The expected versioned server payload is absent.')
  }
  const pathPattern =
    /^data\/minecraft\/worldgen\/(world_preset|biome|flat_level_generator_preset)\/([a-z0-9_/-]+)\.json$/
  const resources = await entries(
    inner,
    name => name === 'version.json' || pathPattern.test(name),
    8 * 1024 * 1024
  )
  const meta = JSON.parse(resources.get('version.json')?.toString() || '{}')
  const packFormat = meta.pack_version?.data
  if (meta.id !== release.id || !Number.isInteger(packFormat)) {
    throw new Error('This server uses an unsupported data pack format.')
  }
  const presets = new Map<string, string>()
  const flatPresets = new Map<string, string>()
  const biomes: string[] = []
  for (const [name, data] of resources) {
    const id = pathPattern.exec(name)
    if (!id) {
      continue
    }
    if (id[1] === 'world_preset') {
      presets.set(id[2], data.toString())
    } else if (id[1] === 'flat_level_generator_preset') {
      flatPresets.set(id[2], data.toString())
    } else {
      biomes.push(id[2])
    }
  }
  if (!presets.size) {
    throw new Error('No world presets found in the selected server.')
  }
  const catalog = {
    version: release.id,
    java: release.java,
    presets: [...presets.keys()].sort(),
    flatPresets: [...flatPresets.keys()].sort(),
    biomes: biomes.sort(),
  }
  const registry = { catalog, packFormat, presets, flatPresets }
  cache.set(sha1, registry)
  return registry
}

export async function writeGenerationPreset(
  stage: string,
  registry: IRegistryData,
  options: IWorldGeneration
) {
  if (options.version !== registry.catalog.version) {
    throw new Error('The server version changed. Read its presets again.')
  }
  const template = registry.presets.get(options.preset)
  if (!template) {
    throw new Error('The selected preset does not exist in this version.')
  }
  const preset = JSON.parse(template)
  const generator = preset.dimensions?.['minecraft:overworld']?.generator
  if (options.flatPreset) {
    const flat = registry.flatPresets.get(options.flatPreset)
    if (generator?.type !== 'minecraft:flat' || !flat) {
      throw new Error('This preset cannot use those flat layers.')
    }
    generator.settings = JSON.parse(flat).settings
  }
  if (options.biome) {
    if (!registry.catalog.biomes.includes(options.biome)) {
      throw new Error('Unknown biome for this release.')
    }
    if (generator?.type === 'minecraft:flat') {
      generator.settings.biome = 'minecraft:' + options.biome
    } else if (generator?.type === 'minecraft:noise') {
      generator.biome_source = {
        type: 'minecraft:fixed',
        biome: 'minecraft:' + options.biome,
      }
    } else {
      throw new Error('This preset cannot use a fixed biome.')
    }
  }
  const pack = Path.join(stage, 'world', 'datapacks', 'desktop-material')
  const presets = Path.join(
    pack,
    'data',
    'desktopmaterial',
    'worldgen',
    'world_preset'
  )
  await mkdir(presets, { recursive: true })
  await writeFile(
    Path.join(pack, 'pack.mcmeta'),
    JSON.stringify({
      pack: {
        pack_format: registry.packFormat,
        description: 'Selected world generation settings',
      },
    })
  )
  await writeFile(Path.join(presets, 'generated.json'), JSON.stringify(preset))
}
