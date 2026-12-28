import { expect, test } from 'claude-code/testing'

import { projectRoot } from '../hooks/lib/project'
import { sceneKey } from '../hooks/lib/scene-key'
import { fakeFs } from './fake-fs'
import { engine, fakeStore, START, TYPED } from './harness'

const MAP = sceneKey('night-transit', 'map')
const DRIVE = sceneKey('night-drive', 'drive')
const SHIP = '/work/ship'
const TREE = `${SHIP}/.claude/worktrees/calm-fox`

// Two repositories, a worktree of the first inside it and one beside it, and a folder with no git.
function disk(on: any) {
  return fakeFs(on, {
    dirs: new Set([`${SHIP}/.git/worktrees/calm-fox`, `${SHIP}/src/deep`, '/work/shop/.git', '/work/shop/.git/modules/part', '/notes/Main vault']),
    files: new Map([
      [`${TREE}/.git`, `gitdir: ${SHIP}/.git/worktrees/calm-fox\n`],
      ['/elsewhere/tree/.git', `gitdir: ${SHIP}/.git/worktrees/tree\n`],
      ['/work/shop/part/.git', 'gitdir: ../.git/modules/part\n'],
    ]),
  })
}

// A session whose project root the test moves, and the look command typed in it.
async function session($: any, on: any, root: string, entries: Record<string, unknown> = {}) {
  const store = fakeStore(on, entries)
  let at = root
  const app = engine(on)

  disk(on)
  on('session.root', () => ({ value: at }))
  on('session.info', () => ({ value: { state: { status: 'idle' } } }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  await $.session.start(START)

  return {
    store,
    app,
    moveTo: (next: string) => {
      at = next
    },
    look: async (args: string): Promise<string> => (await $.command.run({ command: 'look', args, ...TYPED })).text ?? '',
    turn: (agentId?: string) => $.turn.start({ turnId: 't', text: 'go', ...(agentId === undefined ? {} : { agentId }) }),
  }
}

test('a project is its main checkout, for a subfolder and for every worktree', async () => {
  const { $ } = disk(undefined)

  expect(await projectRoot($, SHIP)).toBe(SHIP)
  expect(await projectRoot($, `${SHIP}/src/deep`)).toBe(SHIP)
  expect(await projectRoot($, TREE)).toBe(SHIP)
  expect(await projectRoot($, `${TREE}/src`)).toBe(SHIP)
  expect(await projectRoot($, '/elsewhere/tree')).toBe(SHIP)
  // A submodule is a project of its own; a folder with no git is too.
  expect(await projectRoot($, '/work/shop/part')).toBe('/work/shop/part')
  expect(await projectRoot($, '/notes/Main vault')).toBe('/notes/Main vault')
  expect(await projectRoot($, '/')).toBe('/')
})

test('/look here gives this project a look of its own and leaves the others alone', async ($, on) => {
  const { store, app, look } = await session($, on, TREE, { current: 'night-drive' })

  expect(await look('here night-transit')).toBe(
    'Night Transit is now the look of the project ship, its worktrees included (was Night Drive). Other projects keep theirs. /look here off undoes it.',
  )
  expect(app.lastScene()).toBe(MAP)
  expect([...store]).toEqual([
    ['current', 'night-drive'],
    [`project:${SHIP}`, 'night-transit'],
  ])
})

test('a session starts with its project\'s look, another project with the common one', async ($, on) => {
  const { app } = await session($, on, `${SHIP}/src/deep`, { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })

  expect(app.lastScene()).toBe(MAP)
})

test('a session of another project starts with the common look', async ($, on) => {
  const { app } = await session($, on, '/work/shop', { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })

  expect(app.lastScene()).toBe(DRIVE)
})

test('a session that gets its folder after its start takes the project\'s look at the first turn', async ($, on) => {
  const { app, moveTo, turn } = await session($, on, '/', { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })
  expect(app.lastScene()).toBe(DRIVE)
  const before = app.themes.length

  moveTo('/work/shop')
  await turn()
  // The same look: nothing to set again.
  expect(app.themes.length).toBe(before)
  moveTo(TREE)
  await turn('agent-1')
  expect(app.themes.length).toBe(before)
  await turn()
  expect(app.lastScene()).toBe(MAP)
  const after = app.themes.length
  await turn()
  expect(app.themes.length).toBe(after)
})

test('/look typed before the first turn sees the project\'s look too', async ($, on) => {
  const { store, app, moveTo, look } = await session($, on, '/', { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })

  moveTo(SHIP)
  expect(await look('')).toContain('* night-transit')
  expect(app.lastScene()).toBe(MAP)
  await look('night-drive')
  expect(store.get(`project:${SHIP}`)).toBe('night-drive')
})

test('/look here off goes back to the common look', async ($, on) => {
  const { store, app, look } = await session($, on, SHIP, { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })

  expect(await look('here off')).toBe('The project ship has no look of its own any more. It shows Night Drive, as your other projects do.')
  expect(app.lastScene()).toBe(DRIVE)
  expect([...store]).toEqual([['current', 'night-drive']])
  expect(await look('here off')).toBe('The project ship has no look of its own.')
})

test('/look here says which look the project has', async ($, on) => {
  const { look } = await session($, on, SHIP, { current: 'night-drive' })

  expect(await look('here')).toBe('The project ship has no look of its own. /look here <look> gives it one.')
  await look('here night-transit')
  expect(await look('here')).toBe('The project ship has its own look: night-transit. /look here off undoes it.')
  expect(await look('')).toContain('The project ship has its own look: night-transit. /look here off undoes it.')
  expect(await look('here night-transit extra')).toContain('Usage: /look')
})

test('the look on screen can become the project\'s own', async ($, on) => {
  const { store, look } = await session($, on, SHIP, { current: 'night-drive' })

  expect(await look('here night-drive')).toContain('Night Drive is now the look of the project ship')
  expect(store.get(`project:${SHIP}`)).toBe('night-drive')
  // It stays when the common look changes.
  expect(store.get('current')).toBe('night-drive')
})

test('/look in a project with its own look changes that look alone', async ($, on) => {
  const { store, look } = await session($, on, SHIP, { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })

  expect(await look('candy-console')).toBe(
    'Switched to Candy Console (was Night Transit). /look night-transit goes back. Only the project ship changed: it has its own look.',
  )
  expect(store.get(`project:${SHIP}`)).toBe('candy-console')
  expect(store.get('current')).toBe('night-drive')
})

test('/look here with a look that does not load changes nothing', async ($, on) => {
  const { store, app, look } = await session($, on, SHIP, { current: 'night-drive' })
  const before = app.themes.length

  expect(await look('here no-such-look')).toContain('no-such-look did not load')
  expect(await look('here not/a/ref')).toContain('Usage: /look')
  expect([...store]).toEqual([['current', 'night-drive']])
  expect(app.themes.length).toBe(before)
})

test('removing a look takes it from every project that had it', async ($, on) => {
  const lock = JSON.stringify({ 'someone/harbor': { version: '1.0.0', files: {}, installedAt: '2026-11-21T10:00:00.000Z', source: 'library' } })
  const store = fakeStore(on, { current: 'night-drive', [`project:${SHIP}`]: 'someone/harbor', 'project:/work/shop': 'someone/harbor', 'project:/a': 'datamatics' })
  engine(on)
  fakeFs(on, { files: new Map([['/Users/x/.claude/looks/lock.json', lock]]), dirs: new Set([`${SHIP}/.git`]) })
  on('session.root', () => ({ value: SHIP }))
  await $.session.start(START)

  const text = (await $.command.run({ command: 'look', args: 'remove someone/harbor', ...TYPED })).text ?? ''
  expect(text).toContain('Switched to Night Drive.')
  expect([...store]).toEqual([
    ['current', 'night-drive'],
    ['project:/a', 'datamatics'],
  ])
})

test('a build with no project root keeps the common look', async ($, on) => {
  fakeStore(on, { current: 'night-drive', [`project:${SHIP}`]: 'night-transit' })
  const app = engine(on)
  fakeFs(on)
  on('session.root', () => {
    throw new Error('no root here')
  })
  await $.session.start(START)

  expect(app.lastScene()).toBe(DRIVE)
})

test('a turn goes on when the project cannot be looked up', async ($, on) => {
  let isBroken = false
  let at = '/'

  on('store.get', () => (isBroken ? { deny: 'the store is busy' } : { value: undefined }))
  on('session.root', () => ({ value: at }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  const app = engine(on)
  disk(on)
  await $.session.start(START)
  const before = app.themes.length

  isBroken = true
  at = SHIP
  expect(await $.turn.start({ turnId: 't', text: 'go' })).toEqual({ turnId: 't' })
  expect(app.themes.length).toBe(before)
})
