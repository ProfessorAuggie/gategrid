const path = require('node:path')

// Only publish the browser key. Never pass the rest of the environment to the page.
function accountAssets(env) {
  // This public pair is restricted to the canonical Vercel production build.
  // Explicit settings take precedence as a pair. Never mix projects.
  if (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL === 'gategrid.vercel.app' &&
      env.SUPABASE_URL === undefined && env.SUPABASE_PUBLISHABLE_KEY === undefined) {
    env = require('./production.json')
  }
  const url = env.SUPABASE_URL?.trim().replace(/\/$/, '')
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url && !key) return null
  if (!/^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/(localhost|127\.0\.0\.1):\d+)$/.test(url || ''))
    throw new Error('Set SUPABASE_URL to your Supabase project URL.')
  if (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key || ''))
    throw new Error('Use a Supabase publishable key beginning with sb_publishable_.')
  return {
    url, key,
    sdk: path.join(path.dirname(require.resolve('@supabase/supabase-js/package.json')), 'dist/umd/supabase.js'),
    tag: '<script id="supabaseSdk" src="js/supabase.js" data-url="' + url + '" data-key="' + key + '"></script>'
  }
}

function withAccounts(html, assets) {
  return html.replace('<!-- Supabase SDK -->', assets?.tag || '')
}

module.exports = { accountAssets, withAccounts }
