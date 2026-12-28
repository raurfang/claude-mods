import { expect, mock, test } from 'claude-code/testing'

import { clockRule } from '../hooks/lib/clock'
import { sceneKey } from '../hooks/lib/scene-key'
import { carried, drawnSource, TAP_MARK, tapped } from '../hooks/lib/tap'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { register } from '../hooks/register'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

const DESK = sceneKey('candy-console', 'desk')
const BOARD = sceneKey('breadboard', 'board')
const WINTER = sceneKey('pixel-almanac', 'winter')
const STILL = { key: '', source: '', alt: '', shader: null, taps: 0, since: 0, ran: 0, isStopped: false, isWaiting: false }

function click(scene: string, x: number, y: number, surface: 'desktop' | 'mobile' = 'desktop') {
  return { surface, component: 'Backdrop', requestId: 'test', scene, type: 'click', x, y } as const
}

// The kit raises no ui.pointer and gives a test no $.state, so the scene's state is held here:
// beneath the plugin for what it draws, and on the $ of the pointer hook that it registered.
function pointer(on: any) {
  let value: unknown
  let version = 0
  const write = (next: unknown) => {
    value = next
    version++

    return { isSet: true, version }
  }

  on('state.get', { plugin: 'looks', key: 'scene' }, () => ({ value: { value, version } }))
  on('state.set', { plugin: 'looks', key: 'scene' }, ($: any, e: any) => ({ value: write(e.value) }))

  return async (e: ReturnType<typeof click>) => {
    const hooks: ((...args: any[]) => unknown)[] = []

    register(((event: string, ...rest: any[]) => event === 'ui.pointer' && hooks.push(rest.at(-1))) as any, {} as any)
    expect(hooks.length).toBe(1)
    const $ = { state: { get: async () => ({ value, version }), set: async (_: unknown, next: unknown) => write(next) } }

    expect(await hooks[0]?.($, e, async () => ({}))).toEqual({})
  }
}

async function drawn($: any, scene: string) {
  const ui = await $.ui.mount({
    plugin: 'looks',
    component: 'Backdrop',
    surface: 'desktop',
    props: { scene, plugin: 'looks', glass: { blur: 0, opacity: 0 } },
  })
  const shader = await ui.find({ type: 'Shader' })
  const svg = await ui.find({ type: 'Svg' })

  await ui.unmount()

  return { flip: shader?.props.values?.flip, source: svg?.props.source }
}

test('a click on the lamp flips it, a second flips it back, and the scene stays', async ($, on) => {
  fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  engine(on)
  const tap = pointer(on)
  await $.session.start(START)
  const source = BUNDLED['candy-console']?.scenes['scenes/desk.svg']

  expect(await drawn($, DESK)).toEqual({ flip: 0, source })
  await tap(click(DESK, 0.92, 0.72))
  expect(await drawn($, DESK)).toEqual({ flip: 1, source })
  await tap(click(DESK, 0.92, 0.72))
  expect(await drawn($, DESK)).toEqual({ flip: 0, source })
})

test('a click off the lamp, on mobile, or on an older scene does nothing', async ($, on) => {
  fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  engine(on)
  const tap = pointer(on)
  await $.session.start(START)

  await tap(click(DESK, 0.2, 0.72))
  await tap(click(DESK, 0.92, 0.2))
  await tap(click(DESK, 0.92, 0.72, 'mobile'))
  await tap(click('older', 0.92, 0.72))
  expect((await drawn($, DESK)).flip).toBe(0)
})

test('the look already on screen, applied again, keeps the lamp and the motion as they are', async ($, on) => {
  // Keep in the browse pane and a reload of the mod do this.
  fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  engine(on)
  const tap = pointer(on)
  await $.session.start(START)
  await tap(click(DESK, 0.92, 0.72))
  await $.session.start(START)

  expect((await drawn($, DESK)).flip).toBe(1)
  const old = { ...STILL, key: WINTER, source: 'a', taps: 1, since: 1_000, ran: 4 }
  const fresh = { ...STILL, key: WINTER, source: 'a', since: 9_000 }

  expect(carried(old, fresh)).toEqual(old)
  // A new drawing starts its animations over, so it needs the time up to now.
  expect(carried(old, { ...fresh, source: 'b' })).toEqual({ ...old, source: 'b', ran: 8 })
  expect(carried({ ...old, key: DESK }, fresh)).toEqual(fresh)
  expect(carried(null, fresh)).toEqual(fresh)
})

