// A fake file system and environment for tests, from in-memory maps. Two views of the same maps:
// `fakeFs(on)` answers env.get and fs.* with test hooks, in the engine's place, for tests that go
// through the plugin's own events; `fake.$` is a hand-built `$` for unit tests of functions that
// take one (a test hook's own `$` is refused every call, so it cannot stand in).

import type { EngineInterface } from 'claude-code'

type On = (event: string, hook: (...args: any[]) => unknown) => unknown

export type FakeFs = {
  files: Map<string, string>
  // Files given as bytes, for content that is not valid UTF-8 or starts with a byte-order mark.
  raw: Map<string, Uint8Array>
  // Folders that exist with no file under them yet.
  dirs: Set<string>
  // Path to where it lands, for paths that are or sit behind a symbolic link.
  realPaths: Map<string, string>
  // Every fs.write, in order.
  writes: string[]
  // Paths whose write fails, as a full disk would: the engine's call rejects.
  failWrites: Set<string>
  env: Record<string, string | undefined>
  $: EngineInterface
}

function isDir(fake: FakeFs, path: string): boolean {
  if (path === '/' || fake.dirs.has(path)) {
    return true
  }
  for (const file of [...fake.files.keys(), ...fake.raw.keys()]) {
    if (file.startsWith(`${path}/`)) {
      return true
    }
  }
  for (const dir of fake.dirs) {
    if (dir.startsWith(`${path}/`)) {
      return true
    }
  }

  return false
}

// Where a path lands: the longest prefix with a realPath entry, swapped for its target.
function realOf(fake: FakeFs, path: string): string {
  let best = ''

  for (const from of fake.realPaths.keys()) {
    if ((path === from || path.startsWith(`${from}/`)) && from.length > best.length) {
      best = from
    }
  }

  return best === '' ? path : `${fake.realPaths.get(best)}${path.slice(best.length)}`
}

// A file's bytes: as given, or its text encoded.
function bytesOf(fake: FakeFs, path: string): Uint8Array | undefined {
  const text = fake.files.get(path)

  return fake.raw.get(path) ?? (text === undefined ? undefined : new TextEncoder().encode(text))
}

function answers(fake: FakeFs) {
  return {
    env: (name: string) => fake.env[name],
    exists: (path: string) => fake.files.has(path) || fake.raw.has(path) || isDir(fake, path),
    stat: (path: string, resolve: boolean) => {
      const isFile = fake.files.has(path) || fake.raw.has(path)

      if (!isFile && !isDir(fake, path)) {
        throw new Error(`ENOENT: ${path}`)
      }

      return {
        kind: isFile ? ('file' as const) : ('dir' as const),
        size: isFile ? (bytesOf(fake, path)?.length ?? 0) : 0,
        mtimeMs: 0,
        isLink: fake.realPaths.has(path),
        ...(resolve ? { realPath: realOf(fake, path) } : {}),
      }
    },
    // Text as the engine reads it: bad bytes become U+FFFD and a leading byte-order mark goes.
    read: (path: string, as: string | undefined): string | { base64: string } => {
      const bytes = bytesOf(fake, path)

      if (bytes === undefined) {
        throw new Error(`ENOENT: ${path}`)
      }

      if (as === 'bytes') {
        let binary = ''

        for (const byte of bytes) {
          binary += String.fromCharCode(byte)
        }

        return { base64: btoa(binary) }
      }

      return fake.raw.has(path) ? new TextDecoder().decode(bytes) : (fake.files.get(path) ?? '')
    },
    write: (path: string, text: string) => {
      if (fake.failWrites.has(path)) {
        throw new Error(`ENOSPC: no space left on device: ${path}`)
      }
      fake.files.set(path, text)
      fake.raw.delete(path)
      fake.writes.push(path)
    },
    list: (path: string) => {
      const names = new Set<string>()

      for (const entry of [...fake.files.keys(), ...fake.raw.keys(), ...fake.dirs]) {
        if (entry.startsWith(`${path}/`)) {
          names.add(entry.slice(path.length + 1).split('/')[0] ?? '')
        }
      }

      return [...names].map(name => ({ name, kind: fake.files.has(`${path}/${name}`) || fake.raw.has(`${path}/${name}`) ? 'file' : 'dir' }))
    },
  }
}

export function fakeFs(on: On | undefined, init: Partial<Omit<FakeFs, '$' | 'writes'>> = {}): FakeFs {
  const fake = {
    files: init.files ?? new Map(),
    raw: init.raw ?? new Map(),
    failWrites: init.failWrites ?? new Set(),
    dirs: init.dirs ?? new Set(),
    realPaths: init.realPaths ?? new Map(),
    writes: [],
    env: init.env ?? { HOME: '/Users/x' },
  } as unknown as FakeFs
  const a = answers(fake)

  fake.$ = {
    env: { get: async (name: string) => a.env(name) },
    fs: {
      exists: async (path: string) => a.exists(path),
      stat: async (path: string, options?: { resolve: boolean }) => a.stat(path, options?.resolve ?? false),
      read: async (path: string, options?: { as?: string }) => a.read(path, options?.as),
      write: async (path: string, text: string) => a.write(path, text),
      list: async (path: string) => a.list(path),
    },
  } as unknown as EngineInterface

  if (on !== undefined) {
    on('env.get', ($: unknown, e: { name: string }) => ({ value: a.env(e.name) }))
    on('fs.exists', ($: unknown, e: { path: string }) => ({ value: a.exists(e.path) }))
    on('fs.stat', ($: unknown, e: { path: string; resolve: boolean }) => ({ value: a.stat(e.path, e.resolve) }))
    on('fs.read', ($: unknown, e: { path: string; as?: string }) => ({ value: a.read(e.path, e.as) }))
    on('fs.write', ($: unknown, e: { path: string; text: string }) => {
      // A thrown test hook reads as "no implementation"; deny rejects the plugin's call.
      try {
        return { value: a.write(e.path, e.text) }
      } catch (error) {
        return { deny: (error as Error).message }
      }
    })
    on('fs.list', ($: unknown, e: { path: string }) => ({ value: a.list(e.path) }))
  }

  return fake
}

