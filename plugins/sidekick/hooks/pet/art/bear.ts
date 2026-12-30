import { OUTFITS } from './outfits/bear.generated'
import { ROWS } from './rows/bear.generated'
import { SHEETS } from './sheets/bear.generated'
import type { SpeciesArt } from './types'

// Winter Cottage, in pixel art and painted. The hat is knitted.
export const bear: SpeciesArt = {
  name: 'a polar bear cub',
  color: '#8390c4',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '@(-.-)@' : '@(o.o)@'),
}
