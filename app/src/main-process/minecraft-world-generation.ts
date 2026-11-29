import { spawn, execFile } from 'child_process'
import { createHash, randomUUID } from 'crypto'
import { createReadStream } from 'fs'
import {
  copyFile,
  cp,
  link,
  mkdir,
  mkdtemp,
  open,
  readdir,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'fs/promises'
import * as Path from 'path'
import { createInterface } from 'readline'
import { tmpdir } from 'os'
import { promisify } from 'util'
import { IMinecraftServer, isMinecraftReadyLine } from '../lib/minecraft/server'
import { IWorldGeneration } from '../lib/minecraft/world-generation'

import {
  readGenerationRegistry,
  writeGenerationPreset,
} from './minecraft-world-registry'

const run = promisify(execFile)

async function digest(file: string) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) {
    hash.update(bytes)
  }
  return hash.digest('hex')
}

async function manifest(root: string, relative = ''): Promise<string[]> {
  const rows: string[] = []
  for (const entry of await readdir(Path.join(root, relative), {
    withFileTypes: true,
  })) {
    const name = Path.join(relative, entry.name)
    if (entry.isDirectory()) {
      rows.push(...(await manifest(root, name)))
    } else if (entry.isFile()) {
      rows.push(JSON.stringify([name, await digest(Path.join(root, name))]))
    } else {
      throw new Error('Unexpected link or special file in the generated world.')
    }
  }
  return rows.sort()
}

async function verifyRegionChunks(world: string, area: IWorldGeneration) {
  const { x: x0, z: z0, width, depth } = area
  const headers = new Map<string, { bytes: Buffer; size: number }>()
  for (let x = x0; x < x0 + width; x++) {
    for (let z = z0; z < z0 + depth; z++) {
      const name = 'r.' + Math.floor(x / 32) + '.' + Math.floor(z / 32) + '.mca'
      let header = headers.get(name)
      if (!header) {
        const handle = await open(Path.join(world, 'region', name), 'r')
        try {
          const bytes = Buffer.alloc(4096)
          const read = await handle.read(bytes, 0, bytes.length, 0)
          if (read.bytesRead !== bytes.length) {
            throw new Error('Incomplete region index: ' + name)
          }
          header = { bytes, size: (await handle.stat()).size }
          headers.set(name, header)
        } finally {
          await handle.close()
        }
      }
      const offset = 4 * ((x & 31) + 32 * (z & 31))
      const sector = header.bytes.readUIntBE(offset, 3)
      const count = header.bytes[offset + 3]
      if (sector < 2 || !count || (sector + count) * 4096 > header.size) {
        throw new Error('Chunk missing from saved region: ' + x + ', ' + z)
      }
    }
  }
}

const pause = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms))

async function generate(
  server: IMinecraftServer,
  stage: string,
  options: IWorldGeneration,
  signal: AbortSignal,
  progress: (message: string) => void
) {
  const child = spawn(
    server.javaPath,
    [
      '-Xmx' + Math.min(2048, server.memoryMegabytes) + 'M',
      '-jar',
      'server.jar',
      'nogui',
    ],
    {
      cwd: stage,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    }
  )
  const terminate = () => {
    child.kill()
  }
  process.once('exit', terminate)
  let closed = false
  let reason = ''
  let ready = false
  let matched = false
  let marker = ''
  const done = new Promise<void>(resolve =>
    child.once('close', code => {
      closed = true
      if (code !== 0 && !reason) {
        reason = 'Java exited with code ' + code
      }
      resolve()
    })
  )
  child.on('error', error => {
    reason = error.message
  })
  child.stdin.on('error', error => {
    reason = error.message
  })
  child.stderr.resume()
  const lines = createInterface({ input: child.stdout })
  lines.on('line', line => {
    if (isMinecraftReadyLine(line)) {
      ready = true
    }
    if (marker && line.endsWith('[Server] ' + marker)) {
      matched = true
    }
  })
  const deadline = Date.now() + 45 * 60_000
  function check() {
    if (signal.aborted || Date.now() > deadline || closed || reason) {
      throw new Error(
        reason ||
          (signal.aborted
            ? 'Generation cancelled.'
            : 'Generation stopped before the world was saved.')
      )
    }
  }
  function send(command: string) {
    child.stdin.write(command + '\n')
  }
  try {
    while (!ready) {
      check()
      await pause(250)
    }
    const { x: x0, z: z0 } = options
    const centerX = x0 + Math.floor(options.width / 2)
    const centerZ = z0 + Math.floor(options.depth / 2)
    let completed = 0
    for (let x = x0; x < x0 + options.width; x += 8) {
      for (let z = z0; z < z0 + options.depth; z += 8) {
        check()
        const xmax = Math.min(x + 7, x0 + options.width - 1)
        const zmax = Math.min(z + 7, z0 + options.depth - 1)
        send(
          'forceload add ' + [x * 16, z * 16, xmax * 16, zmax * 16].join(' ')
        )
        const conditions: string[] = []
        for (let i = x; i <= xmax; i++) {
          for (let j = z; j <= zmax; j++) {
            conditions.push('if loaded ' + i * 16 + ' 64 ' + j * 16)
          }
        }
        marker = randomUUID()
        matched = false
        const batchDeadline = Date.now() + 120_000
        while (!matched) {
          check()
          if (Date.now() > batchDeadline) {
            throw new Error('Timed out waiting for generated chunks.')
          }
          send('execute ' + conditions.join(' ') + ' run say ' + marker)
          await pause(500)
        }
        if (
          centerX >= x &&
          centerX <= xmax &&
          centerZ >= z &&
          centerZ <= zmax
        ) {
          send(
            'execute positioned ' +
              centerX * 16 +
              ' 0 ' +
              centerZ * 16 +
              ' positioned over motion_blocking_no_leaves run setworldspawn ~ ~ ~'
          )
        }
        send('forceload remove all')
        completed += conditions.length
        progress(
          completed + ' / ' + options.width * options.depth + ' chunks loaded.'
        )
      }
    }
    check()
    send('save-all flush')
    send('stop')
    while (!closed) {
      if (signal.aborted || Date.now() > deadline) {
        throw new Error('World save interrupted.')
      }
      await pause(250)
    }
    if (reason) {
      throw new Error(reason)
    }
  } finally {
    if (!closed) {
      child.kill()
    }
    await done
    process.removeListener('exit', terminate)
    lines.close()
  }
}

