// What the engine answers beneath the plugin in a session test: the theme, the status line,
// commands and the session itself, recorded for the test to read.

import type { ThemeSetArgs } from 'claude-code'

type On = (event: string, hook: (...args: any[]) => unknown) => unknown

export type Session = {
  themes: ThemeSetArgs[]
  statuses: (string | undefined)[]
  configSets: unknown[]
  lastScene: () => string | undefined
}

export function sceneOf(theme: ThemeSetArgs | undefined): string | undefined {
  const backdrop = theme?.backdrop

  return backdrop !== undefined && 'scene' in backdrop ? backdrop.scene : undefined
}

// `refuses` stands for a build that throws on a theme; the refused theme is recorded too.
export function engine(on: On, refuses: (theme: ThemeSetArgs) => boolean | Promise<boolean> = () => false): Session {
  const session: Session = {
    themes: [],
    statuses: [],
    configSets: [],
    lastScene: () => sceneOf(session.themes.at(-1)),
  }

  on('theme.set', async ($: unknown, e: ThemeSetArgs) => {
    const isRefused = await refuses(e)

    session.themes.push(e)
    if (isRefused) {
      throw new Error('theme.set: refused by this build')
    }

    return { value: { isDrawn: true, requestId: 'test' } }
  })
  on('ui.status', ($: unknown, e: { text: string | undefined }) => {
    session.statuses.push(e.text)

    return { value: undefined }
  })
  on('config.set', ($: unknown, e: unknown) => {
    session.configSets.push(e)

    return { value: {} }
  })
  on('command.register', () => ({ value: { command: 'look' } }))
  on('session.start', ($: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))

  return session
}

// The refs written to the `look` value, which another mod reads, in the order they were written.
// Call it before session.start, which writes the first.
export function publishedLooks(on: any): string[] {
  const refs: string[] = []

  on('state.set', { plugin: 'looks', key: 'look' }, (_: unknown, e: any, next: any) => {
    refs.push(e.value?.ref)

    return next(e)
  })

  return refs
}

// $.state in the test's hands: `put` writes past the mod, and `wipe` empties it as the engine does for
// /clear and /resume, which the kit does not. A write here draws nothing again.
export function fakeState(on: On): { valueOf: (key: string) => any; put: (key: string, value: unknown) => void; wipe: () => void } {
  const values = new Map<string, { value: any; version: number }>()

  on('state.get', ($: unknown, e: { key: string }) => ({ value: values.get(e.key) ?? { value: undefined, version: 0 } }))
  on('state.set', ($: unknown, e: { key: string; value: unknown; ifVersion?: number }) => {
    const version = values.get(e.key)?.version ?? 0

    if (e.ifVersion !== undefined && e.ifVersion !== version) {
      return { value: { isSet: false, version } }
    }
    values.set(e.key, { value: e.value, version: version + 1 })

    return { value: { isSet: true, version: version + 1 } }
  })
  on('session.end', ($: unknown, e: { sessionId: string }) => ({ sessionId: e.sessionId }))
  on('session.state', ($: unknown, e: { status: string }) => ({ status: e.status }))

  const put = (key: string, value: unknown) => {
    values.set(key, { value, version: (values.get(key)?.version ?? 0) + 1 })
  }

  return { valueOf: key => values.get(key)?.value, put, wipe: () => values.clear() }
}

// For `engine`: holds each theme.set for `scene` until `release`, as a slow build would.
export function holdTheme(scene: string): { waits: (theme: ThemeSetArgs) => Promise<boolean>; isHeld: Promise<void>; release: () => void } {
  let release = () => {}
  let reached = () => {}
  const held = new Promise<void>(resolve => {
    release = resolve
  })
  const isHeld = new Promise<void>(resolve => {
    reached = resolve
  })
  const waits = async (theme: ThemeSetArgs) => {
    if (sceneOf(theme) === scene) {
      reached()
      await held
    }

    return false
  }

  return { waits, isHeld, release }
}

// Gives `work` the time to finish while something is held; work that waits for the held one does not.
export async function aMoment(work: Promise<unknown>): Promise<void> {
  await Promise.race([work, new Promise(resolve => setTimeout(resolve, 100))])
}

export function ended(reason: 'clear' | 'resume' | 'unload') {
  return { reason, sessionId: 'before', resume: { id: 'before' } } as const
}

// The season Pixel Almanac shows on a date: meteorological, northern hemisphere.
export function seasonOn(date: Date): string {
  const month = date.getMonth() + 1

  return month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter'
}

export const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

// $.store from a Map the test can read (the kit's mock.store keeps its map to itself).
export function fakeStore(on: On, entries: Record<string, unknown> = {}): Map<string, unknown> {
  const store = new Map<string, unknown>(Object.entries(entries))

  on('store.get', ($: unknown, e: { key: string }) => ({ value: store.get(e.key) }))
  on('store.set', ($: unknown, e: { key: string; value: unknown }) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })
  on('store.delete', ($: unknown, e: { key: string }) => {
    store.delete(e.key)

    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...store.keys()] }))

  return store
}

// The rest of a command.run input: typed at the prompt, in an 80-column window.
export const TYPED = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const
