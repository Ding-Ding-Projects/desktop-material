import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyDocumentationPdf } from './verify-documentation-pdf.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const [output, tooling] = process.argv.slice(2)
if (!output || !tooling) {
  throw new Error('Usage: node script/build-documentation-pdf.mjs OUTPUT TOOLING_DIRECTORY')
}

const require = createRequire(resolve(tooling, 'package.json'))
const { marked } = require('marked')
const { JSDOM } = require('jsdom')
const { chromium } = require('playwright')
const GitHubSlugger = require('github-slugger').default
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
const read = path => readFileSync(resolve(root, path), 'utf8')
const files = new Set(git('ls-files', '-z').split('\0').filter(Boolean))
const source = git('rev-parse', 'HEAD').trim()
if (process.env.RELEASE_TARGET_SHA && process.env.RELEASE_TARGET_SHA !== source) {
  throw new Error('The documentation checkout differs from the release target')
}
if (process.env.RELEASE_TARGET_SHA) {
  git('diff', '--quiet', 'HEAD', '--', 'docs', '*.md')
}

const site = new URL('https://ding-ding-projects.github.io/desktop-material/')
const githubSource = new URL('https://github.com/Ding-Ding-Projects/desktop-material/blob/main/')
const githubWiki = new URL('https://github.com/Ding-Ding-Projects/desktop-material/wiki/')
const assetOrigin = 'http://documentation-pdf.invalid'
const imagePath = /\.(?:png|jpe?g|gif|svg|webp|avif)$/i
const wikiInventory = JSON.parse(read('docs/wiki/published/source-inventory.json'))
const markdown = [...files].filter(path => /^(?:docs\/.*|[^/]+)\.md$/i.test(path))
const orderedPaths = ['docs/README.md', ...markdown.filter(path => path !== 'docs/README.md')]
const book = new JSDOM('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Desktop Material Documentation</title></head><body><main><header id="contents"><h1>Desktop Material Documentation</h1><p>Documentation and wiki for offline reading.</p><p class="revision"></p></header><nav aria-label="Table of contents"><h2>Table of contents</h2></nav></main></body></html>')
const { document } = book.window
document.querySelector('.revision').textContent = `Source revision ${source}`
const style = document.createElement('style')
style.textContent = read('script/documentation-pdf.css')
document.head.append(style)

const articles = new Map()
const routes = new Map()
for (const path of orderedPaths) {
  const id = `article-${articles.size + 1}`
  const content = document.createElement('article')
  content.id = id
  content.innerHTML = marked.parse(read(path), { gfm: true, headerIds: false, mangle: false })
  const title = content.querySelector('h1')?.textContent.trim() || posix.basename(path, '.md')
  if (!content.querySelector('h1')) {
    const heading = document.createElement('h1')
    heading.textContent = title
    content.prepend(heading)
  }
  const slugger = new GitHubSlugger()
  const anchors = new Map()
  content.querySelectorAll('h1,h2,h3,h4,h5,h6,[id],a[name]').forEach(element => {
    const anchor = element.id || element.getAttribute('name') || slugger.slug(element.textContent.trim())
    const target = `${id}-section-${anchors.size + 1}`
    if (!anchors.has(anchor)) {
      anchors.set(anchor, target)
      element.id = target
    } else {
      element.removeAttribute('id')
    }
    element.removeAttribute('name')
  })
  const article = { id, path, title, content, anchors }
  articles.set(path, article)
  routes.set(path, article)
  routes.set(path.replace(/\.md$/i, '.html'), article)
  routes.set(path.replace(/\.md$/i, ''), article)
  if (path.endsWith('/README.md')) {
    routes.set(posix.dirname(path) + '/', article)
    routes.set(posix.join(posix.dirname(path), 'index.html'), article)
    routes.set(posix.dirname(path), article)
  }
}

const wikiRoutes = new Map(wikiInventory.entries.map(entry => [
  entry.source.replace(/\.md$/i, ''),
  articles.get(entry.path),
]))
if (wikiRoutes.size !== wikiInventory.articleCount || [...wikiRoutes.values()].includes(undefined)) {
  throw new Error('The PDF article inventory does not cover the published wiki snapshot')
}

function sourcePath(url, base) {
  const path = decodeURIComponent(url.pathname)
  return url.origin === base.origin && path.startsWith(base.pathname)
    ? path.slice(base.pathname.length)
    : undefined
}

