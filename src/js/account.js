let accountClient
let accountUser = null
let switchingStudent = false
let syncState = 'guest'
const syncMessages = {
  guest: 'Guest study progress stays in this browser',
  loading: 'Opening your study account…',
  saving: 'Saving changes…',
  saved: 'Progress saved to your account',
  error: 'Changes haven’t synced. Keep this tab open and retry.',
  conflict: 'Progress changed on another device. Your latest edits are unsaved.',
  unavailable: 'Couldn’t load your account. You’re using local guest progress.'
}

function syncMessage(status) {
  return profile?.preview && status === 'saved' ? 'Student test saved in this tab only' : syncMessages[status]
}

function updateSync(status) {
  syncState = status
  const message = syncMessage(status)
  const dashboardStatus = $('#studySync')
  if (dashboardStatus) dashboardStatus.textContent = message
  $('#saveLocation').textContent = 'GateGrid · ' + message
  const notice = $('#syncNotice')
  const warning = ['error', 'conflict', 'unavailable'].includes(status)
  notice.hidden = !warning && status !== 'loading'
  $('#syncNotice span').textContent = message
  $('#syncNotice button').hidden = !warning
  const calendarStatus = $('#calendarSync')
  if (calendarStatus) calendarStatus.textContent = message
  const download = $('#exportCalendar')
  if (download) download.disabled = status !== 'saved'
  const detail = $('#accountStatus')
  if (detail) detail.textContent = message
  const retry = $('#retrySync')
  if (retry) retry.hidden = status !== 'error'
  const reload = $('#reloadAccount')
  if (reload) reload.hidden = status !== 'unavailable' && status !== 'conflict'
}

function accountPage() {
  if (profile?.preview) return previewControls()
  if (!accountUser && syncState !== 'unavailable') {
    const panel = $('#plannerLogin')
    if (panel) {
      authForm('login', '', panel)
      return panel.querySelector('input').focus()
    }
    return authForm('login')
  }
  show('GateGrid', 'My account',
    '<div class="accountPanel">' +
    (accountUser ? '<div class="studentCard"><div id="profileAvatar" aria-hidden="true">' + icon('person') + '</div>' +
      '<div><strong id="profileName"></strong><span id="studentEmail"></span><p id="profileSummary"></p></div>' +
      '<button class="ghost" id="editProfile"></button></div>' : '') +
    '<p id="accountStatus" role="status"></p>' +
    (studentDetails?.onboarded && canPlan()
      ? '<button class="profileSuggestion" id="viewRecommendation">View my recommended plan</button>' : '') +
    (accountUser && !adminAccess ? '<a class="ghost row" href="#plan-request/revision">'+icon('calendar')+'1 Month Revision · My request</a>' +
      '<a class="ghost row" href="#plan-request">'+icon('crown')+'Curated plan · My request</a>' : '') +
    (adminAccess ? '<a class="primary row" href="#admin">' + icon('screen') + 'Admin portal</a>' : '') +
    '<button id="retrySync" class="primary" hidden>Retry save</button>' +
    '<button id="reloadAccount" class="primary" hidden>Reload from account</button>' +
    (accountUser ? '<button id="changePassword" class="ghost">Change password</button>' +
      '<button id="signOut" class="ghost">Sign out on this device</button>' : '') +
    '<p id="accountError" role="alert"></p>' +
    (accountUser ? '<div class="deleteSection"><button id="deleteAccount" class="deleteButton">' +
      icon('trash') + 'Delete account</button></div>' : '') + '</div>')
  updateSync(syncState)
  $('#retrySync').onclick = () => profile?.sync.retry()
  $('#reloadAccount').onclick = () => location.reload()
  if (accountUser) {
    showIdentity()
    if ($('#viewRecommendation')) $('#viewRecommendation').onclick = () => profileRecommendation()
    $('#changePassword').onclick = () => authForm('change')
    $('#signOut').onclick = async event => {
      const button = event.currentTarget
      button.disabled = true
      try {
        if (focusSession?.deadline && !focusSession.rest) await pauseFocus()
        if (profile?.sync.dirty() && !confirm('Some edits are unsaved. Sign out and discard these edits?')) {
          button.disabled = false
          return
        }
        await disconnectPush()
        const { error } = await accountClient.auth.signOut({ scope: 'local' })
        if (error) throw error
        switchStudent()
      } catch {
        const errorMessage = $('#accountError')
        if (errorMessage) errorMessage.textContent = 'Sign-out failed. Check your connection and retry.'
        button.disabled = false
      }
    }
  }
}

