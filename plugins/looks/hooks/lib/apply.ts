// Applying a look: its scene goes to $.state, which the Backdrop hook reads, then its theme to
// $.theme.set. The current ref lives in $.store under `current`; nothing reloads the mod.

import { atom, type EngineInterface, type ThemeSetArgs, type Timer, update } from 'claude-code'

import type { SceneState } from '../../types'
import { clockedScene, msToNextMinute, SEVEN_SEGMENT } from './clock'
import { loadBundled, type LoadedLook } from './load'
import { loadRef } from './installed'
import { carried, paced, secondsRun } from './tap'

export const DEFAULT_LOOK = 'pixel-almanac'

export const CURRENT_KEY = 'current'

// The scene state. The engine's scan wants the atom written in each file that reads or writes
// it, so register.tsx declares the same one; change the shape tag in both when SceneState
// changes, which declines what an earlier version stored.
const sceneAtom = atom({ plugin: 'looks', key: 'scene' } as const, null, { shape: 'scene-4' })

// The look on screen and the last load failure, for replies. Module variables start over on a
// reload, whose session.start applies the current look again.
let onScreen: { ref: string; label: string } | undefined
let lastFailure: string | undefined
// The look on try in the browse pane, with a token its timer checks: any switch, revert or
// newer preview ends it, so a timer never reverts over a later choice.
let preview: { ref: string; token: number } | undefined
let previewCount = 0
// The clock's next tick, and a count that any applied look moves on, so a tick of an earlier
// look never writes over a later one.
let clockTimer: Timer | undefined
let clockCount = 0
export function lookOnScreen(): { ref: string; label: string } | undefined {
  return onScreen
}

export function lastLoadFailure(): string | undefined {
  return lastFailure
}

export function previewRef(): string | undefined {
  return preview?.ref
}

export function isPreviewActive(token: number): boolean {
  return preview?.token === token
}

// Applies a look without storing it; returns the token that names this preview.
export async function startPreview($: EngineInterface, look: LoadedLook): Promise<number> {
  await applyLook($, look)
  previewCount++
  preview = { ref: look.ref, token: previewCount }

  return previewCount
}

export async function storedRef($: EngineInterface): Promise<string> {
  const stored = await $.store.get(CURRENT_KEY)

  return typeof stored === 'string' ? stored : DEFAULT_LOOK
}

// Whether Claude works, for a look that comes on screen in the middle of a turn: session.state is
// raised only on a change. A build that does not say counts as at rest until the next change.
async function isBusy($: EngineInterface): Promise<boolean> {
  try {
    return (await $.session.info()).state?.status === 'busy'
  } catch {
    return false
  }
}

function stopClock(): void {
  clockTimer?.cancel()
  clockTimer = undefined
  clockCount++
}

// Ticks at each minute's start, rescheduled from the time now on every tick, so the clock neither
// drifts nor stays behind after the computer sleeps. Ends when another look is applied.
async function startClock($: EngineInterface, base: NonNullable<LoadedLook['scene']>): Promise<void> {
  const count = clockCount
  const schedule = async () => {
    clockTimer = $.clock.after(msToNextMinute(await $.clock.now()), () => {
      void tick()
    })
  }
  const tick = async () => {
    if (count !== clockCount) {
      return
    }
    const now = new Date(await $.clock.now())

    await update($, sceneAtom, state =>
      state !== null && state.key === base.key ? { ...state, ...clockedScene(base, now), ran: secondsRun(state, now.getTime()) } : state,
    )
    if (count === clockCount) {
      await schedule()
    }
  }

  await schedule()
}

// A build that does not take `style` or `sound` refuses the whole set, so such a look is set
// again without them. A refusal of anything else stands.
async function setTheme($: EngineInterface, theme: ThemeSetArgs): Promise<void> {
  const { style, sound, ...plain } = theme

  if (style === undefined && sound === undefined) {
    await $.theme.set(theme)

    return
  }
  try {
    await $.theme.set(theme)
  } catch (error) {
    $.ui.log(`looks: set without style and sound: ${String(error)}`)
    await $.theme.set(plain)
  }
}

export async function applyLook($: EngineInterface, look: LoadedLook): Promise<void> {
  stopClock()
  const isClocked = look.clock === SEVEN_SEGMENT && look.scene !== undefined
  const since = isClocked ? await $.clock.now() : Date.now()
  const shown = isClocked && look.scene !== undefined ? clockedScene(look.scene, new Date(since)) : look.scene
  const scene: SceneState | null = shown === undefined ? null : { ...shown, shader: look.shader, taps: 0, since, ran: 0, isStopped: false }

  const isWorking = await isBusy($)

  // The scene first, so the Backdrop drawn for the new key finds its source.
  await update($, sceneAtom, state => (scene === null ? null : paced(carried(state, scene), isWorking, since)))
  await setTheme($, look.theme)
  onScreen = { ref: look.ref, label: look.label }
  if (isClocked && look.scene !== undefined) {
    await startClock($, look.scene)
  }
}

function clearFailure($: EngineInterface): void {
  if (lastFailure !== undefined) {
    lastFailure = undefined
    $.ui.status(undefined)
  }
}

// Applies the stored look, or Pixel Almanac with the reason on the status line when it does not
// load. `current` stays as stored, so the look comes back once it loads again.
export async function applyCurrent($: EngineInterface, now: Date): Promise<string | undefined> {
  preview = undefined
  const ref = await storedRef($)
  const result = await loadRef($, ref, now)

  if (result.ok) {
    await applyLook($, result.look)
    clearFailure($)

    return undefined
  }
  const line = `looks: ${ref} did not load: ${result.error}`
  const fallback = loadBundled(DEFAULT_LOOK, now)

  if (fallback.ok) {
    await applyLook($, fallback.look)
  }
  lastFailure = line
  $.ui.status(line)

  return line
}

export type SwitchResult =
  | { ok: true; label: string; previous: string; previousLabel: string }
  | { ok: false; error: string }

// Applies `ref` and then stores it; on any failure nothing changes.
export async function switchTo($: EngineInterface, ref: string, now: Date): Promise<SwitchResult> {
  const result = await loadRef($, ref, now)

  if (!result.ok) {
    return { ok: false, error: result.error }
  }
  const previous = onScreen ?? { ref: DEFAULT_LOOK, label: 'Pixel Almanac' }

  await applyLook($, result.look)
  preview = undefined
  await $.store.set(CURRENT_KEY, ref)
  clearFailure($)

  return { ok: true, label: result.look.label, previous: previous.ref, previousLabel: previous.label }
}
