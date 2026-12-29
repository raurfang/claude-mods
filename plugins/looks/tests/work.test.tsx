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
const SCENE: SceneState = { key: FLOOR, source: SOURCE, alt: '', shader: null, taps: 0, since: 1_000, ran: 0, isStopped: false, isWaiting: false }
// The looks that move only while Claude works, with the classes that their motion runs on.
const WORKING: Readonly<Record<string, string[]>> = {
  datamatics: ['col', 'field', 'glow', 'sine'],
  'factory-floor': ['glow', 'k0', 'k1', 'k2', 'k3', 'rd', 'ru', 't0', 't1', 't2', 't3'],
  'mushroom-desk': ['ff', 'gl', 'glow', 'p'],
  'night-drive': ['g0', 'g1', 'g2', 'g3', 'glow', 'twinkle'],
  'night-drive-vector': ['glow', 'h', 'st', 'tw'],
  'night-transit': ['glow', 'tr-green', 'tr-red'],
}
// The scenes that move all the time and show that Claude waits by a rule at the mark. Candy Console's
// shader shows it instead.
const CALLING: readonly (readonly [string, string])[] = [
  ['breadboard', 'board'],
  ['pixel-almanac', 'spring'],
  ['pixel-almanac', 'summer'],
  ['pixel-almanac', 'autumn'],
  ['pixel-almanac', 'winter'],
  ['winter-cottage', 'cottage'],
  ['winter-cottage-painted', 'cottage'],
]
const CALLS = '.wait{display:inline}.calm{display:none!important}'
const STOPPED = '.work{display:none}.idle{display:inline}*{animation-play-state:paused!important}'
const WAITS = '.wait{display:inline}.glow{animation-play-state:running!important}'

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
  let state: { status: string; waitingFor?: string } = { status: 'idle' }

  on('session.info', () => ({ value: { state } }))
  const hooks: ((...args: any[]) => unknown)[] = []

  register(((event: string, ...rest: any[]) => event === 'session.state' && hooks.push(rest.at(-1))) as any, {} as any)
  expect(hooks.length).toBe(1)
  const $ = { state: { get: async () => ({ value, version }), set: async (_: unknown, next: unknown) => write(next) } }

  return {
    writes: () => writes,
    turns: async (status: 'busy' | 'waiting' | 'idle', waitingFor = 'input needed') => {
      state = status === 'waiting' ? { status, waitingFor } : { status }
      expect(await hooks[0]?.($, state, async () => ({ status }))).toEqual({ status })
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

for (const [id, name, what] of [
  ['night-transit', 'map', 'the signal of Night Transit is red'],
  ['factory-floor', 'floor', 'the beacon of Factory Floor is amber'],
  ['datamatics', 'field', 'Datamatics asks for input'],
  ['mushroom-desk', 'desk', 'the lamp of Mushroom Desk breathes'],
  ['night-drive', 'drive', 'Night Drive says PRESS START'],
  ['night-drive-vector', 'drive', 'Night Drive Vector says PRESS START'],
] as const) test(`${what} while Claude waits for the person, and only then`, async ($, on) => {
  fakeStore(on, { current: id })
  fakeFs(on)
  engine(on)
  const { turns, writes } = session(on)
  const key = sceneKey(id, name)
  const isShown = async () => (await source($, key)).includes(WAITS)
  await $.session.start(START)
  expect(await isShown()).toBe(false)

  for (const reason of ['input needed', 'permission prompt', 'goal proposal', 'sandbox request', 'worker request']) {
    await turns('busy')
    expect(await isShown()).toBe(false)
    await turns('waiting', reason)
    expect(await isShown()).toBe(true)
    // The rest stands meanwhile.
    expect(await source($, key)).toContain(STOPPED)
  }
  await turns('idle')
  expect(await isShown()).toBe(false)
  expect(await source($, key)).toContain(STOPPED)

  // A dialog that the person opened asks nothing of them.
  await turns('waiting', 'dialog open')
  expect(await isShown()).toBe(false)

  // On screen in the middle of a question, as after a reload of the mod.
  await turns('waiting')
  const before = writes()
  await $.session.start(START)
  expect(writes()).toBeGreaterThan(before)
  expect(await isShown()).toBe(true)
})

test('the signal has its red lamp, its glow and its green lamp', async () => {
  const [text = ''] = Object.values(BUNDLED['night-transit']?.scenes ?? {})

  expect(/<circle [^>]*class="f-red wait glow"\/>/.test(text)).toBe(true)
  expect(/<g class="wait"><circle [^>]*class="f-red"\/><\/g>/.test(text)).toBe(true)
  expect(/<g class="work"><circle [^>]*class="f-green"\/><\/g>/.test(text)).toBe(true)
})

test('the beacon has an amber light and a glow for a wait, over the glass that is dark while the press stands', async () => {
  const at = ['class="work"', 'class="idle"', 'class="wait glow"', 'class="wait"'].map(name => SOURCE.indexOf(name))

  expect(at.every(index => index > 0)).toBe(true)
  expect(at).toEqual([...at].sort((a, b) => a - b))
})

test('every scene hides its sign of a wait by a rule ahead of the mark, and Candy Console has none in its drawing', async () => {
  for (const [id, look] of Object.entries(BUNDLED)) {
    for (const [file, text] of Object.entries(look.scenes)) {
      const name = `${id} ${file}`
      const isDrawn = id !== 'candy-console'
      const hides = text.indexOf('.wait{display:none}')

      expect(`${name} ${/class="(?:[\w-]+ )*wait[ "]/.test(text)}`).toBe(`${name} ${isDrawn}`)
      expect(`${name} ${hides >= 0 && hides < text.indexOf(id in WORKING ? WORK_MARK : TAP_MARK)}`).toBe(`${name} ${isDrawn}`)
      // One of its parts moves on.
      expect(`${name} ${new RegExp(`class="(?:[\\w-]+ )*${id in WORKING ? 'glow' : 'call'}[ "]`).test(text)}`).toBe(`${name} ${isDrawn}`)
      const scene = { ...SCENE, key: sceneKey(id, file.replace(/^scenes\/|\.svg$/g, '')) }
      expect(`${name} ${paced(scene, 'wait', 9_000)?.isWaiting}`).toBe(`${name} true`)
    }
  }
})

test('a scene that moves all the time moves on while it shows that Claude waits', async () => {
  for (const [id, name] of CALLING) {
    const text = BUNDLED[id]?.scenes[`scenes/${name}.svg`] ?? ''
    const scene = { ...SCENE, key: sceneKey(id, name), source: text }

    expect(text.split(TAP_MARK).length).toBe(2)
    expect(paced(scene, 'work', 5_000) === scene).toBe(true)
    expect(paced(scene, 'rest', 5_000) === scene).toBe(true)
    const waiting = paced(scene, 'wait', 13_300)
    expect(waiting === null ? '' : drawnSource(waiting)).toBe(text.replace(TAP_MARK, `svg{--t:12.3s}${CALLS}`))
    // Nothing is drawn anew while it goes on waiting, and the motion has run meanwhile.
    expect(paced(waiting, 'wait', 20_000) === waiting).toBe(true)
    const after = paced(waiting, 'work', 21_000)
    expect(after === null ? '' : drawnSource(after)).toBe(text.replace(TAP_MARK, 'svg{--t:20s}'))

    // What a click did stays.
    const clicked = paced({ ...scene, taps: 1 }, 'wait', 13_300)
    expect(clicked === null ? '' : drawnSource(clicked)).toBe(
      text.replace(TAP_MARK, `svg{--t:12.3s}.tap{display:inline}.rest{display:none}${CALLS}`),
    )
    // Every animation takes its delay from --t: in its own rule, or on the element.
    const own = text.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '')
    const bare = new Set([...text.matchAll(/ class="([^"]+)"(?! style="animation-delay:calc)/g)].flatMap(([, names = '']) => names.split(' ')))

    for (const [, rule = ''] of own.matchAll(/([.][^{}]*\{[^{}]*animation:[^{}]*)\}/g)) {
      const [names = ''] = rule.split('{')
      const isCarried = rule.includes('var(--t)') || names.split(',').every(one => !bare.has(one.trim().slice(1)))

      expect(`${id} ${name} ${names} ${isCarried}`).toBe(`${id} ${name} ${names} true`)
    }
    expect(/animation-delay:(?!calc\()/.test(text)).toBe(false)
  }
})

