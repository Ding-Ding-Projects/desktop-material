import * as React from 'react'
import {
  getBoolean,
  getNumber,
  setBoolean,
  setNumber,
} from '../../lib/local-storage'
import { localizedBilingualVariable, translate } from '../../lib/i18n'
import { LanguageMode } from '../../models/language-mode'
import { PopupType } from '../../models/popup'
import { PreferencesTab } from '../../models/preferences'
import { Dispatcher } from '../dispatcher'
import { ApplicationTheme } from '../lib/application-theme'
import { Button } from '../lib/button'
import { MaterialSymbol } from '../lib/material-symbol'

export const FirstRunChecklistDismissedKey = 'first-run-checklist-dismissed-v1'
const stepKey = 'first-run-setup-step-v1'
const reviewStep = 3

export function hasPendingSetup() {
  return (
    !getBoolean(FirstRunChecklistDismissedKey, false) &&
    localStorage.getItem(stepKey) !== null
  )
}

interface IFirstRunChecklistProps {
  readonly dispatcher: Dispatcher
  readonly accountsCount: number
  readonly repositoryCount: number
  readonly selectedTheme: ApplicationTheme
  readonly languageMode: LanguageMode
  readonly onClose: () => void
}

export class FirstRunChecklist extends React.Component<
  IFirstRunChecklistProps,
  { readonly step: number }
> {
  public readonly state = {
    step: Math.max(0, Math.min(reviewStep, getNumber(stepKey, 0))),
  }

  private readonly dialog = React.createRef<HTMLDialogElement>()
  private readonly heading = React.createRef<HTMLHeadingElement>()

  public componentDidMount() {
    setNumber(stepKey, this.state.step)
    setBoolean(FirstRunChecklistDismissedKey, false)
    const dialog = this.dialog.current
    if (dialog === null) {
      return
    }
    dialog.addEventListener('cancel', this.cancel)
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
    } else {
      dialog.setAttribute('open', '')
    }
    this.heading.current?.focus()
  }

  public componentWillUnmount() {
    this.dialog.current?.removeEventListener('cancel', this.cancel)
  }

  private cancel = (event: Event) => {
    event.preventDefault()
    this.props.onClose()
  }

  private move(step: number) {
    setNumber(stepKey, step)
    this.setState({ step }, () => this.heading.current?.focus())
  }

  private back = () => this.move(this.state.step - 1)
  private next = () => this.move(this.state.step + 1)

  private finish = () => {
    setBoolean(FirstRunChecklistDismissedKey, true)
    localStorage.removeItem(stepKey)
    this.props.onClose()
  }

  private signIn = () =>
    this.props.dispatcher.showPopup({
      type: PopupType.Preferences,
      initialSelectedTab: PreferencesTab.Accounts,
    })

  private clone = () =>
    this.props.dispatcher.showPopup({
      type: PopupType.CloneRepository,
      initialURL: null,
    })

  private appearance = () =>
    this.props.dispatcher.showPopup({
      type: PopupType.Preferences,
      initialSelectedTab: PreferencesTab.Appearance,
    })

  private text(english: string, cantonese: string) {
    return translate('workspaceSetup.copy', this.props.languageMode, {
      text: localizedBilingualVariable(english, cantonese),
    })
  }

  public render() {
    const { step } = this.state
    const { accountsCount, repositoryCount, selectedTheme } = this.props
    const theme =
      selectedTheme === ApplicationTheme.Light
        ? this.text('Light', '淺色')
        : selectedTheme === ApplicationTheme.Dark
          ? this.text('Dark', '深色')
          : this.text('Follow system', '跟隨系統')
    const steps = [
      {
        title: this.text('Connect an account', '連接帳戶'),
        description: this.text(
          'Sign in to work with your hosted repositories, or continue locally.',
          '登入即可使用託管的儲存庫，亦可繼續在本機工作。'
        ),
        status: this.text(
          'Signed-in accounts: ' + accountsCount,
          '已登入帳戶：' + accountsCount
        ),
        action: this.text('Open account settings', '開啟帳戶設定'),
        run: this.signIn,
        ready: accountsCount > 0,
      },
      {
        title: this.text('Open a repository', '開啟儲存庫'),
        description: this.text(
          'Clone a repository to start working with its files and history.',
          '複製儲存庫即可處理檔案及查看歷史記錄。'
        ),
        status: this.text(
          'Repositories in workspace: ' + repositoryCount,
          '工作區內的儲存庫：' + repositoryCount
        ),
        action: this.text('Clone a repository', '複製儲存庫'),
        run: this.clone,
        ready: repositoryCount > 0,
      },
      {
        title: this.text('Choose your appearance', '選擇外觀'),
        description: this.text(
          'Keep your current theme or change it in Appearance settings.',
          '保留目前主題，或在外觀設定中更改。'
        ),
        status: theme,
        action: this.text('Open appearance settings', '開啟外觀設定'),
        run: this.appearance,
        ready: true,
      },
    ]
    const item = steps[step]
    return (
      <dialog
        className="first-run-checklist"
        ref={this.dialog}
        aria-labelledby="first-run-checklist-title"
        aria-describedby="first-run-checklist-progress"
      >
        <header className="first-run-checklist-header">
          <span className="first-run-checklist-lockup" aria-hidden="true">
            <MaterialSymbol name="mood" size={28} />
          </span>
          <div className="first-run-checklist-heading">
            <p id="first-run-checklist-progress">
              {this.text(
                'Workspace setup · Step ' + (step + 1) + ' of 4',
                '工作區設定 · 第 ' + (step + 1) + ' 步，共 4 步'
              )}
            </p>
            <h1 ref={this.heading} tabIndex={-1} id="first-run-checklist-title">
              {item
                ? item.title
                : this.text('Review your workspace', '檢視工作區')}
            </h1>
          </div>
        </header>
        {item ? (
          <section>
            <p>{item.description}</p>
            <p role="status">{item.status}</p>
            <Button type="button" onClick={item.run}>
              {item.action}
            </Button>
          </section>
        ) : (
          <ul>
            {steps.map(s => (
              <li key={s.title}>
                {s.title}: {s.status}
              </li>
            ))}
          </ul>
        )}
        <footer className="first-run-checklist-actions">
          <Button
            type="button"
            className="first-run-checklist-skip"
            onClick={this.props.onClose}
          >
            {this.text('Save and exit', '儲存並離開')}
          </Button>
          <Button type="button" disabled={step === 0} onClick={this.back}>
            {this.text('Back', '上一步')}
          </Button>
          <Button
            type="button"
            className="first-run-checklist-start"
            onClick={item ? this.next : this.finish}
          >
            {!item
              ? this.text('Open workspace', '開啟工作區')
              : item.ready
                ? this.text('Next', '下一步')
                : this.text('Skip this step', '略過此步驟')}
          </Button>
        </footer>
      </dialog>
    )
  }
}
