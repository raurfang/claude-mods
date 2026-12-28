import { expect, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { carried, drawnSource, paced, secondsRun, TAP_MARK, WORK_MARK } from '../hooks/lib/tap'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { register } from '../hooks/register'
import type { SceneState } from '../types'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

const FLOOR = sceneKey('factory-floor', 'floor')
const SOURCE = BUNDLED['factory-floor']?.scenes['scenes/floor.svg'] ?? ''
const SCENE: SceneState = { key: FLOOR, source: SOURCE, alt: '', shader: null, taps: 0, since: 1_000, ran: 0, isStopped: false }
// The looks that move only while Claude works, with the classes that their motion runs on.
const WORKING: Readonly<Record<string, string[]>> = {
  datamatics: ['col', 'field', 'sine'],
  'factory-floor': ['k0', 'k1', 'k2', 'k3', 'rd', 'ru', 't0', 't1', 't2', 't3'],
  'mushroom-desk': ['ff', 'gl', 'p'],
  'night-drive': ['g0', 'g1', 'g2', 'g3', 'twinkle'],
  'night-drive-vector': ['h', 'st', 'tw'],
  'night-transit': ['tr-green', 'tr-red'],
}
const STOPPED = '.work{display:none}.idle{display:inline}*{animation-play-state:paused!important}'

// The kit raises no session.state, so the hook the mod registered is called by hand, on a $ whose
// state is the one that the mod draws from.
function session(on: any) {
  let value: unknown
  let version = 0
  let writes = 0
  const write = (next: unknown) => {
    value = next
    version++
    writes++

    return { isSet: true, version }
  }

  on('state.get', { plugin: 'looks', key: 'scene' }, () => ({ value: { value, version } }))
  on('state.set', { plugin: 'looks', key: 'scene' }, ($: any, e: any) => ({ value: write(e.value) }))
  let state = { status: 'idle' }

  on('session.info', () => ({ value: { state } }))
  const hooks: ((...args: any[]) => unknown)[] = []

  register(((event: string, ...rest: any[]) => event === 'session.state' && hooks.push(rest.at(-1))) as any, {} as any)
  expect(hooks.length).toBe(1)
  const $ = { state: { get: async () => ({ value, version }), set: async (_: unknown, next: unknown) => write(next) } }

  return {
    writes: () => writes,
    turns: async (status: 'busy' | 'waiting' | 'idle') => {
      state = { status }
      expect(await hooks[0]?.($, { status }, async () => ({ status }))).toEqual({ status })
    },
  }
}

async function source($: any, scene: string): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'looks',
    component: 'Backdrop',
    surface: 'desktop',
    props: { scene, plugin: 'looks', glass: { blur: 0, opacity: 0 } },
  })
  const svg = await ui.find({ type: 'Svg' })

  await ui.unmount()

  return svg?.props.source ?? ''
}

