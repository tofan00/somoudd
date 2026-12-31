const fs = require('node:fs')
const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const {pathToFileURL} = require('node:url')
const path = require('node:path')

// Keep the route config readable to Netlify. Package the complete Node handler
// separately so it never relies on the function host having pg installed.
fs.mkdirSync('build/functions', {recursive: true})
const result = buildSync({
  entryPoints: ['api/store.js'],
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  bundle: true,
  external: ['pg-native'],
  outfile: 'build/server.cjs',
  metafile: true
})
assert.ok(result.metafile.inputs['node_modules/pg/lib/index.js'])
const wrapper = fs.readFileSync('netlify/functions/shop.mjs','utf8')
fs.writeFileSync('build/functions/shop.mjs',wrapper.replace('../../api/store.js','../server.cjs'))

async function smoke() {
  // Never issue readiness checks against the merchant's real database.
  delete process.env.POSTGRES_URL
  delete process.env.DATABASE_URL
  const {default: shop} = await import(pathToFileURL(path.resolve('build/functions/shop.mjs')))
  const response = await shop(new Request('https://example.org/catalog.js'))
  assert.equal(response.status,200)
  assert.ok(JSON.parse((await response.text()).slice('const catalog='.length)).length)
  const options = await shop(new Request('https://example.org/api/options'))
  assert.equal((await options.json()).mode,'off')
}
smoke().catch(error=>{console.error(error);process.exitCode=1})
