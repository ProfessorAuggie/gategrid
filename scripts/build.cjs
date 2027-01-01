const fs = require('node:fs')
const path = require('node:path')

const { accountAssets, withAccounts } = require('./accounts.cjs')
const { loadFreeTemplates, withFreeTemplates } = require('./free-templates.cjs')
const { bundleShell } = require('./bundles.cjs')
const assets = accountAssets(process.env)
const source = path.join(__dirname, '../src')
const output = path.join(__dirname, '../dist')
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
const base = process.env.SITE_URL || (host && 'https://' + host)

let html = fs.readFileSync(path.join(source, 'index.html'), 'utf8')
const commit = process.env.VERCEL_GIT_COMMIT_SHA
if (/^[a-f0-9]{40}$/.test(commit || '')) {
  const subject = (process.env.VERCEL_GIT_COMMIT_MESSAGE || '').split(/\r?\n/)[0].slice(0, 160)
  const encoded = encodeURIComponent(subject)
  const release = '<meta name="gategrid-release" content="' + commit + '" data-subject="' + encoded +
    '" data-built="' + new Date().toISOString() + '">'
  html = html.replace('</head>', release + '\n</head>')
}
if (base) {
  const url = new URL(base)
  if (!['https:', 'http:'].includes(url.protocol)) throw Error('Invalid SITE_URL')
  html = html.replaceAll('content="share.png"', 'content="' + url.origin + '/share.png"')
}

// Validate the server data before replacing a working build.
async function build() {
  const catalog = await loadFreeTemplates(assets)
  const planScript = 'js/content/schedules.js'
  const metadata = fs.readFileSync(path.join(source, planScript), 'utf8')

  // Rebuild only the generated directory so removed and renamed files don't ship.
  fs.rmSync(output, { recursive: true, force: true })
  fs.cpSync(source, output, { recursive: true })
  fs.writeFileSync(path.join(output, planScript), withFreeTemplates(metadata, catalog))
  fs.copyFileSync(require.resolve('qrcode-generator'), path.join(output, 'js/qrcode.js'))
  fs.mkdirSync(path.join(output,'reader'))
  for (const [name,file] of Object.entries(require('./reader.cjs'))) fs.copyFileSync(file,path.join(output,name))
  if (assets) fs.copyFileSync(assets.sdk, path.join(output, 'js/supabase.js'))
  fs.writeFileSync(path.join(output, 'index.html'), bundleShell(output, withAccounts(html, assets)))
  fs.writeFileSync(path.join(output,'sw.js'),require('./service-worker.cjs').makeWorker(output))
  console.log('GateGrid static site built in dist/')
}

build().catch(error => {
  console.error(error)
  process.exitCode = 1
})
