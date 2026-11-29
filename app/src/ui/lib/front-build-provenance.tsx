import * as React from 'react'
import { LanguageMode } from '../../models/language-mode'
import { LocalizedText } from './localized-text'

export function FrontBuildProvenance({
  languageMode,
}: {
  readonly languageMode: LanguageMode
}) {
  const timestamp =
    __SOURCE_UPDATED_AT__ === null ? null : new Date(__SOURCE_UPDATED_AT__)
  const updatedAt =
    timestamp === null
      ? null
      : new Intl.DateTimeFormat(languageMode === 'cantonese' ? 'zh-HK' : 'en', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
          timeZoneName: 'shortOffset',
        }).format(timestamp)

  return (
    <div className="front-build-provenance">
      <LocalizedText
        translationKey={
          updatedAt === null
            ? 'startup.buildProvenanceUnavailable'
            : 'startup.buildProvenance'
        }
        variables={{ version: __APP_VERSION__, updatedAt: updatedAt ?? '' }}
        languageMode={languageMode}
      />
    </div>
  )
}
