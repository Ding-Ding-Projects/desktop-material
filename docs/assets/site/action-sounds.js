/* Shared by the documentation hub and the portable build companion. */
window.bindActionSounds = function (toggle, storageKey) {
  if (!toggle) return function () {}
  let context
  let lastCue = -Infinity
  try { toggle.checked = localStorage.getItem(storageKey) === 'on' } catch {}
  function prepare() {
    if (!toggle.checked || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      context ??= new AudioContext()
      if (context.state === 'suspended') void context.resume().catch(() => {})
    } catch { /* Sound is optional. */ }
  }
  document.addEventListener('click', prepare, true)
  toggle.addEventListener('change', () => {
    try { localStorage.setItem(storageKey, toggle.checked ? 'on' : 'off') } catch {}
    if (toggle.checked) prepare()
    else if (context) {
      const previous = context
      context = undefined
      void previous.close().catch(() => {})
    }
  })
  return function play(success) {
    try {
      if (!toggle.checked || !context || context.state !== 'running' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
          performance.now() - lastCue < 500) return
      lastCue = performance.now()
      const start = context.currentTime
      const osc = context.createOscillator()
      const gain = context.createGain()
      osc.frequency.setValueAtTime(success ? 523 : 392, start)
      osc.frequency.setValueAtTime(success ? 659 : 294, start + 0.07)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      osc.connect(gain).connect(context.destination)
      osc.onended = () => { osc.disconnect(); gain.disconnect() }
      osc.start(start)
      osc.stop(start + 0.19)
    } catch { /* The action's visible outcome is independent of playback. */ }
  }
}
