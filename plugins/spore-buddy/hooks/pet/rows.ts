// The Boxes that paint one picture of a RowSheet (art/rows.py makes the text).

import type { RowSheet } from './art/types'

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

export function rectsOf(sheet: RowSheet, picture: number): Rect[] {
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
