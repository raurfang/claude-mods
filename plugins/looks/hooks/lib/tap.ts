// Clicks on the backdrop that a scene answers. A click says where it landed as a share of the
// window, never how large the window is, so an area is generous: it covers what it stands for at
// every window shape from 4:5 to 2:1.
//
// Candy Console's shader draws its answer. The other scenes are Svgs with the mark /*tap*/ once in
// their <style> (art/pixelsvg.py): class `tap` shows after a click, `rest` until one, and every
// animation's delay subtracts --t. A changed source starts its animations over, so --t tells the
// new drawing how long the scene had run.
//
// The app hears no click on the backdrop while a question, a menu or a dialog is open anywhere in
// the session, the box with buttons under a finished turn included.

//
// Datamatics, Factory Floor, Mushroom Desk, both Night Drives and Night Transit move only while Claude works,
// with the mark /*work*/ in the same place: while one stands, its animations are held at --t, and class `idle` shows instead of class `work`. The
// animations stay in the drawing: without them the app would take another way to draw it.
//
// Each of them also shows that Claude waits for the person: class `wait` then, with class `glow`
// moving on while the rest is held.
//
// Breadboard, Pixel Almanac and both Winter Cottages move all the time and go on doing so in a wait:
// class `wait` shows then too, by a rule at /*tap*/, and class `calm` goes. Candy Console's shader is
// told of the wait and its drawing stays, since a new one would start the shader over.

import type { SessionState } from 'claude-code'

import type { SceneState } from '../../types'
import { sceneKey } from './scene-key'

type Area = { left: number; right: number; top: number; bottom: number }

export const TAP_MARK = '/*tap*/'

export const WORK_MARK = '/*work*/'

const WORKS: ReadonlySet<string> = new Set([
  sceneKey('datamatics', 'field'),
  sceneKey('factory-floor', 'floor'),
  sceneKey('mushroom-desk', 'desk'),
  sceneKey('night-drive', 'drive'),
  sceneKey('night-drive-vector', 'drive'),
  sceneKey('night-transit', 'map'),
])

const CALLS: ReadonlySet<string> = new Set([
  sceneKey('breadboard', 'board'),
  sceneKey('candy-console', 'desk'),
  sceneKey('pixel-almanac', 'spring'),
  sceneKey('pixel-almanac', 'summer'),
  sceneKey('pixel-almanac', 'autumn'),
  sceneKey('pixel-almanac', 'winter'),
  sceneKey('winter-cottage', 'cottage'),
  sceneKey('winter-cottage-painted', 'cottage'),
])

const STANDS = '.work{display:none}.idle{display:inline}*{animation-play-state:paused!important}'

// Its selector outranks the star above.
const SHOWS_WAIT = '.wait{display:inline}.glow{animation-play-state:running!important}'

// The clock's rule stands after the mark and would light its segments again.
const SHOWS_CALL = '.wait{display:inline}.calm{display:none!important}'

const SHOWS_TAP = '.tap{display:inline}.rest{display:none}'

const AREAS: Readonly<Record<string, Area>> = {
  // The lamp.
  [sceneKey('candy-console', 'desk')]: { left: 0.76, right: 1, top: 0.64, bottom: 0.92 },
  // The LED with its glow.
  [sceneKey('breadboard', 'board')]: { left: 0.88, right: 1, top: 0.56, bottom: 0.7 },
  // The snowman, with room for his hat.
  [sceneKey('pixel-almanac', 'winter')]: { left: 0.84, right: 1, top: 0.72, bottom: 0.94 },
}

// What Claude does: it works, it waits for the person, or neither. A dialog that the person opened
// themselves asks nothing of them.
export type Doing = 'work' | 'wait' | 'rest'

export function doingOf(state: SessionState | undefined): Doing {
  if (state?.status === 'busy') {
    return 'work'
  }

  return state?.status === 'waiting' && state.waitingFor !== 'dialog open' ? 'wait' : 'rest'
}

export type Tap = { scene: string; x: number; y: number }

// Seconds the scene has run at `now`, for its next drawing. A scene that stands runs no further.
export function secondsRun(scene: SceneState, now: number): number {
  return scene.isStopped ? scene.ran : Math.max(0, Math.round((now - scene.since) / 100) / 10)
}

// The scene after a click: one tap more when it hit, the same object when it did not.
export function tapped(scene: SceneState | null, tap: Tap, now: number): SceneState | null {
  if (scene === null || scene.key !== tap.scene || !Object.hasOwn(AREAS, scene.key)) {
    return scene
  }
  const area = AREAS[scene.key]
  const isHit = area !== undefined && tap.x >= area.left && tap.x <= area.right && tap.y >= area.top && tap.y <= area.bottom

  return isHit ? { ...scene, taps: scene.taps + 1, ran: secondsRun(scene, now) } : scene
}

// The scene to show when `next` is applied over `shown`. The same scene again, as on Keep or a
// reload of the mod, keeps what the clicks did and how long it had run.
export function carried(shown: SceneState | null, next: SceneState): SceneState {
  if (shown === null || shown.key !== next.key) {
    return next
  }
  const ran = shown.source === next.source ? shown.ran : secondsRun(shown, next.since)

  return { ...next, taps: shown.taps, since: shown.since, ran, isStopped: shown.isStopped, isWaiting: shown.isWaiting }
}

// The scene as Claude starts to work, stops or waits: the same object where nothing changes for it. One
// that moves all the time changes with a wait alone.
// `since` moves on by as long as the scene stood, so its time goes on from where it stopped.
export function paced(scene: SceneState | null, doing: Doing, now: number): SceneState | null {
  if (scene === null) {
    return scene
  }
  const isWaiting = doing === 'wait'

  if (!WORKS.has(scene.key)) {
    return !CALLS.has(scene.key) || scene.isWaiting === isWaiting ? scene : { ...scene, ran: secondsRun(scene, now), isWaiting }
  }
  const isStopped = doing !== 'work'

  if (scene.isStopped === isStopped && scene.isWaiting === isWaiting) {
    return scene
  }

  return isStopped
    ? { ...scene, ran: secondsRun(scene, now), isStopped, isWaiting }
    : { ...scene, since: now - scene.ran * 1_000, isStopped, isWaiting }
}

// The source to draw. It depends on the state alone, so a redraw for another reason gives the
// same text and leaves the animations running.
export function drawnSource({ key, source, taps, ran, isStopped, isWaiting }: SceneState): string {
  const shows = isStopped
    ? STANDS + (isWaiting ? SHOWS_WAIT : '')
    : (taps % 2 === 1 ? SHOWS_TAP : '') + (isWaiting ? SHOWS_CALL : '')

  return ran === 0 && shows === '' ? source : source.replace(WORKS.has(key) ? WORK_MARK : TAP_MARK, `svg{--t:${ran}s}${shows}`)
}
