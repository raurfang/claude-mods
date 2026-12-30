import { OUTFITS } from './outfits/chanterelle.generated'
import { ROWS } from './rows/chanterelle.generated'
import { SHEETS } from './sheets/chanterelle.generated'
import type { SpeciesArt } from './types'

// Sonnet. An orange funnel with a wavy rim, the stem running up into it.
export const chanterelle: SpeciesArt = {
  name: 'a chanterelle mushroom-person',
  color: 'yellow',
  sheets: SHEETS,
  rows: ROWS,
  outfits: OUTFITS,
  face: (look, isDozing) => (isDozing ? '{-.-}' : '{o.o}'),
}
