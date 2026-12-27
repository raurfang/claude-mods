import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { SPECIES } from '../hooks/pet/art'
import type { Mood } from '../hooks/pet/art'
import { COLUMNS } from '../hooks/pet/place'
import { rectsOf } from '../hooks/pet/rows'

type T = Parameters<TestBody>[0]
type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const
const BESIDE = (maxColumns: number, isWorking = false) =>
  ({
    plugin: 'spore-buddy',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    surface: 'desktop',
    props: { maxColumns, floatRows: 10, floatColumns: 90, isWorking, view: {} },
  }) as const
const BAND = (surface: 'desktop' | 'terminal') =>
  ({
    plugin: 'spore-buddy',
    component: 'AbovePrompt',
    surface,
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const

function world(on: On, model: string) {
  const toasts: string[] = []
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.toast', (_$, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('session.model', () => ({ value: model }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'spore-buddy' } }))
  on('turn.step', async function* (_$, e) {
    const toolUses = [{ name: 'Read', input: {} }]

    return { turnId: e.turnId, index: e.index, answer: '', toolUses, stopReason: 'end_turn', usage: null }
  })

  return toasts
}

async function hasPet($: T, surface: 'desktop' | 'terminal'): Promise<boolean> {
  const ui = await $.ui.mount(BAND(surface))
  const found = await ui.findAll({ type: surface === 'desktop' ? 'Svg' : 'Button' })
  await ui.unmount()

  return found.length > 0
}

async function pictureOf(ui: { drawn: (scope: { in: string }) => Promise<unknown> }): Promise<Node[]> {
  return ((await ui.drawn({ in: 'beside' })) as Node).children ?? []
}

async function step($: T, model: string, effort?: 'max') {
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, messageCount: 1, model, effort })) {
    // drain
  }
}

const run = ($: T, args: string) =>
  $.command.run({
    command: 'spore-buddy',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })

test('the largest picture with the hearts over it is a tree the app takes', async ($, on) => {
  let most = { boxes: 0, species: '', mood: '' }
  for (const [species, { rows }] of Object.entries(SPECIES)) {
    for (const mood of Object.keys(rows) as Mood[]) {
      for (let i = 0; i < rows[mood].frames * 2; i++) {
        const boxes = rectsOf(rows[mood], i).length
        most = boxes > most.boxes ? { boxes, species, mood } : most
      }
    }
  }
  expect([most.species, most.mood]).toEqual(['morel', 'lantern'])

  // The morel holds the lantern while it works at max effort. A Client's tree may have
  // 100,000 characters.
  world(on, 'claude-fable-5')
  await $.session.start(START)
  await step($, 'claude-fable-5', 'max')
  const ui = await $.ui.mount(BESIDE(COLUMNS, true))
  await ui.pointer({ type: 'enter', x: 3, y: 2 })
  await ui.pointer({ type: 'down', x: 3, y: 2, button: 'left' })
  let boxes = 0
  let length = 0
  for (let i = 0; i < 40; i++) {
    await ui.advance(50)
    boxes = Math.max(boxes, (await pictureOf(ui)).length)
    length = Math.max(length, JSON.stringify(await ui.drawn({ in: 'beside' })).length)
  }
  expect(boxes).toBeGreaterThan(most.boxes - 1)
  expect(length).toBeLessThan(100_000)
  await ui.unmount()
})

test('the pet stands beside the message box where there is room, and in the band where there is none', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  expect(await hasPet($, 'desktop')).toBe(true)

  const narrow = await $.ui.mount(BESIDE(COLUMNS - 1))
  expect(await pictureOf(narrow)).toEqual([])
  expect(await hasPet($, 'desktop')).toBe(true)
  await narrow.unmount()

  const wide = await $.ui.mount(BESIDE(COLUMNS))
  expect((await pictureOf(wide)).length).toBeGreaterThan(200)
  expect(await hasPet($, 'desktop')).toBe(false)
  expect(await hasPet($, 'terminal')).toBe(true)
  await wide.unmount()
})

test('beside the box the pet moves, looks up under the pointer, and gives hearts for a click', async ($, on) => {
  const toasts = world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS, true))
  const picture = async () => JSON.stringify(await pictureOf(ui))

  const first = await picture()
  await ui.advance(500)
  const moved = await picture()
  expect(moved).not.toBe(first)
  await ui.pointer({ type: 'enter', x: 3, y: 2 })
  expect(await picture()).not.toBe(moved)

  const pink = async () => (await pictureOf(ui)).filter(b => b.props?.backgroundColor === '#ff5f8a').length
  expect(await pink()).toBe(0)
  await ui.pointer({ type: 'down', x: 3, y: 2, button: 'left' })
  await ui.advance(400)
  expect(await pink()).toBeGreaterThan(0)
  expect(toasts).toEqual(['Spore Buddy wiggles happily, still busy.'])
  await ui.advance(3000)
  expect(await pink()).toBe(0)
  await ui.unmount()
})

test('beside the box every frame of the loop is drawn in its turn', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS))
  const { asleep } = SPECIES['fly-agaric'].rows
  const colours = (nodes: Node[]) => nodes.map(n => n.props?.backgroundColor).join()
  for (let i = 0; i < asleep.frames; i++) {
    expect(colours(await pictureOf(ui))).toBe(rectsOf(asleep, asleep.frames + i).map(r => r.colour).join())
    await ui.advance(1000 / asleep.fps)
  }
  await ui.unmount()
})

