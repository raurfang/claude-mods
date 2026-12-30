import { OUTFITS } from './outfits/morel.generated'
import { ROWS } from './rows/morel.generated'
import { SHEETS } from './sheets/morel.generated'
import type { SpeciesArt } from './types'

// Fable. A tall honeycomb cap on a pale stem.
export const morel: SpeciesArt = {
  name: 'a morel mushroom-person',
  color: '#a0784e',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '[-.-]' : '[o.o]'),
}
