import { PORES, SHEETS, TOOL_CALL } from './sheets/puffball.generated'
import type { SpeciesArt } from './types'

// Haiku. A small round puffball with no cap; it puffs spores on each tool call.
export const puffball: SpeciesArt = {
  name: 'puffball',
  color: 'white',
  sheets: SHEETS,
  face: (look, isDozing) => (isDozing ? '(- -)' : '(o o)'),
  toolCall: { sheet: TOOL_CALL, pores: PORES, text: '*puff*' },
}
