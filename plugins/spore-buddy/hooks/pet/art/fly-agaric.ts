import { SHEETS } from './sheets/fly-agaric.generated'
import type { SpeciesArt } from './types'

// Opus. Red cap, white spots: the original Spore Buddy.
export const flyAgaric: SpeciesArt = {
  name: 'fly agaric',
  color: 'red',
  sheets: SHEETS,
  face: (look, isDozing) => (isDozing ? '(-.-)' : '(o.o)'),
}
