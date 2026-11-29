import { app } from 'electron'
import * as Fs from 'fs'
import * as Path from 'path'
import { createHash, randomUUID } from 'crypto'

type Mode = 'copy' | 'fresh' | 'restore'
interface Location {
  active: string
  pending?: { path: string; mode: Mode; saveFolder: string | null }
  result?: string
}

// Keep the routing file outside the profile so a newly selected folder can
// be found before any database, log or browser session opens.
const defaultPath = app.getPath('userData')
const file = defaultPath + '.profile-location.json'

function read(): Location {
  if (!Fs.existsSync(file)) {
    return { active: defaultPath }
  }
  const state = JSON.parse(Fs.readFileSync(file, 'utf8')) as Location
  if (typeof state.active !== 'string' || !Path.isAbsolute(state.active)) {
    throw new Error('Invalid profile routing file')
  }
  return state
}

function write(state: Location) {
  const temp = file + '.' + randomUUID()
  Fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600, flag: 'wx' })
  Fs.renameSync(temp, file)
}

function contains(parent: string, child: string) {
  const relative = Path.relative(parent, child)
  return relative === '' || (!relative.startsWith('..' + Path.sep) && relative !== '..' && !Path.isAbsolute(relative))
}

function validate(path: string, active: string, mode: Mode, save: string | null) {
  if (!['copy', 'fresh', 'restore'].includes(mode)) {
    throw new Error('Unknown profile action.')
  }
  const target = Fs.realpathSync(path)
  const source = Fs.realpathSync(active)
  if (contains(source, target) || contains(target, source)) {
    throw new Error('The source and destination profile folders overlap.')
  }
  if (save && (contains(save, target) || contains(target, save))) {
    throw new Error('The profile and save folders overlap.')
  }
  if (mode === 'restore') {
    if (target !== Fs.realpathSync(defaultPath)) {
      throw new Error('Only the original profile may be restored.')
    }
  } else {
    const privateRoot = process.env.LOCALAPPDATA
    if (!privateRoot || !contains(Fs.realpathSync(privateRoot), target) ||
        contains(Path.dirname(process.execPath), target) || target.startsWith('\\\\')) {
      throw new Error('Select a local folder under %LOCALAPPDATA%, outside the installation.')
    }
    if (Fs.readdirSync(target).length > 0) {
      throw new Error('Choose an empty destination folder.')
    }
  }
  Fs.accessSync(target, Fs.constants.W_OK)
  return target
}

function digest(filePath: string) {
  const fd = Fs.openSync(filePath, 'r')
  const hash = createHash('sha256')
  const bytes = Buffer.allocUnsafe(256 * 1024)
  try {
    let length: number
    while ((length = Fs.readSync(fd, bytes, 0, bytes.length, null)) > 0) {
      hash.update(bytes.subarray(0, length))
    }
    return hash.digest('hex')
  } finally {
    Fs.closeSync(fd)
  }
}

function inventory(root: string, relative = '', files: string[] = [], dirs: string[] = []) {
  let bytes = 0
  for (const item of Fs.readdirSync(Path.join(root, relative), { withFileTypes: true })) {
    if (!relative && ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile'].includes(item.name)) {
      continue
    }
    const child = Path.join(relative, item.name)
    if (item.isDirectory()) {
      dirs.push(child)
      bytes += inventory(root, child, files, dirs)
    } else if (item.isFile()) {
      files.push(child)
      bytes += Fs.statSync(Path.join(root, child)).size
    } else {
      throw new Error('Profile contains a link or unsupported filesystem entry: ' + child)
    }
  }
  return bytes
}

function verifiedCopy(source: string, target: string) {
  const files: string[] = []
  const dirs: string[] = []
  const bytes = inventory(source, '', files, dirs)
  const volume = Fs.statfsSync(target)
  if (bytes > volume.bavail * volume.bsize) {
    throw new Error('Insufficient free space for the profile copy.')
  }
  for (const dir of dirs) {
    Fs.mkdirSync(Path.join(target, dir))
  }
  for (const child of files) {
    const from = Path.join(source, child)
    const to = Path.join(target, child)
    Fs.copyFileSync(from, to, Fs.constants.COPYFILE_EXCL)
    if (digest(from) !== digest(to)) {
      throw new Error('Profile copy verification failed: ' + child)
    }
  }
}

export function profileLocation() {
  const state = read()
  return { active: app.getPath('userData'), defaultPath, pending: state.pending?.path, result: state.result }
}

export function queueProfileLocation(path: string, mode: Mode, saveFolder: string | null) {
  if (!['copy', 'fresh', 'restore'].includes(mode)) {
    throw new Error('Unknown profile action.')
  }
  const state = read()
  const target = validate(path, state.active, mode, saveFolder)
  write({ active: state.active, pending: { path: target, mode, saveFolder } })
  return profileLocation()
}

export function useOriginalProfile() {
  Fs.accessSync(defaultPath, Fs.constants.W_OK)
  write({ active: defaultPath })
  app.setPath('userData', defaultPath)
  app.setPath('sessionData', defaultPath)
}

export function cancelProfileLocation() {
  write({ active: read().active })
  return profileLocation()
}

export function applyProfileLocation() {
  if (!Fs.existsSync(file) || process.argv.some(arg => /^--squirrel-(install|updated|uninstall|obsolete)$/.test(arg))) {
    return
  }
  // Use the original profile's singleton for every location. A second
  // process must never start a migration while the first is writing.
  if (!app.requestSingleInstanceLock()) {
    return
  }
  let state = read()
  if (state.pending) {
    try {
      const { path, mode, saveFolder } = state.pending
      const target = validate(path, state.active, mode, saveFolder)
      if (mode === 'copy') {
        verifiedCopy(state.active, target)
      }
      state = { active: target, result: 'Profile location changed.' }
    } catch (error) {
      state = { active: state.active, result: String(error) }
    }
    write(state)
  }
  if (state.active !== defaultPath) {
    // A missing active volume is an error. Creating a blank profile would
    // conceal the missing data and make a later restart ambiguous.
    Fs.accessSync(state.active, Fs.constants.W_OK)
    app.setPath('userData', state.active)
    app.setPath('sessionData', state.active)
  }
}
