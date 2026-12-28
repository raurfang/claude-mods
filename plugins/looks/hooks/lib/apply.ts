// Applying a look: its scene goes to $.state, which the Backdrop hook reads, then its theme to
// $.theme.set. The common ref lives in $.store under `current`, a project's own beside it
// (project.ts); nothing reloads the mod.

import { atom, type EngineInterface, type ThemeSetArgs, type Timer, update } from 'claude-code'

import type { SceneState } from '../../types'
import { isTimed, msToNextMinute, sceneAt } from './clock'
import { loadBundled, type LoadedLook } from './load'
import { loadRef } from './installed'
import { forgetInProjects, projectNow, sessionFolder, setProjectLook } from './project'
import { carried, doingOf, paced, secondsRun } from './tap'
import type { Doing } from './tap'

export const DEFAULT_LOOK = 'pixel-almanac'

export const CURRENT_KEY = 'current'

// The scene state. The engine's scan wants the atom written in each file that reads or writes
// it, so register.tsx declares the same one; change the shape tag in both when SceneState
// changes, which declines what an earlier version stored.
const sceneAtom = atom({ plugin: 'looks', key: 'scene' } as const, null, { shape: 'scene-5' })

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
// The session's folder and the look it asked for, when the look was last chosen by it.
let chosenFor: { folder: string | undefined; ref: string } | undefined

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

async function commonRef($: EngineInterface): Promise<string> {
  const stored = await $.store.get(CURRENT_KEY)

  return typeof stored === 'string' ? stored : DEFAULT_LOOK
}

// The look this session is to show: its project's own, or the common one.
export async function storedRef($: EngineInterface): Promise<string> {
  return (await projectNow($))?.ref ?? (await commonRef($))
}

// What Claude does, for a look that comes on screen in the middle of a turn: session.state is
// raised only on a change. A build that does not say counts as at rest until the next change.
async function doingNow($: EngineInterface): Promise<Doing> {
  try {
    return doingOf((await $.session.info()).state)
  } catch {
    return 'rest'
  }
}

export async function isBusy($: EngineInterface): Promise<boolean> {
  return (await doingNow($)) === 'work'
}

function stopClock(): void {
  clockTimer?.cancel()
  clockTimer = undefined
  clockCount++
}

// Ticks at each minute's start, rescheduled from the time now on every tick, so a clock or the
// part of the day neither drifts nor stays behind after the computer sleeps. A minute that changes
// nothing in the drawing writes nothing. Ends when another look is applied.
async function startClock($: EngineInterface, look: LoadedLook, shown: LoadedLook['scene']): Promise<void> {
  const count = clockCount
  let source = shown?.source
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
    const scene = sceneAt(look, now)

    if (scene !== undefined && scene.source !== source) {
      source = scene.source
      await update($, sceneAtom, state =>
        state !== null && state.key === scene.key ? { ...state, ...scene, ran: secondsRun(state, now.getTime()) } : state,
      )
    }
    if (count === clockCount) {
      await schedule()
    }
  }

  await schedule()
}

// The engine's time, or the computer's in a build that refuses it: the look a failure falls back to
// needs the time too, and has to show either way.
export async function timeNow($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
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
  const since = isTimed(look) ? await timeNow($) : Date.now()
  const shown = sceneAt(look, new Date(since))
  const scene: SceneState | null = shown === undefined ? null : { ...shown, shader: look.shader, taps: 0, since, ran: 0, isStopped: false, isWaiting: false }

  const doing = await doingNow($)

  // The scene first, so the Backdrop drawn for the new key finds its source.
  await update($, sceneAtom, state => (scene === null ? null : paced(carried(state, scene), doing, since)))
  await setTheme($, look.theme)
  onScreen = { ref: look.ref, label: look.label }
  if (isTimed(look)) {
    try {
      await startClock($, look, shown)
    } catch (error) {
      $.ui.log(`looks: the scene keeps the time it was applied at: ${String(error)}`)
    }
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
  chosenFor = { folder: await sessionFolder($), ref }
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

// A session started behind the New session screen gets its folder after session.start, and /cd moves
// one later. A look on try stays until its time is up. Answers whether the session has moved.
export async function followProject($: EngineInterface, now: Date): Promise<boolean> {
  const folder = await sessionFolder($)

  if (chosenFor === undefined || chosenFor.folder === folder || preview !== undefined) {
    return false
  }
  // A look is not worth a turn: whatever fails here, the turn goes on with the look on screen.
  try {
    const ref = await storedRef($)

    if (ref === chosenFor.ref) {
      chosenFor = { folder, ref }
    } else {
      await applyCurrent($, now)
    }
  } catch (error) {
    $.ui.log(`looks: the look of ${folder} could not be read: ${String(error)}`)
  }

  return true
}

// Gives the session's project a look of its own, the one it is to show now, or takes that away.
export async function setOwnLook($: EngineInterface, isOwn: boolean, now: Date): Promise<void> {
  const project = await projectNow($)

  if (project === undefined) {
    return
  }
  if (isOwn) {
    await setProjectLook($, project.root, await storedRef($))
  } else {
    await setProjectLook($, project.root, undefined)
    await applyCurrent($, now)
  }
}

// Removes every choice of a look that is gone.
export async function forgetLook($: EngineInterface, ref: string): Promise<void> {
  await forgetInProjects($, ref)
  if ((await commonRef($)) === ref) {
    await $.store.set(CURRENT_KEY, DEFAULT_LOOK)
  }
}

export type SwitchResult =
  | { ok: true; label: string; previous: string; previousLabel: string }
  | { ok: false; error: string }

// Applies `ref` and then stores it; on any failure nothing changes. It is stored for the project
// alone when that has a look of its own or `isForProject` gives it one.
export async function switchTo($: EngineInterface, ref: string, now: Date, isForProject = false): Promise<SwitchResult> {
  const result = await loadRef($, ref, now)

  if (!result.ok) {
    return { ok: false, error: result.error }
  }
  const previous = onScreen ?? { ref: DEFAULT_LOOK, label: 'Pixel Almanac' }

  await applyLook($, result.look)
  preview = undefined
  const project = await projectNow($)

  if (project !== undefined && (isForProject || project.ref !== undefined)) {
    await setProjectLook($, project.root, ref)
  } else {
    await $.store.set(CURRENT_KEY, ref)
  }
  chosenFor = { folder: await sessionFolder($), ref }
  clearFailure($)

  return { ok: true, label: result.look.label, previous: previous.ref, previousLabel: previous.label }
}
