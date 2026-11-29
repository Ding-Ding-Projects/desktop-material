const buttons = [...document.querySelectorAll('button')]
const log = document.querySelector('pre')
const result = document.querySelector('#result')
document.querySelector('#revision').textContent = new URLSearchParams(location.search).get('revision')
const sounds = window.bindActionSounds(document.querySelector('#action-sounds'), 'build-action-sounds')
window.builder.onOutput(text => {
  log.textContent = (log.textContent + text).slice(-64000)
  log.scrollTop = log.scrollHeight
})
for (const button of buttons) {
  button.onclick = async () => {
    buttons.forEach(b => { b.disabled = true })
    log.textContent = ''
    result.textContent = 'Preparing source and running ' + button.textContent
    try { result.textContent = await window.builder.run(button.value); sounds(true) }
    catch (error) { result.textContent = error.message; sounds(false) }
    finally { buttons.forEach(b => { b.disabled = false }); button.focus() }
  }
}
