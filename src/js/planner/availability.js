// The same editor is used by the profile, plan finder and timetable form.
// Keep drafts in the form. A student can switch modes without losing edits.
const weeklyEditors = new WeakMap()
const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function repeatSlots(week, time, duration) {
  const start = timeInMinutes(time || '08:00')
  const end = Math.min(1440,start+Math.round((duration || 2)*60))
  return Array.from({length:7},(_,i)=>week?.includes(i) ? [[start,end]] : [])
}

function checkedWeek(slots, emptyAllowed = false) {
  const result = Array.from({length:7},()=>[])
  for (const day of studyWeek) {
    const sorted = slots[day].map(pair=>pair.slice()).sort((a,b)=>a[0]-b[0])
    for (const [from,to] of sorted) {
      const name = dayNames[day]
      if (from==null || to==null || !Number.isInteger(from) || !Number.isInteger(to))
        return {error:'Enter both times for '+name+'.'}
      if (from<0 || to>1440 || to<=from)
        return {error:'Choose an end after the start on '+name+'. For overnight study, split at midnight.'}
      if (to-from<5) return {error:'Allow at least five minutes for each session on '+name+'.'}
      const previous = result[day].at(-1)
      if (previous && previous[1]>from) return {error:'Times overlap on '+name+'. Adjust one of the sessions.'}
      result[day].push([from,to])
    }
  }
  if (!emptyAllowed && !result.some(day=>day.length)) return {error:'Choose at least one study day.'}
  return {slots:result}
}

function nextSlot(ranges) {
  const day = ranges.slice().sort((a,b)=>a[0]-b[0])
  const end = day.at(-1)?.[1] || 0
  if (end<=1380) {
    const start = Math.min(1380, Math.max(end+30,18*60))
    return [start, Math.min(1440,start+90)]
  }
  let from = 0
  for (const [start,to] of day) {
    if (start-from>=5) return [Math.max(from,start-90),start]
    from = Math.max(from,to)
  }
  return from<=1435 ? [from,1440] : null
}