test('coming back to a look puts the lamp back', async ($, on) => {
  fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  engine(on)
  const tap = pointer(on)
  await $.session.start(START)
  await tap(click(DESK, 0.92, 0.72))
  await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })
  await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })

  expect((await drawn($, DESK)).flip).toBe(0)
})

// Each scene is 288 high, pinned bottom right and scaled to cover. The box of what answers in it.
const BOXES = [
  { name: 'the lamp', key: DESK, width: 1024, left: 973, right: 1016, top: 194, bottom: 250 },
  { name: 'the LED', key: BOARD, width: 1024, left: 1000, right: 1018, top: 172, bottom: 192 },
  { name: 'the snowman in his hat', key: WINTER, width: 512, left: 479, right: 510, top: 229, bottom: 262 },
]

for (const { name, key, width, left, right, top, bottom } of BOXES) {
  test(`${name} is inside its area at every window shape from 4:5 to 2:1`, async () => {
    for (const aspect of [4 / 5, 1, 4 / 3, 16 / 10, 16 / 9, 2]) {
      // Art pixels to a share of the window's height.
      const scale = Math.max(1 / 288, aspect / width)

      for (const sx of [left, right]) {
        for (const sy of [top, bottom]) {
          const hit = tapped({ ...STILL, key }, { scene: key, x: 1 - ((width - sx) * scale) / aspect, y: 1 - (288 - sy) * scale }, 0)

          expect(hit?.taps).toBe(1)
        }
      }
    }
  })
}

test('a click on the LED or the snowman shows the other state, and the motion carries on', async () => {
  for (const [id, scene] of [
    ['breadboard', 'board'],
    ['pixel-almanac', 'winter'],
  ] as const) {
    const key = sceneKey(id, scene)
    const source = BUNDLED[id]?.scenes[`scenes/${scene}.svg`] ?? ''
    const hit = { scene: key, x: 0.95, y: id === 'breadboard' ? 0.63 : 0.85 }
    const first = { ...STILL, key, source, since: 1_000 }

    expect(source.split(TAP_MARK).length).toBe(2)
    expect(source.includes('class="tap"')).toBe(true)
    // Every animation takes its delay from --t; one that did not would start over at a click.
    const own = source.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '')
    const used = new Set([...source.matchAll(/<(?:g|svg) class="([^"]+)"(?! style="animation-delay:calc)/g)].flatMap(([, names = '']) => names.split(' ')))

    for (const [, name = '', rule = ''] of own.matchAll(/\.([\w-]+)\{animation:([^}]*)\}/g)) {
      expect(`${name}: ${rule.includes('var(--t)') || !used.has(name)}`).toBe(`${name}: true`)
    }
    expect(/animation-delay:(?!calc\()/.test(source)).toBe(false)

    expect(drawnSource(first)).toBe(source)
    const once = tapped(first, hit, 13_340)
    const twice = tapped(once, hit, 21_000)

    expect(once === null ? '' : drawnSource(once)).toBe(source.replace(TAP_MARK, 'svg{--t:12.3s}.tap{display:inline}.rest{display:none}'))
    expect(twice === null ? '' : drawnSource(twice)).toBe(source.replace(TAP_MARK, 'svg{--t:20s}'))
  }
})

test('the LED stays out when the clock moves on a minute, and the pulses run on', async ($, on) => {
  const start = new Date(2026, 10, 22, 9, 4, 30).getTime()
  const clock = mock.clock(on, { now: start })

  fakeStore(on, { current: 'breadboard' })
  fakeFs(on)
  engine(on)
  const tap = pointer(on)
  await $.session.start(START)
  await tap(click(BOARD, 0.95, 0.63))
  await clock.advance(30_050)
  const { source } = await drawn($, BOARD)

  expect(source.includes(`${clockRule(new Date(2026, 10, 22, 9, 5))}`)).toBe(true)
  expect(source.includes('svg{--t:30.1s}.tap{display:inline}.rest{display:none}')).toBe(true)
})
