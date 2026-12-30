import { expect, mock, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { fakeLibrary, installedFiles } from './fake-library'
import { aMoment, engine, fakeState, fakeStore, holdTheme, START, TYPED } from './harness'

const ROOT = '/Users/x/.claude/looks'
// The bundled Night Drive's own version, which the fake library serves it at.
const NIGHT_DRIVE = BUNDLED['night-drive']?.look.version ?? ''
const AT = '2026-11-21T10:00:00.000Z'

function lockOf(files: Map<string, string>): Record<string, any> {
  return JSON.parse(files.get(`${ROOT}/lock.json`) ?? '{}')
}

function seeded(lock: Record<string, { version: string; source: 'library' | 'local' }>): Map<string, string> {
  const files = new Map<string, string>()
  const full: Record<string, unknown> = {}

  for (const [ref, { version, source }] of Object.entries(lock)) {
    const [author = '', id = ''] = ref.split('/')
    const bundledId = id === 'tide' ? 'night-drive' : id

    for (const [path, text] of installedFiles(ROOT, bundledId, version, author)) {
      files.set(path.replace(`/${bundledId}/`, `/${id}/`), id === 'tide' ? text.replace('"id": "night-drive"', '"id": "tide"') : text)
    }
    full[ref] = { version, files: {}, installedAt: AT, source }
  }
  files.set(`${ROOT}/lock.json`, JSON.stringify(full))

  return files
}

test('/look update re-installs only looks with a newer version, by semver, and skips local ones', async ($, on) => {
  // The library copy serves what the mod bundles, so this version is up to date.
  const current = BUNDLED['candy-console']?.look.version ?? ''

  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, {
    files: seeded({
      'raurfang/night-drive': { version: '1.9.0', source: 'library' },
      'raurfang/candy-console': { version: current, source: 'library' },
      'friend/tide': { version: '1.0.0', source: 'local' },
    }),
  })

  await fakeLibrary(on, { versions: { 'raurfang/night-drive': '1.10.0' } })
  engine(on)
  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'update', ...TYPED })).text ?? ''
  const lock = lockOf(fake.files)

  expect(text.includes('Updated Night Drive 1.9.0 -> 1.10.0')).toBe(true)
  expect(text.includes('1 already current')).toBe(true)
  expect(text.includes('friend/tide skipped (local)')).toBe(true)
  expect(lock['raurfang/night-drive'].version).toBe('1.10.0')
  expect(lock['raurfang/candy-console'].version).toBe(current)
  expect(lock['friend/tide'].source).toBe('local')
  expect(fake.writes.some(path => path.includes('/candy-console/'))).toBe(false)
})

test('updating the look on screen applies it again and keeps it current', async ($, on) => {
  mock.clock(on)
  const store = fakeStore(on, { current: 'raurfang/night-drive' })

  fakeFs(on, { files: seeded({ 'raurfang/night-drive': { version: '1.0.0', source: 'library' } }) })
  await fakeLibrary(on, { versions: { 'raurfang/night-drive': '1.1.0' } })
  const session = engine(on)

  await $.session.start(START)
  expect(session.lastScene()).toBe(sceneKey('raurfang/night-drive', 'drive'))
  const before = session.themes.length
  const text = (await $.command.run({ command: 'look', args: 'update raurfang/night-drive', ...TYPED })).text ?? ''

  expect(text.includes('Updated Night Drive 1.0.0 -> 1.1.0')).toBe(true)
  expect(session.themes.length).toBe(before + 1)
  expect(store.get('current')).toBe('raurfang/night-drive')
})

test('an update of the look on screen does not bring it back over one chosen meanwhile', async ($, on) => {
  mock.clock(on)
  const hold = holdTheme(sceneKey('candy-console', 'desk'))

  fakeStore(on, { current: 'raurfang/night-drive' })
  fakeFs(on, { files: seeded({ 'raurfang/night-drive': { version: '1.0.0', source: 'library' } }) })
  await fakeLibrary(on, { versions: { 'raurfang/night-drive': '1.1.0' } })
  const session = engine(on, hold.waits)
  const state = fakeState(on)

  await $.session.start(START)
  const chosen = $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  await hold.isHeld
  const updated = $.command.run({ command: 'look', args: 'update raurfang/night-drive', ...TYPED })
  await aMoment(updated)
  hold.release()
  await Promise.all([chosen, updated])

  const key = sceneKey('candy-console', 'desk')
  expect([session.lastScene(), state.valueOf('scene').value.key]).toEqual([key, key])
})