function availabilityEditor(form, options) {
  const root = form.querySelector('[data-availability]')
  const uniform = form.querySelector('[data-uniform]')
  const {initial,optional,exceptions,defaults,onChange} = options
  const existing = validSlots(initial?.slots)
  let enabled = existing || !!options.startWeekly
  let normal = existing ? structuredClone(initial.slots) : enabled ? defaults() : null
  const overrides = exceptions && validSpecialWeeks(initial?.specialWeeks)
    ? structuredClone(initial?.specialWeeks || {}) : {}
  let selectedWeek = ''
  const current = () => selectedWeek ? overrides[selectedWeek] : normal
  root.innerHTML = `<div class="availabilityTitle">When can you study?</div>
    <div class="timingSwitch" role="group" aria-label="Study times">
      <button type="button" data-kind="weekly">By weekday</button>
      <button type="button" data-kind="uniform">Same hours</button>
    </div>
    <div class="weekBody">
      <p class="slotHint">Set local start and end times. Select a day to turn it on or off. Use + for another session. End at 00:00 for midnight.${optional?' You can leave all days off for a suggestion.':''}</p>
      ${exceptions ? `<div class="chooseWeek">
        <select aria-label="Week to edit" class="whichWeek"></select>
        <button type="button" data-action="change">Change one week</button>
        <button type="button" data-action="discard">Reset week</button>
        <div class="addWeek" hidden>
          <label>Pick any date in that week<input type="date" class="weekDate" min="1901-01-07" max="9998-12-31"></label>
          <button type="button" data-action="create">Edit week</button>
        </div>
      </div>` : ''}
      <div class="slotsList"></div>
      <div class="copyWeek">
        <span></span>
        <button type="button" data-action="weekdays">Mon–Fri</button>
        <button type="button" data-action="every">All days</button>
      </div>
      <div class="weekRecap" role="status"></div>
      <p class="weekIssue" role="alert" hidden></p>
    </div>`
  const find = selector => root.querySelector(selector)
  const issue = find('.weekIssue')
  const summary = find('.weekRecap')
  const list = find('.slotsList')
  const picker = find('.whichWeek')
  const date = find('.weekDate')
  /** @returns {{error?:string,week?:number[]|string,slots?:number[][][],specialWeeks?:Record<string,number[][][]>,hours?:number,time?:string}} */
  function read() {
    if (!enabled) return {}
    const base = checkedWeek(normal,optional)
    if (base.error) return {error:base.error,week:''}
    if (!base.slots.some(day=>day.length)) return {}
    /** @type {Record<string,number[][][]>} */
    const specialWeeks = {}
    for (const [monday,raw] of Object.entries(overrides)) {
      const result = checkedWeek(raw,true)
      if (result.error) return {error:'Week of '+fmt(Date.parse(monday))+' · '+result.error,week:monday}
      specialWeeks[monday] = result.slots
    }
    return {...slotSettings(base.slots), specialWeeks}
  }
  function warn(message) {
    issue.hidden = !message
    issue.textContent = message || ''
  }
  function recap() {
    const result = checkedWeek(current(),selectedWeek!=='' || optional)
    warn(result.error)
    if (result.error) summary.textContent = ''
    else {
      const n = result.slots.filter(day=>day.length).length
      summary.textContent = n ? weekTotal(result.slots)+' · '+n+' study day'+(n===1?'':'s')+
        (selectedWeek?' this week':' each week') : selectedWeek?'Week off':'No times chosen yet'
    }
    if (picker && selectedWeek==='') {
      const n = Object.keys(overrides).length
      if (n) summary.textContent += ' · '+n+' custom week'+(n===1?'':'s')
    }
  }
  function renderDays() {
    const daySet = current()
    if (picker) {
      const options = [new Option('Every week','')]
      for (const monday of Object.keys(overrides).sort()) {
        const first = Date.parse(monday)
        options.push(new Option(fmt(first)+' – '+fmt(first+6*dayMs),monday))
      }
      picker.replaceChildren(...options)
      picker.value = selectedWeek
      find('[data-action=discard]').hidden = !selectedWeek
      find('[data-action=change]').hidden = !!selectedWeek
      find('.addWeek').hidden = true
      date.value = ''
      date.disabled = true
    }
    list.innerHTML = studyWeek.map(day=>{
      const ranges = daySet[day], title=dayNames[day]
      const num = selectedWeek ? ' '+new Date(Date.parse(selectedWeek)+studyWeek.indexOf(day)*dayMs).getUTCDate() : ''
      const slot = ([a,b],i)=>`<div class="timePair" data-slot="${i}">
        <input type="time" aria-label="${title} start ${i+1}" data-side="0" value="${a==null?'':inputClock(a)}">
        <span>–</span>
        <input type="time" aria-label="${title} end ${i+1}" data-side="1" value="${b==null?'':inputClock(b)}">
        <button type="button" data-action="remove" aria-label="Remove ${title} session ${i+1}">−</button>
      </div>`
      return `<div class="slotDay" data-day="${day}">
        <button type="button" class="dayToggle" data-action="day" aria-label="Study on ${title}" aria-pressed="${!!ranges.length}">${weekdays[day]}${num}</button>
        <div class="dayRanges">${ranges.length?ranges.map(slot).join(''):'<span>Day off</span>'}</div>
        <button type="button" data-action="add" aria-label="Add session on ${title}">+</button>
      </div>`
    }).join('')
    const source = studyWeek.find(i=>daySet[i].length)
    find('.copyWeek').hidden = source===undefined
    if (source!==undefined) find('.copyWeek span').textContent = 'Copy '+weekdays[source]+' to'
    recap()
  }
  function render() {
    for (const button of root.querySelectorAll('[data-kind]'))
      button.setAttribute('aria-pressed',String((button.dataset.kind==='weekly') === enabled))
    uniform.hidden = enabled
    for (const field of uniform.querySelectorAll('input,select,button')) field.disabled = enabled
    find('.weekBody').hidden = !enabled
    if (!enabled) {
      for (const input of root.querySelectorAll('input')) input.disabled = true
    }
    if (enabled) {
      normal ||= defaults()
      renderDays()
    }
  }
  root.oninput = event => {
    event.stopPropagation()
    const target = event.target
    if (target===date) return onChange()
    if (!target.hasAttribute('data-side')) return
    const day = Number(target.closest('[data-day]').dataset.day)
    const pair = current()[day][Number(target.closest('[data-slot]').dataset.slot)]
    const side = Number(target.dataset.side)
    const mins = target.value ? timeInMinutes(target.value) : null
    pair[side] = side && mins===0 ? 1440 : mins
    recap()
    onChange()
  }
  if (picker) picker.onchange = () => {
    selectedWeek = picker.value
    renderDays()
    onChange()
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    const {kind,action} = button.dataset
    if (kind) {
      enabled = kind==='weekly'
      render()
      onChange()
      return
    }
    if (action==='change') {
      find('.addWeek').hidden = !find('.addWeek').hidden
      date.disabled = find('.addWeek').hidden
      if (!date.disabled) date.focus()
      else {
        date.value = ''
        recap()
        onChange()
      }
      return
    }
    if (action==='create') {
      if (!date.value || !date.validity.valid) return warn('Select a date in the week you want to change.')
      const result = checkedWeek(normal)
      if (result.error) return warn(result.error)
      selectedWeek = iso(mondayOf(Date.parse(date.value)))
      overrides[selectedWeek] ||= structuredClone(result.slots)
    } else if (action==='discard') {
      delete overrides[selectedWeek]
      selectedWeek = ''
    } else if (action==='every' || action==='weekdays') {
      const source = studyWeek.find(i=>current()[i].length)
      if (source===undefined) return
      const result = checkedWeek(current(),true)
      if (result.error) return warn(result.error)
      for (const i of studyWeek.slice(0,action==='every'?7:5)) current()[i] = structuredClone(result.slots[source])
    } else {
      const day = Number(button.closest('[data-day]').dataset.day)
      const ranges = current()[day]
      if (action==='remove') ranges.splice(Number(button.closest('[data-slot]').dataset.slot),1)
      else if (action==='day' && ranges.length) ranges.length = 0
      else {
        const range = ranges.length ? nextSlot(ranges) : defaults()[day]?.[0] || [480,600]
        if (!range) return warn('There is no free time left on '+dayNames[day]+'.')
        ranges.push(range)
      }
    }
    renderDays()
    onChange()
  }
  const editor = {read, get enabled(){return enabled},get monday(){return selectedWeek}}
  weeklyEditors.set(form,editor)
  render()
  return editor
}
