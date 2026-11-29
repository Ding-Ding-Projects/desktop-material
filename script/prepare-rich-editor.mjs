import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(process.argv[2])
const cache = join(tmpdir(), 'desktop-material-rich-editor', '8.11.0')
await mkdir(cache, { recursive: true })
await mkdir(output, { recursive: true })
for (const name of ['template.html', 'composer.js', 'DISTRIBUTION.md']) {
  await copyFile(
    join(project, 'app/static/common/rich-editor', name),
    join(output, name)
  )
}

async function obtain(name, url, hash) {
  const location = join(cache, name)
  let data = await readFile(location).catch(() => undefined)
  const matches = bytes =>
    createHash('sha256').update(bytes).digest('hex') === hash
  if (!data || !matches(data)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
    if (!response.ok)
      throw new Error(`Rich editor input ${name}: HTTP ${response.status}`)
    data = Buffer.from(await response.arrayBuffer())
    if (!matches(data)) throw new Error(`Checksum mismatch for ${name}`)
    await writeFile(location, data)
  }
  return location
}

const runtime = await obtain(
  'tinymce-8.11.0.tgz',
  'https://registry.npmjs.org/tinymce/-/tinymce-8.11.0.tgz',
  '8e78a2a8e3f9f012f7077ea8f9f3d564a4c0633201daa3e0ab30458d49c53ca8'
)
const sources = [
  [
    'tinymce-8.11.0-source.tar.gz',
    'https://codeload.github.com/tinymce/tinymce/tar.gz/472adf35a45153e271a261f6c0b68a54d2d2d30a',
    '798bdbc7e60a485158f9e3c6f71f5643ab957401626c41f8c01ed967e93fbf19',
  ],
  [
    'dompurify-3.4.17-source.tar.gz',
    'https://codeload.github.com/cure53/DOMPurify/tar.gz/refs/tags/3.4.17',
    '627162706444c5640bc016d18f4913cef809c6883b4cec7413e1a3bb55388eac',
  ],
]
for (const [name, url, hash] of sources) {
  await copyFile(await obtain(name, url, hash), join(output, name))
}

// Canonical GNU license bytes are vendored so packaging does not depend on
// the license site being reachable from a build runner.
const licenses = [
  [
    'GPL-2.0.txt',
    'edaef632cbb643e4e7a221717a6c441a4c1a7c918e6e4d56debc3d8739b233f6',
  ],
  [
    'GPL-3.0.txt',
    '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986',
  ],
]
for (const [name, hash] of licenses) {
  const license = await readFile(
    join(project, 'app/static/common/rich-editor/licenses', name)
  )
  if (createHash('sha256').update(license).digest('hex') !== hash) {
    throw new Error('Checksum mismatch for ' + name)
  }
  await writeFile(join(output, name), license)
}

function member(name) {
  return execFileSync('tar', ['-xOf', runtime, 'package/' + name], {
    maxBuffer: 10 * 1024 * 1024,
  })
}
for (const name of ['license.md', 'notices.txt'])
  await writeFile(join(output, name), member(name))

const integration = join(project, 'app', 'static', 'common', 'rich-editor')
const scripts = [
  'tinymce.min.js',
  'models/dom/model.min.js',
  'icons/default/icons.min.js',
  'themes/silver/theme.min.js',
].map(name => member(name).toString())
scripts.push(await readFile(join(integration, 'composer.js'), 'utf8'))
const hashes = scripts.map(
  source =>
    "'sha256-" +
    createHash('sha256')
      .update(source.replace(/\r\n?/g, '\n'))
      .digest('base64') +
    "'"
)
const template = await readFile(join(integration, 'template.html'), 'utf8')
if (scripts.some(source => /<\/script/i.test(source)))
  throw new Error('Unexpected script closing tag in editor inputs')
const html = template
  .replace('SCRIPT_HASHES', hashes.join(' '))
  .replace('/* SKIN */', () => member('skins/ui/oxide/skin.min.css').toString())
  .replace('<!-- SCRIPTS -->', () =>
    scripts.map(s => '<script>' + s + '</script>').join('\n')
  )
await writeFile(join(output, 'index.html'), html)
// Include the exact integration sources and build script in every binary distribution.
await copyFile(
  fileURLToPath(import.meta.url),
  join(output, 'prepare-rich-editor.mjs')
)
await copyFile(
  join(project, 'LICENSE'),
  join(output, 'Desktop-Material-LICENSE.txt')
)
await copyFile(
  join(project, 'app/src/ui/lib/markdown-compose-field.tsx'),
  join(output, 'markdown-compose-field.tsx')
)

if (process.argv[3]) {
  // Preserve the tagged host sources and build controls alongside the upstream inputs.
  execFileSync(
    'git',
    [
      'archive',
      '--format=zip',
      '--output=' + join(output, 'desktop-material-source.zip'),
      'HEAD',
    ],
    { cwd: project }
  )
  const releaseFiles = [
    'desktop-material-source.zip',
    'index.html',
    'template.html',
    'composer.js',
    'DISTRIBUTION.md',
    'prepare-rich-editor.mjs',
    'markdown-compose-field.tsx',
    'license.md',
    'notices.txt',
    'Desktop-Material-LICENSE.txt',
    ...sources.map(([name]) => name),
    ...licenses.map(([name]) => name),
  ]
  execFileSync('tar', [
    '-czf',
    resolve(process.argv[3]),
    '-C',
    output,
    ...releaseFiles,
  ])
}
