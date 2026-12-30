import { OUTFITS } from './outfits/cup.generated'
import { ROWS } from './rows/cup.generated'
import { SHEETS } from './sheets/cup.generated'
import type { SpeciesArt } from './types'

// Mushroom Desk. The D is the handle.
export const cup: SpeciesArt = {
  name: 'a coffee cup',
  color: '#b98f66',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '(- -)D' : '(o o)D'),
}
