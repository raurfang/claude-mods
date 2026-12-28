import { expect, mock, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { stripFor, timeRun } from '../hooks/lib/work-row'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { STRIPS } from '../hooks/looks/strips.generated'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

const NOW = new Date(2026, 10, 22, 9, 4, 30).getTime()
const TURN = { text: 'hi', turnId: 'turn-1' }
const DONE = { turnId: 'turn-1', text: 'done', reason: 'answer' }
const WORDS = 'Checking the branch'

// The app beneath the mod: the words of the row, the turn and whether Claude works.
function app(on: any, status = 'idle') {
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: unknown, e: any) => ({ text: e.text }))
  on('session.info', () => ({ value: { state: { status } } }))
  on('ui.render', { component: 'Spinner' }, ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)

    return <Text>{e.props.message ?? e.props.word}</Text>
  })

  return mock.clock(on, { now: NOW })
}

// The row from left to right: `svg` for the strip, then each text.
async function row($: any, surface = 'desktop', message: string | null = null) {
  const ui = await $.ui.mount({
    plugin: 'looks',
    component: 'Spinner',
    requestId: 'main',
    surface,
    props: { word: WORDS, message, suffix: '…', mode: 'thinking' },
  })
  const strip = await ui.find({ type: 'Svg' })
  const texts = (await ui.findAll({ type: 'Text' })).map((text: any) => text.text)

  await ui.unmount()

  return { strip: strip?.props, texts }
}

test('every scene of the bundled looks has a strip, and every strip a scene', async () => {
  const scenes = Object.entries(BUNDLED).flatMap(([id, { look }]) => Object.keys(look.scenes ?? {}).map(scene => `${id}/${scene}`))

  expect(Object.keys(STRIPS).sort()).toEqual(scenes.sort())
  expect(stripFor(sceneKey('night-drive', 'drive'))).toBe(STRIPS['night-drive/drive'])
  expect(stripFor(sceneKey('someone/harbor', 'main'))).toBe(undefined)
})

test('a strip has the size of the row, colours for both modes, and stands under Reduce Motion', async () => {
  for (const [name, source] of Object.entries(STRIPS)) {
    expect(`${name} ${source.includes(' width="112" height="18" viewBox="0 0 112 18"')}`).toBe(`${name} true`)
    expect(`${name} ${source.includes('@media (prefers-color-scheme:dark)')}`).toBe(`${name} true`)
    expect(`${name} ${source.includes('@media (prefers-reduced-motion:reduce){*{animation:none!important}}')}`).toBe(`${name} true`)
    // SMIL would move under Reduce Motion too.
    expect(`${name} ${/<(?:animate|set)/.test(source)}`).toBe(`${name} false`)
  }
})

test('the time is in seconds, then minutes and hours', async () => {
  expect([0, 9, 59, 60, 65, 754, 3_600, 3_725].map(timeRun)).toEqual(['0s', '9s', '59s', '1m 0s', '1m 5s', '12m 34s', '1h 0m 0s', '1h 2m 5s'])
})

