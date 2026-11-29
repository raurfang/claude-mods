// Keeps the look library's copy of the bundled looks in step with the mod, which is their source
// (the art generators write into plugins/looks/looks/). The checker goes the other way: the
// library's copy is the source, so its files are compared here and never copied.
//
//   node plugins/looks/scripts/sync-library.mjs [--check] [--library ~/projects/claude-looks]
//
// Without --check it copies each plugins/looks/looks/<id>/ to <library>/looks/raurfang/<id>/.
// With --check it copies nothing. Both exit 1, printing each differing path, when a checker file
// differs, when (with --check) a look differs, when the library holds a scene the mod lacks, or
// when Night Drive Vector's palette differs from Night Drive's.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MOD = join(dirname(fileURLToPath(import.meta.url)), '..')
const AUTHOR = 'raurfang'
const CHECKER = ['look-check.js', 'look-check.d.ts', 'make-colors.js']

const args = process.argv.slice(2)
const isCheck = args.includes('--check')
const at = args.indexOf('--library')
const library = resolve((at >= 0 ? args[at + 1] : undefined)?.replace(/^~(?=\/|$)/, homedir()) ?? join(homedir(), 'projects', 'claude-looks'))

if (!existsSync(join(library, 'checker'))) {
  console.error(`not a look library: ${library}`)
  process.exit(2)
}

function filesUnder(folder) {
  if (!existsSync(folder)) {
    return []
  }

  return readdirSync(folder, { recursive: true })
    .map(String)
    .filter(path => statSync(join(folder, path)).isFile())
    .sort()
}

function same(a, b) {
  return existsSync(b) && readFileSync(a).equals(readFileSync(b))
}

const differing = []
const copied = []
const ids = readdirSync(join(MOD, 'looks')).filter(id => statSync(join(MOD, 'looks', id)).isDirectory()).sort()

for (const id of ids) {
  const from = join(MOD, 'looks', id)
  const to = join(library, 'looks', AUTHOR, id)

  for (const path of filesUnder(from)) {
    if (same(join(from, path), join(to, path))) {
      continue
    }
    if (isCheck) {
      differing.push(relative(library, join(to, path)))
    } else {
      mkdirSync(dirname(join(to, path)), { recursive: true })
      copyFileSync(join(from, path), join(to, path))
      copied.push(relative(library, join(to, path)))
    }
  }
  // A scene the mod no longer has would still be published; it has to go by hand.
  for (const path of filesUnder(join(to, 'scenes'))) {
    if (!existsSync(join(from, 'scenes', path))) {
      differing.push(`${relative(library, join(to, 'scenes', path))} (not in the mod; delete it)`)
    }
  }
}
for (const file of CHECKER) {
  if (!same(join(MOD, 'hooks', file), join(library, 'checker', file))) {
    differing.push(`checker/${file} (the library copy is the source; copy it into plugins/looks/hooks/)`)
  }
}
const paletteOf = id => JSON.stringify(JSON.parse(readFileSync(join(MOD, 'looks', id, 'look.json'), 'utf8')).palette)

if (paletteOf('night-drive-vector') !== paletteOf('night-drive')) {
  differing.push("looks/raurfang/night-drive-vector/look.json (its palette differs from Night Drive's)")
}
for (const path of copied) {
  console.log(`copied ${path}`)
}
for (const path of differing) {
  console.log(`differs ${path}`)
}
if (differing.length > 0) {
  process.exit(1)
}
console.log(`in sync: ${ids.length} looks, checker`)
