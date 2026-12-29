// The public build has no curated schedule data. Access is decided by the
// signed-in student's live Supabase session, never by browser storage.
let courses = []
let template = []
let curatedError = false
let curatedRequest

function hasCurated() {
  return template.length === 328 && courses.length > 0
}

function installCurated(data) {
  courses = []
  template = []
  if (!data) return false
  const expanded = buildCuratedTemplate(data)
  if (expanded.length !== 328 || !data.courses?.length || !expanded[0]?.length)
    throw Error('Curated schedule unavailable')
  courses = data.courses
  template = expanded
  return true
}

async function loadCurated() {
  if (!accountUser || switchingStudent || profile?.preview || testRequested) return installCurated(null)
  const student = accountUser.id
  try {
    const {data,error} = await accountClient.rpc('gategrid_curated_plan')
    if (error) throw error
    curatedError = false
    return installCurated(!switchingStudent && accountUser?.id === student ? data : null)
  } catch {
    curatedError = true
    return installCurated(null)
  }
}

function refreshCurated() {
  if (!curatedRequest) curatedRequest = loadCurated().finally(() => { curatedRequest = undefined })
  return curatedRequest
}

function watchCurated() {
  if (!accountUser || profile?.preview) return
  const check = async () => {
    if (document.hidden || !hasCurated() || switchingStudent) return
    if (await refreshCurated() || switchingStudent) return
    if (focusSession?.task?.plan === 'original' || focusSession?.resume?.task?.plan === 'original') {
      focusSession = newFocus()
      storeFocus()
      if ($('#focusPanel')) modal.close()
    }
    if (config?.plan === 'original') agenda = undefined
    if ($('#profileMatch') || $('#finder')) modal.close()
    if (recommendedSettings?.plan === 'original') recommendedSettings = undefined
    if (page === 'plans' || page === 'calendar' && config?.plan === 'original' ||
        location.hash === '#setup/original') render()
  }
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',check)
  setInterval(check,60000)
}

function curatedGate() {
  const preview = profile?.preview
  $('#learn').innerHTML = `<article class="paidGate">
    <a class="backLink row" href="#plans">${icon('back')} Study plans</a>
    <div class="row paidTitle">${planArt('original')}<div>
      <div class="stage">${icon('crown')} Paid plan</div>
      <h1>1 Year · Curated Plan</h1></div></div>
    <p>${plans.original.about}</p>
    <p>${preview ? 'Student test mode shows the locked experience. Your admin account includes access outside this test.'
      : curatedError ? 'We couldn’t verify access. Check your connection and try again.'
      : 'Access is approved individually after payment. Email Vaibhav from your GateGrid account address for pricing and payment details.'}</p>
    <div class="paidActions">${preview ? '<button class="primary" id="returnAdmin">Exit to admin</button>' :
      '<a class="primary row" href="mailto:devbyauggie@gmail.com?subject=GateGrid%20curated%20plan%20access">Request access '+icon('external')+'</a>'+
      '<button class="ghost" id="checkPaid">Check access</button>'}</div>
    <p role="status" id="paidStatus"></p>
    <a href="#setup/annual">Use the free one-year plan ${icon('arrow')}</a>
  </article>`
  if (preview) {
    $('#returnAdmin').onclick = exitPreview
    return
  }
  const check = $('#checkPaid')
  check.onclick = async () => {
    check.disabled = true
    $('#paidStatus').textContent = 'Checking access…'
    const approved = await refreshCurated()
    if (!check.isConnected || switchingStudent) return
    check.disabled = false
    if (approved) return route()
    $('#paidStatus').textContent = curatedError ? 'Unable to check access. Please retry.' : 'This account hasn’t been approved yet.'
  }
}

// Only the authenticated admin can inspect or change a student's approval.
async function curatedControls(panel,id,email) {
  if (!panel || !adminAccess || switchingStudent || profile?.preview) return
  async function refresh(change = undefined) {
    const args = {p_user:id}
    if (typeof change === 'boolean') args['p_allowed'] = change
    panel.textContent = change === undefined ? 'Checking plan access…' : 'Saving…'
    try {
      const data = await adminOperation('gategrid_admin_curated_access',args)
      if (!panel.isConnected || !modal.open || !adminAccess || switchingStudent) return
      const granted = !!data.grantedAt
      const status = data.admin ? 'Included with admin access' : granted ? 'Granted on '+adminDate(data.grantedAt) :
        data.eligible ? 'Locked' : 'Account must be active with a verified email.'
      panel.replaceChildren()
      insightText(panel,'b','Paid curated plan')
      insightText(panel,'span',status)
      if (data.admin || !data.eligible && !granted) return
      const control = insightText(panel,'button',granted ? 'Revoke access' : 'Grant access','ghost')
      control.onclick = () => {
        control.remove()
        insightText(panel,'p',granted ? 'Revoke access for '+email+'? Downloaded copies will remain.' :
          'Confirm you received payment for '+email+'. This does not charge the student.')
        const actions = insightText(panel,'div','','row')
        const accept = insightText(actions,'button',granted?'Confirm revocation':'Confirm payment & grant','primary')
        const cancel = insightText(actions,'button','Cancel','ghost')
        cancel.onclick = () => refresh()
        accept.onclick = () => refresh(!granted)
      }
    } catch {
      panel.textContent = 'Couldn’t confirm plan access. Reopen the account to check.'
    }
  }
  await refresh()
}
