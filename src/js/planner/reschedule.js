// A no-op visit to Edit plan must not discard accepted catch-up days.
function sameCatchUpSchedule(saved,draft) {
  if (saved.version!==2 || draft.plan!==saved.plan) return false
  const dates = studyDates(saved), next = studyDates(draft)
  return JSON.stringify(saved.focus || [])===JSON.stringify(draft.focus || []) &&
    dates.length===next.length && dates.every((date,i)=>date===next[i] &&
      JSON.stringify(catchUpWindows(saved,date))===JSON.stringify(catchUpWindows(draft,date)))
}

function catchUpMinute() {
  const now = new Date()
  return now.getHours()*60+now.getMinutes()
}

function catchUpTime(task) {
  return (task.spans || [task]).map(span=>clockTime(span.startTime)+' – '+
    clockTime(span.startTime+span.minutes)).join(' · ')
}

function catchUpDay({date,existing,additions,revised},index) {
  const moved = additions.map((before,i)=>{
    const task = revised[i]
    const duration = before.minutes===task.minutes ? hours(task.minutes) : hours(before.minutes)+' → '+hours(task.minutes)
    return `<div class="catchItem">
      <small>From ${fmt(before.movedFrom,{day:'numeric',month:'short'})} · ${duration}</small>
      <b>${taskName(task)}</b><time>${catchUpTime(task)}</time></div>`
  }).join('')
  const timeline = sessionRows(revised).map(row=>{
    const rest = row.type==='Break'
    const from = !rest && existing.find(t=>t.id===row.id)
    const detail = from && !row.blockIndex && from.minutes!==revised[row.index].minutes
      ? ' · '+hours(from.minutes)+' → '+hours(revised[row.index].minutes) : ''
    return `<li class="${rest?'catchRest':from?'':'catchAdded'}">
      <time>${clockTime(row.startTime)}</time><span>${taskName(row)}${detail}</span></li>`
  }).join('')
  return `<details class="catchDay" ${index===0?'open':''}>
    <summary><b>${fmt(date,{weekday:'short',day:'numeric',month:'short'})}</b>
    <span>+${additions.length} task${additions.length===1?'':'s'}</span>${icon('chevron')}</summary>
    ${moved}
    <details class="catchTimeline"><summary>All sessions and breaks</summary><ul>${timeline}</ul></details>
    </details>`
}

function catchUpNotice(title,message,action='') {
  show('My timetable',title,`<div id="catchUpPreview"><p>${message}</p>${action}</div>`)
}

