// The project's public Auth settings let us reflect provider changes without a rebuild.
async function googleEnabled({ url, key }) {
  const response = await fetch(url + '/auth/v1/settings', {
    headers: { apikey: key },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store'
  })
  if (!response.ok) throw Error('Could not check sign-in methods')
  const settings = await response.json()
  return settings.external?.google === true
}

const googleReturnKey = 'gategridGoogleReturn'

// Supabase handles PKCE. Store only the GateGrid destination in this tab.
async function signInWithGoogle(auth) {
  sessionStorage.setItem(googleReturnKey, JSON.stringify({
    hash: location.hash, expires: Date.now() + 15 * 60 * 1000
  }))
  try {
    const { error } = await auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + '/' }
    })
    if (error) throw error
  } catch (error) {
    sessionStorage.removeItem(googleReturnKey)
    throw error
  }
}

function takeGoogleReturn() {
  const saved = sessionStorage.getItem(googleReturnKey)
  sessionStorage.removeItem(googleReturnKey)
  if (!saved) return null
  try {
    const { hash, expires } = JSON.parse(saved)
    if (!Number.isFinite(expires) || expires <= Date.now() || typeof hash !== 'string') return null
    if (!hash || /^#(home|plans|calendar|progress|topics|admin|admin\/requests|plan-request(\/revision)?|syllabus|practice|papers|saved|path|lesson-\d+-\d+|flow-\d+)$/.test(hash))
      return hash
    if (/^#papers\/(list|20\d\d-[12]-[1-9]\d?)(\?[\w.%&=+*-]{1,1200})?$/.test(hash)) return hash
    if (/^#mistakes(\/(quiz-\d{1,2}-[012]|drill-\d{2,3}-[012]|20\d\d-[12]-[1-9]\d?)(\/review)?)?$/.test(hash)) return hash
    if (/^#readiness(\/[1-9]\d{0,15})?$/.test(hash)) return hash
    if (/^#mocks(\/(run|(?:review|result)-\d{1,16}))?$/.test(hash)) return hash
    if (hash.startsWith('#setup/') && Object.hasOwn(plans, hash.slice(7))) return hash
  } catch { /* A missing destination should never interrupt authentication. */ }
  return null
}

// Both emailed links and Google return to the same site root. Only restore
// a known local hash, never a destination supplied in the callback query.
async function finishSignIn(auth) {
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  let linkError = params.has('error') || location.hash.startsWith('#error=')
  if (!code && !linkError) return { recovery: false, linkError: false, googleError: false }
  const target = takeGoogleReturn()
  let recovery = false
  try {
    if (code && !linkError) {
      const { data, error } = await auth.exchangeCodeForSession(code)
      linkError = !!error || !data?.session
      recovery = !linkError && data.redirectType === 'recovery'
    }
  } catch {
    linkError = true
  } finally {
    history.replaceState(null, '', location.pathname + (recovery ? '' : target || ''))
  }
  return { recovery, linkError, googleError: linkError && target !== null }
}

async function connectGoogleButton(form, feedback) {
  const button = form.querySelector('.googleLogin')
  const note = form.querySelector('.googleStatus')
  try {
    const { url, key } = document.getElementById('supabaseSdk').dataset
    if (!await googleEnabled({ url, key })) {
      note.textContent = 'Google sign-in isn’t enabled yet. Use email below.'
      return
    }
  } catch {
    note.textContent = 'Google sign-in is temporarily unavailable. You can use email instead.'
    return
  }
  button.disabled = false
  button.onclick = async () => {
    if (form.getAttribute('aria-busy') === 'true') return
    feedback.textContent = 'Opening Google…'
    button.disabled = true
    try {
      rememberRecommendation()
      await signInWithGoogle(accountClient.auth)
    } catch {
      feedback.textContent = 'Couldn’t open Google. Try again or use email.'
    } finally {
      button.disabled = false
    }
  }
}
