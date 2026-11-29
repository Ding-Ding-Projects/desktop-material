import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'

const sourcePath = process.env.DESKTOP_MATERIAL_VOCABULARY_SOURCE

if (sourcePath === undefined) {
  console.log('Vocabulary lock skipped: no private dictionary source was configured.')
} else {
  try {
    if (!isAbsolute(sourcePath)) {
      throw new Error('The configured dictionary source must be an absolute path.')
    }

    let source
    let expected
    try {
      source = readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n')
      expected = readFileSync(`${sourcePath}.sha256`, 'utf8').trim()
    } catch {
      throw new Error('The configured dictionary or its adjacent lock could not be read.')
    }
    if (!/^[a-f0-9]{64}$/i.test(expected)) {
      throw new Error('The adjacent lock must contain exactly one SHA-256 value.')
    }

    const actual = createHash('sha256').update(source, 'utf8').digest('hex')
    if (actual !== expected.toLowerCase()) {
      throw new Error('The private dictionary has changed since the adjacent lock was approved.')
    }
    console.log('Vocabulary lock passed: the configured dictionary matches the approved local lock.')
  } catch (error) {
    console.error(`Vocabulary lock failed: ${error.message}`)
    process.exitCode = 1
  }
}
