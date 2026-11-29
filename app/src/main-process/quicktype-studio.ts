import { BrowserWindow, net, protocol, session } from 'electron'
import * as Path from 'path'
import { pathToFileURL } from 'url'

const scheme = 'quicktype-studio'
const origin = scheme + '://workspace'
let installed = false
let studioWindow: BrowserWindow | null = null

export function registerStudioScheme() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme,
      privileges: {
        standard: true,
        secure: true,
        corsEnabled: true,
        supportFetchAPI: true,
      },
    },
  ])
}

/** Serve only the packaged website on an isolated origin with no native bridge. */
export async function openQuicktypeStudio() {
  if (studioWindow !== null) {
    studioWindow.show()
    studioWindow.focus()
    return
  }
  const isolatedSession = session.fromPartition('persist:quicktype-studio')
  if (!installed) {
    const root = Path.join(__dirname, 'static', 'quicktype-studio')
    isolatedSession.protocol.handle(scheme, request => {
      const url = new URL(request.url)
      const name = url.pathname.slice(1)
      if (
        request.method !== 'GET' ||
        url.host !== 'workspace' ||
        !/^(?:index\.html|icon\.svg|assets\/[\w-]+\.(?:js|css|woff2))$/.test(
          name
        )
      ) {
        return new Response(null, { status: 404 })
      }
      return net.fetch(pathToFileURL(Path.join(root, name)).href)
    })
    isolatedSession.setPermissionRequestHandler(
      (_contents, _permission, reply) => reply(false)
    )
    isolatedSession.webRequest.onBeforeRequest((details, reply) => {
      reply({ cancel: /^(https?|wss?|ftp|file):/.test(details.url) })
    })
    installed = true
  }
  const window = new BrowserWindow({
    width: 1140,
    height: 800,
    title: 'quicktype Studio',
    autoHideMenuBar: true,
    webPreferences: {
      session: isolatedSession,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  studioWindow = window
  window.on('closed', () => {
    studioWindow = null
  })
  try {
    await window.loadURL(origin + '/index.html')
  } catch (error) {
    window.close()
    throw error
  }
}