test('the lamp of Candy Console breathes while Claude waits, and its drawing stays', async ($, on) => {
  fakeStore(on, { current: 'candy-console' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  const desk = sceneKey('candy-console', 'desk')
  const values = async () => {
    const ui = await $.ui.mount({
      plugin: 'looks',
      component: 'Backdrop',
      surface: 'desktop',
      props: { scene: desk, plugin: 'looks', glass: { blur: 0, opacity: 0 } },
    })
    const shader = await ui.find({ type: 'Shader' })
    await ui.unmount()

    return shader?.props.values
  }
  await $.session.start(START)
  const before = await source($, desk)

  expect(before).toBe(BUNDLED['candy-console']?.scenes['scenes/desk.svg'])
  expect(await values()).toEqual({ flip: 0, wait: 0 })
  await turns('busy')
  await turns('waiting')
  expect(await values()).toEqual({ flip: 0, wait: 1 })
  expect(await source($, desk)).toBe(before)
  await turns('waiting', 'dialog open')
  expect(await values()).toEqual({ flip: 0, wait: 0 })
})

test('the clock of Breadboard gives way to its word while Claude waits, and comes back', async ($, on) => {
  fakeStore(on, { current: 'breadboard' })
  fakeFs(on)
  engine(on)
  const { turns } = session(on)
  const board = sceneKey('breadboard', 'board')
  await $.session.start(START)
  const text = await source($, board)

  // Every segment of the time, and the colon, go; the unlit ones stay.
  expect([...text.matchAll(/class="seg calm s[0-3][a-g]"/g)].length).toBe(28)
  expect(text.includes('class="colon calm"')).toBe(true)
  expect(text.includes(CALLS)).toBe(false)
  await turns('waiting')
  expect(await source($, board)).toContain(CALLS)
  await turns('busy')
  expect((await source($, board)).includes(CALLS)).toBe(false)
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

test('the lamp of Mushroom Desk never looks out while Claude waits: it keeps two fifths of its light', async () => {
  const breath = /@keyframes glow\{(.*?\})\}/.exec(BUNDLED['mushroom-desk']?.scenes['scenes/desk.svg'] ?? '')?.[1] ?? ''
  const light = [...breath.matchAll(/opacity:([\d.]+)/g)].map((match) => Number(match[1]))

  expect(light.length).toBe(2)
  expect(Math.min(...light)).toBe(0.4)
  expect(Math.max(...light)).toBe(1)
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

      expect(paced(scene, 'rest', 9_000) === scene).toBe(!(id in WORKING))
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
  const stopped = paced(SCENE, 'rest', 13_300)
  if (stopped === null) {
    throw new Error('no scene')
  }

  expect(drawnSource(stopped)).toBe(SOURCE.replace(WORK_MARK, `svg{--t:12.3s}${STOPPED}`))
  // Nothing moves on while the press stands, a reload of the mod included.
  expect(secondsRun(stopped, 90_000)).toBe(12.3)
  expect(paced(stopped, 'rest', 90_000) === stopped).toBe(true)
  expect(carried(stopped, { ...SCENE, since: 90_000 })).toEqual(stopped)
  expect(carried(stopped, { ...SCENE, source: 'b', since: 90_000 })).toEqual({ ...stopped, source: 'b' })

  const going = paced(stopped, 'work', 100_000)
  if (going === null) {
    throw new Error('no scene')
  }

  expect(drawnSource(going)).toBe(SOURCE.replace(WORK_MARK, 'svg{--t:12.3s}'))
  expect(secondsRun(going, 102_000)).toBe(14.3)
  expect(paced(null, 'work', 0)).toBe(null)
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