test('a tool call puffs beside the box for the puffball, once', async ($, on) => {
  world(on, 'claude-haiku-4-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS, true))
  await step($, 'claude-haiku-4-5')
  const seen: number[] = []
  for (let i = 0; i < 12; i++) {
    await ui.advance(84)
    seen.push((await pictureOf(ui)).length)
  }
  const hop = SPECIES.puffball.rows.hop
  const bare = new Set(Array.from({ length: hop.frames }, (_, i) => rectsOf(hop, hop.frames + i).length))
  expect(seen.some(n => !bare.has(n))).toBe(true)
  expect(seen.slice(-2).every(n => bare.has(n))).toBe(true)
  await ui.unmount()
})

test('a boss fight brings the pet into the band and leaves the place beside the box empty', async ($, on) => {
  world(on, 'claude-opus-5-5')
  mock.clock(on, { now: 1_000_000 })
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS))
  expect((await pictureOf(ui)).length).toBeGreaterThan(200)

  await run($, 'fight')
  await ui.unmount()
  const during = await $.ui.mount(BESIDE(COLUMNS))
  expect(await pictureOf(during)).toEqual([])
  expect(await hasPet($, 'desktop')).toBe(true)
  await during.unmount()
})

test('hidden, the pet is in neither place', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS))
  await run($, '')
  await ui.unmount()
  const hidden = await $.ui.mount(BESIDE(COLUMNS))
  expect(((await hidden.drawn()) as Node).type).toBe('Box')
  await hidden.unmount()
  expect(await hasPet($, 'desktop')).toBe(false)
})

test('/spore-buddy band, beside, left and right set the place option', async ($, on) => {
  world(on, 'claude-opus-5-5')
  const sets: unknown[] = []
  on('config.list', () => ({ value: [{ key: 'spore-buddy@claude-mods.place', value: 'beside' }] }) as never)
  on('config.set', (_$, e) => {
    sets.push([e.key, e.value])

    return { value: e.value } as never
  })
  await $.session.start(START)
  expect(String((await run($, 'band') as { text?: string }).text)).toContain('in the band above')
  expect(String((await run($, 'beside') as { text?: string }).text)).toContain('to the right')
  expect(String((await run($, 'left') as { text?: string }).text)).toContain('to the left')
  expect(String((await run($, 'right') as { text?: string }).text)).toContain('to the right')
  expect(sets).toEqual([
    ['spore-buddy@claude-mods.place', 'band'],
    ['spore-buddy@claude-mods.place', 'beside'],
    ['spore-buddy@claude-mods.place', 'left'],
    ['spore-buddy@claude-mods.place', 'beside'],
  ])
})

test('with the place option on band, the pet stays above the box', { options: { place: 'band' } }, async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(COLUMNS))
  expect(((await ui.drawn()) as Node).type).toBe('Box')
  await ui.unmount()
  expect(await hasPet($, 'desktop')).toBe(true)
})

// The desktop's layout, in the cells of a region 90 wide whose right edge is where the
// place right of the box starts: the message box, and what lies past the pane's left edge.
const LAYOUT = (gutter: number) => [
  { x: 0, y: 0, columns: 8, rows: 5, kind: 'interface' as const },
  { x: 8 + gutter, y: 1.5, columns: 80.72 - gutter, rows: 3.5, kind: 'interface' as const },
]

test('left of the box the pet stands between the pane\'s edge and the box', { options: { place: 'left' } }, async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(0))
  await ui.resize({ columns: 90, rows: 5, in: 'beside' })
  await ui.setBeneath(LAYOUT(20), { in: 'beside' })

  const drawn = await pictureOf(ui)
  expect(drawn.length).toBeGreaterThan(200)
  for (const { props } of drawn) {
    expect(Number(props?.left)).toBeGreaterThan(8)
    expect(Number(props?.left) + Number(props?.width)).toBeLessThan(28)
  }
  expect(await hasPet($, 'desktop')).toBe(false)

  // The window gets narrower: back to the band.
  await ui.setBeneath(LAYOUT(COLUMNS), { in: 'beside' })
  expect(await pictureOf(ui)).toEqual([])
  expect(await hasPet($, 'desktop')).toBe(true)
  await ui.unmount()
})

test('left of the box, the pet stays in the band until the app says where the box is', { options: { place: 'left' } }, async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(40))
  await ui.resize({ columns: 90, rows: 5, in: 'beside' })
  expect(await pictureOf(ui)).toEqual([])
  expect(await hasPet($, 'desktop')).toBe(true)
  await ui.unmount()
})

test('a boss fight takes the pet from the left of the box too', { options: { place: 'left' } }, async ($, on) => {
  world(on, 'claude-opus-5-5')
  mock.clock(on, { now: 1_000_000 })
  await $.session.start(START)
  await run($, 'fight')
  const ui = await $.ui.mount(BESIDE(40))
  await ui.resize({ columns: 90, rows: 5, in: 'beside' })
  await ui.setBeneath(LAYOUT(20), { in: 'beside' })
  expect(await pictureOf(ui)).toEqual([])
  expect(await hasPet($, 'desktop')).toBe(true)
  await ui.unmount()
})
