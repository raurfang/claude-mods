// Runs build-bundled.mjs in a copy of the mod's layout. Node's own runner, not `claude plugin
// test`, because the script is a Node tool that reads and writes the file system.
//   node --test plugins/looks/scripts/

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const MOD = join(dirname(fileURLToPath(import.meta.url)), '..')

test('build-bundled skips a stray file such as .DS_Store in looks/', t => {
  const root = mkdtempSync(join(tmpdir(), 'build-bundled-'))

  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  mkdirSync(join(root, 'hooks', 'looks'), { recursive: true })
  copyFileSync(join(MOD, 'scripts', 'build-bundled.mjs'), join(root, 'scripts', 'build-bundled.mjs'))
  cpSync(join(MOD, 'looks', 'candy-console'), join(root, 'looks', 'candy-console'), { recursive: true })
  writeFileSync(join(root, 'looks', '.DS_Store'), 'Bud1')

  const run = spawnSync(process.execPath, [join(root, 'scripts', 'build-bundled.mjs')], { encoding: 'utf8' })

  assert.equal(run.status, 0, run.stderr)
  const out = readFileSync(join(root, 'hooks', 'looks', 'bundled.generated.ts'), 'utf8')

  assert.match(out, /"candy-console": \{/)
  assert.doesNotMatch(out, /DS_Store/)
})