test('the trains of Night Transit run while Claude works and stand otherwise', async ($, on) => {
  fakeStore(on, { current: 'night-transit' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  const map = sceneKey('night-transit', 'map')
  await $.session.start(START)

  expect(await source($, map)).toContain(STOPPED)
  await turns('busy')
  expect((await source($, map)).includes(STOPPED)).toBe(false)
  await turns('idle')
  expect(await source($, map)).toContain(STOPPED)
})

test('the road of Night Drive and of Night Drive Vector runs while Claude works and stands otherwise', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  await $.session.start(START)

  for (const id of ['night-drive', 'night-drive-vector']) {
    const drive = sceneKey(id, 'drive')
    await $.command.run({ command: 'look', args: id, ...TYPED })

    expect(await source($, drive)).toContain(STOPPED)
    await turns('busy')
    const going = await source($, drive)
    expect(going).toContain('<svg')
    expect(going.includes(STOPPED)).toBe(false)
    await turns('idle')
    expect(await source($, drive)).toContain(STOPPED)
  }
})

test('the press runs while Claude works, and stands while it waits for an answer or has none to do', async ($, on) => {
  fakeStore(on, { current: 'factory-floor' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  await turns('idle')
  await $.session.start(START)

  expect(await source($, FLOOR)).toContain(STOPPED)
  await turns('busy')
  expect((await source($, FLOOR)).includes(STOPPED)).toBe(false)
  await turns('waiting')
  expect(await source($, FLOOR)).toContain(STOPPED)
  await turns('busy')
  expect((await source($, FLOOR)).includes(STOPPED)).toBe(false)
  await turns('idle')
  expect(await source($, FLOOR)).toContain(STOPPED)
})

test('the lamp of Mushroom Desk is lit while Claude works and out otherwise', async ($, on) => {
  fakeStore(on, { current: 'mushroom-desk' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  const desk = sceneKey('mushroom-desk', 'desk')
  await $.session.start(START)

  // The lamp's light, the steam and the glow on the wall all carry the class that a stop hides.
  expect((await source($, desk)).split('class="work').length > 4).toBe(true)
  expect(await source($, desk)).toContain(STOPPED)
  await turns('busy')
  expect((await source($, desk)).includes(STOPPED)).toBe(false)
  await turns('waiting')
  expect(await source($, desk)).toContain(STOPPED)
})

test('a switch to Factory Floor in the middle of a turn finds the press running', async ($, on) => {
  fakeStore(on, { current: 'night-drive' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  await $.session.start(START)
  await turns('busy')
  await $.command.run({ command: 'look', args: 'factory-floor', ...TYPED })

  expect((await source($, FLOOR)).includes(STOPPED)).toBe(false)
  await turns('idle')
})

test('no other look is drawn anew when Claude starts or stops', async ($, on) => {
  fakeStore(on, { current: 'winter-cottage' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  await turns('idle')
  await $.session.start(START)

  for (const [id, look] of Object.entries(BUNDLED)) {
    for (const [file, text] of Object.entries(look.scenes)) {
      expect(`${id} ${file} ${text.includes(WORK_MARK)}`).toBe(`${id} ${file} ${id in WORKING}`)
      const scene = { ...SCENE, key: sceneKey(id, file.replace(/^scenes\/|\.svg$/g, '')), source: text }

      expect(paced(scene, false, 9_000) === scene).toBe(!(id in WORKING))
    }
  }
  const key = sceneKey('winter-cottage', 'cottage')
  const before = await source($, key)
  expect(before).toContain('<svg')
  await turns('busy')
  await turns('idle')
  expect(await source($, key)).toBe(before)
})

test('the motion stops where it is and goes on from there', async () => {
  const stopped = paced(SCENE, false, 13_300)
  if (stopped === null) {
    throw new Error('no scene')
  }

  expect(drawnSource(stopped)).toBe(SOURCE.replace(WORK_MARK, `svg{--t:12.3s}${STOPPED}`))
  // Nothing moves on while the press stands, a reload of the mod included.
  expect(secondsRun(stopped, 90_000)).toBe(12.3)
  expect(paced(stopped, false, 90_000) === stopped).toBe(true)
  expect(carried(stopped, { ...SCENE, since: 90_000 })).toEqual(stopped)
  expect(carried(stopped, { ...SCENE, source: 'b', since: 90_000 })).toEqual({ ...stopped, source: 'b' })

  const going = paced(stopped, true, 100_000)
  if (going === null) {
    throw new Error('no scene')
  }

  expect(drawnSource(going)).toBe(SOURCE.replace(WORK_MARK, 'svg{--t:12.3s}'))
  expect(secondsRun(going, 102_000)).toBe(14.3)
  expect(paced(null, true, 0)).toBe(null)
})

test('every motion takes its delay from the time the scene has worked', async () => {
  for (const [id, moving] of Object.entries(WORKING)) {
    const [text = ''] = Object.values(BUNDLED[id]?.scenes ?? {})

    expect(text.split(WORK_MARK).length).toBe(2)
    expect(text.includes(TAP_MARK)).toBe(false)
    // What SMIL moves, no rule can hold.
    expect(/<(?:animate|set)/.test(text)).toBe(false)
    const own = text.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '')
    const classes = [...own.matchAll(/([^{}]+)\{animation:([^}]*)\}/g)].flatMap(([, names = '', rule = '']) =>
      names.split(',').map(name => ({ name: name.slice(1), rule })),
    )

    expect(classes.map(({ name }) => name).sort()).toEqual(moving)
    for (const { name, rule } of classes) {
      // In its own rule, in a rule for the delay alone, or on the element, which wins over both.
      const inline = [...text.matchAll(/ class="([^"]*)"[^>]*? style="[^"]*?animation-delay:([^";]*)/g)]
        .filter(([, names = '']) => names.split(' ').includes(name))
        .map(([, , delay = '']) => delay)
      const delays = inline.length > 0 ? inline : [own.match(new RegExp(`\\.${name}\\{animation-delay:([^}]*)\\}`))?.[1] ?? rule]

      expect(`${name}: ${delays.every(delay => delay.includes('var(--t)'))}`).toBe(`${name}: true`)
    }
  }
})

test('the press shows its rod up and its beacon out while it stands', async () => {
  expect(SOURCE.includes('class="idle"')).toBe(true)
  expect(SOURCE.includes('class="work"')).toBe(true)
  // The rod keeps the delay that brings it down on a crate: a delay on the element would undo it.
  expect(/class="r[ud]" style/.test(SOURCE)).toBe(false)
})

test('the sine of Datamatics keeps its wave while it stands and loses its samples', async () => {
  const [text = ''] = Object.values(BUNDLED.datamatics?.scenes ?? {})
  const sine = text.slice(text.indexOf('<g class="sine">'))

  expect(/^<g class="sine"><path [^>]*class="wave"\/><g class="work">(?:<rect [^>]*class="f-bright"\/>)+<\/g><\/g>/.test(sine)).toBe(true)
})

test('the pixel road never stands between two of its frames', async () => {
  const [text = ''] = Object.values(BUNDLED['night-drive']?.scenes ?? {})
  const seconds = Number(text.match(/animation:grid ([\d.]+)s/)?.[1])
  // Each frame shows for the first quarter of its loop, so one of them alone shows at any time.
  const starts = ['g0', 'g1', 'g2', 'g3'].map(name => Number(text.match(new RegExp(`\\.${name}\\{animation-delay:calc\\((-?[\\d.]+)s`))?.[1]))

  // The mod holds a scene at a whole tenth of a second.
  for (let tenth = 0; tenth < seconds * 10; tenth++) {
    const at = starts.map(start => ((((tenth / 10 - start) % seconds) + seconds) % seconds) / seconds)

    expect(`${tenth}: ${at.filter(share => share > 0.01 && share < 0.24).length}`).toBe(`${tenth}: 1`)
  }
})
