import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { folderLine, waitingLine } from '../hooks/pet/start-line'

type T = Parameters<TestBody>[0]

const HOUR = 3_600_000
const NOW = Date.parse('2026-12-27T21:00:00.000Z')

// What the folder script prints: changes, branch, default branch, main or linked checkout.
const folder = (changes: number, branch: string, main = 'origin/main', checkout = 'main') =>
  `${changes}\n${branch}\n${main}\n${checkout}\n`

for (const [what, out, line] of [
  ['one change', folder(1, 'main'), '1 uncommitted change here, on main.'],
  ['changes on another branch', folder(3, 'fix/login'), '3 uncommitted changes here, on fix/login.'],
  ['changes on no branch', folder(2, ''), '2 uncommitted changes here.'],
  ['changes with no known default branch', folder(5, 'main', ''), '5 uncommitted changes here, on main.'],
  ['changes in a linked worktree', folder(2, 'claude/x', 'origin/main', 'linked'), '2 uncommitted changes here, on claude/x.'],
  ['a long branch', folder(1, 'feature/VAL-100-tooltip-advanced'), '1 uncommitted change here, on feature/VAL-100-tooltip….'],
  ['clean on another branch', folder(0, 'fix/login'), 'This folder is on fix/login, not main.'],
  ['clean on the default branch', folder(0, 'main'), null],
  ['clean on a default branch with a slash', folder(0, 'release/1', 'origin/release/1'), null],
  ['clean on no branch', folder(0, ''), null],
  ['clean with no known default branch', folder(0, 'work', ''), null],
  ['clean in a linked worktree', folder(0, 'claude/x', 'origin/main', 'linked'), null],
  ['no output', '', null],
] as const) {
  test(`the folder: ${what}`, () => {
    expect(folderLine(out)).toBe(line)
  })
}

const record = (hoursAgo: number, more: Record<string, unknown> = {}) =>
  `${JSON.stringify({ v: 1, id: 'local_x', askedAt: new Date(NOW - hoursAgo * HOUR).toISOString(), ...more }, null, 1)}\n\u001e`

for (const [what, out, line] of [
  ['one', record(2), '1 session asked you something in the last day.'],
  ['two, and an older one', record(1) + record(23) + record(25), '2 sessions asked you something in the last day.'],
  ['only an older one', record(30), null],
  ['none', '', null],
  ['one record cut short', `{"v": 1, "askedAt\u001e${record(1)}`, '1 session asked you something in the last day.'],
  ['a record of another format', record(1, { v: 2 }), null],
  ['a record with no readable time', record(1, { askedAt: 'yesterday' }), null],
] as const) {
  test(`waiting sessions: ${what}`, () => {
    expect(waitingLine(out, NOW)).toBe(line)
  })
}

const band = (isWorking = false) =>
  ({
    plugin: 'spore-buddy',
    surface: 'desktop',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking, maxRows: 12, bodyColumns: 80, scroll: { offset: 0, bodyRows: 1 }, view: {} },
  }) as const

type World = { folder: string | 'no repository'; waiting?: string; messages?: number; cwd?: string; onRun?: () => Promise<void> }

// The world beneath the mod: git and Claude Desk by which script asks, and the transcript.
function world(on: On, w: World) {
  const clock = mock.clock(on, { now: NOW })
  const runs: string[] = []
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: w.cwd ?? '/work' }))
  on('prompt.submit', (_$, e) => ({ text: e.text }))
  on('session.messages', () => ({ value: Array.from({ length: w.messages ?? 0 }, () => ({ role: 'user', text: 'hi', toolUses: [] })) }))
  on('process.run', async (_$, e) => {
    const isGit = e.argv.join(' ').includes('git status')
    runs.push(isGit ? `git in ${e.init?.cwd}` : 'desk')
    await w.onRun?.()
    const isFailed = isGit && w.folder === 'no repository'

    return {
      value: {
        exitCode: isFailed ? 1 : 0,
        stdout: isGit ? (isFailed ? '' : w.folder) : (w.waiting ?? ''),
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  })

  return { clock, runs }
}

const START = { cwd: '/work', surface: 'desktop', isInteractive: true } as const
const LINE = /Zzz|uncommitted|This folder|asked you|Thinking/

async function lineNow($: T, isWorking = false) {
  const ui = await $.ui.mount(band(isWorking))
  const text = (await ui.find({ type: 'Text', text: LINE }))?.text
  await ui.unmount()

  return text
}

// The first draw starts the lookup; settling the clock lets it run.
async function lineAfterLookup($: T, clock: { settle: () => Promise<unknown> }) {
  await lineNow($)
  await clock.settle()

  return lineNow($)
}

const say = ($: T) => $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'plugin', name: 'test' } })

