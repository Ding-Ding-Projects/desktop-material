const { app, BrowserWindow, ipcMain, protocol, net, session } = require('electron')
const { spawn } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs/promises')
const { pathToFileURL } = require('node:url')
const { sourceDirectory } = require('./source.cjs')
const info = require('./release.json')

if (process.argv.includes('--source-revision')) {
  console.log(info.commit)
  app.exit()
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.whenReady().then(openWindow)
}
app.on('window-all-closed', () => app.quit())

async function openWindow() {
  const docs = info.kind === 'documentation'
  const win = new BrowserWindow({
    title: docs ? 'Desktop Material Documentation' : 'Desktop Material Build',
    width: 1100, height: 760,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: docs ? undefined : path.join(__dirname, 'preload.cjs'),
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  if (docs) {
    const origin = 'https://ding-ding-projects.github.io'
    const prefix = '/desktop-material/'
    const allowed = raw => { const url = new URL(raw); return url.origin === origin && url.pathname.startsWith(prefix) }
    const root = path.join(process.resourcesPath, 'documentation')
    protocol.handle('https', async request => {
      if (!allowed(request.url)) return new Response('Unavailable offline', { status: 403 })
      const url = new URL(request.url)
      let relative = decodeURIComponent(url.pathname.slice(prefix.length))
      if (!relative || relative.endsWith('/')) relative += 'index.html'
      if (relative.split('/').some(part => /[:\\]/.test(part) || part === '..')) return new Response(null, { status: 400 })
      try {
        let file = path.join(root, relative)
        if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html')
        return await net.fetch(pathToFileURL(file).href)
      } catch { return new Response('Page unavailable offline', { status: 404 }) }
    })
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*','ws://*/*','wss://*/*'] }, (_r, done) => done({ cancel: true }))
    win.webContents.on('will-navigate', (event, url) => { if (!allowed(url)) event.preventDefault() })
    await win.loadURL(origin + prefix + 'docs/')
    return
  }
  win.webContents.on('will-navigate', event => event.preventDefault())
  let running = false
  const actions = { build: 'build.bat', run: 'build.bat', installer: 'build-installer.bat' }
  ipcMain.handle('build-action', async (event, action) => {
    if (event.sender !== win.webContents || !Object.hasOwn(actions, action) || running) throw new Error('Action unavailable')
    running = true
    const log = text => { if (!win.isDestroyed()) win.webContents.send('build-output', text) }
    try {
      const cwd = await sourceDirectory(info.commit)
      log(cwd + '\n')
      const code = await new Promise((resolve, reject) => {
        const child = spawn(process.env.ComSpec, ['/d', '/c', actions[action]], {
          cwd, windowsHide: true, env: { ...process.env, DESKTOP_BUILD_COMPANION: '1' },
        })
        child.stdout.on('data', data => log(data.toString()))
        child.stderr.on('data', data => log(data.toString()))
        child.once('error', reject)
        child.once('close', resolve)
      })
      if (code !== 0) throw new Error('Build exited with ' + code)
      if (action === 'run') {
        const raw = await fs.readFile(path.join(cwd, 'dist', 'portable-build-result.json'), 'utf8')
        const { executable } = JSON.parse(raw.replace(/^\uFEFF/, ''))
        const relative = path.relative(cwd, executable)
        if (path.isAbsolute(relative) || relative.startsWith('..') || path.basename(executable) !== 'GitHubDesktop.exe') {
          throw new Error('Build reported an unexpected application path.')
        }
        await new Promise((resolve, reject) => {
          const child = spawn(executable, [], { cwd: path.dirname(executable), detached: true, stdio: 'ignore' })
          child.once('error', reject)
          child.once('spawn', () => { child.unref(); resolve() })
        })
      }
      return 'Completed'
    } finally { running = false }
  })
  win.on('close', event => { if (running) event.preventDefault() })
  await win.loadFile(path.join(__dirname, 'build.html'), { query: { revision: info.commit } })
}
