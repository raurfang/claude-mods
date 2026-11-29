// A look library in memory, answering http.fetch beneath the plugin: the bundled looks
// published as raurfang/<id>, plus any extra looks, with an index.json built from them.

import type { LookJson } from '../hooks/look-check'
import { BUNDLED } from '../hooks/looks/bundled.generated'

type On = (event: string, hook: (...args: any[]) => unknown) => unknown

export const LIBRARY = 'https://raurfang.github.io/claude-looks/'

export type FakeLook = { look: LookJson; scenes: Record<string, string> }

export type IndexLike = { format: number; generated: string; looks: Record<string, any>[] }

export type Library = {
  // Every URL fetched, in order.
  fetched: string[]
  indexFetches: () => number
  fileFetches: () => string[]
  // Files by URL; a test may change one.
  files: Map<string, string>
}

export type LibraryOptions = {
  base?: string
  extra?: FakeLook[]
  // Changes the index served on the nth fetch (1-based).
  index?: (index: IndexLike, n: number) => IndexLike
  // Rejects every fetch with this message, as a refused or unreachable request does.
  reject?: string
  // Publishes these refs at another version (look.json, file paths and index alike).
  versions?: Record<string, string>
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))

  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export function asLibraryLook(id: string, author = 'raurfang', changes: Partial<LookJson> = {}): FakeLook {
  const bundled = BUNDLED[id]

  if (bundled === undefined) {
    throw new Error(`no bundled look ${id}`)
  }

  return { look: { ...bundled.look, author, ...changes }, scenes: bundled.scenes }
}

export async function fakeLibrary(on: On, options: LibraryOptions = {}): Promise<Library> {
  const base = options.base ?? LIBRARY
  const looks = [...Object.keys(BUNDLED).map(id => asLibraryLook(id)), ...(options.extra ?? [])].map(one => {
    const version = options.versions?.[`${one.look.author}/${one.look.id}`]

    return version === undefined ? one : { ...one, look: { ...one.look, version } }
  })
  const files = new Map<string, string>()
  const entries: Record<string, any>[] = []

  for (const { look, scenes } of looks) {
    const texts: Record<string, string> = { 'look.json': JSON.stringify(look, null, 2), ...scenes }
    const hashes: Record<string, string> = {}

    for (const [path, text] of Object.entries(texts)) {
      hashes[path] = await sha256(text)
      files.set(`${base}looks/${look.author}/${look.id}/${look.version}/${path}`, text)
    }
    entries.push({
      ref: `${look.author}/${look.id}`,
      name: look.name,
      version: look.version,
      description: look.description,
      author: look.author,
      license: look.license,
      tags: look.tags,
      modes: ['light', 'dark'],
      hasScene: Object.keys(scenes).length > 0,
      swatches: { light: ['#ffffff', '#ff0000'], dark: ['#000000', '#00ff00'] },
      files: hashes,
    })
  }
  const library: Library = {
    fetched: [],
    indexFetches: () => library.fetched.filter(url => url.startsWith(`${base}index.json`)).length,
    fileFetches: () => library.fetched.filter(url => !url.startsWith(`${base}index.json`)),
    files,
  }

  on('http.fetch', ($: unknown, e: { url: string }) => {
    library.fetched.push(e.url)
    if (options.reject !== undefined) {
      return { deny: options.reject }
    }
    if (e.url.startsWith(`${base}index.json?t=`)) {
      const index: IndexLike = { format: 1, generated: '2026-11-21T10:00:00Z', looks: structuredClone(entries) }
      const served = options.index?.(index, library.indexFetches()) ?? index

      return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(served) } }
    }
    const text = files.get(e.url)

    return {
      value: text === undefined ? { status: 404, ok: false, headers: {}, text: 'not found' } : { status: 200, ok: true, headers: {}, text },
    }
  })

  return library
}

// The files of a library look as installed in <root>/<author>/<id>/, for seeding a fake fs.
export function installedFiles(root: string, id: string, version = '1.0.0', author = 'raurfang'): [string, string][] {
  const { look, scenes } = asLibraryLook(id, author, { version })
  const folder = `${root}/${author}/${id}`

  return [[`${folder}/look.json`, JSON.stringify(look, null, 2)], ...Object.entries(scenes).map(([path, text]): [string, string] => [`${folder}/${path}`, text])]
}
