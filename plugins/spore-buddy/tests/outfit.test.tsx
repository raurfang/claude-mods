import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { FEELING_MS, mascotSvg, SOURCE_LIMIT, SPECIES } from '../hooks/pet/art'
import type { Mood, Outfit, RowSheet } from '../hooks/pet/art'
import { giftAt, stageFor } from '../hooks/pet/outfit'
import { COLUMNS, FIRST_COLUMN, CELL, TOP } from '../hooks/pet/place'
import { dressed, rectsOf } from '../hooks/pet/rows'
import type { Rect } from '../hooks/pet/rows'

type T = Parameters<TestBody>[0]
type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }

test('the first bow comes at 10 pets, the boots at 50, the crown at 100, and all stay on', () => {
  expect([0, 9, 10, 37, 49, 50, 99, 100, 5000].map(stageFor)).toEqual([0, 0, 1, 1, 1, 2, 2, 3, 3])
})

test('only the pet that earns a piece brings it', () => {
  expect([9, 10, 11, 50, 51, 100, 101].map(n => giftAt(n)?.thanks)).toEqual([
    undefined,
    'A bow! Thank you!',
    undefined,
    'Boots! Thank you!',
    undefined,
    'A crown! Thank you!',
    undefined,
  ])
})

test('every outfit of every species has a picture for each frame, within what the app takes', () => {
  for (const [species, { sheets, outfits }] of Object.entries(SPECIES)) {
    expect(outfits.length).toBe(3)
    for (const mood of Object.keys(sheets) as Mood[]) {
      const looks = [0, 1, 2, 3].map(outfit =>
        mood === 'cheer' || mood === 'sad'
          ? { pose: 'hop' as const, isAwake: true, feeling: mood, outfit }
          : mood === 'asleep' || mood === 'lantern-nap'
            ? { pose: mood === 'asleep' ? ('hop' as const) : ('lantern' as const), isAwake: false, outfit }
            : { pose: mood, isAwake: true, outfit },
      )
      const sources = looks.map(look => mascotSvg(species as keyof typeof SPECIES, look))
      expect(new Set(sources).size).toBe(4)
      expect(Math.max(...sources.map(s => s.length))).toBeLessThan(SOURCE_LIMIT)
      // One clock moves the pet and what it wears.
      expect(sources[3]?.match(/<animateTransform/g)?.length).toBe(1)
      for (const outfit of outfits) {
        expect(outfit[mood].order.length).toBe(sheets[mood].frames * 2)
      }
    }
  }
})

// What a list of rectangles paints, one colour a pixel (a tuck's half pixel lies under the next one).
function painted(rects: Rect[]): string {
  const px = new Map<number, string>()
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + Math.floor(r.width); x++) px.set(y * 96 + x, r.colour)
    }
  }

  return [...px].sort((a, b) => a[0] - b[0]).join()
}

const wornRects = (outfit: Outfit, picture: number) =>
  rectsOf(outfit, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(outfit.order[picture] ?? ''))

for (const species of Object.keys(SPECIES) as (keyof typeof SPECIES)[]) {
  test(`leaving out what the outfit covers changes no pixel of the ${species}`, () => {
    const { rows, outfits } = SPECIES[species]
    let saved = 0
    for (const mood of ['hop', 'lantern', 'sad'] as const) {
      const worn = outfits[2]?.[mood] as Outfit
      for (let i = 0; i < rows[mood].frames * 2; i += 3) {
        const all = [...rectsOf(rows[mood], i), ...wornRects(worn, i)]
        const kept = dressed(rows[mood], worn, i)
        expect(painted(kept)).toBe(painted(all))
        saved += all.length - kept.length
      }
    }
    expect(saved).toBeGreaterThan(0)
  })
}

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const
const BESIDE = (isWorking = true) =>
  ({
    plugin: 'spore-buddy',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    surface: 'desktop',
    props: { maxColumns: 24, floatRows: 10, floatColumns: 90, isWorking, view: {} },
  }) as const
const BAND = (surface: 'desktop' | 'terminal') =>
  ({
    plugin: 'spore-buddy',
    component: 'AbovePrompt',
    surface,
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: true,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const

function world(on: On, pets: number, model = 'claude-opus-5-5') {
  const store = new Map<string, unknown>([['pets', pets]])
  const toasts: string[] = []
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.toast', (_$, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('store.get', (_$, e) => ({ value: store.get(e.key) }) as never)
  on('store.set', (_$, e) => {
    store.set(e.key, e.value)

    return { value: undefined } as never
  })
  on('session.model', () => ({ value: model }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'spore-buddy' } }))
  on('tool.call', () => ({ result: { stdout: ' 5 pass\n 0 fail', stderr: '', interrupted: false } }) as never)
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })

  return { store, toasts }
}

const picture = (outfit: number, feeling?: 'cheer') =>
  mascotSvg('fly-agaric', { pose: 'hop', isAwake: true, feeling, outfit })

type Band = Pick<Awaited<ReturnType<T['ui']['mount']>>, 'press' | 'findAll' | 'drawn'>
const sourceOf = async (ui: Band) =>
  String((await ui.findAll({ type: 'Svg' })).find(s => String(s.props.alt).includes('mushroom-person'))?.props.source)
const press = (ui: Band) => ui.press({ key: 'pet' })

