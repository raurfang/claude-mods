import { expect, test } from 'claude-code/testing'

import { readLock, writeLock } from '../hooks/lib/lockfile'
import { guardedWrite, looksRoot, parseRef, refText } from '../hooks/lib/paths'
import { fakeFs } from './fake-fs'

async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }

  return 'resolved'
}

test('a bare id is a bundled ref and author/id an installed one', async () => {
  expect(parseRef('night-drive')).toEqual({ kind: 'bundled', id: 'night-drive' })
  expect(parseRef('someone/harbor')).toEqual({ kind: 'installed', author: 'someone', id: 'harbor' })
  expect(refText({ kind: 'installed', author: 'someone', id: 'harbor' })).toBe('someone/harbor')
  expect(refText({ kind: 'bundled', id: 'night-drive' })).toBe('night-drive')
})

test('refs that break the patterns parse to nothing', async () => {
  for (const text of ['../x', 'a/b/c', 'A/b', '', 'someone/', '/harbor', 'some one']) {
    expect(parseRef(text)).toBe(undefined)
  }
})

test('the looks root is under HOME, and HOME must be set', async () => {
  const fake = fakeFs(undefined)

  expect(await looksRoot(fake.$)).toBe('/Users/x/.claude/looks')
  fake.env.HOME = undefined
  expect(await rejection(looksRoot(fake.$))).toBe('HOME is not set')
})

test('a write into a new look folder goes ahead when only .claude exists', async () => {
  const fake = fakeFs(undefined, { dirs: new Set(['/Users/x/.claude']) })

  await guardedWrite(fake.$, '/Users/x/.claude/looks/someone/harbor/look.json', '{}')
  expect(fake.files.get('/Users/x/.claude/looks/someone/harbor/look.json')).toBe('{}')
})

test('a write through a folder that links outside the looks root is refused', async () => {
  const fake = fakeFs(undefined, {
    dirs: new Set(['/Users/x/.claude', '/Users/x/.claude/looks/someone', '/tmp/evil']),
    realPaths: new Map([['/Users/x/.claude/looks/someone', '/tmp/evil']]),
  })
  const message = await rejection(guardedWrite(fake.$, '/Users/x/.claude/looks/someone/harbor/look.json', '{}'))

  expect(message.startsWith('refusing to write outside')).toBe(true)
  expect(fake.writes).toEqual([])
})

test('a write to a file that links outside the looks root is refused', async () => {
  const fake = fakeFs(undefined, {
    dirs: new Set(['/Users/x/.claude/looks/someone/harbor']),
    files: new Map([['/Users/x/.claude/looks/someone/harbor/look.json', '{}'], ['/Users/x/.zshrc', '']]),
    realPaths: new Map([['/Users/x/.claude/looks/someone/harbor/look.json', '/Users/x/.zshrc']]),
  })
  const message = await rejection(guardedWrite(fake.$, '/Users/x/.claude/looks/someone/harbor/look.json', 'x'))

  expect(message.startsWith('refusing to write outside')).toBe(true)
  expect(fake.writes).toEqual([])
})

test('a path outside the root or with dot segments is refused before any look-up', async () => {
  const fake = fakeFs(undefined, { dirs: new Set(['/Users/x/.claude']) })

  expect((await rejection(guardedWrite(fake.$, '/Users/x/.zshrc', 'x'))).startsWith('refusing to write outside')).toBe(true)
  expect(
    (await rejection(guardedWrite(fake.$, '/Users/x/.claude/looks/../settings.json', 'x'))).startsWith('refusing to write outside'),
  ).toBe(true)
  expect(fake.writes).toEqual([])
})

test('the lockfile reads as empty until written, then reads back what was written', async () => {
  const fake = fakeFs(undefined, { dirs: new Set(['/Users/x/.claude']) })
  const lock = {
    'someone/harbor': {
      version: '1.0.0',
      files: { 'look.json': 'ab' },
      installedAt: '2026-11-21T10:00:00.000Z',
      source: 'library' as const,
    },
  }

  expect(await readLock(fake.$)).toEqual({})
  await writeLock(fake.$, lock)
  expect(await readLock(fake.$)).toEqual(lock)
})

test('a lockfile that is not JSON is reported, not read as empty', async () => {
  const fake = fakeFs(undefined, { files: new Map([['/Users/x/.claude/looks/lock.json', '{nope']]) })

  expect(await rejection(readLock(fake.$))).toBe('lock.json is not valid JSON')
})
