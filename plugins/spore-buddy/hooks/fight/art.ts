// Drawing a monster: one SVG per monster for the desktop (the sheet stepped by SMIL
// inside a 16x16 viewport, as the pet does in ../pet/art) and a text glyph for the
// terminal. The sheets come from art/monsters.generated.ts.

import { TICK_MS } from '../pet/art'
import { MONSTER_SHEETS } from './art/monsters.generated'
import { MARCH_MS, effective } from './rules'
import type { Kind, Monster, MonsterSheet, MonsterSheetData, MonsterState, Size } from './types'

// 'vector': sheets as SVG paths with a hover layer. 'png': each sheet as one embedded image.
export type MonsterArt = 'vector' | 'png'

// Art pixels per frame side, and CSS pixels per art pixel by size.
export const MONSTER_FRAME = 16
export const ZOOM: Record<Size, number> = { small: 2, medium: 3, boss: 4 }

const SHEET_OF: Record<MonsterState, MonsterSheet> = {
  idle: 'idle',
  hit: 'hit',
  knockedOut: 'knockedOut',
  marching: 'march',
}

const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The sheet as a strip sliding left one frame at a time (discrete steps, so frames never
// smear), `once` for a single play that freezes on the last frame. The PNG is already
// scaled by zoom x 2, so its viewBox stays in art pixels.
function play(sheet: MonsterSheetData, zoom: number, art: MonsterArt, once: boolean): string {
  const steps = Array.from({ length: sheet.frames }, (_, i) => `${-i * MONSTER_FRAME} 0`).join(';')
  const seconds = (sheet.frames / sheet.fps).toFixed(3)
  const repeat = once ? 'repeatCount="1" fill="freeze"' : 'repeatCount="indefinite"'
  const content =
    art === 'png'
      ? `<image href="data:image/png;base64,${sheet.png[zoom as 2 | 3 | 4]}" x="0" y="0" width="${sheet.frames * MONSTER_FRAME}" height="${MONSTER_FRAME}" image-rendering="pixelated"/>`
      : sheet.svg + (sheet.hover ? `<g class="hover">${sheet.hover}</g>` : '')

  return (
    `<g shape-rendering="crispEdges"><animateTransform attributeName="transform" type="translate" ` +
    `values="${steps}" dur="${seconds}s" calcMode="discrete" ${repeat}/>${content}</g>`
  )
}

// The hover layer shows only while the pointer is over the monster (vector variant).
const HOVER_STYLE = '<style>.hover{display:none}svg:hover .hover{display:inline}</style>'

// A marching monster walks right, a whole art pixel at a time, out of the viewport.
function march(body: string, id: string): string {
  const steps = Array.from({ length: MONSTER_FRAME + 1 }, (_, i) => `${i} 0`).join(';')

  return (
    `<g id="${id}"><animateTransform attributeName="transform" type="translate" values="${steps}" ` +
    `dur="${(MARCH_MS / 1000).toFixed(3)}s" calcMode="discrete" repeatCount="1" fill="freeze"/>${body}</g>`
  )
}

// The monster's SVG at `now`, or null once it is gone. Idle depends on the monster alone,
// so the desktop keeps its loop; the other states carry an id with `since`, so a second
// hit (or a new march) is a new source and plays again.
export function monsterSvg(m: Monster, now: number, art: MonsterArt): string | null {
  const { state, since } = effective(m, now)
  if (state === 'gone') return null
  const zoom = ZOOM[m.size]
  const sheet = MONSTER_SHEETS[m.kind][SHEET_OF[state]]
  const once = state === 'hit' || state === 'knockedOut'
  let body = play(sheet, zoom, art, once)
  if (state === 'marching') body = march(body, `march-${m.id}-${since}`)
  else if (once) body = `<g id="${state === 'hit' ? 'hit' : 'ko'}-${m.id}-${since}">${body}</g>`
  const title = art === 'vector' ? `<title>${escapeXml(m.shortSummary ?? m.summary)}</title>` : ''
  const style = art === 'vector' ? HOVER_STYLE : ''
  const px = MONSTER_FRAME * zoom

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MONSTER_FRAME} ${MONSTER_FRAME}" width="${px}" height="${px}" overflow="hidden">` +
    `${title}${style}${body}</svg>`
  )
}

// The alt text: "a beetle, boss of the findings in register.tsx", else "a snail, a finding in choose.ts".
export function monsterAlt(m: Monster): string {
  const file = m.file.split('/').pop() || m.file
  return m.size === 'boss'
    ? `a ${m.kind}, boss of the findings in ${file}`
    : `a ${m.kind}, a finding in ${file}`
}

const GLYPH: Record<Kind, string> = { beetle: '}o{', snail: '@_', ghost: '~o~', slime: '(..)' }
const COLOR: Record<Kind, string> = { beetle: 'blue', snail: 'yellow', ghost: 'white', slime: 'green' }

// The terminal glyph group at clock tick `tick`, or null once the monster is gone. The boss
// is bracketed; a hit appends `*`; knocked out, `x_x` replaces the glyph; marching, the
// glyph moves right one space per tick since it began (tick = floor(now / TICK_MS)).
export function terminalMonster(m: Monster, now: number, tick: number): { text: string; color: string } | null {
  const { state, since } = effective(m, now)
  if (state === 'gone') return null
  const glyph = state === 'knockedOut' ? 'x_x' : GLYPH[m.kind]
  const shown = m.size === 'boss' ? `[${glyph}]` : glyph
  let text = shown
  if (state === 'hit') text = m.size === 'boss' ? `${shown}*` : `${glyph}*`
  if (state === 'marching') {
    // `tick` is the caller's clock (now / TICK_MS); the shift counts ticks since the march began.
    const shift = Math.max(0, tick - Math.floor(since / TICK_MS))
    text = ' '.repeat(shift) + shown
  }

  return { text, color: COLOR[m.kind] }
}
