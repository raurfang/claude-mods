import { expect, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { aMoment, ended, engine, fakeState, fakeStore, holdTheme, publishedLooks, sceneOf, seasonOn, START, TYPED } from './harness'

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

test('the look on screen is published by its ref', async ($, on) => {
  const refs = publishedLooks(on)
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)

  await $.session.start(START)
  expect(refs).toEqual(['night-drive'])
  await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  expect(refs).toEqual(['night-drive', 'candy-console'])
})

test('the same look applied again writes nothing', async ($, on) => {
  const refs = publishedLooks(on)
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })
  await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })
  // /look answers for the look already on screen without applying it; a reload applies it again.
  await $.session.start(START)

  expect(session.themes.length).toBe(2)
  expect(refs).toEqual(['night-drive'])
})

test('a stored look that is gone publishes the one shown instead', async ($, on) => {
  const refs = publishedLooks(on)
  fakeStore(on, { current: 'someone/gone' })
  fakeFs(on)
  engine(on)

  await $.session.start(START)
  expect(refs).toEqual(['pixel-almanac'])
})

for (const reason of ['clear', 'resume'] as const) {
  test(`the look and its scene are back once a ${reason} has emptied the state`, async ($, on) => {
    fakeStore(on, { current: 'night-drive' })
    fakeFs(on)
    engine(on)
    const state = fakeState(on)

    await $.session.start(START)
    const scene = state.valueOf('scene')
    await $.session.end(ended(reason))
    // The state is emptied only when every mod is through with session.end, and this can come before.
    await $.session.state({ status: 'busy' })
    state.wipe()
    await $.session.state({ status: 'idle' })

    expect(state.valueOf('look')).toEqual({ ref: 'night-drive' })
    expect(state.valueOf('scene').value.key).toBe(scene.value.key)
  })
}

test('a look that cannot be put back after a clear is tried again at the next change of the session', async ($, on) => {
  let isRefused = false
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on, () => isRefused)
  const logs: string[] = []
  on('ui.log', (_: unknown, e: any) => {
    logs.push(e.text)

    return { value: undefined }
  })
  const state = fakeState(on)

  await $.session.start(START)
  await $.session.end(ended('clear'))
  state.wipe()
  isRefused = true
  await $.session.state({ status: 'idle' })
  expect(state.valueOf('look')).toBe(undefined)

  isRefused = false
  await $.session.state({ status: 'busy' })
  expect(state.valueOf('look')).toEqual({ ref: 'night-drive' })
  expect(logs.some(line => line.includes('tried again'))).toBe(true)
})

test('two changes of the session at once after a clear put the look back once', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)
  const state = fakeState(on)

  await $.session.start(START)
  await $.session.end(ended('clear'))
  state.wipe()
  await Promise.all([$.session.state({ status: 'busy' }), $.session.state({ status: 'idle' })])

  expect(state.valueOf('look')).toEqual({ ref: 'night-drive' })
  expect(session.themes.length).toBe(2)
})

test('while the state stands, a change of the session applies nothing again', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on)

  fakeState(on)
  await $.session.start(START)
  await $.session.state({ status: 'busy' })
  await $.session.end(ended('clear'))
  await $.session.state({ status: 'idle' })
  expect(session.themes.length).toBe(1)
})

test('turning the mod off takes the look back, and the next start publishes it again', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  const state = fakeState(on)

  await $.session.start(START)
  await $.session.end(ended('unload'))
  expect(state.valueOf('look')).toBe(null)
  await $.session.start(START)
  expect(state.valueOf('look')).toEqual({ ref: 'night-drive' })
})

test('of two looks applied at once, the later one is published last', async ($, on) => {
  const refs = publishedLooks(on)
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  // Breadboard asks for the time twice: for its first drawing, then to start its clock, which hangs here.
  let asked = 0
  let release = () => {}
  const held = new Promise<void>(resolve => {
    release = resolve
  })
  const isHeld = new Promise<void>(resolve => {
    on('clock.now', async () => {
      if (++asked === 2) {
        resolve()
        await held
      }

      return { value: 0 }
    })
  })
  on('clock.after', () => ({ value: undefined }))

  await $.session.start(START)
  const first = $.command.run({ command: 'look', args: 'breadboard', ...TYPED })
  await isHeld
  const second = $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  await aMoment(second)
  release()
  await Promise.all([first, second])

  expect(refs).toEqual(['night-drive', 'breadboard', 'candy-console'])
})

test('a second look while the first is still being applied: theme, scene and ref are all of the second', async ($, on) => {
  const hold = holdTheme(sceneKey('winter-cottage', 'cottage'))
  const store = fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on, hold.waits)
  const state = fakeState(on)

  await $.session.start(START)
  const first = $.command.run({ command: 'look', args: 'winter-cottage', ...TYPED })
  await hold.isHeld
  const second = $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  await aMoment(second)
  hold.release()
  await Promise.all([first, second])

  const key = sceneKey('candy-console', 'desk')
  expect([session.lastScene(), state.valueOf('scene').value.key, state.valueOf('look').ref, store.get('current')]).toEqual([key, key, 'candy-console', 'candy-console'])
})

test('/look back to the look on screen while another is still being applied goes back to it', async ($, on) => {
  const hold = holdTheme(sceneKey('winter-cottage', 'cottage'))
  const store = fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  const session = engine(on, hold.waits)
  const state = fakeState(on)

  await $.session.start(START)
  const away = $.command.run({ command: 'look', args: 'winter-cottage', ...TYPED })
  await hold.isHeld
  const back = $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  await aMoment(back)
  hold.release()
  await away

  expect((await back).text).toBe('Switched to Candy Console (was Winter Cottage). /look winter-cottage goes back.')
  expect([session.lastScene(), state.valueOf('look').ref, store.get('current')]).toEqual([sceneKey('candy-console', 'desk'), 'candy-console', 'candy-console'])
})

test('a look that fails to apply does not hold back the next', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  const session = engine(on, theme => sceneOf(theme) === sceneKey('winter-cottage', 'cottage'))
  const state = fakeState(on)

  await $.session.start(START)
  const [failed] = await Promise.all([
    $.command.run({ command: 'look', args: 'winter-cottage', ...TYPED }),
    $.command.run({ command: 'look', args: 'candy-console', ...TYPED }),
  ])

  expect(failed.text?.startsWith('/look failed:')).toBe(true)
  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  expect(state.valueOf('look')).toEqual({ ref: 'candy-console' })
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
