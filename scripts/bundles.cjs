const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

// Bundle the public scripts after timetable injection. Keep theme initialization
// blocking in the head and load the optional Supabase SDK before the application.
function bundleShell(root, html) {
  mkdirSync(join(root,'bundles'), { recursive:true })
  const bundle = (pattern,extension) => {
    const files = []
    html = html.replace(pattern, (tag,name) => {
      if (name==='js/storage.js') return tag
      files.push(readFileSync(join(root,name),'utf8'))
      return ''
    })
    if (!files.length) throw Error('Missing sources for '+extension)
    const content = files.join(extension==='js'?'\n;\n':'\n')
    const hash = createHash('sha256').update(content).digest('hex').slice(0,16)
    const filename = 'bundles/app-'+hash+'.'+extension
    writeFileSync(join(root,filename),content)
    return filename
  }
  const style = bundle(/<link rel="stylesheet" href="(styles\/[\w-]+\.css)">\n?/g,'css')
  const app = bundle(/<script src="(js\/[\w/-]+\.js)"><\/script>\n?/g,'js')
  return html.replace('</head>','<link rel="stylesheet" href="'+style+'">\n<link rel="preload" as="script" href="'+app+'">\n</head>')
    .replace('</body>','<script src="'+app+'"></script>\n</body>')
}

module.exports = { bundleShell }
