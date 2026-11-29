const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { createReadStream, createWriteStream } = require('node:fs')
const { pipeline } = require('node:stream/promises')
const { app } = require('electron')

async function hash(file) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(file)) digest.update(chunk)
  return digest.digest('hex')
}

async function checkout(candidate) {
  if (!candidate) return null
  for (let dir = path.resolve(candidate); ; dir = path.dirname(dir)) {
    try {
      await Promise.all(['.git', 'build.bat', 'build-installer.bat', 'app/package.json'].map(name => fs.access(path.join(dir, name))))
      if (JSON.parse(await fs.readFile(path.join(dir, 'app/package.json'), 'utf8')).name === 'desktop') return dir
    } catch {}
    if (dir === path.dirname(dir)) return null
  }
}

async function sourceDirectory(commit) {
  const index = process.argv.indexOf('--repo')
  if (index !== -1) {
    const explicit = await checkout(process.argv[index + 1])
    if (!explicit) throw new Error('The selected folder contains no Desktop Material checkout.')
    return explicit
  }
  const nearby = await checkout(path.dirname(process.env.PORTABLE_EXECUTABLE_FILE || process.execPath))
  if (nearby) return nearby
  const parent = path.join(app.getPath('userData'), 'sources')
  const final = path.join(parent, commit)
  const marker = '.desktop-material-source.json'
  try {
    if (JSON.parse(await fs.readFile(path.join(final, marker), 'utf8')).commit === commit) return final
  } catch {}
  await fs.mkdir(parent, { recursive: true })
  const temp = await fs.mkdtemp(path.join(parent, 'unpack-'))
  try {
    const manifest = JSON.parse(await fs.readFile(path.join(process.resourcesPath, 'source-manifest.json'), 'utf8'))
    if (manifest.commit !== commit) throw new Error('Source revision mismatch')
    const archive = path.join(process.resourcesPath, 'source.pack')
    let offset = 0
    for (const [name, entry] of Object.entries(manifest.files)) {
      if (name.split('/').some(p => !p || p === '.' || p === '..' || /[:\\]/.test(p))) throw new Error('Invalid source manifest path')
      const dest = path.join(temp, name)
      await fs.mkdir(path.dirname(dest), { recursive: true })
      if (!Number.isSafeInteger(entry.size) || entry.size < 0 || entry.start !== offset) throw new Error('Invalid source manifest range')
      if (entry.size) {
        await pipeline(createReadStream(archive, { start: offset, end: offset + entry.size - 1 }), createWriteStream(dest, { flags: 'wx' }))
      } else {
        await fs.writeFile(dest, '', { flag: 'wx' })
      }
      offset += entry.size
      if (await hash(dest) !== entry.sha256) throw new Error('Source checksum mismatch: ' + name)
    }
    if ((await fs.stat(archive)).size !== offset) throw new Error('Source contains unlisted bytes')
    await fs.writeFile(path.join(temp, marker), JSON.stringify({ commit }))
    await fs.rename(temp, final)
    return final
  } finally {
    await fs.rm(temp, { recursive: true, force: true })
  }
}
module.exports = { sourceDirectory }
