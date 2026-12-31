// The public build has no paid schedule data. Access is decided by the
// signed-in student's live Supabase session, never by browser storage.
let courses = []
let template = []
let revisionRows = []
const pendingPlans = new Map()
const isPaidPlan = plan => plan==='original' || plan==='revision'

function hasPlanAccess(plan) {
  if (plan==='original') return hasCurated()
  if (plan==='revision') return revisionRows.length===31
  return true
}

function installRevision(data) {
  revisionRows = []
  if (!Array.isArray(data) || data.length!==31 || !data.every(row=>
    Array.isArray(row) && row.length===4 && row[0]===1 &&
    row.slice(1).every(value=>typeof value==='string' && !/[<>]/.test(value))
  )) return false
  revisionRows = data
  return true
}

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

async function loadPaidPlan(plan) {
  const install = plan==='revision' ? installRevision : installCurated
  if (!accountUser || switchingStudent || profile?.preview || testRequested) return install(null)
  const student = accountUser.id
  try {
    const method = plan==='revision' ? 'gategrid_revision_plan' : 'gategrid_curated_plan'
    const {data,error} = await accountClient.rpc(method)
    if (error) throw error
    return install(!switchingStudent && accountUser?.id===student ? data : null)
  } catch {
    return install(null)
  }
}

function refreshPaidPlan(plan) {
  if (!isPaidPlan(plan)) return Promise.resolve(false)
  if (!pendingPlans.has(plan)) {
    pendingPlans.set(plan,loadPaidPlan(plan).finally(()=>pendingPlans.delete(plan)))
  }
  return pendingPlans.get(plan)
}

function watchPaidPlans() {
  if (!accountUser || profile?.preview) return
  const check = async () => {
    if (document.hidden || switchingStudent) return
    const active = ['original','revision'].filter(hasPlanAccess)
    const results = await Promise.all(active.map(refreshPaidPlan))
    const lost = active.filter((_,index)=>!results[index])
    if (!lost.length || switchingStudent) return
    if (lost.includes(focusSession?.task?.plan) || lost.includes(focusSession?.resume?.task?.plan)) {
      focusSession = newFocus()
      storeFocus()
      if ($('#focusPanel')) modal.close()
    }
    if (lost.includes(config?.plan)) {
      agenda = undefined
      if ($('#missedDays') || $('#catchUpPreview')) modal.close()
    }
    if ($('#profileMatch') || $('#finder')) modal.close()
    if (lost.includes(recommendedSettings?.plan)) recommendedSettings = undefined
    if (page==='plans' || ['calendar','progress','home'].includes(page) && lost.includes(config?.plan) ||
        lost.some(id=>location.hash==='#setup/'+id)) render()
  }
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',check)
  setInterval(check,60000)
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
      if (!granted) {
        const link = insightText(panel,'a','Review plan requests →','packageLink')
        link.href = '#admin/requests'
        link.onclick = () => modal.close()
        return
      }
      const control = insightText(panel,'button','Revoke access','ghost')
      control.onclick = () => {
        control.remove()
        insightText(panel,'p','Revoke access for '+email+'? Downloaded copies will remain.')
        const actions = insightText(panel,'div','','row')
        const accept = insightText(actions,'button','Confirm revocation','primary')
        const cancel = insightText(actions,'button','Cancel','ghost')
        cancel.onclick = () => refresh()
        accept.onclick = () => refresh(false)
      }
    } catch {
      panel.textContent = 'Couldn’t confirm plan access. Reopen the account to check.'
    }
  }
  await refresh()
}
