import { expect, test } from 'claude-code/testing'

import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

const ROOT = '/Users/x/.claude/looks'

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))

  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

// A hand-copied look folder: Night Drive's files as someone/harbor.
function harborFiles(): Map<string, string> {
  const night = BUNDLED['night-drive']
  const look = { ...night?.look, author: 'someone', id: 'harbor', name: 'Harbor' }

  return new Map([
    [`${ROOT}/someone/harbor/look.json`, JSON.stringify(look, null, 2)],
    [`${ROOT}/someone/harbor/scenes/drive.svg`, night?.scenes['scenes/drive.svg'] ?? ''],
  ])
}

function lockText(lock: Record<string, unknown>): string {
  return JSON.stringify(lock)
}

const ENTRY = { version: '1.0.0', files: {}, installedAt: '2026-11-21T10:00:00.000Z' }

test('/look lists bundled and installed looks, marks the one on screen and local ones, and repeats a load failure', async ($, on) => {
  fakeStore(on, { current: 'someone/gone' })
  fakeFs(on, {
    files: new Map([
      [`${ROOT}/lock.json`, lockText({ 'someone/harbor': { ...ENTRY, source: 'library' }, 'friend/tide': { ...ENTRY, source: 'local' } })],
    ]),
  })
  engine(on)
  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: '', ...TYPED })).text ?? ''

  for (const id of ['night-drive', 'night-drive-vector', 'candy-console']) {
    expect(text.includes(`  ${id}`)).toBe(true)
  }
  expect(text.includes('* pixel-almanac')).toBe(true)
  expect(text.includes('  someone/harbor')).toBe(true)
  expect(text.includes('  friend/tide (local)')).toBe(true)
  expect(text.includes('someone/harbor (local)')).toBe(false)
  expect(text.includes('looks: someone/gone did not load:')).toBe(true)
})

test('/look night-drive switches and says how to go back', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })).text).toBe(
    'Switched to Night Drive (was Pixel Almanac). /look pixel-almanac goes back.',
  )
})

test('/look on the look on screen says so', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  const before = session.themes.length

  expect((await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })).text).toBe('Night Drive is already the look.')
  expect(session.themes.length).toBe(before)
})

test('/look on a hand-copied folder checks it, records it as local and switches', async ($, on) => {
  const store = fakeStore(on)
  const fake = fakeFs(on, { files: harborFiles() })
  const session = engine(on)

  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'someone/harbor', ...TYPED })).text ?? ''
  const lock = JSON.parse(fake.files.get(`${ROOT}/lock.json`) ?? '{}')

  expect(text.startsWith('Switched to Harbor (was Pixel Almanac).')).toBe(true)
  expect(text.endsWith('Added as a local look; /look install someone/harbor gets updates from the library.')).toBe(true)
  expect(lock['someone/harbor'].source).toBe('local')
  expect(lock['someone/harbor'].version).toBe(BUNDLED['night-drive']?.look.version)
  expect(lock['someone/harbor'].files).toEqual({
    'look.json': await sha256(fake.files.get(`${ROOT}/someone/harbor/look.json`) ?? ''),
    'scenes/drive.svg': await sha256(fake.files.get(`${ROOT}/someone/harbor/scenes/drive.svg`) ?? ''),
  })
  expect(store.get('current')).toBe('someone/harbor')
  expect(session.themes.at(-1)?.colors?.label).toBe('Harbor')
})

test('a hand-copied folder that fails the check is not recorded', async ($, on) => {
  const files = harborFiles()

  files.set(`${ROOT}/someone/harbor/scenes/drive.svg`, '<svg><image/></svg>')
  const fake = fakeFs(on, { files })

  fakeStore(on)
  engine(on)
  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'someone/harbor', ...TYPED })).text ?? ''

  expect(text.startsWith('someone/harbor did not pass the check:')).toBe(true)
  expect(fake.files.has(`${ROOT}/lock.json`)).toBe(false)
})

test('a stored installed ref loads only with a lockfile entry', async ($, on) => {
  fakeStore(on, { current: 'someone/harbor' })
  fakeFs(on, { files: harborFiles() })
  const session = engine(on)

  await $.session.start(START)
  expect(session.statuses.at(-1)).toBe('looks: someone/harbor did not load: someone/harbor is not installed')
})

test('/look on an installed ref with neither entry nor folder says how to fetch it', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'someone/harbor', ...TYPED })).text).toBe(
    'someone/harbor is not installed. /look install someone/harbor fetches it.',
  )
})

test('/look with words that are no ref gives the usage', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  engine(on)
  await $.session.start(START)

  expect((await $.command.run({ command: 'look', args: 'Bad Ref', ...TYPED })).text?.startsWith('Usage: /look')).toBe(true)
})

test('/look pixel-almanac clears a stored look that fails to load, though Pixel Almanac is on screen', async ($, on) => {
  const store = fakeStore(on, { current: 'someone/gone' })

  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  const reply = await $.command.run({ command: 'look', args: 'pixel-almanac', ...TYPED })

  expect(reply.text?.startsWith('Switched to Pixel Almanac')).toBe(true)
  expect(store.get('current')).toBe('pixel-almanac')
  expect(session.statuses.at(-1)).toBe(undefined)
})

// A hand-copied Harbor with one file given as bytes, run through /look someone/harbor.
async function copiedWith($: any, on: any, file: string, bytes: Uint8Array) {
  const files = harborFiles()

  files.delete(`${ROOT}/someone/harbor/${file}`)
  const fake = fakeFs(on, { files, raw: new Map([[`${ROOT}/someone/harbor/${file}`, bytes]]) })

  fakeStore(on)
  engine(on)
  await $.session.start(START)
  const text = (await $.command.run({ command: 'look', args: 'someone/harbor', ...TYPED })).text ?? ''

  return { text, fake }
}

const BOM = [0xef, 0xbb, 0xbf]

test('a hand-copied look.json that starts with a byte-order mark is refused', async ($, on) => {
  const look = harborFiles().get(`${ROOT}/someone/harbor/look.json`) ?? ''
  const { text, fake } = await copiedWith($, on, 'look.json', new Uint8Array([...BOM, ...new TextEncoder().encode(look)]))

  expect(text).toBe('someone/harbor did not pass the check: look.json: starts with a byte-order mark; save it as UTF-8 without one')
  expect(fake.files.has(`${ROOT}/lock.json`)).toBe(false)
})

test('a hand-copied scene that is not valid UTF-8 is refused', async ($, on) => {
  const scene = new TextEncoder().encode(harborFiles().get(`${ROOT}/someone/harbor/scenes/drive.svg`) ?? '')
  const { text, fake } = await copiedWith($, on, 'scenes/drive.svg', new Uint8Array([...scene.slice(0, 40), 0xff, ...scene.slice(40)]))

  expect(text).toBe('someone/harbor did not pass the check: scenes/drive.svg: not valid UTF-8')
  expect(fake.files.has(`${ROOT}/lock.json`)).toBe(false)
})

test('a hand-copied scene that starts with a byte-order mark is refused by the checker', async ($, on) => {
  const scene = new TextEncoder().encode(harborFiles().get(`${ROOT}/someone/harbor/scenes/drive.svg`) ?? '')
  const { text, fake } = await copiedWith($, on, 'scenes/drive.svg', new Uint8Array([...BOM, ...scene]))

  expect(text).toBe(
    'someone/harbor did not pass the check: scenes.drive: starts with a byte-order mark; save the file as UTF-8 without one',
  )
  expect(fake.files.has(`${ROOT}/lock.json`)).toBe(false)
})
