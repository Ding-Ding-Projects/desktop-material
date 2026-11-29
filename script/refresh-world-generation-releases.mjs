/** Refresh the offline identities used to verify registered server distributions. */
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'

const indexURL =
  'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
const fetchBytes = async url => {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok)
    throw new Error('Official metadata unavailable: ' + response.status)
  const body = Buffer.from(await response.arrayBuffer())
  if (body.length > 4 * 1024 * 1024)
    throw new Error('Metadata exceeds size limit.')
  return body
}

const { versions } = JSON.parse(await fetchBytes(indexURL))
const rows = []
for (const entry of versions) {
  if (
    entry.type !== 'release' ||
    !/^(1\.19\.4|1\.20(?:\.[1-6])?|1\.21(?:\.[1-8])?)$/.test(entry.id)
  )
    continue
  const url = new URL(entry.url)
  if (
    url.origin !== 'https://piston-meta.mojang.com' ||
    !/^[0-9a-f]{40}$/.test(entry.sha1)
  )
    throw new Error('Unexpected metadata source.')
  const bytes = await fetchBytes(url)
  if (createHash('sha1').update(bytes).digest('hex') !== entry.sha1)
    throw new Error('Metadata checksum mismatch.')
  const meta = JSON.parse(bytes)
  const { sha1, size } = meta.downloads.server
  if (
    meta.id !== entry.id ||
    !/^[0-9a-f]{40}$/.test(sha1) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > 100 * 1024 * 1024
  )
    throw new Error('Invalid server identity.')
  rows.push({ id: meta.id, sha1, size, java: meta.javaVersion.majorVersion })
}
if (!rows.some(row => row.id === '1.21.4') || rows.length !== 17)
  throw new Error('Incomplete supported release inventory: ' + rows.length)
await writeFile(
  new URL('../app/src/lib/minecraft/generation-releases.json', import.meta.url),
  JSON.stringify(rows, null, 2) + '\n'
)
