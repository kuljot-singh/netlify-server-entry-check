import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { zipServer } from '@netlify/zip-it-and-ship-it'

const fixture = new URL('./fixture/', import.meta.url)
const entry = 'netlify/server/index.mjs'

async function build(temp, label, { inline = false, narrow = false } = {}) {
  const root = join(temp, label)
  const basePath = join(root, 'app')
  const expanded = join(root, 'expanded')
  await cp(fixture, basePath, { recursive: true })
  await mkdir(expanded, { recursive: true })

  if (inline) {
    await writeFile(join(basePath, 'cache/data/tools/report.mjs'),
      'function summarize(values) { return values.length }\nconsole.log(summarize([1,2,3]))\n')
  }
  if (narrow) {
    await cp(new URL('./narrow.ts', import.meta.url), join(basePath, 'netlify/server/index.ts'))
  }

  const { path: archive, bundler } = await zipServer(join(basePath, 'netlify/server/index.ts'),
    join(root, 'bundle'), { basePath, repositoryRoot: basePath })

  // Count before extracting. An extractor can hide duplicate names.
  const names = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split(/\r?\n/)
  const copies = names.filter(name => name === entry).length
  execFileSync('tar', ['-xzf', archive, '-C', expanded])
  const wrapper = pathToFileURL(join(expanded, '___netlify-entry-point.mjs'))
  const { func } = await import(wrapper.href)
  const callable = typeof func.default === 'function'
  if (callable) {
    const response = await func.default()
    assert.deepEqual(await response.json(), { ok: true })
  }
  console.log(label, { bundler, copies, exports: Object.keys(func), callable })
  return { copies, callable }
}

export async function runChecks({ guarded = false } = {}) {
  const temp = await mkdtemp(join(tmpdir(), 'netlify-handler-check-'))
  console.log('Node', process.version, guarded ? '· experimental guard' : '· unmodified 16.8.0')
  console.log('Inspect the bundles in', temp)

  const inline = await build(temp, 'inline-helper', { inline: true })
  const imported = await build(temp, 'imported-helper')
  const direct = await build(temp, 'direct-json', { narrow: true })

  const expected = { copies: 1, callable: true }
  assert.deepEqual(inline, expected)
  assert.deepEqual(direct, expected)
  if (guarded) {
    assert.deepEqual(imported, expected)
    console.log('All three archives have one server entry and a working handler.')
  } else {
    assert.equal(imported.copies, 2, 'Expected the pinned release to reproduce the duplicate path')
    console.log('Reproduced two archive entries named', entry)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runChecks()
