let accountClient
let accountUser = null
let switchingStudent = false
let syncState = 'guest'
const syncMessages = {
  guest: 'Progress is saved in this browser',
  loading: 'Opening your study account…',
  saving: 'Saving changes…',
  saved: 'Progress saved to your account',
  error: 'Changes haven’t synced. Keep this tab open and retry.',
  conflict: 'Progress changed on another device. Your latest edits are unsaved.',
  unavailable: 'Couldn’t load your account. You’re using local guest progress.'
}

function updateSync(status) {
  syncState = status
  const message = syncMessages[status]
  $('#saveLocation').textContent = 'GateGrid · ' + message
  const notice = $('#syncNotice')
  const warning = ['error', 'conflict', 'unavailable'].includes(status)
  notice.hidden = !warning && status !== 'loading'
  $('#syncNotice span').textContent = message
  $('#syncNotice button').hidden = !warning
  const detail = $('#accountStatus')
  if (detail) detail.textContent = message
  const retry = $('#retrySync')
  if (retry) retry.hidden = status !== 'error'
  const reload = $('#reloadAccount')
  if (reload) reload.hidden = status !== 'unavailable' && status !== 'conflict'
}

function accountPage() {
  if (!accountUser && syncState !== 'unavailable') return authForm('login')
  show('GateGrid', 'My account',
    '<div class="accountPanel"><strong id="studentEmail"></strong>' +
    '<p id="accountStatus" role="status"></p>' +
    (profile ? '<p>Your timetables, topic checklists, bookmarks and quiz scores sync across devices. Lesson scratch work stays in this browser.</p>' : '') +
    '<button id="retrySync" class="primary" hidden>Retry save</button>' +
    '<button id="reloadAccount" class="primary" hidden>Reload from account</button>' +
    (accountUser ? '<button id="changePassword" class="ghost">Change password</button>' +
      '<button id="signOut" class="ghost">Sign out on this device</button>' : '') +
    '<p id="accountError" role="alert"></p></div>')
  $('#studentEmail').textContent = accountUser?.email || ''
  updateSync(syncState)
  $('#retrySync').onclick = () => profile?.sync.retry()
  $('#reloadAccount').onclick = () => location.reload()
  if (accountUser) {
    $('#changePassword').onclick = () => authForm('change')
    $('#signOut').onclick = async event => {
      if (profile?.sync.dirty() && !confirm('Some edits are unsaved. Sign out and discard these edits?')) return
      const button = event.currentTarget
      button.disabled = true
      try {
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
  signup: ['Create an account', 'Keep all five study plans and your progress together across devices.', 'Create account'],
  reset: ['Reset your password', 'We’ll email you a link. Open it in this browser.', 'Send reset link'],
  change: ['Choose a new password', 'Use at least 8 characters.', 'Save password']
}

function authError(error) {
  const messages = {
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

async function submitAccount(mode, email, password) {
  const auth = accountClient.auth
  const redirectTo = location.origin + '/'
  if (mode === 'login') return auth.signInWithPassword({ email, password })
  if (mode === 'signup') return auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
  if (mode === 'reset') return auth.resetPasswordForEmail(email, { redirectTo })
  if (mode === 'change') return auth.updateUser({ password })
  throw Error('Unknown account action')
}

function authForm(mode, message = '') {
  const [title, intro, action] = authScreens[mode]
  const login = mode === 'login'
  const change = mode === 'change'
  show('Student account', title,
    '<form class="accountPanel" id="authForm"><p>' + intro + '</p>' +
    (change ? '' : '<label>Email<input name="email" type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"></label>') +
    (mode === 'reset' ? '' : '<label>' + (change ? 'New password' : 'Password') +
      '<input name="password" type="password" required autocomplete="' + (login ? 'current-password' : 'new-password') +
      '" minlength="' + (login ? '1' : '8') + '" placeholder="' + (login ? 'Enter your password' : 'At least 8 characters') + '"></label>') +
    (login ? '<button type="button" data-mode="reset">Forgot password?</button>' : '') +
    '<p role="status" id="authFeedback"></p><button type="submit" class="primary">' + action + icon('arrow') + '</button>' +
    (change ? '' : login ? '<button type="button" data-mode="signup">Create a free account</button>' :
      '<button type="button" data-mode="login">Back to sign in</button>') +
    '</form>')
  const form = $('#authForm')
  const feedback = $('#authFeedback')
  feedback.textContent = message
  form.querySelectorAll('[data-mode]').forEach(button => {
    button.onclick = () => authForm(button.dataset.mode)
  })
  form.querySelector('input').focus()
  form.onsubmit = async event => {
    event.preventDefault()
    const values = new FormData(form)
    form.querySelectorAll('button').forEach(button => { button.disabled = true })
    feedback.textContent = 'Please wait…'
    try {
      const { data, error } = await submitAccount(mode, String(values.get('email') || '').trim(), values.get('password'))
      if (error) throw error
      if (mode === 'reset' || (mode === 'signup' && !data.session)) {
        if (form.isConnected) authForm('login', mode === 'reset'
          ? 'If this email has an account, check your inbox for the reset link.'
          : 'Check your inbox and open the confirmation link in this browser. Already registered? Sign in here.')
      } else if (change) {
        form.reset()
        feedback.textContent = 'Password updated. You can close this window.'
      } else switchStudent()
    } catch (error) {
      feedback.textContent = authError(error)
    } finally {
      form.querySelectorAll('button').forEach(button => { button.disabled = false })
    }
  }
}

function switchStudent() {
  if (switchingStudent) return
  switchingStudent = true
  profile?.sync.stop()
  location.reload()
}

// A guest may be a different student on the same device. Never import silently.
function offerImport() {
  return new Promise(resolve => {
    show('New account', 'Bring your study progress?',
      '<div class="accountPanel"><p>This browser has guest progress. Copy its timetables, completed topics, quiz scores and bookmarks only if they belong to you. The guest copy will stay here.</p>' +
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
    const guest = progressSnapshot()
    const hasGuest = Object.keys(guest.study).length || Object.keys(guest.saved).length
    data = hasGuest && await offerImport() ? guest : { schema: 1, study: {}, active: null, saved: {} }
  }
  const restored = readProgress(data)
  const sync = createProgressSync(accountClient, accountUser.id, row?.revision, updateSync)
  profile = { user: accountUser, saved: restored.saved, sync }
  state = restored.study
  config = restored.config
  if (row) updateSync('saved')
  else sync.save(progressSnapshot())
}

function openPlanner() {
  const owner = profile?.user.id || ''
  if ((sessionStorage.gategridOwner || '') !== owner) {
    sessionStorage.removeItem(timerStorage)
    sessionStorage.removeItem('selectedPlanDay')
    sessionStorage.gategridOwner = owner
    selected = null
  }
  $('main').hidden = false
  $('header').inert = false
  initFocus()
  window.onhashchange = () => { modal.close(); route() }
  route()
}

async function startAccounts() {
  const sdk = document.getElementById('supabaseSdk')
  if (!sdk) return openPlanner()

  $('main').hidden = true
  $('header').inert = true
  $('#syncNotice button').onclick = accountPage
  updateSync('loading')
  let recovery = false
  let linkError = false
  try {
    const supabase = Reflect.get(window, 'supabase')
    accountClient = supabase.createClient(sdk.dataset.url, sdk.dataset.key, {
      auth: { flowType: 'pkce', detectSessionInUrl: false }
    })
    const auth = accountClient.auth
    const params = new URLSearchParams(location.search)
    const code = params.get('code')
    if (code) {
      const { data, error } = await auth.exchangeCodeForSession(code)
      recovery = data?.redirectType === 'recovery'
      linkError = !!error
    } else linkError = params.has('error') || location.hash.startsWith('#error=')
    if (code || linkError) history.replaceState(null, '', location.pathname)

    const { data, error } = await auth.getSession()
    if (error) throw error
    accountUser = data.session?.user || null
    auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION' && (session?.user.id || null) !== (accountUser?.id || null))
        switchStudent()
    })
    if (accountUser) await loadStudent()
    else updateSync('guest')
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
  if (recovery && accountUser) authForm('change')
  else if (linkError) show('Student account', 'Link unavailable',
    '<p>This link expired or was opened in a different browser. Request a new link in the browser you’ll use to open it.</p>')
}
