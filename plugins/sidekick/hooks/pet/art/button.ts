import { OUTFITS } from './outfits/button.generated'
import { ROWS } from './rows/button.generated'
import { SHEETS } from './sheets/button.generated'
import type { SpeciesArt } from './types'

// A model the mod does not know: a plain grey button mushroom.
export const button: SpeciesArt = {
  name: 'a button mushroom mushroom-person',
  color: 'gray',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '(-_-)' : '(o_o)'),
}