test('the row shows the strip, the seconds and then the words, and counts with the same strip', async ($, on) => {
  const clock = app(on)
  fakeStore(on, { current: 'night-drive-vector' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  const first = await row($)

  expect(first.texts).toEqual(['0s', WORDS])
  expect(first.strip).toMatchObject({ source: STRIPS['night-drive-vector/drive'], alt: 'Claude is working', width: 112, height: 18 })
  await clock.advance(65_000)
  const later = await row($)

  expect(later.texts).toEqual(['1m 5s', WORDS])
  expect(later.strip?.source).toBe(first.strip?.source)
})

test('only the desktop row of a look with a strip changes', async ($, on) => {
  app(on)
  fakeStore(on, { current: 'factory-floor' })
  fakeFs(on)
  engine(on)
  // Before a look is on screen.
  expect(await row($)).toEqual({ strip: undefined, texts: [WORDS] })
  await $.session.start(START)
  await $.turn.start(TURN)

  expect((await row($)).strip === undefined).toBe(false)
  for (const surface of ['terminal', 'vscode']) {
    expect(await row($, surface)).toEqual({ strip: undefined, texts: [WORDS] })
  }
  // The app's own text for a state, such as a retry.
  expect(await row($, 'desktop', 'Retrying')).toEqual({ strip: undefined, texts: ['Retrying'] })
})

test('a switch in the middle of a turn changes the strip and keeps the count', async ($, on) => {
  const clock = app(on)
  fakeStore(on, { current: 'night-transit' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  await clock.advance(7_000)
  await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  const { strip, texts } = await row($)

  expect(strip?.source).toBe(STRIPS['candy-console/desk'])
  expect(texts).toEqual(['7s', WORDS])
})

test('a subagent neither starts the count again nor ends it', async ($, on) => {
  const clock = app(on)
  fakeStore(on, { current: 'datamatics' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  await clock.advance(5_000)
  await $.turn.start({ ...TURN, turnId: 'sub-1', agentId: 'a1' })
  await clock.advance(5_000)
  await $.turn.complete({ ...DONE, turnId: 'sub-1', agentId: 'a1' } as any)
  await clock.advance(5_000)

  expect((await row($)).texts).toEqual(['15s', WORDS])
})

test('the count ends with the turn and the next one starts at zero', async ($, on) => {
  const clock = app(on)
  fakeStore(on, { current: 'breadboard' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  await clock.advance(5_000)
  await $.turn.complete(DONE as any)
  await clock.advance(5_000)

  expect((await row($)).texts).toEqual([WORDS])
  await $.turn.start({ ...TURN, turnId: 'turn-2' })
  await clock.advance(2_000)
  expect((await row($)).texts).toEqual(['2s', WORDS])
})

test('nothing is written while no row shows a strip, and a row that comes late has the right time', async ($, on) => {
  const clock = app(on)
  let writes = 0
  on('state.set', { plugin: 'looks', key: 'turn' }, (_: unknown, e: any, next: any) => {
    writes++

    return next(e)
  })
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  await row($, 'terminal')
  const started = writes
  await clock.advance(5_000)

  expect(writes).toBe(started)
  expect((await row($)).texts).toEqual(['5s', WORDS])
  await clock.advance(2_000)
  expect(writes).toBe(started + 2)
})

// Digits differ in width, and the words after them should not move with every second.
test('the seconds have a place as wide as their text is long', async ($, on) => {
  const clock = app(on)
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.turn.start(TURN)
  await clock.advance(65_000)
  const ui = await $.ui.mount({
    plugin: 'looks',
    component: 'Spinner',
    requestId: 'main',
    surface: 'desktop',
    props: { word: WORDS, message: null, suffix: '…', mode: 'thinking' },
  })
  const boxes = await ui.findAll({ type: 'Box' })

  expect(boxes.map((box: any) => [box.props.width, box.props.flexShrink])).toEqual([
    [undefined, undefined],
    ['1m 5s'.length, 0],
  ])
  await ui.unmount()
})

// A reload of the mod loses its timer and keeps $.state.
function leftOver(on: any) {
  let value: unknown = { shape: 'turn-1', value: { since: NOW - 42_000, seconds: 42 } }
  let version = 1

  on('state.get', { plugin: 'looks', key: 'turn' }, () => ({ value: { value, version } }))
  on('state.set', { plugin: 'looks', key: 'turn' }, (_: unknown, e: any) => {
    value = e.value
    version++

    return { value: { isSet: true, version } }
  })
}

test('a reload in the middle of a turn goes on counting', async ($, on) => {
  const clock = app(on, 'busy')
  leftOver(on)
  fakeStore(on, { current: 'winter-cottage' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await clock.advance(3_000)

  expect((await row($)).texts).toEqual(['45s', WORDS])
})

test('a count left by a turn that is over goes away', async ($, on) => {
  app(on)
  leftOver(on)
  fakeStore(on, { current: 'winter-cottage' })
  fakeFs(on)
  engine(on)
  // Nothing tells the row that the turn is over until the mod starts.
  await $.command.run({ command: 'look', args: 'winter-cottage', ...TYPED })
  expect((await row($)).texts).toEqual(['42s', WORDS])
  await $.session.start(START)

  expect((await row($)).texts).toEqual([WORDS])
})
