# Desktop Material Postman collections

Import the [master collection](desktop-material.postman_collection.json) for all
product-owned HTTP endpoints, or import one category below.

| Category | Collection | Production handler |
| --- | --- | --- |
| Desktop Agent API | [Desktop Agent API JSON](../features/agent-api/desktop-material-agent-api.postman_collection.json) | `app/src/main-process/agent-server/agent-server.ts` |
| Linux terminal Agent API | [Terminal Agent API JSON](../../tui/docs/agent/desktop-material-tui-agent.postman_collection.json) | `tui/src/desktop_material_tui/infrastructure/agent_server.py` |
| Collaboration server | [Collaboration JSON](../features/collaboration/self-hosted-server.postman_collection.json) | `services/desktop-material-server/server.mjs` |
| Diagnostic log server | [Diagnostic logging JSON](../features/quality-and-reliability/central-diagnostic-logging.postman_collection.json) | `services/diagnostic-log-server/server.mjs` |
| Minecraft web panel | [Minecraft web panel JSON](../features/integrations/minecraft-web-panel.postman_collection.json) | `app/src/main-process/web-panel-server.ts` |

Use a local environment that you do not export to provide endpoints,
credentials, pairing codes, and fixture identifiers. The master gives terminal
variables a `tui` prefix to keep its local address and bearer capability
separate from the desktop ones. Allow the local cookie jar to retain the
Minecraft panel session after pairing. For mutations, supply values for a
disposable server or repository you control and send each request deliberately.

Provider APIs are documented in the context of the corresponding feature.
Local IPC and static documentation assets have no separate Postman category.
When a product HTTP route changes, update its category collection and run
`node script/generate-postman-master.mjs`. Use
`node script/generate-postman-master.mjs --check` to detect stale master output.

The collections map production method/path pairs and provide placeholder
requests. Live credentials, response acceptance, and deployed collection
downloads need independent verification.