function previewCatchUp() {
  if (!canPlan() || !config || !hasPlanAccess(config.plan)) return
  const edit = `<a class="row primary catchEdit" href="#setup/${config.plan}">Edit timetable ${icon('arrow')}</a>`
  if (config.version!==2) return catchUpNotice('Set your study hours',
    'Choose your study windows and save the timetable before rescheduling missed tasks.',edit)
  const student = profile
  const original = config
  const revision = student.sync.version()
  if (student.sync.dirty() || !student.sync.current(revision) || syncState!=='saved')
    return catchUpNotice('Finish syncing first','Resolve any unsaved changes before rescheduling.',
      '<button class="primary" onclick="accountPage()">Check save status</button>')

  const preview = proposeCatchUp(original,todayUTC(),catchUpMinute())
  if (!preview) return catchUpNotice('Review your study hours','Save a valid timetable to continue.',edit)
  const {changes,moved,pending,unplaced,finish} = preview
  if (!pending) return catchUpNotice('All caught up','There are no missed tasks to reschedule.')
  const left = unplaced.length ? `<details class="catchLeft" ${!moved?'open':''}>
    <summary>${unplaced.length} still pending</summary>
    <p>These tasks stay on their original dates. Review them manually or adjust your study hours.</p>
    <ul>${unplaced.map(({date,task})=>`<li><time>${fmt(date,{day:'numeric',month:'short'})}</time><span>${taskName(task)} · ${hours(task.minutes) || 'Checklist'}</span></li>`).join('')}</ul>
    </details>` : ''
  if (!moved) return catchUpNotice('No suitable study time',
    'There’s no room before your final checklist on '+fmt(finish)+'. Days already started, full mock lengths and scheduled breaks are protected. Your timetable is unchanged.',left+edit)

  const count = changes.length
  show('My timetable · Preview','Reschedule pending tasks',`<div id="catchUpPreview">
    <div class="catchOverview">${icon('calendar')}
      <div><b>${moved} of ${pending} task${pending===1?'':'s'} across ${count} day${count===1?'':'s'}</b>
      <small>Finish date stays ${fmt(finish)}</small></div>
    </div>
    <p>Some sessions get shorter to fit your study hours. Your completed work, days off and 10-minute breaks stay protected.</p>
    ${left}
    <div class="catchDays">${changes.map(catchUpDay).join('')}</div>
    <div class="catchControls">
      <div role="status" id="catchMessage"></div>
      <div class="row"><button id="cancelCatchUp" class="ghost">Cancel</button>
      <button id="applyCatchUp" class="primary">Apply changes ${icon('arrow')}</button></div>
    </div>
  </div>`)
  const apply = $('#applyCatchUp')
  const cancel = $('#cancelCatchUp')
  const message = $('#catchMessage')
  cancel.onclick = ()=>modal.close()
  const visible = ()=>modal.open && apply.isConnected
  const stale = ()=>!canPlan() || student!==profile || config!==original ||
    !student.sync.current(revision) || student.sync.dirty() || syncState!=='saved'
  const outdated = ()=>catchUpNotice('Preview out of date',
    'The timetable or study time changed. Open a fresh preview to see what fits.',
    '<button class="primary" onclick="previewCatchUp()">Refresh preview</button>')
  apply.onclick = async ()=>{
    if (stale()) return outdated()
    apply.disabled = cancel.disabled = true
    message.textContent = 'Checking your timetable…'
    try {
      if (isPaidPlan(original.plan)) {
        const allowed = await refreshPaidPlan(original.plan)
        if (!visible() || student!==profile) return
        if (!allowed) {
          modal.close()
          agenda = undefined
          render()
          return
        }
      }
      if (!visible()) return
      if (stale() || preview.today!==todayUTC() ||
          JSON.stringify(proposeCatchUp(original,preview.today,catchUpMinute()).changes)!==JSON.stringify(changes))
        return outdated()
      // Re-read through the normal planner so a damaged or oversized set of
      // moves cannot silently reset an earlier catch-up schedule.
      const restored = makePlan(preview.next)
      if (changes.some(change=>JSON.stringify(restored.get(change.date))!==JSON.stringify(change.revised)))
        return catchUpNotice('Review your timetable','Couldn’t restore these changes. Your current dates are unchanged.',edit)
      const snapshot = progressSnapshot()
      snapshot.saved[original.plan] = preview.next
      message.textContent = 'Saving your timetable…'
      const committed = await student.sync.commit(snapshot,revision)
      if (student!==profile || !canPlan()) return
      if (!committed) {
        if (visible()) catchUpNotice('Couldn’t apply changes',
          'Reload your latest saved timetable before rescheduling again.',
          '<button class="primary" onclick="accountPage()">Check save status</button>')
        return
      }
      config = preview.next
      profile.saved[config.plan] = config
      if (!student.preview) syncReminders()
      const first = changes[0].date
      if (page==='calendar' && visible()) {
        selected = first
        sessionStorage.selectedPlanDay = first
      }
      if (['calendar','progress','home'].includes(page)) render()
      if (!visible()) return
      catchUpNotice('Timetable updated',`${moved} task${moved===1?' was':'s were'} rescheduled. ${unplaced.length?unplaced.length+' still pending.':'No missed tasks remain.'} Your first catch-up day is ${fmt(first)}.`,
        `<p class="fine">If you previously exported your timetable, download the updated calendar.</p>
        <button id="openCatchDay" class="primary">View first day ${icon('arrow')}</button>`)
      $('#openCatchDay').onclick = ()=>{
        modal.close()
        selected = first
        sessionStorage.selectedPlanDay = first
        if (page!=='calendar') location.hash = 'calendar'
        else {
          pick(first)
          $('#agenda').scrollIntoView({block:'start'})
        }
      }
    } catch {
      if (visible()) message.textContent = 'Couldn’t confirm the save. Check your connection and retry.'
    } finally {
      apply.disabled = cancel.disabled = false
    }
  }
}
