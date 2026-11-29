// Loading a look by ref: bundled looks from the generated module, installed looks from their
// folder under <HOME>/.claude/looks, which must have a lockfile entry.

import type { EngineInterface } from 'claude-code'

import { SCENE_FILE } from '../look-check.js'
import { loadBundled, loadLook, type LoadResult } from './load'
import { pendingNote, readLock } from './lockfile'
import { lookFolder, parseRef } from './paths'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The scene files a look.json names that are safe to read: scenes/<name>.svg inside the folder.
export function sceneFiles(look: unknown): string[] {
  const scenes = isRecord(look) && isRecord(look.scenes) ? look.scenes : {}
  const files = new Set<string>()

  for (const entry of Object.values(scenes)) {
    if (isRecord(entry) && typeof entry.file === 'string' && SCENE_FILE.test(entry.file)) {
      files.add(entry.file)
    }
  }

  return [...files]
}

const BOM = '\uFEFF'

// A file's text, decoded strictly, or `invalid` when its bytes are not UTF-8. Read as bytes: a
// text read turns bad bytes into U+FFFD and hides them. The sandbox's TextDecoder has no
// `fatal`, so the text must encode back to exactly the bytes read. A leading byte-order mark
// stays in the text (the decoder may drop it), so the checker sees it and refuses it, as the
// library CLI's read-folder.mjs does.
async function readStrict($: EngineInterface, path: string): Promise<string | { invalid: true }> {
  const { base64 } = await $.fs.read(path, { as: 'bytes' })
  // atob, not Uint8Array.fromBase64: the engine's types target es2023, which lacks it.
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
  let text = new TextDecoder().decode(bytes)

  if (hasBom && !text.startsWith(BOM)) {
    text = `${BOM}${text}`
  }
  const back = new TextEncoder().encode(text)

  return back.length === bytes.length && back.every((byte, i) => byte === bytes[i]) ? text : { invalid: true }
}

// Reads a look folder: look.json parsed, and each scene file it names (absent when missing).
// Refuses a file that is not valid UTF-8, and a look.json that starts with a byte-order mark,
// with the messages the library CLI uses.
export async function readFolder(
  $: EngineInterface,
  folder: string,
): Promise<{ ok: true; look: unknown; files: Record<string, string> } | { ok: false; error: string }> {
  let read: string | { invalid: true }

  try {
    read = await readStrict($, `${folder}/look.json`)
  } catch {
    return { ok: false, error: `no look.json in ${folder}` }
  }
  if (typeof read !== 'string') {
    return { ok: false, error: 'look.json: not valid UTF-8' }
  }
  const text = read

  if (text.startsWith(BOM)) {
    return { ok: false, error: 'look.json: starts with a byte-order mark; save it as UTF-8 without one' }
  }
  let look: unknown

  try {
    look = JSON.parse(text)
  } catch {
    return { ok: false, error: 'look.json is not valid JSON' }
  }
  const files: Record<string, string> = { 'look.json': text }

  for (const file of sceneFiles(look)) {
    let scene: string | { invalid: true }

    try {
      scene = await readStrict($, `${folder}/${file}`)
    } catch {
      // Left out: the checker names the missing scene file.
      continue
    }
    if (typeof scene !== 'string') {
      return { ok: false, error: `${file}: not valid UTF-8` }
    }
    files[file] = scene
  }

  return { ok: true, look, files }
}

export async function loadRef($: EngineInterface, ref: string, now: Date): Promise<LoadResult> {
  const parsed = parseRef(ref)

  if (parsed === undefined) {
    return { ok: false, ref, error: 'not a look ref' }
  }
  if (parsed.kind === 'bundled') {
    return loadBundled(parsed.id, now)
  }
  try {
    const lock = await readLock($)

    if (!Object.hasOwn(lock, ref)) {
      return { ok: false, ref, error: `${ref} is not installed` }
    }
    const pending = lock[ref]?.pending

    if (pending !== undefined) {
      return { ok: false, ref, error: pendingNote(ref, pending) }
    }
    const read = await readFolder($, await lookFolder($, parsed.author, parsed.id))

    if (!read.ok) {
      return { ok: false, ref, error: read.error }
    }

    return loadLook(ref, read.look, file => (Object.hasOwn(read.files, file) ? read.files[file] : undefined), now)
  } catch (error) {
    return { ok: false, ref, error: messageOf(error) }
  }
}
