const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts } = require('./helpers.cjs')

function fixture(hash, extra = {}) {
  const saved = new Map()
  const sessionStorage = {
    setItem: (k,v) => saved.set(k,v),
    getItem: k => saved.get(k) ?? null,
    removeItem: k => saved.delete(k)
  }
  const location = { origin:'https://gategrid.vercel.app', pathname:'/', hash, search:'' }
  const history = { replaceState: (_, unused, url) => {
    location.search = ''
    location.hash = url.slice(1)
    history.destination = url
  }}
  const api = loadScripts(['content/schedules','google'],
    'signInWithGoogle, takeGoogleReturn, finishSignIn, googleEnabled, connectGoogleButton',
    { location, history, sessionStorage, URLSearchParams, AbortSignal, ...extra })
  return { ...api, location, history, saved }
}

test('Google sign-in uses the Supabase provider and returns to the chosen plan only once', async () => {
  const f = fixture('#setup/structured')
  let exchanges = 0
  const auth = {
    signInWithOAuth: async request => {
      assert.equal(request.provider, 'google')
      assert.equal(request.options.redirectTo, 'https://gategrid.vercel.app/')
      return {error:null}
    },
    exchangeCodeForSession: async code => {
      assert.equal(code,'example')
      exchanges++
      return {data:{session:{}}}
    }
  }
  await f.signInWithGoogle(auth)
  f.location.hash = ''
  f.location.search = '?code=example&next=https://example.com/'
  const result = await f.finishSignIn(auth)
  assert.equal(result.linkError,false)
  assert.equal(f.history.destination,'/#setup/structured')
  assert.equal(f.saved.size,0)
  await f.finishSignIn(auth)
  assert.equal(exchanges,1)
})

test('Google returns students to local practice and mock exam routes',async()=>{
  for (const hash of ['#papers/2025-2-32','#papers/list?subject=0&topic=03&search=two+coins','#papers/2026-1-19?year=2026&set=CS1',
    '#progress','#topics','#readiness','#readiness/1798111111111','#mistakes/drill-100-0/review','#mocks','#mocks/run','#mocks/result-1798111111111','#mocks/review-1798111111111']) {
    const f = fixture(hash)
    await f.signInWithGoogle({signInWithOAuth:async()=>({})})
    assert.equal(f.takeGoogleReturn(),hash)
  }
})

test('Google cancellation and failed starts clear the pending sign-in and preserve email fallback', async () => {
  const f = fixture('#calendar')
  await assert.rejects(f.signInWithGoogle({signInWithOAuth:async()=>({error:Error('offline')})}))
  assert.equal(f.saved.size,0)
  await f.signInWithGoogle({signInWithOAuth:async()=>({error:null})})
  f.location.hash = '#error=access_denied'
  const result = await f.finishSignIn({})
  assert.equal(result.googleError,true)
  assert.equal(f.history.destination,'/#calendar')
  assert.equal(f.saved.size,0)
})

test('invalid destinations are ignored and email recovery keeps its password reset flow', async () => {
  const auth = {signInWithOAuth:async()=>({}), exchangeCodeForSession:async()=>({data:{session:{},redirectType:'recovery'}})}
  for (const hash of ['https://example.com','//example.com','#setup/constructor','#setup/revision?x=1','#papers/https://example.com','#mocks/https://example.com','#readiness/https://example.com','#readiness/0']) {
    const f = fixture(hash)
    await f.signInWithGoogle(auth)
    assert.equal(f.takeGoogleReturn(),null)
  }
  const f = fixture('#saved')
  await f.signInWithGoogle(auth)
  f.location.search='?code=reset'
  assert.equal((await f.finishSignIn(auth)).recovery,true)
  assert.equal(f.history.destination,'/')
})

test('public provider settings control Google availability without requiring an email login', async () => {
  const dataset = { url:'https://example.supabase.co', key:'sb_publishable_test' }
  for (const enabled of [false,true,null]) {
    const button = { disabled:true }
    const note = { textContent:'' }
    const form = {querySelector: s => s==='.googleLogin' ? button : note}
    const f = fixture('',{
      document: {getElementById: () => ({dataset})},
      fetch: async (url, options) => {
        assert.equal(url,dataset.url+'/auth/v1/settings')
        assert.equal(options.headers.apikey,dataset.key)
        return {ok:enabled!==null,json:async()=>({external:{google:enabled}})}
      }
    })
    await f.connectGoogleButton(form,{})
    assert.equal(button.disabled,!enabled)
    if (!enabled) assert.match(note.textContent,/email/)
    else assert.equal(typeof button.onclick,'function')
  }
})
