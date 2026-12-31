import { OUTFITS } from './outfits/plant.generated'
import { ROWS } from './rows/plant.generated'
import { SHEETS } from './sheets/plant.generated'
import type { SpeciesArt } from './types'

// No look has it now (Candy Console did until 0.20.2). The face is on the pot.
export const plant: SpeciesArt = {
  name: 'a potted plant',
  color: '#7cb518',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '\\(- -)/' : '\\(o o)/'),
}
