import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import worker from './service-worker.cjs'
import reader from './reader.cjs'
import { createRequire } from 'node:module'

import accounts from './accounts.cjs'
import templates from './free-templates.cjs'
const assets = accounts.accountAssets(process.env)
const catalog = await templates.loadFreeTemplates(assets)
const qrScript = createRequire(import.meta.url).resolve('qrcode-generator')

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
}

createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html'
  const type = types[extname(name)]
  if (type && (/^(?:[\w-]+\/)*[\w-]+\.\w+$/.test(name) || Object.hasOwn(reader,name))) {
    try {
      const sdk = name === 'js/supabase.js' && assets
      const resource = name === 'js/qrcode.js' ? qrScript
        : reader[name] || new URL('../src/' + name, import.meta.url)
      const file = await readFile(sdk ? assets.sdk : resource)
      res.writeHead(200, { 'Content-Type': type })
      if (name === 'sw.js') return res.end(worker.makeWorker(fileURLToPath(new URL('../src/',import.meta.url)),
        assets ? ['js/qrcode.js','js/supabase.js'] : ['js/qrcode.js']))
      if (name === 'index.html') return res.end(accounts.withAccounts(file.toString(), assets))
      if (name === 'js/content/schedules.js') return res.end(templates.withFreeTemplates(file.toString(), catalog))
      return res.end(file)
    } catch (err) {
      if (err.code !== 'ENOENT') console.error(err)
    }
  }
  res.writeHead(404)
  res.end('Not found')
}).listen(Number(process.env.PORT || 3000), '0.0.0.0')
