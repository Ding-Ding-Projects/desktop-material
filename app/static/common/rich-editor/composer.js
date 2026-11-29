/* The editor edits a new passage. Existing source, including fenced code and
 * reference definitions, is never parsed, normalized or serialized here. */
const mode = location.hash.slice(1)
const label = (en, zh) =>
  mode === 'cantonese' ? zh : mode === 'bilingual' ? en + ' / ' + zh : en
document.documentElement.lang = mode === 'cantonese' ? 'zh-HK' : 'en'
document.getElementById('apply').textContent = label(
  'Insert into Markdown',
  '插入 Markdown'
)
document.getElementById('cancel').textContent = label('Cancel', '取消')
document
  .getElementById('content')
  .setAttribute('aria-label', label('Formatted passage', '格式段落'))
const language = mode === 'cantonese' || mode === 'bilingual' ? 'zh_HK' : 'en'
if (language !== 'en') {
  tinymce.addI18n(
    language,
    Object.fromEntries(
      Object.entries({
        Undo: '復原',
        Redo: '重做',
        Bold: '粗體',
        Italic: '斜體',
        'Clear formatting': '清除格式',
      }).map(([en, zh]) => [en, label(en, zh)])
    )
  )
}
const starter = document.getElementById('starter')
const useStarter = document.getElementById('apply-starter')
const preview = document.getElementById('starter-preview')
// The specimens use the two controls and inline formats enabled in this editor.
const formats = {
  bold: { tag: 'strong', text: label('Bold', '粗體') },
  italic: { tag: 'em', text: label('Italic', '斜體') },
}
document.getElementById('starter-title').textContent = label('Passage starting points', '段落起點')
document.getElementById('starter-label').textContent = label('Starting point', '起點')
starter.options[0].textContent = label('Empty passage', '空白段落')
starter.options[1].textContent = label('Bold example', '粗體範例')
starter.options[2].textContent = label('Italic example', '斜體範例')
useStarter.textContent = label('Replace passage', '取代段落')
function previewStarter() {
  const format = formats[starter.value]
  preview.replaceChildren()
  if (format) {
    const sample = document.createElement(format.tag)
    sample.textContent = format.text
    preview.append(label('Replace the passage with ', '用以下內容取代段落：'), sample)
  } else {
    preview.textContent = label('Clear this passage and start with the default paragraph.', '清空呢段文字，由預設段落開始。')
  }
}
starter.addEventListener('change', previewStarter)
previewStarter()
const send = (action, text) =>
  parent.postMessage({ channel: 'markdown-passage', action, text }, '*')
document.getElementById('cancel').onclick = () => send('cancel')
function markdown(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent.replace(/[\\`*_{}\[\]()<>#+.!|~\-]/g, '\\$&')
  }
  const body = Array.from(node.childNodes, markdown).join('')
  switch (node.nodeName) {
    case 'STRONG':
    case 'B':
      return '**' + body + '**'
    case 'EM':
    case 'I':
      return '*' + body + '*'
    case 'BR':
      return '\n'
    case 'P':
    case 'DIV':
      return body + '\n\n'
    default:
      return body
  }
}
tinymce
  .init({
    target: document.getElementById('content'),
    inline: true,
    language,
    license_key: 'gpl',
    menubar: false,
    toolbar: 'undo redo | bold italic | removeformat',
    fixed_toolbar_container: '#toolbar',
    toolbar_persist: true,
    skin: false,
    content_css: false,
    promotion: false,
    branding: true,
    paste_as_text: true,
    valid_elements: 'p,br,strong/b,em/i',
    link_default_target: '_blank',
    setup(editor) {
      editor.on('init', () => {
        useStarter.disabled = false
        useStarter.onclick = () => {
          const format = formats[starter.value]
          const paragraph = document.createElement('p')
          if (format) {
            const sample = document.createElement(format.tag)
            sample.textContent = format.text
            paragraph.append(sample)
          }
          editor.undoManager.transact(() => {
            editor.setContent(format ? paragraph.outerHTML : '')
            editor.selection.select(editor.getBody(), true)
            editor.selection.collapse(false)
          })
          editor.focus()
        }
        document.getElementById('apply').disabled = false
        document.getElementById('apply').onclick = () => {
          const text = Array.from(editor.getBody().childNodes, markdown)
            .join('')
            .trimEnd()
          if (text) send('insert', text)
        }
        editor.focus()
      })
    },
  })
  .catch(() => {
    document.getElementById('status').textContent = label(
      'Formatted editor unavailable. Cancel to continue in Markdown.',
      '格式編輯器暫時無法使用。請取消並繼續編輯 Markdown。'
    )
  })
