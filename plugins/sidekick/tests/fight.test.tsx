import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

type T = Parameters<TestBody>[0]

const BAND = (isWorking: boolean) =>
  ({
    plugin: 'sidekick',
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const

// Stands for the engine beneath the plugin: an empty band, and tool calls answered by `answer`.
function world(on: On, answer: (tool: string) => Record<string, unknown> = () => ({ result: {} })) {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('tool.call', (_$, e) => answer(e.tool) as never)
  // No session starts in these tests, and the pet would wait a second for one: a known value, no look, ends that.
  on('state.get', { plugin: 'looks', key: 'look' }, () => ({ value: { value: null, version: 1 } }) as never)
}

const hunkAt = (line: number) => ({ oldStart: line, oldLines: 1, newStart: line, newLines: 1, lines: ['-old', '+new'] })
const finding = (i: number, extra: Record<string, unknown> = {}) => ({
  file: `src/f${i}.ts`,
  line: i * 20,
  summary: `finding ${i}`,
  category: 'correctness',
  ...extra,
})
const report = (n: number) => ({ tool: 'ReportFindings', findings: Array.from({ length: n }, (_, i) => finding(i + 1)) }) as never

async function monsterSvgs($: T, surface: 'desktop' | 'terminal' = 'desktop') {
  const ui = await $.ui.mount({ ...BAND(false), surface })
  const svgs = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
  await ui.unmount()

  return svgs
}

async function lineOf($: T): Promise<string> {
  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  const texts = (await ui.findAll({ type: 'Text' })).map(t => String(t.text))
  await ui.unmount()

  return texts.join('|')
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a report of 7 findings draws 5 monsters and +2 (${surface})`, async ($, on) => {
    const clock = mock.clock(on)
    world(on)
    await $.tool.call(report(7))
    await clock.advance(5_000)

    const ui = await $.ui.mount({ ...BAND(false), surface })
    if (surface === 'desktop') {
      const svgs = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
      expect(svgs).toHaveLength(6)
      // A found Svg does not expose its key (a Box does), so the monsters are told apart by alt.
      expect(svgs.slice(1).map(s => s.props.alt)).toEqual([
        'a beetle, boss of the findings in f1.ts',
        'a beetle, a finding in f2.ts',
        'a beetle, a finding in f3.ts',
        'a beetle, a finding in f4.ts',
        'a beetle, a finding in f5.ts',
      ])
      expect(await ui.find({ type: 'Text', text: '+2' })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: '7 monsters block the way.' })).toBeTruthy()
    } else {
      expect(await ui.find({ type: 'Text', text: / vs / })).toBeTruthy()
      expect(await ui.findAll({ type: 'Text', text: /\}o\{/ })).toHaveLength(5)
      expect(await ui.find({ type: 'Text', text: '+2' })).toBeTruthy()
    }
    await ui.unmount()
  })
}

test('the monsters stand on the pet ground line: their row aligns to the bottom of the band', async ($, on) => {
  mock.clock(on)
  world(on)
  await $.tool.call(report(2))
  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  const boxes = await ui.findAll({ type: 'Box' })
  await ui.unmount()

  expect(boxes.filter(b => b.props.alignSelf === 'flex-end')).toHaveLength(1)
})

test("a report leaves the pet's Svg source and alt as they were", async ($, on) => {
  mock.clock(on)
  world(on)
  const [before] = await monsterSvgs($)
  await $.tool.call(report(3))
  const [after] = await monsterSvgs($)

  expect([after!.props.source, after!.props.alt]).toEqual([before!.props.source, before!.props.alt])
})

test('an edit over a monster knocks it out, and it is gone after 900 ms', async ($, on) => {
  const clock = mock.clock(on)
  world(on, tool =>
    tool === 'Edit'
      ? { result: { filePath: '/w/hooks/pet/choose.ts', structuredPatch: [hunkAt(10)] } }
      : { result: {} },
  )
  await $.tool.call({
    tool: 'ReportFindings',
    findings: [{ file: 'hooks/pet/choose.ts', line: 10, summary: 'slow', category: 'efficiency' }],
  } as never)
  expect(await monsterSvgs($)).toHaveLength(2)

  await $.tool.call({ tool: 'Edit', file_path: '/w/hooks/pet/choose.ts', old_string: 'a', new_string: 'b' } as never)
  expect(await monsterSvgs($)).toHaveLength(2)
  await clock.advance(899)
  expect(await monsterSvgs($)).toHaveLength(2)
  await clock.advance(2)
  expect(await monsterSvgs($)).toHaveLength(1)
})

for (const [name, outcome] of [
  ['an error', { isError: true, result: { filePath: '/w/src/f1.ts', structuredPatch: [hunkAt(20)] } }],
  ['a staged edit', { result: { filePath: '/w/src/f1.ts', structuredPatch: [hunkAt(20)], staged: true } }],
] as const) {
  test(`${name} changes nothing`, async ($, on) => {
    const clock = mock.clock(on)
    world(on, tool => (tool === 'Edit' ? outcome : { result: {} }))
    await $.tool.call(report(2))
    await clock.advance(5_000)
    const before = await lineOf($)
    await $.tool.call({ tool: 'Edit', file_path: '/w/src/f1.ts', old_string: 'a', new_string: 'b' } as never)
    await clock.advance(2_000)

    expect(await monsterSvgs($)).toHaveLength(3)
    expect(await lineOf($)).toBe(before)
  })
}

test('a send-off command marches every monster off, ls does not', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await $.tool.call(report(3))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(2_000)
  expect(await monsterSvgs($)).toHaveLength(4)

  await $.tool.call({ tool: 'Bash', command: 'gh pr merge 4 --merge' })
  expect(await monsterSvgs($)).toHaveLength(4)
  await clock.advance(1_600)
  expect(await monsterSvgs($)).toHaveLength(1)
})

test('two edits started together on two monsters\' lines both knock out', async ($, on) => {
  const clock = mock.clock(on)
  const lines = [20, 90]
  world(on, tool =>
    tool === 'Edit'
      ? { result: { filePath: '/w/src/f1.ts', structuredPatch: [hunkAt(lines.shift() as number)] } }
      : { result: {} },
  )
  await $.tool.call({
    tool: 'ReportFindings',
    findings: [
      { file: 'src/f1.ts', line: 20, summary: 'a', category: 'correctness' },
      { file: 'src/f1.ts', line: 90, summary: 'b', category: 'correctness' },
      { file: 'src/f2.ts', line: 5, summary: 'c', category: 'correctness' },
    ],
  } as never)
  const edit = () => $.tool.call({ tool: 'Edit', file_path: '/w/src/f1.ts', old_string: 'a', new_string: 'b' } as never)
  await Promise.all([edit(), edit()])
  await clock.advance(1_000)
  expect(await monsterSvgs($)).toHaveLength(2)
})

test('31 minutes without events: no monster stands, and the line is not the battle count', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await $.tool.call(report(2))
  await clock.advance(31 * 60_000)
  expect((await monsterSvgs($)).length).toBeLessThanOrEqual(3)
  await clock.advance(1_500 + 5_000)
  expect(await monsterSvgs($)).toHaveLength(1)
  expect(await lineOf($)).not.toMatch(/block the way/)
  expect(await lineOf($)).toContain('Zzz')
})

test('png art: no isInteractive and an image', { options: { monsterArt: 'png' } }, async ($, on) => {
  mock.clock(on)
  world(on)
  await $.tool.call(report(1))
  const [, monster] = await monsterSvgs($)
  expect(monster!.props.isInteractive).toBeUndefined()
  expect(String(monster!.props.source)).toContain('<image')
})

test('vector art is the default', async ($, on) => {
  mock.clock(on)
  world(on)
  await $.tool.call(report(1))
  const [, monster] = await monsterSvgs($)
  expect(monster!.props.isInteractive).toBe(true)
  expect(String(monster!.props.source)).not.toContain('<image')
})

test('a denied ReportFindings spawns nothing', async ($, on) => {
  mock.clock(on)
  world(on, () => ({ deny: 'no' }))
  await $.tool.call(report(3))

  expect(await monsterSvgs($)).toHaveLength(1)
})

// The demo command: sample monsters on fake files, played through the real rules.
const runFight = ($: T, args: string) =>
  $.command.run({
    command: 'sidekick',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })

const altsOf = async ($: T) => (await monsterSvgs($)).slice(1).map(s => String(s.props.alt))

test('/sidekick fight spawns one monster of each kind, the first a boss', async ($, on) => {
  mock.clock(on)
  world(on)
  const { text } = await runFight($, 'fight')
  expect(text).toContain('fight hit')
  expect(text).toContain('fight ko')
  expect(text).toContain('fight march')
  expect(text).toContain('fight clear')

  const alts = await altsOf($)
  expect(alts).toHaveLength(4)
  expect(alts.map(a => a.split(',')[0])).toEqual(['a beetle', 'a snail', 'a ghost', 'a slime'])
  expect(alts[0]).toContain('boss')
  expect(alts.slice(1).join('|')).not.toContain('boss')
})

test('/sidekick fight hit costs the first demo monster 1 HP, fight ko knocks it out', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await runFight($, 'fight')
  await clock.advance(1_000)
  await runFight($, 'fight hit')
  expect(await lineOf($)).toContain('2 HP left')
  expect(await altsOf($)).toHaveLength(4)

  await runFight($, 'fight ko')
  await clock.advance(1_000)
  expect(await altsOf($)).toHaveLength(3)
  expect((await altsOf($))[0]).toContain('snail')
})

for (const sub of ['march', 'clear']) {
  test(`/sidekick fight ${sub} marches every demo monster off`, async ($, on) => {
    const clock = mock.clock(on)
    world(on)
    await runFight($, 'fight')
    await runFight($, `fight ${sub}`)
    await clock.advance(1_600)
    expect(await altsOf($)).toHaveLength(0)
  })
}

test('fight hit with no demo monster standing changes nothing', async ($, on) => {
  mock.clock(on)
  world(on)
  await $.tool.call(report(2))
  const before = await lineOf($)
  const { text } = await runFight($, 'fight hit')
  expect(text).toBe('No demo fight: run /sidekick fight first.')
  expect(await lineOf($)).toBe(before)
  expect(await altsOf($)).toHaveLength(2)
})

test('/sidekick fight sends real monsters off', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await $.tool.call(report(2))
  await runFight($, 'fight')
  await clock.advance(1_600)
  const alts = await altsOf($)
  expect(alts).toHaveLength(4)
  expect(alts.join('|')).not.toContain('f1.ts')
})

test('/sidekick with an unknown argument names fight in its usage', async ($, on) => {
  mock.clock(on)
  world(on)
  const { text } = await runFight($, 'nonsense')
  expect(text).toContain('Usage:')
  expect(text).toContain('fight')
})
