// The look library: index.json and versioned look files over $.http.fetch, checked by SHA-256
// and by the checker before anything is written.

import type { EngineInterface } from 'claude-code'

import { PATTERNS, SCENE_FILE } from '../look-check.js'
import { applyUpdated, lookOnScreen, switchTo } from './apply'
import { sha256 } from './hash'
import { loadRef, sceneFiles } from './installed'
import { loadLook } from './load'
import { type LockEntry, readLock, writeLock } from './lockfile'
import { guardedWrite, lookFolder, parseRef } from './paths'

export const DEFAULT_LIBRARY = 'https://raurfang.github.io/claude-looks/'

export type IndexEntry = {
  ref: string
  name: string
  version: string
  description: string
  author: string
  license: string
  tags: string[]
  modes: string[]
  hasScene: boolean
  swatches: { light?: string[]; dark?: string[] }
  files: Record<string, string>
}

export type LibraryIndex = { format: 1; generated: string; looks: IndexEntry[] }

// A fetch that never got an answer: refused by policy, offline, a bad host.
export class UnreachableError extends Error {}

// A file the index names that was missing (404) or did not match its hash: worth fetching the
// index once more, since a fresh deploy and a cached index can disagree.
export class StaleError extends Error {}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// The `library` option as register's `options` hands it (`$.config` cannot read it), else the
// public library. Always ends in "/".
export function libraryBase(option: unknown): string {
  const text = typeof option === 'string' ? option.trim() : ''

  if (!/^https?:\/\/[^\s]+$/.test(text)) {
    return DEFAULT_LIBRARY
  }

  return text.endsWith('/') ? text : `${text}/`
}

async function get($: EngineInterface, url: string) {
  try {
    return await $.http.fetch(url)
  } catch (error) {
    // A refusal arrives as "<plugin>: $.http.fetch: <reason>"; the reason is what to show.
    throw new UnreachableError(messageOf(error).replace(/^[\w@.-]+: \$\.http\.fetch: /, ''))
  }
}

export async function fetchIndex($: EngineInterface, base: string): Promise<LibraryIndex> {
  const response = await get($, `${base}index.json?t=${await $.clock.now()}`)

  if (!response.ok) {
    throw new Error(`index.json: HTTP ${response.status}`)
  }
  let index: unknown

  try {
    index = JSON.parse(response.text)
  } catch {
    throw new Error('index.json is not valid JSON')
  }
  const format = typeof index === 'object' && index !== null ? (index as { format?: unknown }).format : undefined

  if (format !== 1 || !Array.isArray((index as { looks?: unknown }).looks)) {
    throw new Error(`index.json format ${String(format)} is not known; this looks mod reads format 1`)
  }

  return index as LibraryIndex
}

// An index entry's problem before any file is fetched, or undefined: its ref, version and file
// paths go into URLs and file paths, so each must match its pattern.
function entryProblem(entry: IndexEntry): string | undefined {
  const ref = parseRef(String(entry.ref))

  if (ref?.kind !== 'installed' || entry.author !== ref.author) {
    return `the index lists a bad ref: ${String(entry.ref)}`
  }
  if (typeof entry.version !== 'string' || !PATTERNS.version.test(entry.version)) {
    return `the index lists a bad version for ${entry.ref}`
  }
  const paths = typeof entry.files === 'object' && entry.files !== null ? Object.keys(entry.files) : []

  if (!paths.includes('look.json') || paths.some(path => path !== 'look.json' && !SCENE_FILE.test(path))) {
    return `the index lists bad files for ${entry.ref}`
  }

  return undefined
}

export function findEntry(index: LibraryIndex, ref: string): IndexEntry | undefined {
  return index.looks.find(entry => entry.ref === ref)
}

