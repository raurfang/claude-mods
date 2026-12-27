import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { FEELING_MS, mascotSvg, SPECIES, terminalPet } from '../hooks/pet/art'
import { COLUMNS } from '../hooks/pet/place'
import { feelingAfter, isTestRun } from '../hooks/pet/test-run'

type T = Parameters<TestBody>[0]
type Node = { children?: Node[] }

for (const command of [
  'npm test',
  'pnpm run test:unit 2>&1 | tail -5',
  'pnpm --filter web test',
  'npx vitest run src/a.test.ts',
  'pnpm exec jest',
  'cd app && CI=1 pytest -q',
  'uv run -q --with pillow python -m pytest tests',
  'python3 -m unittest',
  'node --test scripts/x.test.mjs',
  'go test ./...',
  'cargo nextest run',
  'dotnet test src/App.sln',
  './gradlew :app:test',
  'timeout 60 "$C" plugin test plugins/looks > out.txt; tail -3 out.txt',
  '("$HOME/Library/Application Support/claude" plugin test . > a.out 2>&1) & wait; tail -3 a.out',
]) {
  test(`a test run: ${command}`, () => {
    expect(isTestRun(command)).toBe(true)
  })
}

for (const command of [
  'ls tests',
  'grep -rn "npm test" README.md',
  'cat vitest.config.ts',
  'git commit -m "npm test passes"',
  'npm install jest',
  'pnpm add test',
  'vitest --version',
  'pytest --collect-only',
  '[ -f a ] && test -d b',
]) {
  test(`not a test run: ${command}`, () => {
    expect(isTestRun(command)).toBe(false)
  })
}

const said = (stdout: string, more: Record<string, unknown> = {}) => ({
  result: { stdout, stderr: '', interrupted: false, ...more },
})
const failedWith = (text: string) => ({ isError: true, result: `Error: ${text}`, text })

for (const [runner, output] of [
  ['the mod test kit', ' 121 pass\n 0 fail\nRan 121 tests across 12 files. [1.43s]'],
  ['vitest', ' Test Files  2 passed (2)\n      Tests  14 passed | 1 skipped (15)'],
  ['vitest in colour', '\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m14 passed\u001b[39m\u001b[22m (14)'],
  ['jest', 'Tests:       5 passed, 5 total'],
  ['pytest', '======= 36 passed, 2 warnings in 0.06s ======='],
  ['pytest -q', '36 passed in 0.06s'],
  ['node', 'ℹ tests 4\nℹ pass 4\nℹ fail 0'],
  ['mocha', '  12 passing (30ms)'],
  ['cargo', 'test result: ok. 8 passed; 0 failed; 0 ignored; 0 measured'],
  ['go', 'ok  \texample.com/app\t0.012s'],
  ['dotnet', 'Passed!  - Failed:     0, Passed:    12, Skipped:     0, Total:    12'],
  ['unittest', 'Ran 5 tests in 0.001s\n\nOK'],
  ['swift', 'Executed 5 tests, with 0 failures (0 unexpected) in 0.01 seconds'],
  ['rspec', '10 examples, 0 failures'],
  ['maven', 'Tests run: 5, Failures: 0, Errors: 0, Skipped: 0'],
] as const) {
  test(`a passing run of ${runner} cheers`, () => {
    expect(feelingAfter('npm test | tail -5', said(output))).toBe('cheer')
  })
}

