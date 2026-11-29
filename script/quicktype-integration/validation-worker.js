import { Validator } from '@cfworker/json-schema'

const drafts = new Map([
  ['http://json-schema.org/draft-04/schema', '4'],
  ['http://json-schema.org/draft-07/schema', '7'],
  ['https://json-schema.org/draft/2019-09/schema', '2019-09'],
  ['https://json-schema.org/draft/2020-12/schema', '2020-12'],
])

self.onmessage = ({ data: { schema, document } }) => {
  try {
    const uri = schema?.$schema?.replace(/#$/, '')
    const draft = uri ? drafts.get(uri) : '7'
    if (!draft) throw new Error('Unsupported JSON Schema dialect: ' + uri)
    const result = new Validator(schema, draft, false).validate(document)
    self.postMessage(
      result.errors.slice(0, 200).map(item => ({
        path: item.instanceLocation.replace(/^#/, '') || '/',
        message: item.error,
      }))
    )
  } catch (error) {
    self.postMessage([{ path: '/', message: String(error.message || error) }])
  }
}