test('pets given before this version count: the pet wears its bow from the start', async ($, on) => {
  mock.clock(on)
  world(on, 37)
  await $.session.start(START)
  const ui = await $.ui.mount(BAND('desktop'))
  expect(await sourceOf(ui)).toBe(picture(1))
  await ui.unmount()
})

test('the tenth pet brings the bow: the pet cheers and says thank you, then goes back to work', async ($, on) => {
  const clock = mock.clock(on)
  const { store, toasts } = world(on, 8)
  await $.session.start(START)
  const ui = await $.ui.mount(BAND('desktop'))
  await press(ui)
  await clock.advance(50)
  expect(await sourceOf(ui)).toBe(picture(0))

  await press(ui)
  await clock.advance(50)
  expect(store.get('pets')).toBe(10)
  expect(await sourceOf(ui)).toBe(picture(1, 'cheer'))
  expect(await ui.find({ type: 'Text', text: 'A bow! Thank you!' })).toBeTruthy()
  expect(toasts).toEqual(['Spore Buddy wiggles happily, still busy.', '10 pets: Spore Buddy earned a bow.'])

  await clock.advance(FEELING_MS.cheer + 50)
  expect(await sourceOf(ui)).toBe(picture(1))
  expect(await ui.find({ type: 'Text', text: 'A bow! Thank you!' })).toBeFalsy()
  await ui.unmount()
})

test('a piece earned while the pet cheers for the tests starts the cheer again', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 49)
  await $.session.start(START)
  await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  await clock.advance(FEELING_MS.cheer - 300)
  const ui = await $.ui.mount(BAND('desktop'))
  await press(ui)
  await clock.advance(600)
  // The first cheer's own timer must not cut this one short.
  expect(await sourceOf(ui)).toBe(picture(2, 'cheer'))
  expect(await ui.find({ type: 'Text', text: 'Boots! Thank you!' })).toBeTruthy()
  await ui.unmount()
})

test('tests that pass right after a gift do not take its thank you away', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 9)
  await $.session.start(START)
  const ui = await $.ui.mount(BAND('desktop'))
  await press(ui)
  await clock.advance(50)
  await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  expect(await ui.find({ type: 'Text', text: 'A bow! Thank you!' })).toBeTruthy()
  await ui.unmount()
})

const pictureIn = async (ui: Band): Promise<Node[]> => ((await ui.drawn({ in: 'beside' })) as Node).children ?? []
const has = (nodes: Node[], colour: string) => nodes.some(n => n.props?.backgroundColor === colour)

test('beside the message box it wears the same, and says thank you in its bubble', async ($, on) => {
  mock.clock(on)
  const { toasts } = world(on, 99)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE())
  expect(has(await pictureIn(ui), '#7fbdf2')).toBe(true)
  expect(has(await pictureIn(ui), '#ffd84f')).toBe(false)

  await ui.pointer({ type: 'down', x: 3, y: 2, button: 'left' })
  for (let i = 0; i < 4; i++) await ui.advance(50)
  expect(has(await pictureIn(ui), '#ffd84f')).toBe(true)
  // The bubble breaks its line to fit the strip.
  expect(JSON.stringify(await ui.drawn())).toContain('A crown! Thank you!')
  expect(toasts).toEqual(['100 pets: Spore Buddy earned a crown.'])
  await ui.unmount()
})

test('beside the message box each frame has its own outfit picture', async ($, on) => {
  mock.clock(on)
  world(on, 100)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(false))
  const asleep = SPECIES['fly-agaric'].rows.asleep
  const worn = SPECIES['fly-agaric'].outfits[2]?.asleep as Outfit
  const at = (r: Rect) => [
    Number(((r.x - FIRST_COLUMN) / CELL.width).toFixed(3)),
    (r.y + TOP) / CELL.height,
    r.colour,
  ]
  for (let i = 0; i < asleep.frames; i++) {
    expect((await pictureIn(ui)).map(n => [n.props?.left, n.props?.top, n.props?.backgroundColor])).toEqual(
      dressed(asleep as RowSheet, worn, asleep.frames + i).map(at),
    )
    await ui.advance(1000 / asleep.fps)
  }
  await ui.unmount()
})

test('the largest picture in every piece, with the hearts over it, is a tree the app takes', async ($, on) => {
  world(on, 200, 'claude-fable-5')
  await $.session.start(START)
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, messageCount: 1, model: 'claude-fable-5', effort: 'max' })) {
    // drain
  }
  const ui = await $.ui.mount({ ...BESIDE(), props: { ...BESIDE().props, maxColumns: COLUMNS } })
  await ui.pointer({ type: 'enter', x: 3, y: 2 })
  await ui.pointer({ type: 'down', x: 3, y: 2, button: 'left' })
  let length = 0
  for (let i = 0; i < 40; i++) {
    await ui.advance(50)
    length = Math.max(length, JSON.stringify(await ui.drawn({ in: 'beside' })).length)
  }
  expect(length).toBeGreaterThan(70_000)
  expect(length).toBeLessThan(100_000)
  await ui.unmount()
})

test('the terminal says thank you too', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 9)
  await $.session.start({ ...START, surface: 'terminal' })
  const ui = await $.ui.mount(BAND('terminal'))
  await press(ui)
  await clock.advance(50)
  expect(await ui.find({ type: 'Text', text: 'A bow! Thank you!' })).toBeTruthy()
  await ui.unmount()
})
