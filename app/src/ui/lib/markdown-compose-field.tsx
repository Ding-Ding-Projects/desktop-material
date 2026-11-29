import * as React from 'react'
import { getPersistedLanguageMode } from '../../lib/i18n'
import { encodePathAsUrl } from '../../lib/path'

type Props = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
> & {
  readonly value: string
  readonly onValueChange: (value: string) => void
}

interface ISelection {
  readonly start: number
  readonly end: number
  readonly source: string
}

/** Keep the Markdown source authoritative. Only an explicitly inserted passage changes it. */
export function MarkdownComposeField({
  value,
  onValueChange,
  ...attributes
}: Props) {
  const language = getPersistedLanguageMode()
  const label = (en: string, zh: string) =>
    language === 'english'
      ? en
      : language === 'cantonese'
        ? zh
        : en + ' / ' + zh
  const field = React.useRef<HTMLTextAreaElement>(null)
  const frame = React.useRef<HTMLIFrameElement>(null)
  const [selection, setSelection] = React.useState<ISelection | null>(null)
  const [message, setMessage] = React.useState('')
  const close = () => {
    setSelection(null)
    field.current?.focus()
  }

  React.useEffect(() => {
    if (!selection) return
    const receive = (event: MessageEvent) => {
      if (
        !frame.current ||
        event.source !== frame.current.contentWindow ||
        event.origin !== 'null' ||
        event.data?.channel !== 'markdown-passage'
      )
        return
      if (event.data.action === 'cancel') return close()
      if (
        attributes.disabled ||
        attributes.readOnly ||
        selection.source !== value
      ) {
        setMessage(
          label(
            'The Markdown changed. Reopen the formatted editor to insert a passage.',
            'Markdown 內容已更改。請重新開啟格式編輯器再插入段落。'
          )
        )
        return close()
      }
      const text = event.data.text
      if (event.data.action !== 'insert' || typeof text !== 'string') return
      const next =
        value.slice(0, selection.start) + text + value.slice(selection.end)
      if (next.length > (attributes.maxLength ?? 65536)) {
        setMessage(
          label(
            'This passage exceeds the field limit. Shorten it before inserting.',
            '段落超出字數上限，請縮短後再插入。'
          )
        )
        return
      }
      onValueChange(
        value.slice(0, selection.start) + text + value.slice(selection.end)
      )
      setMessage('')
      close()
      const caret = selection.start + text.length
      requestAnimationFrame(() =>
        field.current?.setSelectionRange(caret, caret)
      )
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [
    selection,
    value,
    attributes.disabled,
    attributes.readOnly,
    attributes.maxLength,
    onValueChange,
  ])

  return (
    <>
      <textarea
        {...attributes}
        ref={field}
        value={value}
        onChange={event => onValueChange(event.currentTarget.value)}
      />
      <button
        type="button"
        disabled={attributes.disabled || attributes.readOnly}
        aria-expanded={selection !== null}
        onClick={() => {
          if (selection) return close()
          const input = field.current
          if (input)
            setSelection({
              start: input.selectionStart,
              end: input.selectionEnd,
              source: value,
            })
          setMessage('')
        }}
      >
        {selection
          ? label('Close formatted editor', '關閉格式編輯器')
          : label('Compose formatted passage', '撰寫格式段落')}
      </button>
      {selection && (
        <iframe
          ref={frame}
          title={label(
            'Compose a formatted Markdown passage',
            '撰寫 Markdown 格式段落'
          )}
          sandbox="allow-scripts"
          style={{ width: '100%', height: 240, border: 0 }}
          src={
            encodePathAsUrl(__dirname, 'static', 'rich-editor', 'index.html') +
            '#' +
            language
          }
        />
      )}
      {message && <span role="status">{message}</span>}
    </>
  )
}
