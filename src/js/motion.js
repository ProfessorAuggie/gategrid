// The motion setting applies to scripted interactions and the CSS scenery.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
function motionEnabled() {
  return !motionPreference.matches && preferences.gategridMotion !== 'off'
}
function initMotion() {
  const button = $('#motionToggle')
  function sync() {
    const on = motionEnabled()
    root.dataset.motion = on ? 'on' : 'off'
    button.hidden = motionPreference.matches
    button.innerHTML = icon(on ? 'pause' : 'play')
    button.title = on ? 'Pause animations' : 'Play animations'
    button.setAttribute('aria-label', button.title)
    if (!on) {
      document
        .getAnimations()
        .filter((a) => a.id === 'gategrid')
        .forEach((a) => a.cancel())
    }
  }
  button.onclick = () => {
    preferences.gategridMotion = motionEnabled() ? 'off' : 'on'
    sync()
  }
  motionPreference.addEventListener('change', sync)
  sync()
}
function moveElement(el, frames, ms = 360, delay = 0) {
  if (!el || !motionEnabled() || !el.animate) return
  return el.animate(frames, {
    id: 'gategrid',
    duration: ms,
    delay,
    easing: 'cubic-bezier(.2,.78,.23,1)',
    fill: 'backwards'
  })
}
function reveal(el, delay = 0) {
  moveElement(
    el,
    [
      { opacity: 0.15, translate: '0 14px' },
      { opacity: 1, translate: '0 0' }
    ],
    400,
    delay
  )
}
function enterPage() {
  if (page === 'plans') {
    document.querySelectorAll('#welcome .welcomeCopy>:not([hidden]),#welcome .studyScene').forEach((e, i) => reveal(e, i * 50))
    document.querySelectorAll('.planCard,.specialCard').forEach((e, i) => reveal(e, 65 + i * 55))
  } else {
    reveal($('#grid').hidden ? $('#learn') : $('#grid'))
  }
}
function feedback(el, ok) {
  const offsets = ok
    ? [0.97, 1.035, 1].map((n) => ({ scale: String(n) }))
    : [0, -4, 4, -3, 3, 0].map((x) => ({ translate: x + 'px 0' }))
  moveElement(el, offsets, ok ? 360 : 460)
}
function celebrate(anchor) {
  if (!motionEnabled() || !anchor) return
  const rect = anchor.getBoundingClientRect()
  const parent = anchor.closest('dialog') || document.body
  const box = parent === document.body ? { left: 0, top: 0 } : parent.getBoundingClientRect()
  const pieces = document.createElement('div')
  pieces.className = 'confetti'
  pieces.setAttribute('aria-hidden', 'true')
  pieces.style.left = rect.left + rect.width / 2 - box.left + 'px'
  pieces.style.top =
    rect.top + rect.height / 2 - box.top + (parent === document.body ? 0 : parent.scrollTop) + 'px'
  parent.append(pieces)
  const colors = ['#ffb542', '#32be89', '#479bfc', '#ac76fa', '#ff7466']
  for (let i = 0; i < 30; i++) {
    const bit = document.createElement('i')
    bit.style.background = colors[i % colors.length]
    pieces.append(bit)
    const x = (Math.random() - 0.5) * 300
    const launch = -(55 + Math.random() * 95)
    const frames = Array.from({ length: 21 }, (_, j) => {
      const t = j / 20
      return {
        transform: `translate(${x * t}px,${launch * t * 4 * (1 - t) + 60 * t * t}px) rotate(${t * x * 6}deg)`,
        opacity: Math.min((1 - t) * 3, 1)
      }
    })
    bit.animate(frames, { id: 'gategrid', duration: 830 + Math.random() * 350, fill: 'forwards' })
  }
  setTimeout(() => pieces.remove(), 1220)
}
function enableCardEffects() {
  for (const card of document.querySelectorAll('.planCard')) {
    const art = card.querySelector('.illustration')
    if (!(card instanceof HTMLElement) || !(art instanceof HTMLElement)) continue
    card.addEventListener('pointermove', (e) => {
      if (!motionEnabled() || e.pointerType !== 'mouse') return
      const box = card.getBoundingClientRect()
      const x = (e.clientX - box.left) / box.width - 0.5
      const y = (e.clientY - box.top) / box.height - 0.5
      art.style.setProperty('--dx', x * 26 + 'px')
      art.style.setProperty('--dy', y * 14 + 'px')
      art.style.setProperty('--tilt', x * 16 + 'deg')
    })
    card.addEventListener('pointerleave', () => art.removeAttribute('style'))
  }
}
