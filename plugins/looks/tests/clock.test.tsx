import { expect, mock, test } from 'claude-code/testing'

import { clockRule, msToNextMinute } from '../hooks/lib/clock'
import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

function backdrop(scene: string) {
  return {
    plugin: 'looks',
    component: 'Backdrop',
    surface: 'desktop',
    props: { scene, plugin: 'looks', glass: { blur: 0, opacity: 0 } },
  } as const
}

async function drawn($: any, key: string): Promise<{ source: string; alt: string } | undefined> {
  const ui = await $.ui.mount(backdrop(key))
  const svg = await ui.find({ type: 'Svg' })

  await ui.unmount()

  return svg === undefined ? undefined : { source: String(svg.props.source), alt: String(svg.props.alt) }
}

const BOARD = sceneKey('breadboard', 'board')
const AT_0904_30 = new Date(2026, 10, 22, 9, 4, 30).getTime()

test('the clock rule lights 09:05 on positions 0 to 3', async () => {
  expect(clockRule(new Date(2026, 10, 22, 9, 5))).toBe(
    '.s0a,.s0b,.s0c,.s0d,.s0e,.s0f,.s1a,.s1b,.s1c,.s1d,.s1f,.s1g,.s2a,.s2b,.s2c,.s2d,.s2e,.s2f,.s3a,.s3c,.s3d,.s3f,.s3g{display:inline}',
  )
  expect(clockRule(new Date(2026, 10, 22, 23, 59)).startsWith('.s0a,.s0b,.s0d,.s0e,.s0g,')).toBe(true)
})

test('the next tick lands just inside the next minute', async () => {
  expect(msToNextMinute(AT_0904_30)).toBe(30_050)
  expect(msToNextMinute(0)).toBe(60_050)
})

test('Breadboard draws the time it is applied at, says it in the alt text, and ticks at the minute', async ($, on) => {
  const clock = mock.clock(on, { now: AT_0904_30 })

  fakeStore(on, { current: 'breadboard' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  const first = await drawn($, BOARD)

  expect(first?.source.includes(clockRule(new Date(AT_0904_30)))).toBe(true)
  expect(first?.source.includes('/*clock*/')).toBe(false)
  expect(first?.alt.endsWith(' The clock reads 9:04.')).toBe(true)

  await clock.advance(30_050)
  const next = await drawn($, BOARD)

  expect(next?.source.includes(clockRule(new Date(2026, 10, 22, 9, 5)))).toBe(true)
  expect(next?.alt.endsWith(' The clock reads 9:05.')).toBe(true)

  await clock.advance(60_000)
  expect((await drawn($, BOARD))?.alt.endsWith(' The clock reads 9:06.')).toBe(true)
})

test('switching to Winter Cottage stops the clock from writing the scene', async ($, on) => {
  const clock = mock.clock(on, { now: AT_0904_30 })

  fakeStore(on, { current: 'breadboard' })
  fakeFs(on)
  engine(on)
  await $.session.start(START)
  await $.command.run({ command: 'look', args: 'winter-cottage', ...TYPED })
  await clock.advance(120_000)

  expect((await drawn($, sceneKey('winter-cottage', 'cottage')))?.source).toBe(BUNDLED['winter-cottage']?.scenes['scenes/cottage.svg'])
  expect(await drawn($, BOARD)).toBe(undefined)
})

test('a look with no clock never touches the clock', async ($, on) => {
  // No clock hook here: a $.clock call from the plugin would fail the session start or the switch.
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  expect((await drawn($, sceneKey('candy-console', 'desk')))?.source).toBe(BUNDLED['candy-console']?.scenes['scenes/desk.svg'])
})
