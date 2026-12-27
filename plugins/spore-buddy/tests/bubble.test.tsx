import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { FEELING_MS } from '../hooks/pet/art'
import { wrap } from '../hooks/pet/bubble'
import { CELL, COLUMNS, FIRST_COLUMN, ROWS } from '../hooks/pet/place'

type T = Parameters<TestBody>[0]
type Node = { type?: string; props?: Record<string, unknown>; children?: (Node | string)[] }
type Mounted = { drawn: () => Promise<unknown> }

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const
const BESIDE = (maxColumns: number, isWorking = false) =>
  ({
    plugin: 'spore-buddy',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    surface: 'desktop',
    props: { maxColumns, floatRows: 10, floatColumns: 90, isWorking, view: {} },
  }) as const

function world(on: On, output = ' 5 pass\n 0 fail') {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.toast', () => ({ value: undefined }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'spore-buddy' } }))
  on('tool.call', () => ({ result: { stdout: output, stderr: '', interrupted: false } }) as never)

  return mock.clock(on)
}

const runTests = ($: T) => $.tool.call({ tool: 'Bash', command: 'npm test' } as never)

const isNode = (node: Node | string): node is Node => typeof node === 'object'
const textOf = (node: Node | string): string => (isNode(node) ? (node.children ?? []).map(textOf).join('') : node)

// The bubble's Box: the one that holds lines of text.
function bubbleIn(node: Node): Node | null {
  const children = (node.children ?? []).filter(isNode)
  if (children.some(child => child.children?.some(inner => isNode(inner) && inner.type === 'Text'))) {
    return node
  }

  return children.map(bubbleIn).find(found => found !== null) ?? null
}
const bubbleOf = async (ui: Mounted) => bubbleIn((await ui.drawn()) as Node)

async function said(ui: Mounted): Promise<string | null> {
  const found = await bubbleOf(ui)

  return found === null
    ? null
    : (found.children ?? [])
        .map(textOf)
        .filter(line => line !== '')
        .join(' ')
}

test('a line wraps at words, a longer word is cut, and five lines are the most', () => {
  expect(wrap('The tests pass!', 22)).toEqual(['The tests pass!'])
  expect(wrap('Zzz... (petted 12 times)', 22)).toEqual(['Zzz... (petted 12', 'times)'])
  expect(wrap('Rummaging through NotebookEdit...', 10)).toEqual(['Rummaging', 'through', 'NotebookEd', 'it...'])
  expect(wrap('one two three four five six', 5)).toEqual(['one', 'two', 'three', 'four', 'five…'])
})

test('beside the box the pet says its line while the pointer is on it, and only then', async ($, on) => {
  world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(30))
  expect(await said(ui)).toBe(null)

  await ui.pointer({ type: 'enter', x: 3, y: 2 })
  await ui.advance(50)
  expect(await said(ui)).toBe('Zzz...')
  await ui.pointer({ type: 'down', x: 3, y: 2, button: 'left' })
  await ui.advance(50)
  expect(await said(ui)).toBe('Zzz... (petted 1 time)')

  await ui.pointer({ type: 'leave', x: 3, y: 2 })
  await ui.advance(50)
  expect(await said(ui)).toBe(null)
  await ui.unmount()
})

for (const [feeling, output, line] of [
  ['cheer', ' 5 pass\n 0 fail', 'The tests pass!'],
  ['sad', ' 4 pass\n 1 fail', 'Some tests failed...'],
] as const) {
  test(`after a test run the bubble shows by itself for as long as the ${feeling} plays`, async ($, on) => {
    const clock = world(on, output)
    await $.session.start(START)
    const ui = await $.ui.mount(BESIDE(30, true))
    await runTests($)
    expect(await said(ui)).toBe(line)
    await clock.advance(FEELING_MS[feeling] - 50)
    expect(await said(ui)).toBe(line)
    await clock.advance(100)
    expect(await said(ui)).toBe(null)
    await ui.unmount()
  })
}

test('the bubble stays in the free strip, over the pet, in the narrowest one too', async ($, on) => {
  world(on)
  await $.session.start(START)
  for (const columns of [COLUMNS, 17, 40]) {
    const ui = await $.ui.mount(BESIDE(columns, true))
    await runTests($)
    const { left, width, bottom } = ((await bubbleOf(ui))?.props ?? {}) as Record<string, number>
    expect(left).toBe(0)
    expect(Number(width)).toBeLessThan(columns + 0.001)
    // Its foot is at the top of the pet's frame, a few pixels under the top of the cell.
    expect(Math.abs(Number(bottom) - ROWS)).toBeLessThan(0.5)
    await ui.unmount()
  }
})

// The desktop's layout, as in beside.test.tsx: the pane's left edge at 8, the box after the gutter.
const LAYOUT = (gutter: number) => [
  { x: 0, y: 0, columns: 8, rows: 5, kind: 'interface' as const },
  { x: 8 + gutter, y: 1.5, columns: 80.72 - gutter, rows: 3.5, kind: 'interface' as const },
]

test('left of the box the bubble ends over the pet and stays in the strip there', { options: { place: 'left' } }, async ($, on) => {
  const clock = world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(0, true))
  await ui.resize({ columns: 90, rows: 5, in: 'beside' })
  for (const gutter of [COLUMNS + 0.6, 20, 34]) {
    await ui.setBeneath(LAYOUT(gutter), { in: 'beside' })
    await ui.advance(50)
    await runTests($)
    expect(await said(ui)).toBe('The tests pass!')
    const { left, width } = ((await bubbleOf(ui))?.props ?? {}) as Record<string, number>
    expect(Number(left)).toBeGreaterThan(8 - 0.001)
    expect(Math.abs(Number(left) + Number(width) - (8 + gutter - 0.5))).toBeLessThan(0.01)
    await clock.advance(FEELING_MS.cheer + 50)
    expect(await said(ui)).toBe(null)
  }

  await ui.pointer({ type: 'enter', x: 30, y: 2 })
  await ui.advance(50)
  expect(await said(ui)).toBe('Thinking very hard...')
  // The strip gets too narrow: the pet goes to the band, with its line there.
  await ui.setBeneath(LAYOUT(COLUMNS), { in: 'beside' })
  await ui.advance(50)
  expect(await said(ui)).toBe(null)
  await ui.setBeneath(LAYOUT(20), { in: 'beside' })
  await ui.advance(50)
  expect(await said(ui)).toBe(null)
  await ui.unmount()
})

test('in the band the pet has its line and no bubble', { options: { place: 'band' } }, async ($, on) => {
  world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(30))
  await runTests($)
  expect(await said(ui)).toBe(null)
  await ui.unmount()
})

test('the tail points at the middle of the cap', async ($, on) => {
  world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE(30))
  await runTests($)
  const found = await bubbleOf(ui)
  const below = (found?.children ?? [])
    .filter(isNode)
    .map(child => (child.props ?? {}) as Record<string, number>)
    .filter(p => Number(p.top) + Number(p.height) > Number(found?.props?.height) + 0.001)
  expect(below.length).toBeGreaterThan(3)
  for (const { left, width } of below) {
    // The middle of the cap is the boundary before column 38 of the frame (CX in art/pets/canvas.py).
    expect(Math.abs((Number(left) + Number(width) / 2) * CELL.width - (38 - FIRST_COLUMN))).toBeLessThan(0.001)
  }
  await ui.unmount()
})
