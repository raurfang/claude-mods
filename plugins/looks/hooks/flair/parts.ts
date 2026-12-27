// Pieces that several looks' message styles share.

import type { ThemeMessageRule } from 'claude-code'

// A reply is read all day, so it stays plain: the page's own colour under the words, which keeps
// the scene from showing through them, and no side padding, which would read as an indent beside
// the app's other rows. The shadow is the same colour: over a scene it softens the ground's edge.
export const PLAIN_REPLY: ThemeMessageRule = {
  color: 'text-assistant-message',
  backgroundColor: 'bg-assistant-message',
  radius: 3,
  paddingX: 0,
  paddingY: 4,
  shadow: { blur: 10, color: 'bg-assistant-message' },
}

// The outline of a 48-point pixel-art window, its corners cut in 2-point steps, `inset` points in.
export function pixelWindow(inset: number): string {
  const [a, b, c] = [inset, inset + 2, inset + 4]
  const [x, y, z] = [48 - a, 48 - b, 48 - c]

  return `M${c} ${a}H${z}V${b}H${y}V${c}H${x}V${z}H${y}V${y}H${z}V${x}H${c}V${y}H${b}V${z}H${a}V${c}H${b}V${b}H${c}Z`
}
