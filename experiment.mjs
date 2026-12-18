// Try the proposed guard only in this process. Never edit the installed package.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const target = '/@netlify/zip-it-and-ship-it/dist/runtimes/node/bundlers/nft/index.js'
const original = 'const newPath = transformer?.newMainFile ??'
const guarded = 'const newPath = isMainFile && transformer?.newMainFile ? transformer.newMainFile :'
let applied = false

const hook = registerHooks({
  load(url, context, nextLoad) {
    const mod = nextLoad(url, context)
    if (!url.endsWith(target)) return mod

    const source = Buffer.from(mod.source).toString('utf8')
    assert.equal(source.split(original).length, 2, 'Expected one matching expression in 16.8.0')
    applied = true
    return { ...mod, source: source.replace(original, guarded) }
  },
})

const { runChecks } = await import('./check.mjs')
hook.deregister()
assert.ok(applied, 'Expected to load the pinned NFT bundler')
await runChecks({ guarded: true })