const authScreens = {
  login: ['Welcome back', 'Sign in to open your timetable and study progress.', 'Sign in'],
  signup: ['Create an account', 'Sync your study plans across devices. GateGrid admins can view your email, sign-in activity and saved progress.', 'Create account'],
  reset: ['Reset your password', 'We’ll email you a link. Open it in this browser.', 'Send reset link'],
  change: ['Choose a new password', 'Use at least 8 characters.', 'Save password']
}

function authError(error) {
  const messages = {
    user_banned: 'This account is closed or disabled. If you requested deletion, your data will be deleted within 30 days.',
    invalid_credentials: 'Check your email and password and try again.',
    email_not_confirmed: 'Confirm your email before signing in.',
    email_address_not_authorized: 'Email delivery is limited to the testing team. You can still study as a guest.',
    email_address_invalid: 'Check your email address and try again.',
    weak_password: 'Use a stronger password with at least 8 characters.',
    same_password: 'Choose a different password.',
    over_email_send_rate_limit: 'Too many emails requested. Please wait before trying again.',
    over_request_rate_limit: 'Please wait a moment before trying again.',
    signup_disabled: 'Account creation is currently closed.',
    user_already_exists: 'Try signing in or resetting your password.'
  }
  return messages[error?.code] || 'Couldn’t complete this request. Check your connection and try again.'
}

async function submitAccount(mode, email, password, fullName = '') {
  const auth = accountClient.auth
  const redirectTo = location.origin + '/'
  if (mode === 'login') return auth.signInWithPassword({ email, password })
  if (mode === 'signup') return auth.signUp({ email, password,
    options: { emailRedirectTo: redirectTo, data: { full_name: fullName } } })
  if (mode === 'reset') return auth.resetPasswordForEmail(email, { redirectTo })
  if (mode === 'change') return auth.updateUser({ password })
  throw Error('Unknown account action')
}

function plannerLogin(plan = null) {
  if (isPaidPlan(plan) && !accountUser) return paidGate(plan)
  const info = plan && plans[plan]
  const art = plan || 'original'
  $('#learn').innerHTML = `
    <section class="plannerAccess">
      <a class="backLink row" href="#plans">${icon('back')} Study plans</a>
      <article>
        <div class="accessIntro ${art}">
          <div class="cardTop">
            <div class="postcard" aria-hidden="true"><i></i><i></i></div>
            ${planArt(art)}
          </div>
          <div>
            <div class="stage">${isPaidPlan(plan) ? 'Paid plan · Sign in to check access' : info ? 'Selected plan' : 'GATE CSE'}</div>
            <h1>${info ? info.name : 'My timetable'}</h1>
            <p>${info ? info.about : 'Keep your daily tasks, revision schedule and mock tests in one place.'}</p>
            ${info ? '<div class="row">' + icon('clock') + info.load + '</div>' : ''}
          </div>
        </div>
        <div id="plannerLogin"></div>
      </article>
    </section>`
  const panel = $('#plannerLogin')
  if (accountClient && syncState !== 'unavailable') return authForm('login', '', panel)
  panel.innerHTML = '<h2>Timetable unavailable</h2>' +
    '<p>We couldn’t connect to your account. You can still browse all five study plans.</p>' +
    '<button class="primary" id="retryAccount">Try again</button>'
  $('#retryAccount').onclick = () => location.reload()
}

