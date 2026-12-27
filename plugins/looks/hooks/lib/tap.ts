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

import type { SceneState } from '../../types'
import { sceneKey } from './scene-key'

type Area = { left: number; right: number; top: number; bottom: number }

export const TAP_MARK = '/*tap*/'

const AREAS: Readonly<Record<string, Area>> = {
  // The lamp.
  [sceneKey('candy-console', 'desk')]: { left: 0.76, right: 1, top: 0.64, bottom: 0.92 },
  // The LED with its glow.
  [sceneKey('breadboard', 'board')]: { left: 0.88, right: 1, top: 0.56, bottom: 0.7 },
  // The snowman, with room for his hat.
  [sceneKey('pixel-almanac', 'winter')]: { left: 0.84, right: 1, top: 0.72, bottom: 0.94 },
}

export type Tap = { scene: string; x: number; y: number }

// Seconds the scene has run at `now`, for its next drawing.
export function secondsRun(scene: SceneState, now: number): number {
  return Math.max(0, Math.round((now - scene.since) / 100) / 10)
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

  return { ...next, taps: shown.taps, since: shown.since, ran }
}

// The source to draw. It depends on the state alone, so a redraw for another reason gives the
// same text and leaves the animations running.
export function drawnSource({ source, taps, ran }: SceneState): string {
  const shows = taps % 2 === 1 ? '.tap{display:inline}.rest{display:none}' : ''

  return ran === 0 && shows === '' ? source : source.replace(TAP_MARK, `svg{--t:${ran}s}${shows}`)
}