for (const [runner, output] of [
  ['the mod test kit', ' 36 pass\n 1 fail\nRan 37 tests'],
  ['vitest', '      Tests  1 failed | 14 passed (15)'],
  ['jest', 'Tests:       1 failed, 5 passed, 6 total'],
  ['pytest', '9 failed, 23 passed in 0.84s'],
  ['pytest that cannot collect', '===== 1 error in 0.10s ====='],
  ['node', 'ℹ pass 4\nℹ fail 2'],
  ['mocha', '  12 passing (30ms)\n  1 failing'],
  ['cargo', 'test result: FAILED. 8 passed; 1 failed; 0 ignored'],
  ['go', 'ok  \texample.com/a\t0.012s\nFAIL\texample.com/b\t0.020s'],
  ['dotnet', 'Failed!  - Failed:     1, Passed:    12, Skipped:     0, Total:    13'],
  ['unittest', 'Ran 5 tests in 0.001s\n\nFAILED (failures=1)'],
  ['swift', 'Executed 5 tests, with 2 failures (0 unexpected) in 0.01 seconds'],
  ['rspec', '10 examples, 1 failure'],
  ['maven', 'Tests run: 5, Failures: 0, Errors: 1, Skipped: 0'],
] as const) {
  test(`a failing run of ${runner} saddens, though the pipe hides its exit code`, () => {
    expect(feelingAfter('npm test | tail -5', said(output))).toBe('sad')
  })
}

test('a failed command that is only the test run saddens, whatever it printed', () => {
  expect(feelingAfter('npm test', failedWith('Exit code 1\nassertion failed'))).toBe('sad')
  expect(feelingAfter('cd app && npm test 2>&1', failedWith('Exit code 2'))).toBe('sad')
  expect(feelingAfter('npm test | tail -1', said('', { hiddenRunFailure: 'tests' }))).toBe('sad')
})

test('without a record of the output, the text the model reads counts', () => {
  expect(feelingAfter('npm test', { result: undefined, text: ' 5 pass\n 0 fail' })).toBe('cheer')
})

test('an unclear result shows no feeling', () => {
  for (const [command, out] of [
    // Another command of the line failed; the tests did not.
    ['npm test; git status', failedWith('Exit code 128\n 105 pass\n 0 fail\nfatal: no upstream')],
    ['npm run build && npm test', failedWith('Exit code 1\nbuild broke')],
    ['npm test', failedWith('Exit code 127\ncommand not found')],
    ['npm test', failedWith('Exit code 137')],
    ['npm test', said('done')],
    ['npm test', said(' 0 pass\n 0 fail')],
    ['npm test', said(' 5 pass\n 0 fail', { interrupted: true })],
    ['npm test', said('', { backgroundTaskId: 'b1' })],
    ['npm test', { deny: 'no' }],
    ['npm test', null],
    ['cat log.txt', said(' 1 fail')],
  ] as const) {
    expect([command, feelingAfter(command, out)]).toEqual([command, null])
  }
})

test("a test's own title is not a summary", () => {
  expect(feelingAfter('npm test', said('✓ shows 3 failed rows\n      Tests  1 passed (1)'))).toBe('cheer')
})

test('each feeling has a sheet of its own for every species, and a terminal face', () => {
  for (const species of Object.keys(SPECIES) as (keyof typeof SPECIES)[]) {
    const awake = { pose: 'hop', isAwake: true } as const
    const sources = [awake, { ...awake, feeling: 'cheer' as const }, { ...awake, feeling: 'sad' as const }]
    expect(new Set(sources.map(look => mascotSvg(species, look))).size).toBe(3)
    expect(new Set(sources.map(look => terminalPet(species, look, 0).face)).size).toBe(3)
  }
})

const BAND = (surface: 'desktop' | 'terminal', isWorking = true) =>
  ({
    plugin: 'spore-buddy',
    component: 'AbovePrompt',
    surface,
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

// The engine beneath: Bash answers with `output`.
function world(on: On, output: { now: unknown }) {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'spore-buddy' } }))
  on('tool.call', () => output.now as never)
}

const PASS = said(' 5 pass\n 0 fail')
const FAIL = said(' 4 pass\n 1 fail')
const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const
const runTests = ($: T, agentId?: string) => $.tool.call({ tool: 'Bash', command: 'npm test | tail -3', agentId } as never)

async function petIn($: T, isWorking = true): Promise<string> {
  const ui = await $.ui.mount(BAND('desktop', isWorking))
  const [svg] = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
  await ui.unmount()

  return String(svg?.props.source)
}

const picture = (feeling?: 'cheer' | 'sad', isAwake = true) => mascotSvg('fly-agaric', { pose: 'hop', isAwake, feeling })

