// The Boxes that paint one picture of a RowSheet (art/rows.py makes the text).

import type { Outfit, Painted, RowSheet } from './art/types'

const FRAME_WIDTH = 96
const FRAME_HEIGHT = 64
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const VALUE = new Map([...DIGITS].map((c, i) => [c, i]))
// How far a Box runs on under the one that starts where it ends, in art pixels. The app
// rounds each edge to a screen pixel, and two edges that only meet can leave a gap.
const TUCK = 0.5

// In art pixels, in painting order.
export type Rect = { x: number; y: number; width: number; height: number; colour: string }

function numberAt(text: string, at: number, count: number): number {
  let n = 0
  for (let i = at; i < at + count; i++) n = n * 64 + (VALUE.get(text[i] ?? 'A') ?? 0)

  return n
}

// Whether two pictures of a sheet are the same: a held pose repeats its picture.
export function isSamePicture(sheet: RowSheet, a: number, b: number): boolean {
  const size = FRAME_HEIGHT * 2

  return sheet.pictures.slice(a * size, (a + 1) * size) === sheet.pictures.slice(b * size, (b + 1) * size)
}

export function rectsOf(sheet: Painted, picture: number): Rect[] {
  const rows = sheet.rows.split(' ')
  const done: Rect[] = []
  // A stroke that repeats in the next row grows its Box down.
  let open = new Map<number, Rect>()
  for (let y = 0; y < FRAME_HEIGHT; y++) {
    const row = rows[numberAt(sheet.pictures, (picture * FRAME_HEIGHT + y) * 2, 2)] ?? ''
    const next = new Map<number, Rect>()
    for (let i = 0; i < row.length; i += 4) {
      const stroke = numberAt(row, i, 4)
      let rect = open.get(stroke)
      if (rect) {
        rect.height += 1
      } else {
        const at = (stroke & 511) * 6
        const tuck = (stroke >> 9) & 1 ? TUCK : 0
        const colour = `#${sheet.colours.slice(at, at + 6)}`
        rect = { x: stroke >> 17, y, width: ((stroke >> 10) & 127) + tuck, height: 1, colour }
        done.push(rect)
      }
      next.set(stroke, rect)
    }
    open = next
  }

  // In a row, a stroke is painted after those that start left of it.
  return done.sort((a, b) => a.x - b.x)
}

// The same picture with what the pet wears over it. A Box of the pet that the outfit covers
// whole is left out: a Client's tree has a limit, and the outfit needs Boxes of its own.
export function dressed(sheet: RowSheet, outfit: Outfit | null, picture: number): Rect[] {
  const body = rectsOf(sheet, picture)
  if (outfit === null) {
    return body
  }
  const worn = rectsOf(outfit, numberAt(outfit.order, picture, 1))
  const covered = new Set<number>()
  const pixels = (r: Rect): number[] => {
    const out: number[] = []
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + Math.floor(r.width); x++) out.push(y * FRAME_WIDTH + x)
    }

    return out
  }
  for (const r of worn) for (const p of pixels(r)) covered.add(p)

  return [...body.filter(r => !pixels(r).every(p => covered.has(p))), ...worn]
}
