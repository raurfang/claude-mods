import { OUTFITS } from './outfits/puffball.generated'
import { ROWS, TOOL_CALL_ROWS } from './rows/puffball.generated'
import { PORES, SHEETS, TOOL_CALL } from './sheets/puffball.generated'
import type { SpeciesArt } from './types'

// Haiku. A small round puffball with no cap; it puffs spores on each tool call.
export const puffball: SpeciesArt = {
  name: 'a puffball mushroom-person',
  color: 'white',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '(- -)' : '(o o)'),
  toolCall: { sheet: TOOL_CALL, rows: TOOL_CALL_ROWS, pores: PORES, text: '*puff*' },
}
