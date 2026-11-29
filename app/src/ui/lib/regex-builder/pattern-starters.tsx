import * as React from 'react'
import { t } from '../../../lib/i18n'
import { Button } from '../button'
import { RegexGuideSections } from './regex-builder-guide'

interface Props {
  readonly pattern: string
  readonly openingPattern: string
  readonly change: (pattern: string) => void
}

/** Draft history is scoped to the open builder so search terms stay private. */
export function PatternStarters({ pattern, openingPattern, change }: Props) {
  const [selected, select] = React.useState('defaults')
  const [history, setHistory] = React.useState({ entries: [pattern], index: 0 })
  React.useLayoutEffect(() => {
    setHistory(h => {
      if (h.entries[h.index] === pattern) {
        return h
      }
      const entries = [...h.entries.slice(0, h.index + 1), pattern].slice(-64)
      return { entries, index: entries.length - 1 }
    })
  }, [pattern])
  const choices = [
    {
      id: 'defaults',
      name: t('regex.starter.defaults'),
      code: openingPattern,
      description: t('regex.starter.defaultNote'),
    },
    {
      id: 'empty',
      name: t('regex.starter.empty'),
      code: '',
      description: t('regex.starter.emptyNote'),
    },
    ...RegexGuideSections.flatMap(section =>
      section.code === undefined
        ? []
        : [
            {
              id: section.titleKey,
              name: t(section.titleKey),
              code: section.code,
              description: t(section.codeNoteKey ?? section.bodyKey),
            },
          ]
    ),
  ]
  const preset = choices.find(p => p.id === selected) ?? choices[0]
  function move(delta: number) {
    const index = history.index + delta
    if (index < 0 || index >= history.entries.length) {
      return
    }
    setHistory({ entries: history.entries, index })
    change(history.entries[index])
  }
  return (
    <details className="regex-pattern-starters">
      <summary>{t('regex.starter.headline')}</summary>
      <label>
        {t('regex.starter.choose')}{' '}
        <select value={selected} onChange={e => select(e.currentTarget.value)}>
          {choices.map(p => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        {preset.description}{' '}
        <code>{preset.code || t('regex.starter.blank')}</code>
      </p>
      <Button onClick={() => change(preset.code)}>
        {t('regex.starter.apply')}
      </Button>
      <Button disabled={history.index === 0} onClick={() => move(-1)}>
        {t('regex.starter.undo')}
      </Button>
      <Button
        disabled={history.index === history.entries.length - 1}
        onClick={() => move(1)}
      >
        {t('regex.starter.redo')}
      </Button>
    </details>
  )
}