test('before the first message the pet names the uncommitted changes, ahead of waiting sessions', async ($, on) => {
  const { clock, runs } = world(on, { folder: folder(3, 'main'), waiting: record(1) })
  await $.session.start(START)
  expect(await lineNow($)).toBe('Zzz...')
  expect(await lineAfterLookup($, clock)).toBe('3 uncommitted changes here, on main.')
  expect(runs).toEqual(['git in /work'])
})

test('the line reaches a band that is on screen already', async ($, on) => {
  const { clock } = world(on, { folder: folder(3, 'main') })
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  expect((await ui.find({ type: 'Text', text: LINE }))?.text).toBe('Zzz...')
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: LINE }))?.text).toBe('3 uncommitted changes here, on main.')
  await say($)
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: LINE }))?.text).toBe('Zzz...')
  await ui.unmount()
})

test('a clean folder leaves the line to the waiting sessions', async ($, on) => {
  const { clock } = world(on, { folder: folder(0, 'main'), waiting: record(1) + record(2) })
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('2 sessions asked you something in the last day.')
})

test('with no repository and nothing waiting the pet naps as before', async ($, on) => {
  const { clock } = world(on, { folder: 'no repository' })
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('Zzz...')
})

test('the first message takes the line away for good', async ($, on) => {
  const { clock, runs } = world(on, { folder: folder(3, 'main') })
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('3 uncommitted changes here, on main.')
  await say($)
  expect(await lineAfterLookup($, clock)).toBe('Zzz...')
  expect(runs.length).toBe(1)
})

test('a lookup that ends after the first message is dropped', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  const { clock, runs } = world(on, { folder: folder(3, 'main'), onRun: () => held })
  await $.session.start(START)
  await lineNow($)
  const ticking = clock.settle()
  await say($)
  release()
  await ticking
  await clock.settle()
  expect(runs.length).toBe(1)
  expect(await lineNow($)).toBe('Zzz...')
})

test('a session that has messages looks nothing up', async ($, on) => {
  const { clock, runs } = world(on, { folder: folder(3, 'main'), messages: 1 })
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('Zzz...')
  expect(runs).toEqual([])
})

test('nothing is looked up before the desktop draws the band', async ($, on) => {
  const { clock, runs } = world(on, { folder: folder(3, 'main') })
  await $.session.start(START)
  await clock.settle()
  const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
  await clock.settle()
  await ui.unmount()
  expect(runs).toEqual([])
})

test('while Claude works the pet says that instead', async ($, on) => {
  const { clock } = world(on, { folder: folder(3, 'main') })
  await $.session.start(START)
  await lineAfterLookup($, clock)
  expect(await lineNow($, true)).toBe('Thinking very hard...')
})

// The New session screen's session has no project folder until the person starts typing. The app
// then moves the same process to the folder: no second session.start, only a new draw.
test('the folder that comes with typing is looked at, with no second start', async ($, on) => {
  const w: World = { folder: 'no repository', waiting: record(1), cwd: '/spare' }
  const { clock, runs } = world(on, w)
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('1 session asked you something in the last day.')
  w.cwd = '/work'
  w.folder = folder(3, 'main')
  expect(await lineAfterLookup($, clock)).toBe('3 uncommitted changes here, on main.')
  w.cwd = '/other'
  w.folder = folder(0, 'main')
  w.waiting = ''
  expect(await lineAfterLookup($, clock)).toBe('Zzz...')
  expect(runs).toEqual(['git in /spare', 'desk', 'git in /work', 'git in /other', 'desk'])
})

test('a second start looks again, and a line that no longer holds goes', async ($, on) => {
  const w: World = { folder: 'no repository', waiting: record(1) }
  const { clock } = world(on, w)
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('1 session asked you something in the last day.')
  w.folder = folder(3, 'main')
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('3 uncommitted changes here, on main.')
  w.folder = folder(0, 'main')
  w.waiting = ''
  await $.session.start(START)
  expect(await lineAfterLookup($, clock)).toBe('Zzz...')
})
