import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const adapters = path.dirname(fileURLToPath(import.meta.url))
import starterCopy from './source-starter-copy.mjs'
const libModule = '\0studio-typescript-libs'
function replaceRange(text, first, last, replacement) {
  const start = text.indexOf(first)
  const end = text.indexOf(last, start)
  if (start < 0 || end < start)
    throw new Error('Review changed Studio integration point: ' + first)
  return text.slice(0, start) + replacement + text.slice(end + last.length)
}

/** Apply narrow integration changes without editing the pinned checkout. */
export function studioEdition(studio) {
  const compiler = path.join(studio, 'node_modules', 'typescript', 'lib')
  return {
    name: 'desktop-material-offline-edition',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'studio:source-starters') return path.join(adapters, 'source-starters.js')
      if (id === 'studio:validation')
        return path.join(adapters, 'schema-validation.js')
      if (id === 'studio:typescript-client')
        return path.join(adapters, 'typescript-client.js')
      if (id === 'studio:typescript')
        return path.join(compiler, 'typescript.js')
      if (id === 'studio:typescript-libs') return libModule
    },
    load(id) {
      if (id !== libModule) return
      const files = fs
        .readdirSync(compiler)
        .filter(file =>
          /^lib\.(?:es5|es2015(?:\.[\w.]+)?|decorators(?:\.legacy)?)\.d\.ts$/.test(
            file
          )
        )
      const libs = Object.fromEntries(
        files.map(file => [
          file,
          fs.readFileSync(path.join(compiler, file), 'utf8'),
        ])
      )
      return 'export default ' + JSON.stringify(libs)
    },
    transform(input, id) {
      const file = id.replaceAll('\\', '/')
      const code = input.replaceAll('\r\n', '\n')
      if (file.endsWith('/shared/engine.mjs')) {
        return code.replace(
          'new JSONSchemaInput(new FetchingJSONSchemaStore())',
          'new JSONSchemaInput(undefined)'
        )
      }
      if (file.endsWith('/src/lib/engineClient.ts')) {
        return replaceRange(
          code,
          '    if (req.kind === "typescript")',
          '    return call<GenerateResult>("generate", req);',
          `
    if (req.kind === "typescript") {
        try {
            req = await typescriptRequest(req)
        } catch (error) {
            return { ok: false, problems: [{ code: "generate.failed", detail: String(error) }] }
        }
    }
    return call<GenerateResult>("generate", req);`
        ).replace(
          'import { host, serverGenerate, edition } from "./platform";',
          'import { typescriptRequest } from "studio:typescript-client";'
        )
      }
      if (file.endsWith('/src/lib/strings.ts')) {
        const entries = Object.entries(starterCopy).map(([en, yue]) =>
          JSON.stringify('starter.' + en) + ': ' + JSON.stringify([en, yue]) + ',')
        return code.replace('export const STRINGS = {', 'export const STRINGS = {\n' + entries.join('\n'))
      }
      if (file.endsWith('/src/pages/generate.ts')) {
        const graphqlExample = fs.readFileSync(path.join(studio, '../test/inputs/graphql/github1.graphql'), 'utf8')
        const shapes = 'const grid = h(\n        "div",\n        { class: "code-grid" },\n        gutter,\n        h("div", { class: "code-edit-wrap" }, pre, ta),\n    );'
        const result = replaceRange(code, '    return h(\n        "div",\n        { class: "code-grid" },',
          '        h("div", { class: "code-edit-wrap" }, pre, ta),\n    );',
          shapes + '\n    return h("div", {}, sourceStarters(s, ta, gen.kind, [...SAMPLES, {kind:"graphql", title:"GitHub fixture query", text:' + JSON.stringify(graphqlExample) + '}], t), grid);')
        return 'import { sourceStarters } from "studio:source-starters";\n' + result
      }
      if (file.endsWith('/src/pages/jsonEditor.ts')) {
        let result = code.replace(
          'import Ajv from "ajv";',
          'import { validationResult, cancelValidation } from "studio:validation";'
        )
        result = replaceRange(
          result,
          'let schema: {',
          '} | null = null;',
          'let schema: { source: string; value: unknown } | null = null;'
        )
        result = replaceRange(
          result,
          '    const ok = schema.validate(doc());',
          '    }));',
          '    return validationResult(schema.value, doc(), rerender).errors;'
        )
        result = replaceRange(
          result,
          '        delete parsed.$schema;',
          '        schema = { source, validate: ajv.compile(parsed) as never };',
          `

        if (typeof parsed !== "boolean" && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) throw new Error("Expected an object or boolean schema.")
        cancelValidation()
        schema = { source, value: parsed };`
        )
        result = result.replace(
          'const parsed = JSON.parse(text);',
          'if (text.length > 512000) throw new Error("Schema exceeds 512,000 characters.");\n        const parsed = JSON.parse(text);'
        )
        result = result.replace(
          'schema = null;',
          'cancelValidation(); schema = null;'
        )
        result = result.replace(
          '                        : `Matches the schema',
          '                        : validationResult(schema.value, doc(), rerender).pending ? "Validating…" : `Matches the schema'
        )
        return result
      }
    },
  }
}
