import { SHEETS } from './sheets/morel.generated'
import type { SpeciesArt } from './types'

// Fable. A tall honeycomb cap on a pale stem.
export const morel: SpeciesArt = {
  name: 'morel',
  color: '#a0784e',
  sheets: SHEETS,
  face: (look, isDozing) => (isDozing ? '[-.-]' : '[o.o]'),
}
