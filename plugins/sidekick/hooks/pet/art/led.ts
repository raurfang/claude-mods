import { OUTFITS } from './outfits/led.generated'
import { ROWS } from './rows/led.generated'
import { SHEETS } from './sheets/led.generated'
import type { SpeciesArt } from './types'

// Breadboard. A light-emitting diode with wires for arms.
export const led: SpeciesArt = {
  name: 'a green LED',
  color: '#22b455',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '(=- -=)' : '(=o o=)'),
}
