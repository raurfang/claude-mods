import { expect, mock, test } from 'claude-code/testing'

import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { asLibraryLook, fakeLibrary, type IndexLike } from './fake-library'
import { engine, fakeStore, START, TYPED } from './harness'

const ROOT = '/Users/x/.claude/looks'
// The bundled Night Drive's own version, which the fake library serves it at.
const NIGHT_DRIVE = BUNDLED['night-drive']?.look.version ?? ''

function lockOf(files: Map<string, string>): Record<string, any> {
  return JSON.parse(files.get(`${ROOT}/lock.json`) ?? '{}')
}

function lookWrites(writes: string[]): string[] {
  return writes.filter(path => !path.endsWith('/lock.json'))
}

// The index with the first file hash of `ref` changed.
function wrongHash(index: IndexLike, ref: string): IndexLike {
  for (const entry of index.looks) {
    if (entry.ref === ref) {
      entry.files['scenes/drive.svg'] = '0'.repeat(64)
    }
  }

  return index
}

test('/look install fetches the look, checks it, records it and switches to it', async ($, on) => {
  mock.clock(on, { now: 1000 })
  const store = fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const library = await fakeLibrary(on)
  const session = engine(on)

  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })
  const entry = lockOf(fake.files)['raurfang/night-drive']
  expect(reply.text).toBe(`Installed Night Drive ${NIGHT_DRIVE} and switched to it (was Pixel Almanac). /look pixel-almanac goes back.`)
  expect(fake.files.has(`${ROOT}/raurfang/night-drive/look.json`)).toBe(true)
  expect(fake.files.get(`${ROOT}/raurfang/night-drive/scenes/drive.svg`)).toBe(
    library.files.get(`https://raurfang.github.io/claude-looks/looks/raurfang/night-drive/${NIGHT_DRIVE}/scenes/drive.svg`),
  )
  expect(entry.source).toBe('library')
  expect(entry.version).toBe(NIGHT_DRIVE)
  expect(Object.keys(entry.files).sort()).toEqual(['look.json', 'scenes/drive.svg'])
  expect(store.get('current')).toBe('raurfang/night-drive')
  expect(session.themes.at(-1)?.colors?.label).toBe('Night Drive')
  expect(library.fetched[0]).toBe('https://raurfang.github.io/claude-looks/index.json?t=1000')
})

test('a hash the first index gets wrong is fixed by fetching the index once more', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const library = await fakeLibrary(on, { index: (index, n) => (n === 1 ? wrongHash(index, 'raurfang/night-drive') : index) })

  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })

  expect(reply.text?.startsWith(`Installed Night Drive ${NIGHT_DRIVE}`)).toBe(true)
  expect(library.indexFetches()).toBe(2)
  expect(lockOf(fake.files)['raurfang/night-drive'].source).toBe('library')
})

test('a hash both indexes get wrong installs nothing and names the file', async ($, on) => {
  mock.clock(on)
  const store = fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })

  await fakeLibrary(on, { index: index => wrongHash(index, 'raurfang/night-drive') })
  const session = engine(on)

  await $.session.start(START)
  const themes = session.themes.length
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })

  expect(reply.text?.includes('scenes/drive.svg')).toBe(true)
  expect(reply.text?.includes('hash mismatch')).toBe(true)
  expect(fake.writes).toEqual([])
  expect(store.get('current')).toBe(undefined)
  expect(session.themes.length).toBe(themes)
})

test('a look that fails the checker installs nothing', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const bad = asLibraryLook('night-drive', 'raurfang', { id: 'x' })

  bad.scenes = { 'scenes/drive.svg': '<svg><image/></svg>' }
  await fakeLibrary(on, { extra: [bad] })
  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/x', ...TYPED })

  expect(reply.text?.startsWith('raurfang/x did not pass the check: ')).toBe(true)
  expect(fake.writes).toEqual([])
})

test('a fetch the policy refuses installs nothing and says why', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })

  await fakeLibrary(on, { reject: 'blocked by policy' })
  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })

  expect(reply.text).toBe('Could not reach the look library: blocked by policy')
  expect(fake.writes).toEqual([])
})

test('a ref the index does not list fetches no file', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const library = await fakeLibrary(on)

  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install someone/nope', ...TYPED })

  expect(reply.text).toBe('someone/nope is not in the library.')
  expect(library.fileFetches()).toEqual([])
})

test('installing the same ref twice keeps one lockfile entry and writes the files again', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })

  await fakeLibrary(on)
  engine(on)
  await $.session.start(START)
  await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })
  const first = lookWrites(fake.writes).length

  fake.files.set(`${ROOT}/raurfang/night-drive/scenes/drive.svg`, 'edited by hand')
  await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })

  expect(Object.keys(lockOf(fake.files))).toEqual(['raurfang/night-drive'])
  expect(lookWrites(fake.writes).length).toBe(first * 2)
  expect(fake.files.get(`${ROOT}/raurfang/night-drive/scenes/drive.svg`)?.startsWith('<svg')).toBe(true)
})

test('the library option points install at another library', { options: { library: 'http://localhost:8000' } }, async ($, on) => {
  mock.clock(on, { now: 5 })
  fakeStore(on)
  fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const library = await fakeLibrary(on, { base: 'http://localhost:8000/' })

  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })

  expect(library.fetched[0]).toBe('http://localhost:8000/index.json?t=5')
  expect(reply.text?.startsWith('Installed Night Drive')).toBe(true)
})

test('install of a bundled id points at switching', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'install night-drive', ...TYPED })).text).toBe(
    'night-drive is bundled with the mod. /look night-drive switches to it.',
  )
})

test('an index entry listing a file the look does not use installs nothing', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const padded = asLibraryLook('night-drive', 'raurfang', { id: 'y' })

  padded.scenes = { ...padded.scenes, 'scenes/extra.svg': '<svg><image/></svg>' }
  await fakeLibrary(on, { extra: [padded] })
  engine(on)
  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'install raurfang/y', ...TYPED })

  expect(reply.text).toBe('raurfang/y did not pass the check: the index lists files the look does not use: scenes/extra.svg')
  expect(fake.writes).toEqual([])
})
