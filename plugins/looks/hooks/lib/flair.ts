// What a bundled look adds beyond look.json: how the conversation is drawn and how it sounds.
// It lives in the mod because the look format has no field for it, and a checker that does not
// know a key refuses the look. Keyed by ref, so a library look with the same id gets nothing.

import type { ThemeSound, ThemeStyle } from 'claude-code'

import { breadboard } from '../flair/breadboard'
import { candyConsole } from '../flair/candy-console'
import { datamatics } from '../flair/datamatics'
import { factoryFloor } from '../flair/factory-floor'
import { mushroomDesk } from '../flair/mushroom-desk'
import { nightDrive } from '../flair/night-drive'
import { nightDriveVector } from '../flair/night-drive-vector'
import { nightTransit } from '../flair/night-transit'
import { pixelAlmanac } from '../flair/pixel-almanac'
import { winterCottage } from '../flair/winter-cottage'

type MessageColor = 'bg-user-message' | 'text-user-message' | 'bg-assistant-message' | 'text-assistant-message'

export type Flair = {
  // Six-digit hex per mode, merged into the theme's `colors.inputs`; the style names them.
  messages?: Record<'light' | 'dark', Record<MessageColor, `#${string}`>>
  style?: ThemeStyle
  sound?: ThemeSound
  // For a look whose scene changes with the date: the sound of each scene, by its name.
  soundByScene?: Readonly<Record<string, ThemeSound>>
}

export const FLAIR: Readonly<Record<string, Flair>> = {
  breadboard,
  'candy-console': candyConsole,
  datamatics,
  'factory-floor': factoryFloor,
  'mushroom-desk': mushroomDesk,
  'night-drive': nightDrive,
  'night-drive-vector': nightDriveVector,
  'night-transit': nightTransit,
  'pixel-almanac': pixelAlmanac,
  'winter-cottage': winterCottage,
  'winter-cottage-painted': winterCottage,
}
