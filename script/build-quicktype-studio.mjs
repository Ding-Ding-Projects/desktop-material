/** Build Desktop Material's offline edition from the pinned public Studio sources. */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

import { studioEdition } from './quicktype-integration/edition.mjs'

const revision = '7c9fb264047670ad74806dc897b3fe993c25b742'
const [source, output] = process.argv.slice(2)
if (!source || !output)
  throw new Error('Expected: upstream checkout and an empty output directory')
const checkout = fs.realpathSync(source)
const studio = path.join(checkout, 'studio')
const outDir = path.resolve(output)
if (fs.existsSync(outDir) && fs.readdirSync(outDir).length)
  throw new Error('Output directory must be empty')
const git = (...args) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim()
if (
  git('rev-parse', 'HEAD') !== revision ||
  git('status', '--porcelain', '--untracked-files=no')
) {
  throw new Error('Expected unmodified quicktype sources at ' + revision)
}
process.chdir(studio)
process.env.STUDIO_EDITION = 'browser'
process.env.VITE_STUDIO_COMMIT = revision.slice(0, 12)
process.env.VITE_STUDIO_BUILT_AT = git('show', '-s', '--format=%cI', 'HEAD')
const require = createRequire(path.join(studio, 'package.json'))
const { build } = await import(pathToFileURL(require.resolve('vite')).href)
const copyrights = new Map()
function moduleNotices() {
  return {
    name: 'studio-license-inventory',
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          const file = id.replace(/^\0/, '').split('?')[0]
          if (!path.isAbsolute(file) || !fs.existsSync(file)) continue
          let dir = path.dirname(path.resolve(file))
          while (true) {
            const manifest = path.join(dir, 'package.json')
            if (
              fs.existsSync(manifest) &&
              JSON.parse(fs.readFileSync(manifest, 'utf8')).name
            )
              break
            const parent = path.dirname(dir)
            if (parent === dir) break
            dir = parent
          }
          if (!fs.existsSync(path.join(dir, 'package.json'))) continue
          const pkg = JSON.parse(
            fs.readFileSync(path.join(dir, 'package.json'), 'utf8')
          )
          if (!pkg.name || !pkg.version) continue
          const key = pkg.name + '@' + pkg.version
          if (copyrights.has(key)) continue
          const files = fs
            .readdirSync(dir)
            .filter(
              name =>
                /^(?:licen[sc]e|copying|notice|thirdpartynoticetext)(?:$|[.-])/i.test(
                  name
                ) && fs.statSync(path.join(dir, name)).isFile()
            )
          const notices = files.map(name =>
            fs.readFileSync(path.join(dir, name), 'utf8').trim()
          )
          if (
            notices.length === 0 &&
            (dir === checkout ||
              dir === studio ||
              dir.startsWith(path.join(checkout, 'packages') + path.sep))
          )
            notices.push(
              fs.readFileSync(path.join(checkout, 'LICENSE'), 'utf8').trim()
            )
          if (notices.length === 0 && pkg.license)
            notices.push(
              typeof pkg.license === 'string'
                ? pkg.license
                : JSON.stringify(pkg.license)
            )
          copyrights.set(key, notices.join('\n\n'))
        }
      }
    },
  }
}
await build({
  configFile: path.join(studio, 'vite.config.mjs'),
  plugins: [studioEdition(studio), moduleNotices()],
  worker: { plugins: () => [studioEdition(studio), moduleNotices()] },
  build: {
    outDir,
    emptyOutDir: false,
    license: { fileName: 'THIRD-PARTY-LICENSES.md' },
  },
})
fs.copyFileSync(path.join(checkout, 'LICENSE'), path.join(outDir, 'LICENSE'))
for (const [from, to] of [
  [
    path.join(checkout, 'node_modules', 'graphql', 'LICENSE'),
    'LICENSE-GraphQL.txt',
  ],
  [
    path.join(
      studio,
      'node_modules',
      '@fontsource-variable',
      'geist',
      'LICENSE'
    ),
    'LICENSE-Geist.txt',
  ],
  [
    path.join(
      studio,
      'node_modules',
      '@fontsource-variable',
      'geist-mono',
      'LICENSE'
    ),
    'LICENSE-Geist-Mono.txt',
  ],
])
  fs.copyFileSync(from, path.join(outDir, to))
const licenses = [...copyrights]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, notice]) => '## ' + key + '\n\n' + notice)
fs.writeFileSync(
  path.join(outDir, 'ENGINE-NOTICES.txt'),
  licenses.join('\n\n') + '\n'
)
