import { execFileSync } from 'node:child_process'
import {
  constants,
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} from 'node:crypto'
import {
  closeSync,
  fstatSync,
  linkSync,
  mkdtempSync,
  openSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const signatureContext = Buffer.from('CRX3 SignedData\0')
const magic = Buffer.from('Cr24')
const zipMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04])
const maxArchiveBytes = 16 * 1024 * 1024
const maxHeaderBytes = 64 * 1024
const maxPrivateKeyBytes = 32 * 1024
const rsaPadding = constants.RSA_PKCS1_PADDING

function uint32(value) {
  const encoded = Buffer.alloc(4)
  encoded.writeUInt32LE(value)
  return encoded
}

function varint(value) {
  const bytes = []
  while (value >= 128) {
    bytes.push((value & 127) | 128)
    value >>>= 7
  }
  bytes.push(value)
  return Buffer.from(bytes)
}

function bytesField(number, bytes) {
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes])
}

function readByteFields(bytes, required) {
  let offset = 0
  function readVarint() {
    let value = 0
    for (let shift = 0; shift <= 21 && offset < bytes.length; shift += 7) {
      const byte = bytes[offset++]
      value |= (byte & 127) << shift
      if (byte < 128) {
        return value
      }
    }
    throw new Error('Invalid CRX3 header integer.')
  }

  const fields = new Map()
  while (offset < bytes.length) {
    const tag = readVarint()
    const number = tag >>> 3
    const length = readVarint()
    if (
      (tag & 7) !== 2 ||
      !required.includes(number) ||
      fields.has(number) ||
      length === 0 ||
      length > bytes.length - offset
    ) {
      throw new Error('Invalid or unsupported CRX3 header field.')
    }
    fields.set(number, bytes.subarray(offset, offset + length))
    offset += length
  }
  if (fields.size !== required.length) {
    throw new Error('Incomplete CRX3 header.')
  }
  return required.map(number => fields.get(number))
}

function extensionIdentity(publicKey) {
  const id = createHash('sha256').update(publicKey).digest().subarray(0, 16)
  const text = id
    .toString('hex')
    .replace(/[0-9a-f]/g, hex => String.fromCharCode(97 + parseInt(hex, 16)))
  return { id, text }
}

function signedPayload(signedHeader, archive) {
  return Buffer.concat([
    signatureContext,
    uint32(signedHeader.length),
    signedHeader,
    archive,
  ])
}

function verifyPackage(contents, expectedId) {
  if (
    contents.length < 12 ||
    !contents.subarray(0, 4).equals(magic) ||
    contents.readUInt32LE(4) !== 3
  ) {
    throw new Error('Expected a CRX3 package.')
  }

  const headerSize = contents.readUInt32LE(8)
  if (headerSize > maxHeaderBytes || headerSize > contents.length - 12) {
    throw new Error('Invalid CRX3 header length.')
  }

  const archive = contents.subarray(12 + headerSize)
  if (
    archive.length > maxArchiveBytes ||
    !archive.subarray(0, 4).equals(zipMagic)
  ) {
    throw new Error('Invalid CRX3 ZIP payload.')
  }

  const [proof, signedHeader] = readByteFields(
    contents.subarray(12, 12 + headerSize),
    [2, 10000]
  )
  const [publicKeyBytes, signature] = readByteFields(proof, [1, 2])
  const [signedId] = readByteFields(signedHeader, [1])
  const identity = extensionIdentity(publicKeyBytes)
  if (!identity.id.equals(signedId) || identity.text !== expectedId) {
    throw new Error('The CRX3 proof does not match the expected extension ID.')
  }

  const publicKey = createPublicKey({
    key: publicKeyBytes,
    type: 'spki',
    format: 'der',
  })
  if (
    publicKey.asymmetricKeyType !== 'rsa' ||
    publicKey.asymmetricKeyDetails.modulusLength < 2048 ||
    !verify(
      'sha256',
      signedPayload(signedHeader, archive),
      { key: publicKey, padding: rsaPadding },
      signature
    )
  ) {
    throw new Error('CRX3 RSA signature verification failed.')
  }

  return {
    extensionId: identity.text,
    sha256: createHash('sha256').update(contents).digest('hex'),
  }
}

