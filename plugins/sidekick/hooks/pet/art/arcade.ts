import { OUTFITS } from './outfits/arcade.generated'
import { ROWS } from './rows/arcade.generated'
import { SHEETS } from './sheets/arcade.generated'
import type { SpeciesArt } from './types'

// Night Drive, in pixel art and in vector. The face is on the cabinet's screen.
export const arcade: SpeciesArt = {
  name: 'an arcade cabinet',
  color: '#a45cf5',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '|-_-|' : '|o_o|'),
}