for (const [feeling, output] of [
  ['cheer', PASS],
  ['sad', FAIL],
] as const) {
  test(`after a test run the pet plays ${feeling} once, then goes back`, async ($, on) => {
    const clock = mock.clock(on)
    world(on, { now: output })
    await $.session.start(START)
    expect(await petIn($)).toBe(picture())

    expect(await runTests($)).toEqual(output)
    expect(await petIn($)).toBe(picture(feeling))
    // The turn may end meanwhile: the feeling plays to its end.
    expect(await petIn($, false)).toBe(picture(feeling))
    await clock.advance(FEELING_MS[feeling] - 50)
    expect(await petIn($)).toBe(picture(feeling))
    await clock.advance(100)
    expect(await petIn($)).toBe(picture())
  })
}

test('the band redraws by itself when the feeling is over', async ($, on) => {
  const clock = mock.clock(on)
  world(on, { now: PASS })
  await $.session.start(START)
  await runTests($)
  const ui = await $.ui.mount(BAND('desktop', false))
  const source = async () => String((await ui.findAll({ type: 'Svg' })).find(s => s.props.alt !== '')?.props.source)
  expect(await source()).toBe(picture('cheer'))
  await clock.advance(FEELING_MS.cheer + 50)
  expect(await source()).toBe(picture(undefined, false))
  await ui.unmount()
})

test('a second passing run during the cheer does not prolong it; a failing one takes over', async ($, on) => {
  const clock = mock.clock(on)
  const output: { now: unknown } = { now: PASS }
  world(on, output)
  await $.session.start(START)
  await runTests($)
  await clock.advance(FEELING_MS.cheer - 500)
  await runTests($)
  await clock.advance(600)
  expect(await petIn($)).toBe(picture())

  await runTests($)
  output.now = FAIL
  await runTests($)
  expect(await petIn($)).toBe(picture('sad'))
  // The cheer's own timer must not cut the sadness short.
  await clock.advance(FEELING_MS.cheer + 50)
  expect(await petIn($)).toBe(picture('sad'))
})

test("a subagent's test run and an ordinary command leave the pet as it is", async ($, on) => {
  mock.clock(on)
  world(on, { now: FAIL })
  await $.session.start(START)
  await runTests($, 'agent-1')
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(await petIn($)).toBe(picture())
})

test('beside the message box the pet feels it too, and the terminal says so', async ($, on) => {
  const clock = mock.clock(on)
  world(on, { now: FAIL })
  await $.session.start(START)
  const ui = await $.ui.mount({
    plugin: 'spore-buddy',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    surface: 'desktop',
    props: { maxColumns: COLUMNS, floatRows: 10, floatColumns: 90, isWorking: true, view: {} },
  })
  const shown = async () => JSON.stringify(((await ui.drawn({ in: 'beside' })) as Node).children)
  // The cloud's lilac is in no other mood.
  expect(await shown()).not.toContain('#b9b4c6')
  await runTests($)
  for (let i = 0; i < 12; i++) await ui.advance(125)
  expect(await shown()).toContain('#b9b4c6')
  await ui.unmount()

  const terminal = await $.ui.mount(BAND('terminal'))
  expect(await terminal.find({ type: 'Text', text: 'Some tests failed...' })).toBeTruthy()
  expect(await terminal.find({ type: 'Text', text: /\(;\.;\)/ })).toBeTruthy()
  await clock.advance(FEELING_MS.sad + 50)
  expect(await terminal.find({ type: 'Text', text: 'Some tests failed...' })).toBeFalsy()
  await terminal.unmount()
})

for (const [feeling, answer] of [
  ['cheer', 'Spore Buddy cheers, as after a passing test run.'],
  ['sad', 'Spore Buddy is sad, as after a failing test run.'],
] as const) {
  test(`/spore-buddy ${feeling} plays it`, async ($, on) => {
    mock.clock(on)
    world(on, { now: PASS })
    await $.session.start(START)
    const { text } = await $.command.run({
      command: 'spore-buddy',
      args: feeling,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
    expect(text).toBe(answer)
    expect(await petIn($)).toBe(picture(feeling))
  })
}
