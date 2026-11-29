import { readVocabulary, replaceWording, validateVocabulary } from './wording.js'

const copy = {
  "info-destination": ["About the destination folder","關於儲存資料夾"],
  "guide-destination": ["Enter an absolute Windows drive or network folder path. Select Save to use it for future handoffs. Editing this field alone does not move existing files.","請輸入完整嘅 Windows 磁碟機或網絡資料夾路徑，再揀「儲存」。單係編輯呢欄唔會搬動現有檔案。"],
  "info-save": ["About saving the destination","關於儲存目的地"],
  "guide-save": ["Save checks the path format and stores the destination on this device. If the path is rejected, correct the field and try again. Saving does not start a download.","「儲存」會檢查路徑格式，再喺本機保存目的地。如果格式有錯，請改正後再試。儲存設定唔會開始下載。"],
  "info-language": ["About the language selector","關於語言選擇"],
  "guide-language": ["Choose English, Cantonese or both. The labels change immediately and your destination and personal wording are preserved.","揀英文、廣東話或雙語。標籤會即時轉換，目的地同個人用詞會保留。"],
  "info-word-file": ["About importing personal wording","關於匯入個人用詞"],
  "guide-word-file": ["Choose one version-1 JSON vocabulary, up to 1 MiB and 2,000 entries. The whole file is checked before the new wording appears. An invalid file leaves the previous wording in place.","揀一個版本 1 嘅 JSON 用詞檔案，上限為 1 MiB 同 2,000 個詞條。整份檔案通過檢查先會套用，唔合規嘅檔案唔會改動原有用詞。"],
  "info-restore": ["About restoring original wording","關於還原原有用詞"],
  "guide-restore": ["Restore removes the imported mapping from these options immediately. Keep the original JSON file if you want to import it again. The download destination and language stay selected.","還原會即時移除設定頁已匯入嘅用詞。如要再匯入，請保留原本嘅 JSON 檔案。下載目的地同語言設定會保留。"],
  intro: ['Choose the local Windows folder where confirmed downloads will be written.', '揀個本機 Windows 資料夾，用嚟儲存已確認嘅下載。'],
  destination: ['Destination folder', '儲存資料夾'],
  save: ['Save', '儲存'],
  wording: ['Personal wording', '個人用詞'],
  language: ['Language', '語言'],
  help: ['Choose a JSON file or drop it anywhere in these options. Wording stays on this device.', '揀個 JSON 檔案，或者拖放到呢個設定頁。用詞只會儲存喺呢部裝置。'],
  file: ['Personal vocabulary file', '個人用詞檔案'],
  restore: ['Restore original wording', '還原原有用詞'],
  loaded: ['Personal wording applied and saved locally.', '已套用個人用詞，並儲存喺本機。'],
  invalid: ['Choose one valid vocabulary JSON file up to 1 MiB. Your previous wording is unchanged.', '請揀一個有效嘅用詞 JSON 檔案，上限為 1 MiB。之前嘅用詞維持原樣。'],
  restored: ['Original wording restored.', '已還原原有用詞。'],
  storage: ['The settings could not be saved on this device.', '未能喺呢部裝置儲存設定。'],
  folderInvalid: ['Enter an absolute Windows folder path.', '請輸入完整嘅 Windows 資料夾路徑。'],
  saved: ['Destination saved locally.', '已喺本機儲存目的地。'],
}

const input = document.querySelector('#destination')
const select = document.querySelector('#language')
const picker = document.querySelector('#word-file')
const status = document.querySelector('#status')
const storageKey = 'options.personalWording.v1'
let terms = []
let language = 'en'
let message = ''
let revision = 0
try {
  const storedMode = localStorage.getItem('options.language')
  if (['yue', 'bi'].includes(storedMode)) language = storedMode
  const raw = localStorage.getItem(storageKey)
  if (raw !== null) terms = validateVocabulary(raw)
} catch { /* Original wording remains usable. */ }

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return
  ++revision
  try { terms = event.newValue === null ? [] : validateVocabulary(event.newValue) } catch { terms = [] }
  report(terms.length ? 'loaded' : 'restored')
})

function label(key) {
  const [english, cantonese] = copy[key]
  const text = language === 'bi' ? english + ' / ' + cantonese : language === 'yue' ? cantonese : english
  return replaceWording(text, terms)
}

function render() {
  select.value = language
  document.documentElement.lang = language === 'yue' ? 'yue-Hant-HK' : 'en'
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = label(node.dataset.copy)
  for (const details of document.querySelectorAll('.option-help')) {
    const summary = details.querySelector('summary')
    const name = label('info-' + details.dataset.target)
    summary.setAttribute('aria-label', name)
    summary.title = name
  }
  status.textContent = message ? label(message) : ''
}

document.addEventListener('keydown', event => {
  const details = event.target.closest('.option-help[open]')
  if (event.key === 'Escape' && details) {
    details.open = false
    details.querySelector('summary').focus()
  }
})

function report(key) { message = key; render() }
render()
// Keep mapped interface text out of clipboard and drag payloads. The destination
// input is user data and keeps its native editing and clipboard behavior.
for (const type of ['copy', 'cut', 'dragstart']) {
  document.addEventListener(type, event => {
    if (terms.length && event.target !== input) event.preventDefault()
  })
}
select.addEventListener('change', () => {
  language = select.value
  try { localStorage.setItem('options.language', language) } catch { message = 'storage' }
  render()
})

async function apply(files) {
  const request = ++revision
  let result
  try {
    if (files.length !== 1) throw new Error()
    result = await readVocabulary(files[0])
  } catch {
    if (request === revision) report('invalid')
    return
  }
  if (request !== revision) return
  try { localStorage.setItem(storageKey, result.raw) } catch { report('storage'); return }
  terms = result.terms
  report('loaded')
}

picker.addEventListener('change', () => {
  const files = Array.from(picker.files)
  picker.value = ''
  if (files.length) void apply(files)
})
for (const type of ['dragover', 'drop']) {
  document.addEventListener(type, event => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    if (type === 'drop') void apply(Array.from(event.dataTransfer.files))
  })
}
document.querySelector('#restore').addEventListener('click', () => {
  ++revision
  try { localStorage.removeItem(storageKey) } catch { report('storage'); return }
  terms = []
  report('restored')
})

chrome.storage.local.get({ destination: '' }).then(({ destination }) => {
  input.value = typeof destination === 'string' ? destination : ''
}).catch(() => report('storage'))

document.querySelector('#save').addEventListener('click', () => {
  const value = input.value.trim()
  if (!/^(?:[a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/])/u.test(value)) {
    report('folderInvalid')
    return
  }
  chrome.storage.local.set({ destination: value }).then(() => report('saved'), () => report('storage'))
})
