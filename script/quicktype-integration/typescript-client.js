let active = null

/** Share concurrent requests for the same revision and cancel a superseded compiler. */
export async function typescriptRequest(request) {
  if (
    !Array.isArray(request.sources) ||
    request.sources.length > 32 ||
    request.sources.reduce((total, source) => total + source.text.length, 0) >
      512000
  ) {
    throw new Error(
      'TypeScript input exceeds 32 sources or 512,000 characters.'
    )
  }
  const key = JSON.stringify([request.sources, request.topLevelName])
  if (active?.key !== key) {
    active?.cancel()
    const worker = new Worker(
      new URL('./typescript-worker.js', import.meta.url),
      { type: 'module' }
    )
    let cancel
    const result = new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer)
        worker.terminate()
      }
      const fail = message => {
        finish()
        reject(new Error(message))
      }
      const timer = setTimeout(
        () => fail('TypeScript conversion exceeded ten seconds.'),
        10000
      )
      cancel = () => fail('This TypeScript revision was superseded.')
      worker.onerror = () =>
        fail('The local TypeScript compiler could not start.')
      worker.onmessage = ({ data }) => {
        if (data.error) fail(data.error)
        else {
          finish()
          resolve(data.schema)
        }
      }
      worker.postMessage({
        sources: request.sources,
        topLevelName: request.topLevelName,
      })
    })
    active = { key, result, cancel }
  }
  const job = active
  try {
    const schema = await job.result
    return {
      ...request,
      kind: 'schema',
      sources: [{ name: 'input.schema.json', text: JSON.stringify(schema) }],
    }
  } finally {
    if (active === job) active = null
  }
}
