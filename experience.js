// The motion setting applies to scripted interactions and the CSS scenery.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
function motionEnabled() {
  return !motionPreference.matches && localStorage.gategridMotion !== 'off'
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
    localStorage.gategridMotion = motionEnabled() ? 'off' : 'on'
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
  if (page === 6) {
    document.querySelectorAll('#welcome .wrap>:not(button)').forEach((e, i) => reveal(e, i * 50))
    document.querySelectorAll('.planCard,.specialCard').forEach((e, i) => reveal(e, 65 + i * 55))
  } else {
    reveal(page < 4 ? $('#grid') : $('#learn'))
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

let recommendedSettings
function findPlan() {
  const current = todayUTC()
  const quickDates = [1, 3, 6, 12]
  show(
    'GATE CSE · Plan finder',
    'Find my plan',
    `
   <form id="finder">
    <fieldset>
     <legend>Target exam date</legend>
     <input type="date" aria-label="Exam date" name="deadline" min="${iso(current + 3 * dayMs)}" max="9998-12-31" required>
     <div class="quickDates">${quickDates.map((n) => `<button type="button" data-months="${n}">${n === 12 ? '1 year' : n + ' mo'}</button>`).join('')}</div>
    </fieldset>
    <fieldset>
     <legend>How far along are you?</legend>
     <div class="stageOptions">${[
       ['beginner', 'Starting fresh'],
       ['basics', 'Know the basics'],
       ['revision', 'Revision only']
     ]
       .map(
         ([key, title], i) => `
     <label><input type="radio" name="stage" value="${key}" ${i === 0 ? 'checked' : ''}><span>${title}</span></label>`
       )
       .join('')}</div>
    </fieldset>
    <div class="hoursField">
     <label for="dailyRange">Daily study time</label><output for="dailyRange"></output>
     <input type="range" id="dailyRange" name="daily" min="1" max="12" step="0.5" value="5">
    </div>
    <label class="check guided" hidden><input type="checkbox" name="guided"> Follow Vaibhav’s curated sequence</label>
    <div class="recommendation" aria-live="polite"></div>
    <button type="submit" class="primary">Customize this plan ${icon('arrow')}</button>
   </form>`
  )
  const form = $('#finder')
  const { deadline, stage, daily, guided } = form.elements
  const output = form.querySelector('.recommendation')
  const submit = form.querySelector('[type="submit"]')
  // At month boundaries choose the earliest date with a full backwards window.
  function afterMonths(n) {
    let end = shiftMonths(current, n)
    while (shiftMonths(end, -n) < current) end += dayMs
    return iso(end)
  }
  deadline.value = afterMonths(6)
  function update() {
    const hours = Number(daily.value)
    form.querySelector('output').textContent = hours + ' ' + (hours === 1 ? 'hour' : 'hours')
    fillRange(daily)
    const target = deadline.value
    form
      .querySelectorAll('[data-months]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(target === afterMonths(Number(b.dataset.months))))
      )
    const canGuide = stage.value !== 'revision' && target >= afterMonths(12)
    guided.parentElement.hidden = !canGuide
    const match = matchSchedule(
      current,
      target,
      canGuide && guided.checked ? 'guided' : stage.value,
      hours
    )
    submit.disabled = !match || !deadline.validity.valid
    if (submit.disabled) {
      output.textContent = deadline.validity.valid
        ? 'There’s too little time to fit the revision tasks. Increase your daily study time or choose a later date.'
        : 'Choose an exam date at least three days from today.'
      return
    }
    const { plan, start, settings } = match
    const info = plans[plan]
    const condensed = settings.mode === 'start'
    const reason = condensed
      ? 'Use the remaining days for focused revision.'
      : plan === 'revision' && stage.value !== 'revision'
        ? 'Fewer than three months remain. Focus on revision.'
        : plan === 'intensive' && stage.value === 'basics' && hours >= 7
          ? 'With the basics covered, you can take the intensive track.'
          : info.about
    const detail =
      hours < info.hours ? ' This is a lighter daily pace than the suggested ' + info.load + '.' : ''
    const old = output.dataset.plan
    output.dataset.plan = plan
    output.innerHTML = `<div class="row">${planArt(plan)}<div><b>${info.name}</b><small>Starts ${fmt(start)}</small></div></div>
    <p>${reason}${detail}</p>`
    if (old !== plan) reveal(output)
    return match
  }
  form.querySelectorAll('[data-months]').forEach(
    (b) =>
      (b.onclick = () => {
        deadline.value = afterMonths(Number(b.dataset.months))
        update()
      })
  )
  form.oninput = update
  form.onsubmit = (e) => {
    e.preventDefault()
    const choice = update()
    if (!choice) return
    recommendedSettings = choice
    modal.close()
    location.hash = 'setup/' + choice.plan
  }
  update()
}
function fillRange(field) {
  field.style.setProperty(
    '--fill',
    ((+field.value - +field.min) / (+field.max - +field.min)) * 100 + '%'
  )
}
