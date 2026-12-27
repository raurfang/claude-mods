// What petting earns, in the order the pet gets it; it wears all it has earned. The pictures
// come from art/pets/outfit.py.
export const GIFTS = [
  { pets: 10, name: 'a bow', thanks: 'A bow! Thank you!' },
  { pets: 50, name: 'boots', thanks: 'Boots! Thank you!' },
  { pets: 100, name: 'a crown', thanks: 'A crown! Thank you!' },
] as const

// How many of the gifts a pet petted this often wears.
export function stageFor(pets: number): number {
  return GIFTS.filter(gift => pets >= gift.pets).length
}

// The gift this very pet brings, if any.
export function giftAt(pets: number): (typeof GIFTS)[number] | null {
  return GIFTS.find(gift => gift.pets === pets) ?? null
}
