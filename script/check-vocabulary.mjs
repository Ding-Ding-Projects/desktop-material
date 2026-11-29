import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'

const sourcePath = process.env.DESKTOP_MATERIAL_VOCABULARY_SOURCE

function readDictionary(path) {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(
    readFileSync(path)
  )
  const { termCount, terms } = JSON.parse(source)
  if (
    !Array.isArray(terms) ||
    terms.length === 0 ||
    termCount !== terms.length ||
    terms.some(
      term =>
        typeof term?.alias !== 'string' ||
        term.alias.trim() === '' ||
        typeof term.replaces !== 'string' ||
        term.replaces.trim() === ''
    )
  ) {
    throw new Error('The configured dictionary does not contain a valid term inventory.')
  }
  return { source, terms }
}

function checkLock(path) {
  if (!isAbsolute(path)) {
    throw new Error('The configured dictionary source must be an absolute path.')
  }

  let dictionary
  try {
    dictionary = readDictionary(path)
  } catch {
    throw new Error('The configured dictionary is unreadable or has an invalid term inventory.')
  }

  let termsLock = true
  let expected
  try {
    try {
      expected = readFileSync(`${path}.terms.sha256`, 'utf8').trim()
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error
      }
      termsLock = false
      expected = readFileSync(`${path}.sha256`, 'utf8').trim()
    }
  } catch {
    throw new Error('The adjacent dictionary lock could not be read.')
  }

  if (!/^[a-f0-9]{64}$/i.test(expected)) {
    throw new Error('The adjacent lock must contain exactly one SHA-256 value.')
  }

  const content = termsLock
    ? JSON.stringify(dictionary.terms)
    : dictionary.source.replace(/\r\n/g, '\n')
  const actual = createHash('sha256').update(content, 'utf8').digest('hex')
  if (actual !== expected.toLowerCase()) {
    throw new Error('The private dictionary has changed since the adjacent lock was approved.')
  }
  if (!termsLock) {
    console.log('Vocabulary lock passed using the legacy whole-file digest. Review and migrate to the terms lock.')
  } else {
    console.log('Vocabulary lock passed: the configured terms match the approved local lock.')
  }
}

if (sourcePath === undefined) {
  console.log('Vocabulary lock skipped: no private dictionary source was configured.')
} else {
  try {
    checkLock(sourcePath)
  } catch (error) {
    console.error(`Vocabulary lock failed: ${error.message}`)
    process.exitCode = 1
  }
}
