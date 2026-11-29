// Refs, the folders installed looks live in, and the one guarded way to write there.

import type { EngineInterface } from 'claude-code'

import { PATTERNS } from '../look-check.js'

export type Ref = { kind: 'bundled'; id: string } | { kind: 'installed'; author: string; id: string }

export function parseRef(text: string): Ref | undefined {
  const parts = text.split('/')

  if (parts.length === 1 && PATTERNS.id.test(text)) {
    return { kind: 'bundled', id: text }
  }
  const [author, id] = parts

  if (parts.length === 2 && author !== undefined && id !== undefined && PATTERNS.author.test(author) && PATTERNS.id.test(id)) {
    return { kind: 'installed', author, id }
  }

  return undefined
}

export function refText(ref: Ref): string {
  return ref.kind === 'bundled' ? ref.id : `${ref.author}/${ref.id}`
}

async function home($: EngineInterface): Promise<string> {
  const value = await $.env.get('HOME')

  if (value === undefined || value === '') {
    throw new Error('HOME is not set')
  }

  return value.replace(/\/+$/, '')
}

export async function looksRoot($: EngineInterface): Promise<string> {
  return `${await home($)}/.claude/looks`
}

export async function lookFolder($: EngineInterface, author: string, id: string): Promise<string> {
  if (!PATTERNS.author.test(author) || !PATTERNS.id.test(id)) {
    throw new Error(`not a look ref: ${author}/${id}`)
  }

  return `${await looksRoot($)}/${author}/${id}`
}

function parentOf(path: string): string {
  const cut = path.lastIndexOf('/')

  return cut <= 0 ? '/' : path.slice(0, cut)
}

async function realPathOf($: EngineInterface, path: string): Promise<string | undefined> {
  try {
    return (await $.fs.stat(path, { resolve: true })).realPath
  } catch {
    return undefined
  }
}

// Writes `text` to `path` only when it lands under <HOME>/.claude/looks once every link is
// followed. The nearest entry on the path that exists (the file itself, when it does) must
// resolve to the real .claude folder (the looks root does not exist yet), the real looks root,
// or something under it.
export async function guardedWrite($: EngineInterface, path: string, text: string): Promise<void> {
  const root = await looksRoot($)
  const refuse = () => new Error(`refusing to write outside ${root}: ${path}`)
  const segments = path.slice(root.length + 1).split('/')

  if (!path.startsWith(`${root}/`) || segments.some(part => part === '' || part === '.' || part === '..')) {
    throw refuse()
  }
  const claude = await realPathOf($, parentOf(root))

  if (claude === undefined) {
    throw new Error(`${parentOf(root)} does not exist`)
  }
  let nearest = path

  while (nearest !== '/' && !(await $.fs.exists(nearest))) {
    nearest = parentOf(nearest)
  }
  const real = await realPathOf($, nearest)
  const realRoot = `${claude}/looks`
  const isInside = real === realRoot || (real !== undefined && real.startsWith(`${realRoot}/`))

  if (!(isInside || (real === claude && nearest === parentOf(root)))) {
    throw refuse()
  }
  await $.fs.write(path, text)
}
