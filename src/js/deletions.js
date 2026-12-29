// The server accepts only a pending request ticket and its current account email.
// Pending names and email addresses must never be interpolated into HTML.
function deletionTimestamp(value) {
  return new Date(value).toLocaleString('en-GB',{
    day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'
  })
}

async function deletePendingNow(request, confirmation) {
  if (!adminAccess || switchingStudent || profile?.preview || !request?.ticket ||
      !matchesAccount(confirmation,request.email)) throw Error('Confirmation required')
  const accepted = await adminOperation('gategrid_admin_delete_now', {
    p_ticket: request.ticket, p_confirmation: confirmation.trim()
  })
  if (accepted !== true) throw Error('Pending request unavailable')
}

function confirmPurge(request, refresh) {
  if (!adminAccess || switchingStudent || profile?.preview) return
  show('Deleted accounts', 'Delete data now?',
    `<form class="accountPanel" id="purgeForm">
      <p class="deleteWarning">This immediately erases the pending account, profile, marks, study history and timetables. You can’t undo it.</p>
      <p>Use this only when the student requests early deletion. Otherwise deletion runs automatically after 30 days.</p>
      <label>Type the student's email to confirm<strong class="purgeEmail"></strong>
        <input name="confirmation" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="email" required maxlength="254">
      </label>
      <p class="authFeedback" role="alert"></p>
      <button type="button" class="ghost">Cancel</button>
      <button type="submit" class="deleteButton permanent" disabled>${icon('trash')} Permanently delete now</button>
    </form>`)
  const form = $('#purgeForm')
  form.querySelector('.purgeEmail').textContent = request.email
  const input = form.elements.confirmation
  const submit = form.querySelector('[type=submit]')
  const cancel = form.querySelector('.ghost')
  const feedback = form.querySelector('.authFeedback')
  cancel.onclick = () => modal.close()
  input.oninput = () => { submit.disabled = !matchesAccount(input.value,request.email) }
  modal.addEventListener('close', () => form.remove(), {once:true})
  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled || !matchesAccount(input.value,request.email)) return
    submit.disabled = input.disabled = cancel.disabled = $('#close').disabled = true
    modal.oncancel = e => e.preventDefault()
    feedback.textContent = 'Deleting data…'
    try {
      await deletePendingNow(request,input.value)
    } catch {
      if (!form.isConnected || !modal.open) return
      feedback.textContent = 'Couldn’t confirm deletion. Close this window and refresh the list to check the request.'
      return
    } finally {
      modal.oncancel = null
      cancel.disabled = $('#close').disabled = false
    }
    if (form.isConnected && modal.open) modal.close()
    refresh()
  }
}

function deletionPanel(panel) {
  panel.innerHTML = `<div class="insightTop row"><div>
    <h2>Deleted accounts</h2>
    <p>Sign-in is blocked as soon as a student requests deletion. All times are in India Standard Time.</p>
    </div><button class="ghost row">${icon('reset')} Refresh</button></div>
    <p class="deletionMessage" role="status" hidden></p>
    <div class="deletionStats"></div>
    <article class="roster"><div class="adminTools row"><div>
      <h2>Pending deletion</h2><p>Data is erased automatically after 30 days. Use Delete now for early requests.</p></div>
      <div class="row"><label class="search">${icon('search')}<input type="search" maxlength="254"
        placeholder="Name or email" aria-label="Search pending deletions"></label></div></div>
      <div class="requestList" aria-live="polite"></div></article>
    <details class="deletionHistory"><summary>Permanent deletions in the last 30 days</summary>
      <p>Only daily counts remain after deletion. Names and email addresses are removed.</p>
      <div></div></details>`
  const input = panel.querySelector('input')
  const output = panel.querySelector('.requestList')
  const stats = panel.querySelector('.deletionStats')
  const message = panel.querySelector('.deletionMessage')
  const historyBox = panel.querySelector('.deletionHistory div')
  let pageNumber = 0, sequence = 0, timer
  function success() {
    if (!output.isConnected) return
    input.value = ''
    message.hidden = false
    message.textContent = 'Account and linked study data permanently deleted.'
    load(0)
  }
  function renderTotals(data) {
    stats.replaceChildren()
    historyBox.replaceChildren()
    const sum = key => data.history.reduce((n,row)=>n+row[key],0)
    for (const [name,count,caption] of [
      ['Pending deletion',data.pending,'Access disabled'],
      ['Deleted automatically',sum('automatic'),'Last 30 days'],
      ['Deleted by admin',sum('manual'),'Last 30 days']
    ]) {
      const card = insightText(stats,'article','')
      insightText(card,'span',name)
      insightText(card,'strong',count)
      insightText(card,'small',caption)
    }
    if (data.overdue) insightText(stats,'p',data.overdue + ' past the scheduled time. Check Supabase Cron.','latePurge')
    if (!data.history.length) insightText(historyBox,'p','No permanent deletions in this period.')
    for (const day of data.history) {
      const row = insightText(historyBox,'div','','dailyValue')
      insightText(row,'b',fmt(Date.parse(day.day)))
      insightText(row,'span',day.automatic+' automatic · '+day.manual+' by admin')
    }
  }
  function renderRequest(request) {
    const row = insightText(output,'div','','requestRow')
    const identity = insightText(row,'div','','userIdentity')
    insightText(identity,'b',request.name || 'Deleted account')
    insightText(identity,'span',request.email)
    for (const [caption,stamp] of [['Requested',request.requestedAt],['Automatic deletion',request.purgeAt]]) {
      const cell = insightText(row,'div','')
      insightText(cell,'small',caption)
      insightText(cell,'span',deletionTimestamp(stamp))
    }
    const button = insightText(row,'button','Delete now','purgeButton')
    button.setAttribute('aria-label','Delete now for '+request.email)
    button.onclick = () => confirmPurge(request,success)
  }
  async function load(index) {
    clearTimeout(timer)
    const token = ++sequence
    pageNumber = index
    output.replaceChildren()
    insightText(output,'p','Loading requests…','adminEmpty')
    try {
      const data = await adminOperation('gategrid_admin_deletions',{p_search:input.value.trim(),p_page:index})
      if (!output.isConnected || token !== sequence || !adminAccess || switchingStudent) return
      if (!data.requests.length && index>0) return load(0)
      renderTotals(data)
      output.replaceChildren()
      if (!data.requests.length) {
        insightText(output,'p',input.value.trim() ? 'No matching requests.' : 'No accounts are waiting for deletion.','adminEmpty')
        return
      }
      for (const request of data.requests) renderRequest(request)
      const offset = index * data.pageSize
      const footer = insightText(output,'div','','adminPages row')
      insightText(footer,'span',(offset+1)+'–'+(offset+data.requests.length)+' of '+data.matched)
      const previous = insightText(footer,'button','Previous','ghost')
      const next = insightText(footer,'button','Next','ghost')
      previous.disabled = !index
      next.disabled = offset+data.requests.length >= data.matched
      previous.onclick = () => load(index-1)
      next.onclick = () => load(index+1)
    } catch {
      if (token !== sequence || !output.isConnected) return
      output.replaceChildren()
      insightText(output,'p','Couldn’t load deletion requests. Refresh to retry.','adminEmpty')
    }
  }
  input.oninput = () => {
    sequence++
    clearTimeout(timer)
    message.hidden = true
    output.replaceChildren()
    timer = setTimeout(() => load(0),300)
  }
  panel.querySelector('.insightTop button').onclick = () => {
    message.hidden = true
    load(pageNumber)
  }
  load(0)
}
