# quicktype Studio

Open **Repository tools → File converter → quicktype Studio** to work in a separate Desktop Material window. On the documentation hub, open **Features → quicktype Studio**. Both destinations use the packaged Studio interface and local workers.

## Generate a model

Choose a source kind, enter or open your samples, then select the target language and renderer options. For GraphQL, supply an introspection document and one or more queries. The TypeScript compiler reads named input documents and bundled standard declarations. It translates JSON-representable types, including interfaces, optional properties, arrays, string-key maps, recursive records and unions. Use the top-level name to choose between declarations. Unsupported types produce a diagnostic. The editor never runs code from the input documents. Conversion is bounded to 32 TypeScript files, 512,000 characters, and ten seconds per compiler worker.

## Work with JSON

The JSON editor offers tree, code, split and table views of the same document. Use history to undo an edit, query the tree with JSONPath, or send the selected node to Generate. Lock the current shape or supply a JSON Schema to validate the document. Validation runs in a disposable worker, accepts local references, and reports timeouts and unsupported schema dialects. Remote schema retrieval is disabled. Browser data follows the browser origin; desktop data uses a dedicated persistent partition.

## Source and rebuilding

The integrated interface, engine, renderer options and document model come from [quicktype Studio at the pinned revision](https://github.com/Ding-Ding-Projects/quicktype/tree/7c9fb264047670ad74806dc897b3fe993c25b742/studio). The selected design references under `design/quicktype-studio/` derive from that revision's Midnight forge and JSON editor boards. The references point to bundled fonts. License texts accompany the shipped payload in `docs/assets/quicktype-studio/`.

To refresh the payload using the same source, check out the pinned revision, install its locked root and Studio dependencies, and build the quicktype workspaces following its Studio website workflow. From Desktop Material, run the following commands and review the resulting files before replacing the bundled directory. The output directory must be empty.

```sh
npm ci --prefix script/quicktype-integration --ignore-scripts
node script/build-quicktype-studio.mjs <quicktype-checkout> <empty-output-directory>
```

The rebuild applies the local-only schema resolver, TypeScript worker, CSP-compatible validator and redistribution notices. The product and documentation host use the same bytes. The isolated desktop protocol accepts only the known asset filename forms. The Studio build completed. Desktop packaging, browser and desktop interaction, and deployed-site behavior remain unverified.
