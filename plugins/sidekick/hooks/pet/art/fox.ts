import { OUTFITS } from './outfits/fox.generated'
import { ROWS } from './rows/fox.generated'
import { SHEETS } from './sheets/fox.generated'
import type { SpeciesArt } from './types'

// Pixel Almanac. A cub in a scarf.
export const fox: SpeciesArt = {
  name: 'a fox',
  color: '#e36a2e',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '^-.-^' : '^o.o^'),
}
