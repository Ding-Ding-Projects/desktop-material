/** Each validation runs outside the UI. Terminating also interrupts pathological patterns. */
let current

export function cancelValidation() {
  current?.cancel?.()
  current = undefined
}

export function validationResult(schema, document, redraw) {
  if (current?.schema === schema && current.document === document)
    return current
  cancelValidation()
  const task = { schema, document, pending: true, errors: [], cancel: null }
  current = task
  const worker = new Worker(
    new URL('./validation-worker.js', import.meta.url),
    { type: 'module' }
  )
  const finish = errors => {
    if (task !== current) return
    task.cancel()
    task.pending = false
    task.errors = errors
    redraw()
  }
  const timer = setTimeout(
    () =>
      finish([
        { path: '/', message: 'Schema validation exceeded the time limit.' },
      ]),
    2000
  )
  task.cancel = () => {
    clearTimeout(timer)
    worker.terminate()
  }
  worker.onmessage = event => finish(event.data)
  worker.onerror = () =>
    finish([{ path: '/', message: 'The schema validator could not run.' }])
  worker.postMessage({ schema, document })
  return task
}