test('/look update on a ref that is not installed says so', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  fakeFs(on)
  await fakeLibrary(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'update someone/x', ...TYPED })).text).toBe('someone/x is not installed.')
})

test('/look remove drops the lockfile entry and leaves the files', async ($, on) => {
  fakeStore(on)
  const fake = fakeFs(on, { files: seeded({ 'raurfang/night-drive': { version: '1.0.0', source: 'library' } }) })

  engine(on)
  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'remove raurfang/night-drive', ...TYPED })).text

  expect(text).toBe(
    `Removed Night Drive from the list. Its files are still in ${ROOT}/raurfang/night-drive; delete that folder to free the space.`,
  )
  expect(lockOf(fake.files)).toEqual({})
  expect(fake.writes).toEqual([`${ROOT}/lock.json`])
  expect(fake.files.has(`${ROOT}/raurfang/night-drive/look.json`)).toBe(true)
})

test('removing the look on screen switches to Pixel Almanac and says so', async ($, on) => {
  const store = fakeStore(on, { current: 'raurfang/night-drive' })

  fakeFs(on, { files: seeded({ 'raurfang/night-drive': { version: '1.0.0', source: 'library' } }) })
  const session = engine(on)

  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'remove raurfang/night-drive', ...TYPED })).text ?? ''

  expect(text.includes('Switched to Pixel Almanac.')).toBe(true)
  expect(store.get('current')).toBe('pixel-almanac')
  expect(session.lastScene()?.startsWith('lk-')).toBe(true)
  expect(session.lastScene() === sceneKey('raurfang/night-drive', 'drive')).toBe(false)
})

test('a bundled look cannot be removed', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'remove night-drive', ...TYPED })).text).toBe(
    'night-drive is bundled with the mod and cannot be removed.',
  )
})

test('an update whose writes stop partway is recorded, reported, refused at load and finished by a rerun', async ($, on) => {
  mock.clock(on)
  const store = fakeStore(on, { current: 'raurfang/night-drive' })
  const fake = fakeFs(on, { files: seeded({ 'raurfang/night-drive': { version: '1.0.0', source: 'library' } }) })

  await fakeLibrary(on, { versions: { 'raurfang/night-drive': '1.1.0' } })
  const session = engine(on)
  const scene = `${ROOT}/raurfang/night-drive/scenes/drive.svg`

  await $.session.start(START)
  fake.failWrites.add(scene)
  const failed = (await $.command.run({ command: 'look', args: 'update raurfang/night-drive', ...TYPED })).text ?? ''

  expect(failed.includes('ENOSPC')).toBe(true)
  expect(lockOf(fake.files)['raurfang/night-drive'].version).toBe('1.0.0')
  expect(lockOf(fake.files)['raurfang/night-drive'].pending).toBe('1.1.0')
  const listed = (await $.command.run({ command: 'look', args: '', ...TYPED })).text ?? ''

  expect(listed.includes('raurfang/night-drive (the install of 1.1.0 stopped partway; /look install raurfang/night-drive finishes it)')).toBe(true)
  // The next session does not draw the mixed files.
  await $.session.start(START)
  expect(session.statuses.at(-1)).toBe(
    'looks: raurfang/night-drive did not load: the install of 1.1.0 stopped partway; /look install raurfang/night-drive finishes it',
  )
  fake.failWrites.clear()
  const rerun = (await $.command.run({ command: 'look', args: 'update raurfang/night-drive', ...TYPED })).text ?? ''

  expect(rerun.includes('Updated Night Drive 1.0.0 -> 1.1.0')).toBe(true)
  expect(lockOf(fake.files)['raurfang/night-drive'].pending).toBe(undefined)
  expect(store.get('current')).toBe('raurfang/night-drive')
})

test('a first install whose writes stop partway says how to finish it', async ($, on) => {
  mock.clock(on)
  fakeStore(on)
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })

  await fakeLibrary(on)
  engine(on)
  await $.session.start(START)
  fake.failWrites.add(`${ROOT}/raurfang/night-drive/scenes/drive.svg`)
  const text = (await $.command.run({ command: 'look', args: 'install raurfang/night-drive', ...TYPED })).text ?? ''

  expect(text.startsWith(`The install of raurfang/night-drive ${NIGHT_DRIVE} stopped partway: `)).toBe(true)
  expect(text.endsWith('/look install raurfang/night-drive finishes it.')).toBe(true)
  expect(lockOf(fake.files)['raurfang/night-drive'].pending).toBe(NIGHT_DRIVE)
})