function authForm(mode, message = '', panel = null) {
  const [title, intro, action] = authScreens[mode]
  const login = mode === 'login'
  const change = mode === 'change'
  const description = panel && login
    ? 'Sign in to create, save and download your timetable and track progress across devices.'
    : intro
  const allowGoogle = login || mode === 'signup'
  const html = '<form class="accountPanel"><p>' + description + '</p>' +
    (allowGoogle ? '<div class="googleOption">' +
      '<button class="googleLogin" type="button" disabled><img src="assets/icons/google.png" width="20" height="20" alt="">Continue with Google</button>' +
      '<p class="googleStatus" role="status"></p></div>' +
      '<div class="emailDivider">or use email</div>' : '') +
    (mode === 'signup' ? '<label>Full name<input name="fullName" type="text" autocomplete="name" required maxlength="80" placeholder="Your name"></label>' : '') +
    (change ? '' : '<label>Email<input name="email" type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"></label>') +
    (mode === 'reset' ? '' : '<label>' + (change ? 'New password' : 'Password') +
      '<input name="password" type="password" required autocomplete="' + (login ? 'current-password' : 'new-password') +
      '" minlength="' + (login ? '1' : '8') + '" placeholder="' + (login ? 'Enter your password' : 'At least 8 characters') + '"></label>') +
    (login ? '<button type="button" data-mode="reset">Forgot password?</button>' : '') +
    '<p role="status" class="authFeedback"></p><button type="submit" class="primary">' + action + icon('arrow') + '</button>' +
    (change ? '' : login ? '<button type="button" data-mode="signup">Create a free account</button>' :
      '<button type="button" data-mode="login">Back to sign in</button>') +
    (allowGoogle ? '<a class="privacyLink" href="privacy.html" target="_blank" rel="noopener">Privacy policy</a>' : '') +
    '</form>'
  if (panel) panel.innerHTML = '<h2>' + (login ? 'Sign in to continue' : title) + '</h2>' + html
  else show('Student account', title, html)
  const form = (panel || content).querySelector('form')
  const feedback = form.querySelector('.authFeedback')
  feedback.textContent = message
  if (allowGoogle) connectGoogleButton(form, feedback)
  form.querySelectorAll('[data-mode]').forEach(button => {
    button.onclick = () => {
      authForm(button.dataset.mode, '', panel)
      if (panel) panel.querySelector('input').focus()
    }
  })
  if (!panel) form.querySelector('input').focus()
  form.onsubmit = async event => {
    event.preventDefault()
    const values = new FormData(form)
    const fullName = cleanField(values.get('fullName'))
    if (mode === 'signup' && !fullName) {
      feedback.textContent = 'Enter your name.'
      return form.querySelector('[name="fullName"]').focus()
    }
    if (form.getAttribute('aria-busy') === 'true') return
    form.setAttribute('aria-busy', 'true')
    const buttons = form.querySelectorAll('button:enabled')
    buttons.forEach(button => { button.disabled = true })
    feedback.textContent = 'Please wait…'
    try {
      const { data, error } = await submitAccount(mode, String(values.get('email') || '').trim(), values.get('password'), fullName)
      if (error) throw error
      if (mode === 'reset' || (mode === 'signup' && !data.session)) {
        if (form.isConnected) authForm('login', mode === 'reset'
          ? 'If this email has an account, check your inbox for the reset link.'
          : 'Check your inbox and open the confirmation link in this browser. Already registered? Sign in here.', panel)
      } else if (change) {
        form.reset()
        feedback.textContent = 'Password updated. You can close this window.'
      } else switchStudent()
    } catch (error) {
      feedback.textContent = authError(error)
    } finally {
      form.removeAttribute('aria-busy')
      buttons.forEach(button => { button.disabled = false })
    }
  }
}

function rememberRecommendation() {
  if (!accountUser && page === 'setup' && recommendedSettings)
    sessionStorage.setItem('gategridRecommendation', JSON.stringify(recommendedSettings))
}

function switchStudent() {
  if (switchingStudent) return
  if (!profile && focusSession?.deadline) saveFocusTime()
  switchingStudent = true
  if (profile?.preview) clearPreview()
  adminAccess = false
  if (page === 'admin') {
    modal.close()
    content.replaceChildren()
    $('#learn').replaceChildren()
  }
  rememberRecommendation()
  profile?.sync.stop()
  profile = config = agenda = null
  installCurated(null)
  installRevision(null)
  $('#planNotice').hidden = true
  $('main').hidden = true
  location.reload()
}

// A guest may be a different student on the same device. Never import silently.
function offerImport() {
  return new Promise(resolve => {
    show('New account', 'Bring your study progress?',
      '<div class="accountPanel"><p>This browser has guest progress. Copy its timetables, completed topics, review dates, quiz scores, past-paper answers, mock exams, mistake notebook, topic accuracy, study activity, focus time, dashboard goals and bookmarks only if they belong to you. The guest copy will stay here.</p>' +
      '<strong id="importEmail"></strong><button class="primary" id="copyGuest">Copy to my account</button>' +
      '<button class="ghost" id="skipGuest">Start fresh</button></div>')
    $('#importEmail').textContent = accountUser.email
    let copy = false
    modal.addEventListener('close', () => resolve(copy), { once: true })
    $('#copyGuest').onclick = () => { copy = true; modal.close() }
    $('#skipGuest').onclick = () => modal.close()
  })
}

