// undefined means a read failed. Only a successful empty read triggers onboarding.
let studentDetails
const profileColumns = 'full_name,college,target_year'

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
  if (!accountUser || !profile || profile.preview || studentDetails !== null || modal.open) return
  const key = 'gategridProfilePrompt-' + accountUser.id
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
  $('#editProfile').textContent = studentDetails ? 'Edit profile' : 'Complete profile'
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

function editProfile(welcome = false) {
  if (!accountUser || profile?.preview || switchingStudent || studentDetails === undefined) return
  const details = profileValues(accountUser, studentDetails)
  show('Student profile', welcome ? 'Tell us about yourself' : 'Edit profile',
    `<form id="profileForm" class="accountPanel">
      <p>These details appear in your account and the read-only admin directory. Other students can’t see them.</p>
      <label>Full name<input name="fullName" required maxlength="80" autocomplete="name" placeholder="Your name"></label>
      <label>College or university (optional)<input name="college" maxlength="120" autocomplete="organization" placeholder="Your institution"></label>
      <label>Target GATE year (optional)<select name="year"><option value="">Undecided</option></select></label>
      <p role="alert" class="authFeedback"></p>
      <button type="submit" class="primary">Save profile ${icon('check')}</button>
      <button type="button" class="ghost">${welcome ? 'Maybe later' : 'Cancel'}</button>
    </form>`)
  const form = $('#profileForm')
  const nameField = form.elements.fullName
  const yearField = form.elements.year
  nameField.value = details.full_name
  form.elements.college.value = details.college
  const now = new Date().getFullYear()
  const years = Array.from({ length: 7 }, (_, i) => now + i)
  if (details.target_year && !years.includes(details.target_year)) years.push(details.target_year)
  for (const year of years.sort()) yearField.add(new Option('GATE ' + year, String(year)))
  yearField.value = details.target_year || ''
  form.querySelector('.ghost').onclick = () => welcome ? modal.close() : accountPage()
  form.onsubmit = async event => {
    event.preventDefault()
    const name = cleanField(nameField.value)
    const feedback = form.querySelector('.authFeedback')
    if (!name) {
      feedback.textContent = 'Enter your name.'
      return nameField.focus()
    }
    if (switchingStudent || form.inert) return
    const row = {
      user_id: accountUser.id, full_name: name, college: cleanField(form.elements.college.value) || null,
      target_year: Number(yearField.value) || null
    }
    form.inert = true
    feedback.textContent = 'Saving profile…'
    try {
      const { data, error } = await accountClient.from('gategrid_profiles')
        .upsert(row, { onConflict: 'user_id' }).select(profileColumns).single()
      if (error || !data) throw Error('Profile save failed')
      if (switchingStudent) return
      studentDetails = data
      if (page === 'admin') $('#adminRefresh')?.click()
      if (!form.isConnected || !modal.open) return
      if (welcome) modal.close()
      else {
        accountPage()
        $('#accountStatus').textContent = 'Profile saved'
      }
    } catch {
      feedback.textContent = 'Your profile couldn’t be saved. Check your connection and try again.'
    } finally {
      form.inert = false
    }
  }
}

function matchesAccount(input, email) {
  return !!email && input.trim().toLowerCase() === email.toLowerCase()
}

async function deleteOwnAccount(confirmation) {
  if (!accountUser || switchingStudent || profile?.preview || !matchesAccount(confirmation, accountUser.email))
    throw Error('Account confirmation required')
  const { data, error } = await accountClient.rpc('gategrid_delete_my_account', {
    p_confirmation: confirmation.trim()
  })
  if (error || data !== true) throw error || Error('Deletion not confirmed')
}

function clearMyDrafts(storage, id) {
  for (const key of Object.keys(storage)) {
    if (key.startsWith('student-' + id + '-working-')) storage.removeItem(key)
  }
}

async function finishDeletion() {
  switchingStudent = true
  profile?.sync.stop()
  adminAccess = false
  $('main').hidden = true
  try {
    clearMyDrafts(localStorage, accountUser.id)
    sessionStorage.removeItem('gategridProfilePrompt-' + accountUser.id)
    sessionStorage.setItem('gategridAccountDeleted', 'yes')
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
  show('My account', 'Delete account?',
    `<form class="accountPanel" id="deleteForm">
      <p class="deleteWarning">This permanently deletes your GateGrid account, profile, timetables, bookmarks, quiz scores and saved progress. You can’t undo this.</p>
      ${adminAccess ? '<p><strong>You’ll also lose admin access.</strong> Signing up again won’t restore it.</p>' : ''}
      <p>Your Google account, guest data and exported calendars will stay intact.</p>
      <label>Type your email to confirm<strong id="confirmEmail"></strong>
        <input type="text" name="confirmation" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="254">
      </label>
      <p>For security, you must have signed in within the last 15 minutes.</p>
      <p role="alert" class="authFeedback"></p>
      <button type="button" class="ghost">Cancel</button>
      <button type="submit" class="deleteButton permanent" disabled>${icon('trash')} Permanently delete account</button>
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
    feedback.textContent = 'Deleting your account…'
    try {
      await deleteOwnAccount(input.value)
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
    feedback.textContent = 'Account deleted. Signing out…'
    await finishDeletion()
  }
}