// Every file of a look, path to text, each checked against its index hash.
export async function downloadLook($: EngineInterface, entry: IndexEntry, base: string): Promise<Record<string, string>> {
  const problem = entryProblem(entry)

  if (problem !== undefined) {
    throw new Error(problem)
  }
  const files: Record<string, string> = {}

  for (const [path, hash] of Object.entries(entry.files)) {
    const response = await get($, `${base}looks/${entry.ref}/${entry.version}/${path}`)

    if (response.status === 404) {
      throw new StaleError(`${path}: not found (404)`)
    }
    if (!response.ok) {
      throw new Error(`${path}: HTTP ${response.status}`)
    }
    if ((await sha256(response.text)) !== hash) {
      throw new StaleError(`${path}: hash mismatch`)
    }
    files[path] = response.text
  }

  return files
}

export type Fetched = { entry: IndexEntry; files: Record<string, string> }

// The index entry for `ref` and its checked files, fetching the index once more on a stale file.
// Throws UnreachableError, or an Error whose message is the reply; `notListed` for a ref the
// index lacks.
export async function fetchLook($: EngineInterface, base: string, ref: string, now: Date): Promise<Fetched> {
  let lastError: unknown

  for (let attempt = 0; attempt < 2; attempt++) {
    const entry = findEntry(await fetchIndex($, base), ref)

    if (entry === undefined) {
      throw new Error(`${ref} is not in the library.`)
    }
    try {
      const files = await downloadLook($, entry, base)
      let look: unknown

      try {
        look = JSON.parse(files['look.json'] ?? '')
      } catch {
        throw new Error(`${ref} did not pass the check: look.json is not valid JSON`)
      }
      // Only files the look uses are written, so every written file has passed the checker.
      const used = new Set(['look.json', ...sceneFiles(look)])
      const unused = Object.keys(files).filter(path => !used.has(path))

      if (unused.length > 0) {
        throw new Error(`${ref} did not pass the check: the index lists files the look does not use: ${unused.join(', ')}`)
      }
      const loaded = loadLook(ref, look, file => (Object.hasOwn(files, file) ? files[file] : undefined), now)

      if (!loaded.ok) {
        throw new Error(`${ref} did not pass the check: ${loaded.error}`)
      }

      return { entry, files }
    } catch (error) {
      if (!(error instanceof StaleError)) {
        throw error
      }
      lastError = error
    }
  }

  throw new Error(`Could not install ${ref}: ${messageOf(lastError)}`)
}

// Writes a fetched look into its folder and records it in the lockfile as from the library.
// $.fs has no rename or delete, so the files cannot be swapped in at once, and a staging folder
// would still need the same writes to the final paths afterwards. Instead the entry is marked
// `pending` before the first file write and the last write clears it: a write that fails
// between leaves the mark, which /look reports and loadRef refuses to draw.
export async function writeLook($: EngineInterface, fetched: Fetched, now: Date): Promise<void> {
  const ref = parseRef(fetched.entry.ref)

  if (ref?.kind !== 'installed') {
    throw new Error(`not an installed ref: ${fetched.entry.ref}`)
  }
  const folder = await lookFolder($, ref.author, ref.id)
  const lock = await readLock($)
  const done: LockEntry = {
    version: fetched.entry.version,
    files: { ...fetched.entry.files },
    installedAt: now.toISOString(),
    source: 'library',
  }

  lock[fetched.entry.ref] = { ...(lock[fetched.entry.ref] ?? done), pending: fetched.entry.version }
  await writeLock($, lock)
  for (const [path, text] of Object.entries(fetched.files)) {
    await guardedWrite($, `${folder}/${path}`, text)
  }
  lock[fetched.entry.ref] = done
  await writeLock($, lock)
}

export function unreachable(error: unknown): string | undefined {
  return error instanceof UnreachableError ? `Could not reach the look library: ${error.message}` : undefined
}

