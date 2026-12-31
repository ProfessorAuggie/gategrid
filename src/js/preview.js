// A second tab uses the same planner and lessons with a separate save adapter.
// No production progress, including the owner's, is loaded or modified here.
function previewSync(userId, storage, notify) {
  const key = 'gategridPreview-' + userId
  let pending = null
  let revision = null
  const read = () => JSON.parse(storage.getItem(key) || 'null')
  function save(progress) {
    pending = progress
    try {
      const next = crypto.randomUUID()
      storage.setItem(key, JSON.stringify({ revision: next, progress }))
      revision = next
      pending = null
      notify('saved')
    } catch {
      notify('error')
    }
  }
  return {
    version: () => revision,
    commit(progress,expected) {
      if (!revision || revision!==expected || pending) return false
      save(progress)
      return !pending
    },
    read, save, dirty: () => !!pending, retry: () => pending && save(pending),
    current: value => !!revision && !pending && revision === value,
    stop: () => { pending = null }
  }
}

function clearPreview() {
  if (!profile?.preview) return
  sessionStorage.removeItem('gategridPreview-' + profile.user.id)
  sessionStorage.removeItem('gategridTestDetails-' + profile.user.id)
  for (const field of ['Theme','Motion','Layout']) sessionStorage.removeItem('gategrid' + field)
  // A pagehide checkpoint must not recreate the test data after reset or exit.
  focusSession = newFocus()
  sessionStorage.removeItem(timerStorage)
  sessionStorage.removeItem('selectedPlanDay')
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('student-' + profile.user.id + '-working-')) sessionStorage.removeItem(key)
  }
  profile.sync.stop()
}

function resetPreview() {
  clearPreview()
  history.replaceState(null, '', '?preview=student#plans')
  location.reload()
}

function exitPreview() {
  clearPreview()
  location.replace('./#admin')
}

function previewControls() {
  show('Student test', 'Test account',
    '<div class="accountPanel"><p>This tab uses a separate timetable and study progress. Reset or exit to discard test data.</p>' +
    '<button id="testProfile" class="primary">Try student onboarding</button>' +
    '<button id="retryTest" class="ghost">Retry save</button>' +
    '<button id="clearTest" class="ghost">Reset test</button><button id="endTest" class="primary">Return to admin</button></div>')
  $('#testProfile').onclick = () => editProfile(true)
  $('#retryTest').hidden = !profile.sync.dirty()
  $('#retryTest').onclick = () => { profile.sync.retry(); modal.close() }
  $('#clearTest').onclick = resetPreview
  $('#endTest').onclick = exitPreview
}

function startPreview() {
  if (!adminAccess || !accountUser) throw Error('Admin access required')
  const sync = previewSync(accountUser.id, sessionStorage, updateSync)
  const empty = { schema: 1, study: {}, active: null, saved: {} }
  let restored
  try {
    restored = readProgress(sync.read()?.progress || empty)
  } catch {
    restored = readProgress(empty)
  }
  profile = { user: accountUser, preview: true, saved: restored.saved, sync }
  try { studentDetails = JSON.parse(sessionStorage.getItem('gategridTestDetails-' + accountUser.id) || 'null') }
  catch { studentDetails = null }
  state = restored.study
  config = restored.config
  sync.save(progressSnapshot())
  const banner = $('#testBanner')
  banner.innerHTML = '<div class="wrap row"><b>' + icon('screen') + ' Student test</b>' +
    '<span>Changes stay in this tab</span><button id="resetPreview">Reset test</button>' +
    '<button id="exitPreview">Exit to admin ' + icon('arrow') + '</button></div>'
  banner.hidden = false
  $('#resetPreview').onclick = resetPreview
  $('#exitPreview').onclick = exitPreview
}