async function loadStudent() {
  const row = await fetchProgress(accountClient, accountUser.id)
  let data = row?.progress
  if (!row) {
    const guest = guestSnapshot()
    const hasGuest = Object.keys(guest.study).length || Object.keys(guest.saved).length
    data = hasGuest && await offerImport() ? guest : { schema: 1, study: {}, active: null, saved: {} }
  }
  const restored = readProgress(data)
  const sync = createProgressSync(accountClient, accountUser.id, row?.revision, status => {
    updateSync(status)
    if (status==='saved' && config!==alertSchedule) syncReminders()
  })
  profile = { user: accountUser, saved: restored.saved, sync }
  state = restored.study
  config = restored.config
  if (row) updateSync('saved')
  else sync.save(progressSnapshot())
}

function openPlanner() {
  const owner = profile?.preview ? 'test-' + profile.user.id : profile?.user.id || ''
  if ((sessionStorage.gategridOwner || '') !== owner) {
    sessionStorage.removeItem(timerStorage)
    sessionStorage.removeItem('selectedPlanDay')
    sessionStorage.gategridOwner = owner
    selected = null
  }
  const pending = sessionStorage.getItem('gategridRecommendation')
  if (pending) {
    sessionStorage.removeItem('gategridRecommendation')
    if (canPlan()) {
      try {
        const choice = JSON.parse(pending)
        if (choice?.settings && location.hash === '#setup/' + choice.plan) recommendedSettings = choice
      } catch { /* Ignore an unreadable preference and use the normal defaults. */ }
    }
  }
  $('main').hidden = false
  $('header').inert = false
  initFocus()
  watchPaidPlans()
  watchStudyDay()
  importMistakes()
  importTopicAttempts()
  watchMockClock()
  watchOrderNotices()
  if (canPlan() && !profile.preview) syncReminders()
  window.onhashchange = () => { modal.close(); route() }
  route()
}

async function startAccounts() {
  const sdk = document.getElementById('supabaseSdk')
  if (!sdk || !navigator.onLine) return openPlanner()

  $('main').hidden = true
  $('header').inert = true
  $('#syncNotice button').onclick = accountPage
  updateSync('loading')
  let callback
  try {
    const supabase = Reflect.get(window, 'supabase')
    accountClient = supabase.createClient(sdk.dataset.url, sdk.dataset.key, {
      auth: { flowType: 'pkce', detectSessionInUrl: false }
    })
    const auth = accountClient.auth
    callback = await finishSignIn(auth)
    const { data, error } = await auth.getSession()
    if (error) throw error
    if (data.session) {
      const result = await auth.getUser()
      if (result.error || !result.data.user || result.data.user.id !== data.session.user.id ||
          result.data.user.is_anonymous) throw Error('Student sign-in required')
      accountUser = result.data.user
    }
    auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION' && (session?.user.id || null) !== (accountUser?.id || null))
        switchStudent()
    })
    if (accountUser) adminAccess = await checkAdmin(accountClient)
    if (testRequested && adminAccess) startPreview()
    else {
      if (testRequested) return location.replace('./#admin')
      if (accountUser) await Promise.all([loadStudent(), loadProfile(), refreshPaidPlan('original'), refreshPaidPlan('revision')])
      else updateSync('guest')
    }
  } catch {
    updateSync('unavailable')
  }
  root.dataset.accounts = 'on'
  for (const selector of ['#account', '#mobileAccount']) {
    const button = $(selector)
    button.hidden = false
    button.innerHTML = icon('person') + (accountUser || syncState === 'unavailable' ? 'Account' : 'Sign in')
    button.onclick = accountPage
  }
  window.addEventListener('online', () => profile?.sync.retry())
  window.addEventListener('beforeunload', event => {
    if (profile?.sync.dirty()) {
      event.preventDefault()
      event.returnValue = true
    }
  })
  openPlanner()
  if (callback?.recovery && accountUser) authForm('change')
  else if (callback?.googleError) show('Student account', 'Google sign-in wasn’t completed',
    '<p>Try signing in again or use your email and password.</p>')
  else if (callback?.linkError) show('Student account', 'Link unavailable',
    '<p>This link expired or was opened in a different browser. Request a new link in the browser you’ll use to open it.</p>')
  else if (sessionStorage.getItem('gategridDeletionDue')) {
    const deadline = sessionStorage.getItem('gategridDeletionDue')
    sessionStorage.removeItem('gategridDeletionDue')
    show('GateGrid', 'Deletion requested', deletionNotice(deadline))
  } else promptForProfile()
}