async function readPrivateKey() {
  if (process.stdin.isTTY) {
    throw new Error('Use the protected key provider on standard input.')
  }

  const bytes = Buffer.alloc(maxPrivateKeyBytes)
  let length = 0
  try {
    for await (const chunk of process.stdin) {
      if (length + chunk.length > bytes.length) {
        chunk.fill(0)
        throw new Error('Input is too large.')
      }
      chunk.copy(bytes, length)
      length += chunk.length
      chunk.fill(0)
    }
    return createPrivateKey(bytes.subarray(0, length))
  } catch {
    throw new Error(
      'Standard input must contain an existing unencrypted RSA private key in PEM format.'
    )
  } finally {
    bytes.fill(0)
  }
}

function archiveExtension(source) {
  try {
    const type = execFileSync('git', ['cat-file', '-t', source], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (type !== 'commit') {
      throw new Error('Expected a Git commit object.')
    }

    // Use the tracked extension tree at the selected commit, with manifest.json
    // at the ZIP root and without working-tree or untracked files.
    execFileSync(
      'git',
      ['cat-file', '-e', source + ':browser-extension/manifest.json'],
      { stdio: 'ignore' }
    )
    return execFileSync(
      'git',
      ['archive', '--format=zip', source + ':browser-extension'],
      { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: maxArchiveBytes }
    )
  } catch {
    throw new Error('Unable to archive the browser extension from the specified Git commit.')
  }
}

function writePackage(output, contents) {
  const target = resolve(output)
  const directory = mkdtempSync(join(dirname(target), '.crx-build-'))
  const temporary = join(directory, 'package.crx')
  try {
    writeFileSync(temporary, contents, { flag: 'wx' })
    // Publish atomically and keep any existing release asset intact.
    linkSync(temporary, target)
  } finally {
    rmSync(directory, { recursive: true })
  }
}

function readPackage(filename) {
  const fd = openSync(filename, 'r')
  try {
    const metadata = fstatSync(fd)
    if (
      !metadata.isFile() ||
      metadata.size > 12 + maxHeaderBytes + maxArchiveBytes
    ) {
      throw new Error('Expected a bounded, regular CRX3 package.')
    }
    const result = Buffer.alloc(metadata.size)
    let offset = 0
    while (offset < result.length) {
      const count = readSync(fd, result, offset, result.length - offset, offset)
      if (count === 0) {
        throw new Error('The CRX3 package changed during readback.')
      }
      offset += count
    }
    if (readSync(fd, Buffer.alloc(1), 0, 1, offset) !== 0) {
      throw new Error('The CRX3 package changed during readback.')
    }
    return result
  } finally {
    closeSync(fd)
  }
}

async function pack(source, expectedId, output) {
  const archive = archiveExtension(source)
  const key = await readPrivateKey()
  if (
    key.asymmetricKeyType !== 'rsa' ||
    key.asymmetricKeyDetails.modulusLength < 2048
  ) {
    throw new Error('An RSA signing key of at least 2048 bits is required.')
  }

  const publicKey = createPublicKey(key).export({ type: 'spki', format: 'der' })
  const identity = extensionIdentity(publicKey)
  if (identity.text !== expectedId) {
    throw new Error('The signing key does not match the expected extension ID.')
  }

  // Chromium uses RSA PKCS#1 v1.5 with SHA-256 in its CRX3 creator.
  const signedHeader = bytesField(1, identity.id)
  const signature = sign('sha256', signedPayload(signedHeader, archive), {
    key,
    padding: rsaPadding,
  })
  const proof = Buffer.concat([bytesField(1, publicKey), bytesField(2, signature)])
  const header = Buffer.concat([
    bytesField(2, proof),
    bytesField(10000, signedHeader),
  ])
  const contents = Buffer.concat([
    magic,
    uint32(3),
    uint32(header.length),
    header,
    archive,
  ])
  const receipt = verifyPackage(contents, expectedId)
  writePackage(output, contents)
  return { source, ...receipt }
}

async function main([mode, expectedId, filename, source, ...extra]) {
  if (
    !/^[a-p]{32}$/.test(expectedId ?? '') ||
    !filename?.toLowerCase().endsWith('.crx') ||
    extra.length > 0 ||
    (mode === 'verify' && source !== undefined) ||
    (mode === 'pack' && !/^[0-9a-f]{40}$/.test(source ?? '')) ||
    (mode !== 'verify' && mode !== 'pack')
  ) {
    throw new Error(
      'Usage:\n' +
        '  node script/package-browser-extension.mjs pack <extension-id> <output.crx> <commit-sha>\n' +
        '  node script/package-browser-extension.mjs verify <extension-id> <package.crx>'
    )
  }

  const receipt =
    mode === 'pack'
      ? await pack(source, expectedId, filename)
      : verifyPackage(readPackage(filename), expectedId)
  console.log(JSON.stringify(receipt))
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
