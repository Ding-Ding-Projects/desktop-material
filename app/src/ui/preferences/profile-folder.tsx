import * as React from 'react'
import { Button } from '../lib/button'
import { saveFolderKey } from '../../lib/save-folder'
import {
  cancelProfileLocation,
  getProfileLocation,
  restartForProfile,
  setProfileLocation,
  showOpenDialog,
} from '../main-process-proxy'

interface Props {
  readonly localize: (english: string, cantonese: string) => string
}

export function ProfileFolderPreferences({ localize }: Props) {
  const [current, setCurrent] = React.useState<Awaited<ReturnType<typeof getProfileLocation>>>()
  const [status, setStatus] = React.useState('')
  React.useEffect(() => {
    let mounted = true
    getProfileLocation().then(value => {
      if (mounted) { setCurrent(value) }
    }).catch(error => {
      if (mounted) { setStatus(String(error)) }
    })
    return () => { mounted = false }
  }, [])
  async function schedule(mode: 'copy' | 'fresh' | 'restore') {
    try {
      const folder = mode === 'restore' ? current?.defaultPath : await showOpenDialog({
        title: localize('Choose an empty local profile folder', '選擇空白嘅本機設定檔資料夾'),
        properties: ['openDirectory'],
      })
      if (!folder) { return }
      setCurrent(await setProfileLocation(folder, mode, localStorage.getItem(saveFolderKey)))
      setStatus('')
    } catch (error) {
      setStatus(String(error))
    }
  }
  async function cancel() {
    try {
      setCurrent(await cancelProfileLocation())
      setStatus('')
    } catch (error) {
      setStatus(String(error))
    }
  }
  return <section>
    <h2>{localize('Profile folder', '設定檔資料夾')}</h2>
    <p>{localize('The profile holds settings, local history and account data. Choose an empty folder under %LOCALAPPDATA%. The change takes effect the next time you open the app. Your old profile stays in place.', '設定檔包含設定、本機記錄同帳戶資料。請喺 %LOCALAPPDATA% 選擇空資料夾。下次開啟程式先生效，原有設定檔會保留。')}</p>
    {current && <>
      <p>{localize('Current location', '目前位置')} · {current.active}</p>
      <p>{localize('Original location', '原本位置')} · {current.defaultPath}</p>
      <Button onClick={() => schedule('copy')}>{localize('Copy profile and history…', '複製設定檔同記錄…')}</Button>
      <Button onClick={() => schedule('fresh')}>{localize('Start a fresh profile…', '建立全新設定檔…')}</Button>
      {current.active !== current.defaultPath &&
        <Button onClick={() => schedule('restore')}>{localize('Return to original profile', '返回原有設定檔')}</Button>}
      {current.pending && <>
        <p role="status">{localize('Next launch', '下次啟動')} · {current.pending}</p>
        <Button onClick={cancel}>{localize('Cancel pending change', '取消待處理更改')}</Button>
        <Button onClick={() => restartForProfile()}>{localize('Restart to apply', '重新啟動以套用')}</Button>
      </>}
      {current.result && <p role="status">{current.result}</p>}
    </>}
    <p role="status">{status}</p>
  </section>
}
