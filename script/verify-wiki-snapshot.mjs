import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repository = fileURLToPath(new URL('../', import.meta.url))
const directory = 'docs/wiki/published/'
const inventoryPath = directory + 'source-inventory.json'
const snapshotIndex = directory + 'README.md'
const wikiUrl = 'https://github.com/Ding-Ding-Projects/desktop-material.wiki.git'
const [output, wikiCheckout, ...extra] = process.argv.slice(2)

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 })
}

function trackedMarkdown(cwd, revision, prefix = '') {
  return git(cwd, 'ls-tree', '-r', '--name-only', '-z', revision, '--', prefix || '.')
    .toString('utf8')
    .split('\0')
    .filter(path => /\.md$/i.test(path))
}

function isMarkdownPath(path) {
  return (
    typeof path === 'string' &&
    /\.md$/i.test(path) &&
    !path.startsWith('/') &&
    !/[\\\x00-\x1f]/.test(path) &&
    path.split('/').every(part => part && part !== '.' && part !== '..')
  )
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

function expect(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

function assertInventory(actual, expected, label) {
  const missing = expected.filter(path => !actual.has(path))
  const extra = [...actual].filter(path => !expected.includes(path))
  expect(
    missing.length === 0 && extra.length === 0,
    label + ' differs: missing [' + missing.join(', ') +
      '], extra [' + extra.join(', ') + ']'
  )
}

function route(path) {
  return path.replace(/\/README\.md$/, '/index.html').replace(/\.md$/i, '.html')
}

expect(output && extra.length === 0, 'Usage: node script/verify-wiki-snapshot.mjs SITE_DIRECTORY [WIKI_CHECKOUT]')
const rendered = resolve(output)
const revision = git(repository, 'rev-parse', 'HEAD').toString('utf8').trim()
git(repository, 'diff', '--quiet', 'HEAD', '--', directory)
const inventoryBytes = git(repository, 'show', revision + ':' + inventoryPath)
const inventory = JSON.parse(inventoryBytes)
expect(
  inventory.version === 1 &&
    inventory.sourceRepository === wikiUrl &&
    inventory.sourceHashKind === 'UTF-8 Git blob bytes' &&
    /^[0-9a-f]{40}$/.test(inventory.sourceCommit) &&
    Array.isArray(inventory.entries) &&
    inventory.articleCount > 0 &&
    inventory.articleCount === inventory.entries.length,
  'Invalid published wiki inventory'
)

const sources = new Set()
const mirrors = new Set()
for (const entry of inventory.entries) {
  expect(
    isMarkdownPath(entry.source) &&
      isMarkdownPath(entry.path) &&
      entry.path.startsWith(directory) &&
      entry.path !== snapshotIndex &&
      /^[0-9a-f]{64}$/.test(entry.sourceSha256) &&
      /^[0-9a-f]{64}$/.test(entry.mirrorSha256),
    'Invalid wiki source or mirror inventory path or digest'
  )
  expect(!sources.has(entry.source), 'Duplicate wiki source ' + entry.source)
  expect(!mirrors.has(entry.path), 'Duplicate wiki mirror ' + entry.path)
  sources.add(entry.source)
  mirrors.add(entry.path)
  const mirror = git(repository, 'show', revision + ':' + entry.path)
  expect(digest(mirror) === entry.mirrorSha256, 'Wiki mirror hash differs for ' + entry.path)
}

const trackedMirrors = trackedMarkdown(repository, revision, directory)
  .filter(path => path !== snapshotIndex)
assertInventory(mirrors, trackedMirrors, 'Tracked wiki mirror inventory')

if (wikiCheckout) {
  const original = resolve(wikiCheckout)
  const wikiHead = git(original, 'rev-parse', 'HEAD').toString('utf8').trim()
  expect(wikiHead === inventory.sourceCommit, 'Wiki checkout revision differs from the bundled snapshot')
  assertInventory(sources, trackedMarkdown(original, wikiHead), 'Hosted wiki source inventory')
  for (const entry of inventory.entries) {
    const blob = git(original, 'show', wikiHead + ':' + entry.source)
    expect(digest(blob) === entry.sourceSha256, 'Wiki source hash differs for ' + entry.source)
  }
}

const servedInventory = readFileSync(join(rendered, inventoryPath))
expect(servedInventory.equals(inventoryBytes), 'Built wiki inventory differs from the tracked inventory')

const index = readFileSync(join(rendered, route(snapshotIndex)), 'utf8')
const indexLinks = new Set(
  [...index.matchAll(/\bhref="([^"]+)"/g)].map(match => match[1])
)
for (const mirror of mirrors) {
  const articleRoute = route(mirror)
  const article = readFileSync(join(rendered, articleRoute), 'utf8')
  const body = article.match(/<main(?:\s[^>]*)?>([\s\S]*?)<\/main>/i)?.[1]
  expect(body?.trim(), 'Built wiki article is missing its body: ' + articleRoute)
  const href = posix.relative(directory, articleRoute)
  expect(indexLinks.has(href), 'Built wiki index does not link to ' + articleRoute)
}

console.log(
  'Verified ' + mirrors.size + ' complete wiki routes from ' +
    inventory.sourceCommit + ' in documentation revision ' + revision +
    (wikiCheckout ? ', including every hosted source blob' : '') + '.'
)
