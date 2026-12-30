import { OUTFITS } from './outfits/zebra.generated'
import { ROWS } from './rows/zebra.generated'
import { SHEETS } from './sheets/zebra.generated'
import type { SpeciesArt } from './types'

// Datamatics. A cub in black, white and grey.
export const zebra: SpeciesArt = {
  name: 'a zebra',
  color: 'gray',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '/(- -)/' : '/(o o)/'),
}
