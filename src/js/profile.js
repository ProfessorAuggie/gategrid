// Skip onboarding when a profile read fails. Never overwrite an unread profile.
let studentDetails
const profileColumns = 'full_name,college,target_year,onboarded,region,student_status,degree,academic_year,branch,' +
  'attempt,rank_goal,goal,exam_date,gate_marks,stage,coverage,mock_marks,strong_subjects,weak_subjects,' +
  'study_hours,start_time,study_days,weekly_slots,study_language,learning_style,pause_from,pause_to'

function cleanField(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : ''
}

function profileValues(user, saved) {
  const meta = user.user_metadata || {}
  const provided = cleanField(meta.full_name) || cleanField(meta.name)
  return {
    full_name: saved?.full_name || Array.from(provided).slice(0, 80).join(''),
    college: saved?.college || '',
    target_year: saved?.target_year || null
  }
}

function profileSummary(college, year) {
  return [college, year && 'GATE ' + year].filter(Boolean).join(' · ')
}

async function loadProfile() {
  try {
    const { data, error } = await accountClient.from('gategrid_profiles')
      .select(profileColumns).eq('user_id', accountUser.id).maybeSingle()
    if (!error) studentDetails = data
  } catch { /* Timetables still work when the profile service is unavailable. */ }
}

function promptForProfile() {
  if (!accountUser || !profile || profile.preview || studentDetails === undefined || studentDetails?.onboarded || modal.open) return
  const key = 'gategridIntro-' + accountUser.id
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, 'shown')
  editProfile(true)
}

function showIdentity() {
  const details = profileValues(accountUser, studentDetails)
  const initials = details.full_name.split(' ').filter(Boolean).slice(0, 2)
    .map(word => Array.from(word)[0]).join('').toUpperCase()
  if (initials) $('#profileAvatar').textContent = initials
  $('#profileName').textContent = details.full_name || 'Student'
  $('#studentEmail').textContent = accountUser.email
  $('#profileSummary').textContent = profileSummary(details.college, details.target_year)
  $('#editProfile').textContent = studentDetails?.onboarded ? 'Edit profile' : 'Complete profile'
  $('#editProfile').onclick = async event => {
    const button = event.currentTarget
    if (studentDetails === undefined) {
      button.disabled = true
      await loadProfile()
      button.disabled = false
      if (!button.isConnected || !modal.open) return
      if (studentDetails === undefined) {
        $('#accountError').textContent = 'Couldn’t load your profile. Check your connection and try again.'
        return
      }
    }
    editProfile()
  }
  $('#deleteAccount').onclick = confirmAccountDeletion
}

function matchesAccount(input, email) {
  return !!email && input.trim().toLowerCase() === email.toLowerCase()
}

async function deleteOwnAccount(confirmation) {
  if (!accountUser || switchingStudent || profile?.preview || !matchesAccount(confirmation, accountUser.email))
    throw Error('Account confirmation required')
  const { data, error } = await accountClient.rpc('gategrid_request_deletion', {
    p_confirmation: confirmation.trim()
  })
  if (error || typeof data !== 'string' || !Number.isFinite(Date.parse(data)))
    throw error || Error('Deletion request not confirmed')
  return data
}

function clearMyDrafts(storage, id) {
  for (const key of Object.keys(storage)) {
    if (key.startsWith('student-' + id + '-working-')) storage.removeItem(key)
  }
}

function deletionNotice(deadline) {
  const date = new Date(deadline)
  const when = Number.isFinite(date.getTime())
    ? ' Scheduled for <strong>' + date.toLocaleDateString('en-GB',
      {day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Kolkata'}) + '</strong> (India time).' : ''
  return '<p>Your account is closed. You’ve been signed out on all devices.</p>' +
    '<p><strong>Your data will be permanently deleted within 30 days.</strong>' + when + '</p>' +
    '<p>For immediate deletion, email <a href="mailto:devbyauggie@gmail.com?subject=GateGrid%20immediate%20deletion">devbyauggie@gmail.com</a> from your account address.</p>' +
    '<p>Your Google account, guest data and exported calendars are unchanged.</p>'
}

async function finishDeletion(deadline) {
  switchingStudent = true
  profile?.sync.stop()
  adminAccess = false
  $('main').hidden = true
  try {
    clearMyDrafts(localStorage, accountUser.id)
    sessionStorage.removeItem('gategridIntro-' + accountUser.id)
    sessionStorage.setItem('gategridDeletionDue', deadline)
  } catch { /* Local preferences must never prevent sign-out. */ }
  try {
    await accountClient.auth.signOut({ scope: 'local' })
  } finally {
    history.replaceState(null, '', './')
    location.reload()
  }
}

function confirmAccountDeletion() {
  if (!accountUser || profile?.preview || switchingStudent) return
  show('My account', 'Delete your account?',
    `<form class="accountPanel" id="deleteForm">
      <p class="deleteWarning">Your account will close immediately on all devices. Your data will be permanently deleted within 30 days. You can’t undo this request.</p>
      ${adminAccess ? '<p><strong>You’ll also lose admin access.</strong> Signing up again won’t restore it.</p>' : ''}
      <p>This includes your profile, marks, study history and timetables. An admin can delete your data sooner if you ask. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>
      <p>Your Google account, guest data and exported calendars will stay intact.</p>
      <label>Type your email to confirm<strong id="confirmEmail"></strong>
        <input type="text" name="confirmation" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="254">
      </label>
      <p>For security, you must have signed in within the last 15 minutes.</p>
      <p role="alert" class="authFeedback"></p>
      <button type="button" class="ghost">Cancel</button>
      <button type="submit" class="deleteButton permanent" disabled>${icon('trash')} Request account deletion</button>
    </form>`)
  const form = $('#deleteForm')
  const email = accountUser.email
  $('#confirmEmail').textContent = email
  const input = form.elements.confirmation
  const submit = form.querySelector('.permanent')
  const feedback = form.querySelector('.authFeedback')
  const cancel = form.querySelector('.ghost')
  cancel.onclick = accountPage
  input.oninput = () => { submit.disabled = !matchesAccount(input.value, email) }
  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled || !matchesAccount(input.value, email)) return
    input.disabled = submit.disabled = cancel.disabled = $('#close').disabled = true
    modal.oncancel = e => e.preventDefault()
    feedback.textContent = 'Requesting deletion…'
    let deadline
    try {
      deadline = await deleteOwnAccount(input.value)
    } catch (error) {
      const stale = error?.code === 'GG401'
      feedback.textContent = stale
        ? 'Sign out, sign back in and try again within 15 minutes. Your account is unchanged.'
        : 'Couldn’t confirm deletion. Check your connection and sign in again before retrying.'
      input.disabled = submit.disabled = stale
      if (stale) {
        cancel.textContent = 'Sign out'
        cancel.onclick = () => { accountPage(); $('#signOut').click() }
      }
      return
    } finally {
      modal.oncancel = null
      cancel.disabled = $('#close').disabled = false
    }
    feedback.textContent = 'Request received. Your data will be deleted within 30 days. Signing out…'
    await finishDeletion(deadline)
  }
}
