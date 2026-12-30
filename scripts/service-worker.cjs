const {readFileSync,readdirSync} = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')

// Only bundled public assets can enter the cache. API responses are never included.
function makeWorker(root,extra=[]) {
  const pages = ['index.html','privacy.html'].map(file=>readFileSync(join(root,file),'utf8')).join('\n')
  const entries = readdirSync(root,{recursive:true}).map(name=>name.replaceAll('\\','/'))
    .filter(name=>/^(?:assets\/.*\.(?:svg|png|webp|woff2)|bundles\/app-[\da-f]+\.(?:css|js)|js\/.*\.js|styles\/.*\.css|index\.html|privacy\.html|apple-touch-icon\.png|favicon\.ico|manifest\.webmanifest)$/.test(name))
    .filter(name=>!name.match(/\.(js|css)$/) || pages.includes('"'+name+'"'))
    .sort()
  const version = createHash('sha256')
  const source = readFileSync(join(root,'sw.js'),'utf8')
  version.update(source)
  for (const file of entries) version.update(file).update(readFileSync(join(root,file)))
  return source.replace('__RELEASE__',version.digest('hex').slice(0,20))
    .replace('/* PUBLIC_FILES */',JSON.stringify([...entries,...extra]).slice(1,-1))
}
module.exports = {makeWorker}
