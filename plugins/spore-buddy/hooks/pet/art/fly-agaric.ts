import { OUTFITS } from './outfits/fly-agaric.generated'
import { ROWS } from './rows/fly-agaric.generated'
import { SHEETS } from './sheets/fly-agaric.generated'
import type { SpeciesArt } from './types'

// Opus. Red cap, white spots: the original Spore Buddy.
export const flyAgaric: SpeciesArt = {
  name: 'fly agaric',
  color: 'red',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '(-.-)' : '(o.o)'),
}
