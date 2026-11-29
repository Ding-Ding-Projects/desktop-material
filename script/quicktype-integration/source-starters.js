/** Presets and a private draft history follow each source object across Studio renders. */
const histories = new WeakMap()
export function sourceStarters(source, field, kind, examples, translate) {
  const text = english => translate('starter.' + english)
  let history = histories.get(source)
  if (!history) {
    history = { initial: field.value, entries: [field.value], index: 0 }
    histories.set(source, history)
  }
  const choices = [
    { title: 'Opening document', text: history.initial },
    { title: 'Empty document', text: '' },
    ...examples.filter(sample => sample.kind === kind),
  ]
  const details = document.createElement('details')
  const heading = document.createElement('summary')
  heading.textContent = text('Source starting points')
  const label = document.createElement('label')
  label.textContent = text('Starting point ')
  const select = document.createElement('select')
  choices.forEach((item, index) => select.add(new Option(text(item.title), String(index))))
  label.append(select)
  const preview = document.createElement('pre')
  preview.style.maxHeight = '9rem'
  preview.style.overflow = 'auto'
  function refreshPreview() {
    const choice = choices[Number(select.value)]
    preview.textContent = choice.text || text('(empty)')
  }
  select.addEventListener('change', refreshPreview)
  const note = document.createElement('p')
  note.textContent = text('Replace this document only. Its name, source kind, top-level name and output settings stay as selected.')
  if (kind === 'graphql') note.textContent += text(' A query also needs a compatible introspection document.')
  function button(name, click) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = name
    b.addEventListener('click', click)
    return b
  }
  function edit(text) {
    field.value = text
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.focus()
  }
  const apply = button(text('Apply starting point'), () => edit(choices[Number(select.value)].text))
  const undo = button(text('Undo source edit'), () => {
    if (history.index > 0) edit(history.entries[--history.index])
  })
  const redo = button(text('Redo source edit'), () => {
    if (history.index + 1 < history.entries.length) edit(history.entries[++history.index])
  })
  function record() {
    if (history.entries[history.index] !== field.value) {
      history.entries = history.entries.slice(0, history.index + 1).concat(field.value)
      let bytes = 0
      let first = history.entries.length - 1
      for (; first >= 0; first--) {
        bytes += history.entries[first].length
        if (history.entries.length - first > 32 || (bytes > 1000000 && first < history.entries.length - 1)) break
      }
      history.entries = history.entries.slice(first + 1)
      history.index = history.entries.length - 1
    }
    undo.disabled = history.index === 0
    redo.disabled = history.index === history.entries.length - 1
  }
  field.addEventListener('input', record)
  record()
  refreshPreview()
  details.append(heading, label, note, preview, apply, undo, redo)
  return details
}
