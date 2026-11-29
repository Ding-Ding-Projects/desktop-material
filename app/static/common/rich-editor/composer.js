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
