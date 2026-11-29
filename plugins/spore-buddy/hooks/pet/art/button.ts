import { SHEETS } from './sheets/button.generated'
import type { SpeciesArt } from './types'

// A model the mod does not know: a plain grey button mushroom.
export const button: SpeciesArt = {
  name: 'button mushroom',
  color: 'gray',
  sheets: SHEETS,
  face: (look, isDozing) => (isDozing ? '(-_-)' : '(o_o)'),
}
