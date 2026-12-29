// The public build has no curated schedule data. Access is decided by the
// signed-in student's live Supabase session, never by browser storage.
let courses = []
let template = []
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
    return installCurated(!switchingStudent && accountUser?.id === student ? data : null)
  } catch {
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
