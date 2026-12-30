import { OUTFITS } from './outfits/owl.generated'
import { ROWS } from './rows/owl.generated'
import { SHEETS } from './sheets/owl.generated'
import type { SpeciesArt } from './types'

// Night Transit. A train conductor with a signal paddle.
export const owl: SpeciesArt = {
  name: 'an owl conductor',
  color: '#5583ee',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '{-,-}' : '{o,o}'),
}