function normalizeLink(link, article, base) {
  const original = link.getAttribute('href')
  if (!original) return
  let url
  try {
    url = new URL(original, base)
    const wikiName = sourcePath(url, githubWiki)
    const path = sourcePath(url, site) ?? sourcePath(url, githubSource)
    const target = original.startsWith('#') ? article : routes.get(path) || wikiRoutes.get(wikiName)
    const fragment = decodeURIComponent(url.hash.slice(1))
    const anchor = fragment ? target?.anchors.get(fragment) : target?.id
    if (anchor) {
      link.setAttribute('href', `#${anchor}`)
      return
    }
  } catch {
    link.removeAttribute('href')
    return
  }
  if (['https:', 'http:', 'mailto:'].includes(url.protocol)) {
    link.setAttribute('href', url.href)
  } else {
    link.removeAttribute('href')
  }
}

function normalizeImage(image, base) {
  let url
  try {
    url = new URL(image.getAttribute('src') || '', base)
    const path = sourcePath(url, site)
    if (files.has(path) && imagePath.test(path)) {
      image.src = `${assetOrigin}/assets/${path.split('/').map(encodeURIComponent).join('/')}`
      image.removeAttribute('srcset')
      image.removeAttribute('loading')
      return
    }
  } catch {
    // Retain the alt text when a URL cannot be parsed.
  }
  const label = image.getAttribute('alt') || 'Source image'
  if (url && ['https:', 'http:'].includes(url.protocol)) {
    const link = document.createElement('a')
    link.href = url.href
    link.textContent = label
    image.replaceWith(link)
  } else {
    image.replaceWith(label)
  }
}

const toc = document.querySelector('nav')
const main = document.querySelector('main')
const groups = new Map()
for (const article of articles.values()) {
  const base = new URL(article.path, site)
  article.content.querySelectorAll('script, style, link, iframe, object, embed, meta, base, form, input, button, audio, video, source').forEach(element => element.remove())
  article.content.querySelectorAll('[style], [hidden], details').forEach(element => {
    element.removeAttribute('style')
    element.removeAttribute('hidden')
    if (element.tagName === 'DETAILS') element.open = true
  })
  article.content.querySelectorAll('a[href]').forEach(link => normalizeLink(link, article, base))
  article.content.querySelectorAll('img').forEach(image => normalizeImage(image, base))
  const category = article.path.split('/').slice(1, -1)[0] || 'Overview'
  if (!groups.has(category)) {
    const heading = document.createElement('h3')
    heading.textContent = category === 'wiki' ? 'Wiki' : category[0].toUpperCase() + category.slice(1).replaceAll('-', ' ')
    const list = document.createElement('ul')
    toc.append(heading, list)
    groups.set(category, list)
  }
  const item = document.createElement('li')
  const entry = document.createElement('a')
  entry.href = `#${article.id}`
  entry.textContent = article.title
  item.append(entry)
  groups.get(category).append(item)
  const back = document.createElement('p')
  back.className = 'back'
  back.innerHTML = '<a href="#contents">Back to contents</a>'
  article.content.prepend(back)
  main.append(article.content)
}

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.href === `${assetOrigin}/book`) {
      await route.fulfill({
        contentType: 'text/html; charset=utf-8',
        headers: { 'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" },
        body: book.serialize(),
      })
      return
    }
    const path = decodeURIComponent(url.pathname.slice('/assets/'.length))
    if (url.origin === assetOrigin && url.pathname.startsWith('/assets/') && files.has(path) && imagePath.test(path)) {
      await route.fulfill({ path: resolve(root, path) })
      return
    }
    await route.abort()
  })
  await page.goto(`${assetOrigin}/book`, { waitUntil: 'load', timeout: 120_000 })
  mkdirSync(dirname(resolve(output)), { recursive: true })
  await page.pdf({ path: output, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true, timeout: 240_000 })
} finally {
  await browser.close()
}

const verification = await verifyDocumentationPdf(
  output,
  [...articles.values()].map(article => article.id),
  require
)
console.log(
  'Verified ' + output + ' from ' + source + ': ' +
  verification.pages + ' phone-size pages, ' +
  articles.size + ' articles, ' +
  wikiRoutes.size + ' published wiki entries, and ' +
  verification.internalLinks + ' internal links.'
)
