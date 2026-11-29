import { expect, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, seasonOn, START, TYPED } from './harness'

function backdrop(scene: string, surface: 'desktop' | 'mobile') {
  return {
    plugin: 'looks',
    component: 'Backdrop',
    surface,
    props: { scene, plugin: 'looks', glass: { blur: 0, opacity: 0 } },
  } as const
}

test('a session with nothing stored shows Pixel Almanac in the season of today', async ($, on) => {
  fakeStore(on)
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  expect(session.lastScene()).toBe(sceneKey('pixel-almanac', seasonOn(new Date())))
})

test('a session with night-drive stored shows Night Drive', async ($, on) => {
  const store = fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  expect(session.lastScene()).toBe(sceneKey('night-drive', 'drive'))
})

test('a stored look that is gone falls back to Pixel Almanac, says why, and stays stored', async ($, on) => {
  const store = fakeStore(on, { current: 'someone/gone' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  expect(session.lastScene()).toBe(sceneKey('pixel-almanac', seasonOn(new Date())))
  expect(session.statuses.at(-1)?.startsWith('looks: someone/gone did not load:')).toBe(true)
  expect(store.get('current')).toBe('someone/gone')
})

test('the Backdrop draws the applied scene, painted by the shader on desktop only', async ($, on) => {
  const store = fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  const key = session.lastScene() ?? ''
  const source = BUNDLED['candy-console']?.scenes['scenes/desk.svg']

  const desktop = await $.ui.mount(backdrop(key, 'desktop'))
  expect((await desktop.drawn()).type).toBe('Shader')
  expect((await desktop.find({ type: 'Svg' }))?.props.source).toBe(source)
  await desktop.unmount()

  const mobile = await $.ui.mount(backdrop(key, 'mobile'))
  expect((await mobile.drawn()).type).toBe('Svg')
  expect((await mobile.find({ type: 'Svg' }))?.props.source).toBe(source)
  await mobile.unmount()
})

test('the Backdrop leaves a scene that is not the applied one to the engine', async ($, on) => {
  const store = fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start(START)
  const ui = await $.ui.mount(backdrop('someone-elses-scene', 'desktop'))

  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('switching applies the look, stores it, names the look on screen before, and never sets config', async ($, on) => {
  const store = fakeStore(on, { current: 'someone/gone' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  const before = session.themes.length
  const reply = await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })

  expect(reply.text?.includes('(was Pixel Almanac)')).toBe(true)
  expect(reply.text?.includes('/look pixel-almanac goes back')).toBe(true)
  expect(store.get('current')).toBe('candy-console')
  expect(session.themes.length).toBe(before + 1)
  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  expect(session.configSets).toEqual([])
})

test('switching to a look that does not load changes nothing', async ($, on) => {
  const store = fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  const before = session.themes.length

  await $.command.run({ command: 'look', args: 'nope', ...TYPED })
  expect(store.get('current')).toBe('night-drive')
  expect(session.themes.length).toBe(before)
})
