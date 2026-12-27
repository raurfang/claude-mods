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
export function engine(on: On, refuses: (theme: ThemeSetArgs) => boolean = () => false): Session {
  const session: Session = {
    themes: [],
    statuses: [],
    configSets: [],
    lastScene: () => sceneOf(session.themes.at(-1)),
  }

  on('theme.set', ($: unknown, e: ThemeSetArgs) => {
    session.themes.push(e)
    if (refuses(e)) {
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
