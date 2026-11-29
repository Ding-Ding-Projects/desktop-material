/* Optional article outline and reader workspace. The article remains usable
 * without JavaScript and stays the same DOM node across layout changes. */
;(function () {
  const toggle = document.querySelector('[data-reader-workspace]')
  const article = document.querySelector('main')
  const headings = Array.from(article.querySelectorAll('h2[id], h3[id]'))
  if (!headings.length) return

  const source = new URL('vendor/dockview-core-8.10.0/dockview-core.min.js', document.currentScript.src)
  const layoutKey = 'dm-docs-reader-layout-v1'
  let loading
  let dock
  let host
  let controls
  let changes
  const origin = document.createComment('article')
  article.before(origin)

  function load() {
    if (window['dockview-core']) return Promise.resolve(window['dockview-core'])
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = source.href
        script.onload = () => resolve(window['dockview-core'])
        script.onerror = () => {
          loading = undefined
          script.remove()
          reject(new Error('Could not load the reader layout'))
        }
        document.head.append(script)
      })
    }
    return loading
  }

  function outline() {
    const nav = document.createElement('nav')
    nav.className = 'reader-outline'
    nav.setAttribute('aria-label', 'Article outline')
    for (const heading of headings) {
      const link = document.createElement('a')
      link.href = '#' + encodeURIComponent(heading.id)
      link.textContent = heading.textContent
      link.onclick = () => {
        dock.getPanel('article').api.setActive()
        heading.setAttribute('tabindex', '-1')
        heading.focus()
      }
      nav.append(link)
    }
    return nav
  }

  function close() {
    changes?.dispose()
    // Preserve form state, anchors and event handlers in the article.
    origin.after(article)
    dock?.dispose()
    dock = undefined
    host?.remove()
    controls?.remove()
    toggle.setAttribute('aria-pressed', 'false')
  }

  function open(core) {
    host = document.createElement('div')
    host.className = 'reader-dock ' + (matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dockview-theme-dark' : 'dockview-theme-light')
    controls = document.createElement('div')
    controls.className = 'reader-layout-controls'
    origin.after(controls, host)
    dock = core.createDockview(host, {
      disableFloatingGroups: true,
      defaultTabComponent: 'reader-tab',
      createTabComponent: ({ id }) => {
        const element = document.createElement('span')
        element.textContent = id === 'article' ? 'Article' : 'Outline'
        return { element, init() {} }
      },
      createComponent: ({ id }) => {
        const element = document.createElement('div')
        element.className = 'reader-pane'
        element.append(id === 'article' ? article : outline())
        return { element, init() {} }
      },
    })

    try {
      const raw = localStorage.getItem(layoutKey)
      if (raw && raw.length < 32768) {
        const saved = JSON.parse(raw)
        dock.fromJSON({
          grid: saved.grid,
          panels: {
            article: { id: 'article', contentComponent: 'article' },
            outline: { id: 'outline', contentComponent: 'outline' },
          },
          activeGroup: saved.activeGroup,
        })
      }
    } catch { /* Fall back to the initial layout. */ }
    if (!dock.getPanel('article') || !dock.getPanel('outline')) {
      dock.clear()
      dock.addPanel({ id: 'outline', component: 'outline', initialWidth: 250 })
      dock.addPanel({ id: 'article', component: 'article', position: {
        referencePanel: 'outline', direction: host.clientWidth < 640 ? 'within' : 'right',
      } })
    }
    for (const [label, position] of [['Side by side', 'right'], ['Stack vertically', 'bottom'], ['Group as tabs', 'center']]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.onclick = () => {
        const panel = dock.getPanel('article')
        panel.api.moveTo({ group: dock.getPanel('outline').group, position })
        panel.api.setActive()
      }
      controls.append(button)
    }
    changes = dock.onDidLayoutChange(() => {
      try { localStorage.setItem(layoutKey, JSON.stringify(dock.toJSON())) } catch { /* Session only. */ }
    })
    toggle.setAttribute('aria-pressed', 'true')
  }

  toggle.hidden = false
  toggle.onclick = async () => {
    if (dock) return close()
    toggle.disabled = true
    const status = document.querySelector('[data-reader-status]')
    status.textContent = ''
    try {
      open(await load())
    } catch {
      close()
      status.textContent = 'Could not open the reader workspace.'
    } finally {
      toggle.disabled = false
    }
  }
})()