export async function installRef($: EngineInterface, base: string, ref: string, now: Date): Promise<string> {
  const parsed = parseRef(ref)

  if (parsed?.kind === 'bundled') {
    return `${ref} is bundled with the mod. /look ${ref} switches to it.`
  }
  if (parsed === undefined) {
    return `Usage: /look install <author>/<id>`
  }
  let fetched: Fetched

  try {
    fetched = await fetchLook($, base, ref, now)
  } catch (error) {
    return unreachable(error) ?? messageOf(error)
  }
  try {
    await writeLook($, fetched, now)
  } catch (error) {
    return `The install of ${ref} ${fetched.entry.version} stopped partway: ${messageOf(error)}. /look install ${ref} finishes it.`
  }
  const result = await switchTo($, ref, now)

  if (!result.ok) {
    return `Installed ${fetched.entry.name} ${fetched.entry.version}, but it did not load: ${result.error}`
  }

  return `Installed ${result.label} ${fetched.entry.version} and switched to it (was ${result.previousLabel}). /look ${result.previous} goes back.`
}

// Semver order: major, minor, patch as numbers, then a release above its pre-releases, whose
// dot-separated parts compare as numbers when both are numeric. Build metadata is ignored.
export function compareVersions(a: string, b: string): number {
  const parse = (text: string) => {
    const [core = '', pre] = text.split('+')[0]?.split(/-(.*)/s) ?? []

    return { numbers: core.split('.').map(Number), pre: pre === undefined || pre === '' ? undefined : pre.split('.') }
  }
  const x = parse(a)
  const y = parse(b)

  for (let i = 0; i < 3; i++) {
    const diff = (x.numbers[i] ?? 0) - (y.numbers[i] ?? 0)

    if (diff !== 0) {
      return Math.sign(diff)
    }
  }
  if (x.pre === undefined || y.pre === undefined) {
    return x.pre === y.pre ? 0 : x.pre === undefined ? 1 : -1
  }
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i]
    const q = y.pre[i]

    if (p === undefined || q === undefined) {
      return p === undefined ? -1 : 1
    }
    const numeric = /^\d+$/.test(p) && /^\d+$/.test(q)
    const diff = numeric ? Number(p) - Number(q) : p < q ? -1 : p > q ? 1 : 0

    if (diff !== 0) {
      return Math.sign(diff)
    }
  }

  return 0
}

// Re-installs library looks whose index version is newer: `ref` alone, or every one. The look on
// screen is applied again when it changes; `current` stays as it is.
export async function updateRefs($: EngineInterface, base: string, ref: string | undefined, now: Date): Promise<string> {
  const lock = await readLock($)

  if (ref !== undefined && !Object.hasOwn(lock, ref)) {
    return `${ref} is not installed.`
  }
  const refs = ref === undefined ? Object.keys(lock).sort() : [ref]

  if (refs.length === 0) {
    return 'No installed looks to update.'
  }
  let index: LibraryIndex

  try {
    index = await fetchIndex($, base)
  } catch (error) {
    return unreachable(error) ?? messageOf(error)
  }
  const lines: string[] = []
  let current = 0

  for (const one of refs) {
    const installed = lock[one]

    if (installed?.source === 'local') {
      lines.push(`${one} skipped (local)`)
      continue
    }
    const entry = findEntry(index, one)

    if (entry === undefined) {
      lines.push(`${one} is not in the library`)
      continue
    }
    // A pending entry is installed again whatever its version: its files may be mixed.
    if (installed === undefined || (installed.pending === undefined && compareVersions(entry.version, installed.version) <= 0)) {
      current++
      continue
    }
    try {
      const fetched = await fetchLook($, base, one, now)

      await writeLook($, fetched, now)
      lines.push(`Updated ${fetched.entry.name} ${installed.version} -> ${fetched.entry.version}`)
    } catch (error) {
      lines.push(`${one}: ${unreachable(error) ?? messageOf(error)}`)
      continue
    }
    if (lookOnScreen()?.ref === one) {
      const loaded = await loadRef($, one, now)

      if (loaded.ok) {
        await applyUpdated($, loaded.look)
      }
    }
  }
  if (current > 0) {
    lines.push(`${current} already current`)
  }

  return lines.join('\n')
}
