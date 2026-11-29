import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = join(
  root,
  'docs/postman/desktop-material.postman_collection.json'
)
const sources = [
  [
    'Diagnostic log server',
    'docs/features/quality-and-reliability/central-diagnostic-logging.postman_collection.json',
  ],
  [
    'Desktop Agent API',
    'docs/features/agent-api/desktop-material-agent-api.postman_collection.json',
  ],
  [
    'Linux terminal Agent API',
    'tui/docs/agent/desktop-material-tui-agent.postman_collection.json',
    'tui',
  ],
  [
    'Self-hosted collaboration server',
    'docs/features/collaboration/self-hosted-server.postman_collection.json',
  ],
  [
    'Minecraft web panel',
    'docs/features/integrations/minecraft-web-panel.postman_collection.json',
  ],
]

const variables = new Map()
const item = sources.map(([name, source, prefix]) => {
  const collection = JSON.parse(readFileSync(join(root, source), 'utf8'))
  const keys = new Map()
  for (const variable of collection.variable ?? []) {
    const { key } = variable
    const namespaced = prefix ? prefixedKey(prefix, key) : key
    if (variables.has(namespaced)) {
      throw new Error(`Duplicated Postman variable: ${namespaced}`)
    }
    keys.set(key, namespaced)
    variables.set(namespaced, { ...variable, key: namespaced })
  }

  const folder = {
    name,
    description: collection.info.description,
    ...(collection.auth ? { auth: collection.auth } : {}),
    item: collection.item,
  }
  if (!prefix) return folder

  return JSON.parse(
    JSON.stringify(folder, (_key, value) =>
      typeof value === 'string'
        ? value.replace(/\{\{([\w-]+)\}\}/g, (placeholder, key) =>
            keys.has(key) ? `{{${keys.get(key)}}}` : placeholder
          )
        : value
    )
  )
})

function prefixedKey(prefix, key) {
  return prefix + key[0].toUpperCase() + key.slice(1)
}

const collection = {
  info: {
    _postman_id: '467b085a-2dcf-4e1a-9c41-dda6f584fabc',
    name: 'Desktop Material — All APIs',
    description:
      'All product-owned HTTP API collections. Keep live credentials and fixture targets in a private, unexported environment.',
    schema:
      'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item,
  variable: [...variables.values()],
}

const rendered = JSON.stringify(collection, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (rendered !== readFileSync(output, 'utf8').replace(/\r\n/g, '\n')) {
    console.error('The master Postman collection is stale. Run the generator.')
    process.exitCode = 1
  }
} else {
  writeFileSync(output, rendered)
}
