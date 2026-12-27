// The pet's place beside the message box, in the cells that place counts in.

import type { Beneath } from 'claude-code'
import { FRAME } from './art/sheets/frame.generated'
import { COLUMNS_USED } from './art/rows/hearts.generated'

// One cell there, in CSS pixels: the app's code font (Anthropic Mono, 0.6 em wide) at
// 13 px, with a line of round(1.2em, 1px). Another code font or size scales the pet.
export const CELL = { width: 7.8, height: 16 }
// How far the pet's feet stand above the foot of the row under the message box, in pixels.
export const LIFT = 12

export const FIRST_COLUMN = COLUMNS_USED.first
export const COLUMNS = Math.ceil(COLUMNS_USED.count / CELL.width)
export const ROWS = Math.ceil((FRAME.height + LIFT) / CELL.height)
// The top of the pet's frame in the cell, in pixels.
export const TOP = ROWS * CELL.height - LIFT - FRAME.height

// Free cells between the pet's frame and the message box when it stands left of the box.
// Small, since the frame keeps its own free room there for the z's, the lantern and the
// hearts.
const LEFT_GAP = 0.5

// Where the pet's cell starts when it stands left of the message box, in the cells of a
// region that reaches over the whole chat pane and ends 10 px right of the box; null where
// there is no room. `beneath` names what must stay uncovered: the message box, what lies
// past the pane's edge, and the like. The pet takes the last free strip that ends at one of
// them. (The strip right of the box ends at none, so an app that names nothing gives null.)
export function leftOfBox(beneath: readonly Beneath[]): number | null {
  const taken = beneath
    .filter(b => b.kind === 'interface' && b.y < ROWS && b.y + b.rows > 0)
    .sort((a, b) => a.x - b.x)
  let found: number | null = null
  let end = 0
  for (const b of taken) {
    if (b.x - end >= COLUMNS + LEFT_GAP) {
      found = b.x - LEFT_GAP - COLUMNS
    }
    end = Math.max(end, b.x + b.columns)
  }

  return found
}

// The free cells from the end of what lies left of the pet's cell to the cell's right edge:
// what its bubble may take there.
export function roomLeftOf(beneath: readonly Beneath[], start: number): number {
  const ends = beneath
    .filter(b => b.kind === 'interface' && b.y < ROWS && b.y + b.rows > 0 && b.x < start)
    .map(b => b.x + b.columns)

  return start + COLUMNS - Math.max(0, ...ends)
}
