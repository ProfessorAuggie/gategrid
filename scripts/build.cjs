const fs = require('node:fs')
const path = require('node:path')

const { accountAssets, withAccounts } = require('./accounts.cjs')
const assets = accountAssets(process.env)
const source = path.join(__dirname, '../src')
const output = path.join(__dirname, '../dist')
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
const base = process.env.SITE_URL || (host && 'https://' + host)

let html = fs.readFileSync(path.join(source, 'index.html'), 'utf8')
if (base) {
  const url = new URL(base)
  if (!['https:', 'http:'].includes(url.protocol)) throw Error('Invalid SITE_URL')
  html = html.replaceAll('content="share.png"', 'content="' + url.origin + '/share.png"')
}

// Rebuild only the generated directory so removed and renamed files don't ship.
fs.rmSync(output, { recursive: true, force: true })
fs.cpSync(source, output, { recursive: true })
if (assets) fs.copyFileSync(assets.sdk, path.join(output, 'js/supabase.js'))
fs.writeFileSync(path.join(output, 'index.html'), withAccounts(html, assets))
console.log('GateGrid static site built in dist/')
