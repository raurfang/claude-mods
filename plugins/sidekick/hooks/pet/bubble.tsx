// What the pet says beside the message box, in a bubble over its head: while the pointer is
// on it, and by itself while a feeling after a test run plays. The bubble stays in the free strip the pet stands in, so it covers neither the
// conversation nor the rows above the box (art/ART.md, "Beside the message box").

import type { ElementConstructor, RenderElement } from 'claude-code'
import { CELL, COLUMNS, FIRST_COLUMN, ROWS, TOP } from './place'

// The pet's own outline, and a paper that reads on light and dark grounds.
const INK = '#2a1a2f'
const PAPER = '#fffdf4'
// The longest line and the most lines, in characters.
const LONGEST = 22
const MOST_LINES = 5
// Free pixels between the text and the bubble's top and bottom edge.
const PAD = 6
// The tail under the bubble, in pixels, and the middle of the cap it points at (CX in
// art/pets/canvas.py).
const TAIL = 6
const CAP = 38 - FIRST_COLUMN

// The text in lines of at most `width` characters. A longer word is cut, and what does not
// fit in the last line ends in an ellipsis.
export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (let word of text.split(' ')) {
    if (line !== '' && line.length + 1 + word.length <= width) {
      line += ` ${word}`
      continue
    }
    if (line !== '') {
      lines.push(line)
    }
    while (word.length > width) {
      lines.push(word.slice(0, width))
      word = word.slice(width)
    }
    line = word
  }
  lines.push(line)
  if (lines.length > MOST_LINES) {
    lines.length = MOST_LINES
    lines[MOST_LINES - 1] = `${(lines[MOST_LINES - 1] ?? '').slice(0, width - 1)}…`
  }

  return lines
}

type Px = readonly [x: number, y: number, width: number, height: number, colour: string]

// The bubble over a pet whose cell starts at `start`, in the cells of the Box it is drawn in.
// `room` is how many cells are free: to the right of `start`, or for `side` left, to the left
// of the pet's right edge.
export function bubble(
  { Box, Text }: { Box: ElementConstructor<any>; Text: ElementConstructor<any> },
  text: string,
  place: { side: 'left' | 'right'; start: number; room: number },
): RenderElement {
  const lines = wrap(text, Math.min(LONGEST, Math.floor(place.room) - 2))
  const columns = Math.max(...lines.map(line => line.length), COLUMNS - 4) + 2
  const left = place.side === 'left' ? place.start + COLUMNS - columns : place.start
  const width = columns * CELL.width
  const height = lines.length * CELL.height + 2 * PAD
  const tip = (place.start - left) * CELL.width + CAP
  const parts: Px[] = [
    [2, 0, width - 4, height, INK],
    [1, 1, width - 2, height - 2, INK],
    [0, 2, width, height - 4, INK],
    [2, 1, width - 4, height - 2, PAPER],
    [1, 2, width - 2, height - 4, PAPER],
  ]
  // Each row starts in the one above it: edges that only meet leave hairlines on some screens.
  for (let i = 0; i < TAIL; i++) {
    parts.push([tip - TAIL + i, height - 2 + i, 2 * (TAIL - i), 2, INK])
  }
  for (let i = 0; i < TAIL - 1; i++) {
    parts.push([tip - TAIL + i + 1, height - 2 + i, 2 * (TAIL - i - 1), 2, PAPER])
  }

  return (
    <Box
      position="absolute"
      left={left}
      bottom={ROWS - TOP / CELL.height}
      width={columns}
      height={height / CELL.height}
    >
      {parts.map(([x, y, across, down, colour]) => (
        <Box
          position="absolute"
          left={x / CELL.width}
          top={y / CELL.height}
          width={across / CELL.width}
          height={down / CELL.height}
          backgroundColor={colour}
        />
      ))}
      {lines.map((line, i) => (
        <Box position="absolute" left={1} top={PAD / CELL.height + i}>
          <Text color={INK}>{line}</Text>
        </Box>
      ))}
    </Box>
  )
}
