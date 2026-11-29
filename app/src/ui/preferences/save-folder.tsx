import * as React from 'react'
import * as Path from 'path'
import { access, realpath } from 'fs/promises'
import { constants } from 'fs'
import { getPath, showOpenDialog } from '../main-process-proxy'
import { Button } from '../lib/button'
import { saveFolderKey } from '../../lib/save-folder'

interface Props {
  readonly localize: (english: string, cantonese: string) => string
}

function within(candidate: string, parent: string) {
  const rel = Path.relative(parent, candidate)
  return rel === '' || (!Path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + Path.sep))
}

export function SaveFolderPreferences({ localize }: Props) {
  const [folder, setFolder] = React.useState(() => localStorage.getItem(saveFolderKey))
  const [status, setStatus] = React.useState('')
  const choose = async () => {
    try {
      const selection = await showOpenDialog({ properties: ['openDirectory'], title: localize('Choose save folder', '選擇儲存資料夾') })
      if (!selection) { return }
      const candidate = await realpath(selection)
      const profile = await realpath(await getPath('userData'))
      const install = Path.dirname(await realpath(await getPath('exe')))
      const protectedFolders = [install, process.env.SystemRoot, process.env.ProgramFiles,
        process.env['ProgramFiles(x86)'], process.env.ProgramData].filter((value): value is string => Boolean(value))
      if (within(candidate, profile) || within(profile, candidate) ||
          protectedFolders.some(parent => within(candidate, parent))) {
        throw new Error(localize('Choose a folder outside the profile, installation and system folders.', '請選擇設定檔、安裝及系統資料夾以外的位置。'))
      }
      await access(candidate, constants.W_OK)
      localStorage.setItem(saveFolderKey, candidate)
      setFolder(candidate)
      setStatus('')
    } catch (error) {
      setStatus(String(error))
    }
  }
  const reset = () => {
    try {
      localStorage.removeItem(saveFolderKey)
      setFolder(null)
      setStatus('')
    } catch (error) {
      setStatus(String(error))
    }
  }
  return <section>
    <h2>{localize('Save folder', '儲存資料夾')}</h2>
    <p>{localize('New exports start here. Existing files stay where you saved them.', '新匯出檔案會由此位置開始選擇。現有檔案會保留喺原位。')}</p>
    <p>{folder ?? localize('Default: system save dialog location', '預設：系統儲存對話框位置')}</p>
    <Button onClick={choose}>{localize('Choose folder…', '選擇資料夾…')}</Button>
    <Button onClick={reset} disabled={!folder}>{localize('Restore default', '還原預設')}</Button>
    <p role="status">{status}</p>
  </section>
}