export async function exportGeneratedWorld(
  server: IMinecraftServer,
  options: IWorldGeneration,
  parent: string,
  signal: AbortSignal,
  progress: (message: string) => void
) {
  if (
    !options ||
    typeof options.seed !== 'string' ||
    ![options.width, options.depth].every(
      n => Number.isInteger(n) && n >= 1 && n <= 100
    ) ||
    ![options.x, options.z].every(n => Number.isInteger(n) && n >= -128) ||
    options.x + options.width > 128 ||
    options.z + options.depth > 128 ||
    !['peaceful', 'easy', 'normal', 'hard'].includes(options.difficulty) ||
    !['survival', 'creative', 'adventure', 'spectator'].includes(
      options.mode
    ) ||
    typeof options.hardcore !== 'boolean' ||
    typeof options.structures !== 'boolean' ||
    !['folder', 'zip'].includes(options.format) ||
    !/^[a-zA-Z0-9 -]{0,64}$/.test(options.seed)
  ) {
    throw new Error(
      'Choose 1–100 chunks per side and a seed of up to 64 letters, numbers, spaces or hyphens.'
    )
  }
  const source = Path.join(server.directory, server.jar)
  if ((await stat(source)).size > 100 * 1024 * 1024) {
    throw new Error('Select an official supported Java server jar.')
  }
  for (const directory of [tmpdir(), parent]) {
    const space = await statfs(directory)
    const reserve =
      512 * 1024 * 1024 + options.width * options.depth * 160 * 1024
    if (space.bavail * space.bsize < reserve) {
      throw new Error(
        'Insufficient free space for the selected generation area.'
      )
    }
  }
  const stage = await mkdtemp(Path.join(tmpdir(), 'desktop-world-'))
  let outputStage: string | undefined
  try {
    const jar = Path.join(stage, 'server.jar')
    await copyFile(source, jar)
    const registry = await readGenerationRegistry(jar)
    await writeGenerationPreset(stage, registry, options)
    await copyFile(
      Path.join(server.directory, 'eula.txt'),
      Path.join(stage, 'eula.txt')
    )
    await writeFile(
      Path.join(stage, 'server.properties'),
      [
        'server-ip=127.0.0.1',
        'server-port=0',
        'white-list=true',
        'enable-rcon=false',
        'enable-query=false',
        'max-players=1',
        'pause-when-empty-seconds=-1',
        'view-distance=2',
        'simulation-distance=2',
        'level-name=world',
        'level-type=desktopmaterial:generated',
        'initial-enabled-packs=vanilla,file/desktop-material',
        'difficulty=' + options.difficulty,
        'gamemode=' + options.mode,
        'hardcore=' + options.hardcore,
        'generate-structures=' + options.structures,
        'level-seed=' + options.seed,
      ].join('\n')
    )
    await generate(server, stage, options, signal, progress)
    progress('Verifying generated files…')
    const world = Path.join(stage, 'world')
    if (!(await stat(Path.join(world, 'level.dat'))).size) {
      throw new Error('Generated world metadata is empty.')
    }
    await verifyRegionChunks(world, options)
    const original = await manifest(world)
    outputStage = await mkdtemp(Path.join(parent, '.world-export-'))
    const checkFolder = Path.join(outputStage, 'world')
    const archive = Path.join(outputStage, 'world.zip')
    if (options.format === 'zip') {
      const tar = Path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'tar.exe'
      )
      await run(tar, ['-a', '-cf', archive, '-C', world, '.'], {
        windowsHide: true,
        timeout: 300_000,
        signal,
      })
      await mkdir(checkFolder)
      await run(tar, ['-xf', archive, '-C', checkFolder], {
        windowsHide: true,
        timeout: 300_000,
        signal,
      })
    } else {
      await cp(world, checkFolder, {
        recursive: true,
        errorOnExist: true,
        force: false,
      })
    }
    if (signal.aborted) {
      throw new Error('Generation cancelled.')
    }
    if (
      JSON.stringify(original) !== JSON.stringify(await manifest(checkFolder))
    ) {
      throw new Error('World output did not match the source files.')
    }
    if (signal.aborted) {
      throw new Error('Generation cancelled.')
    }
    const destination = Path.join(
      parent,
      'world-' + randomUUID() + (options.format === 'zip' ? '.zip' : '')
    )
    if (options.format === 'zip') {
      await link(archive, destination)
    } else {
      await rename(checkFolder, destination)
    }
    return destination
  } finally {
    if (outputStage) {
      await rm(outputStage, { recursive: true, force: true })
    }
    await rm(stage, { recursive: true, force: true })
  }
}
