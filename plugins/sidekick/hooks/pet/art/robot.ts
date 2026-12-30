import { OUTFITS } from './outfits/robot.generated'
import { ROWS } from './rows/robot.generated'
import { SHEETS } from './sheets/robot.generated'
import type { SpeciesArt } from './types'

// Factory Floor. A steel robot with a screen for a face and a beacon on its head.
export const robot: SpeciesArt = {
  name: 'a robot',
  color: '#eda812',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '[-_-]' : '[o_o]'),
}
