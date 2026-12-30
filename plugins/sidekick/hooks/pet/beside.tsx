// The pet beside the message box. That place takes Boxes and Text and no picture, so each
// frame is drawn as a few hundred coloured Boxes (art/ART.md, "Beside the message box").

import type { ClientModule, ClientSurface, RenderElement } from 'claude-code'
import { HEARTS_ROWS } from './art/rows/hearts.generated'
import type { Outfit, RowSheet } from './art/types'
import { CELL, COLUMNS, FIRST_COLUMN, leftOfBox, roomLeftOf, ROWS, TOP } from './place'
import { dressed, isSamePicture, rectsOf } from './rows'
import type { Rect } from './rows'

export type BesideProps = {
  // The sheet of the species and mood; null while the pet stands in the band.
  pet: RowSheet | null
  // What it wears over that sheet; null before the first gift.
  outfit: Outfit | null
  // Right of the box the region is the pet's cell. Left of it the region reaches over the
  // whole pane, and the pet finds its place there.
  side: 'left' | 'right'
  // Whether the gutter right of the box is wide enough, for the hooks module to hear (it
  // cannot be told from a drawing hook). Left of the box the Client finds that out itself.
  hasRoom: boolean
  isWorking: boolean
  // The tool-call puff of a species that has one: `calls` going up plays it, from the pore
  // of the frame the pet is on.
  puff: { calls: number; sheet: RowSheet; pores: ReadonlyArray<readonly [number, number]> } | null
}

// How the pet stands, whole each time: a post replaces one that has not left yet. `spot` is
// its place left of the box. The hooks module draws the bubble from it, since a Client is cut
// at its own edge.
type Standing = { hasRoom: boolean; isHovered: boolean; spot: { start: number; room: number } | null }
export type BesideMessage = Standing & { petted?: { isWorking: boolean } }

type Overlay = { sheet: RowSheet; frame: number; dx: number; dy: number; stop: () => void }

// Changed in place: timers and the pointer listener outlive the call that set them.
type Live = {
  props: BesideProps
  frame: number
  isHovered: boolean
  timer: { fps: number; stop: () => void } | null
  hearts: Overlay | null
  puff: Overlay | null
  told: Standing | null
}
type Surface = ClientSurface<{ live: Live }>

function play(surface: Surface, live: Live, slot: 'hearts' | 'puff', sheet: RowSheet, dx = 0, dy = 0): void {
  live[slot]?.stop()
  const overlay: Overlay = { sheet, frame: 0, dx, dy, stop: () => {} }
  overlay.stop = surface.every(1000 / sheet.fps, () => {
    overlay.frame += 1
    // The last frame is empty.
    if (overlay.frame >= sheet.frames - 1) {
      overlay.stop()
      live[slot] = null
    }
    surface.setState({ live })
  })
  live[slot] = overlay
}

// The picture the pet is on: the hovered frames come first in a sheet.
function pictureOf(live: Live): number {
  const { pet } = live.props

  return pet === null ? 0 : (live.frame % pet.frames) + (live.isHovered ? 0 : pet.frames)
}

function keepTime(surface: Surface, live: Live): void {
  const fps = live.props.pet === null || surface.isMotionReduced ? 0 : live.props.pet.fps
  if ((live.timer?.fps ?? 0) === fps) {
    return
  }
  live.timer?.stop()
  live.timer =
    fps === 0
      ? null
      : {
          fps,
          stop: surface.every(1000 / fps, () => {
            const { pet } = live.props
            const was = pictureOf(live)
            live.frame += 1
            if (pet && !isSamePicture(pet, was, pictureOf(live))) {
              surface.setState({ live })
            }
          }),
        }
}

function isSame(a: Standing | null, b: Standing): boolean {
  return (
    a !== null &&
    a.hasRoom === b.hasRoom &&
    a.isHovered === b.isHovered &&
    a.spot?.start === b.spot?.start &&
    a.spot?.room === b.spot?.room
  )
}

const Beside: ClientModule<BesideProps, { live: Live }> = (props, surface) => {
  const { Box } = surface.elements
  const live: Live = surface.state?.live ?? {
    props,
    frame: 0,
    isHovered: false,
    timer: null,
    hearts: null,
    puff: null,
    told: null,
  }
  const before = live.props
  live.props = props

  if (surface.state === undefined) {
    surface.onPointer(e => {
      if (e.type === 'enter' || e.type === 'leave') {
        live.isHovered = e.type === 'enter'
        surface.setState({ live })
      }
      if (e.type === 'down' && e.button === 'left' && live.props.pet !== null) {
        if (!surface.isMotionReduced) {
          play(surface, live, 'hearts', HEARTS_ROWS)
        }
        if (live.told !== null) {
          surface.post({ ...live.told, petted: { isWorking: live.props.isWorking } } satisfies BesideMessage)
        }
        surface.setState({ live })
      }
    })
    surface.setState({ live })
  }
  const isLeft = props.side === 'left'
  const start = isLeft ? leftOfBox(surface.beneath) : 0
  const hasRoom = isLeft ? start !== null : props.hasRoom
  // Before the first layout the left side knows nothing yet.
  const isKnown = !isLeft || surface.columns > 0
  if (props.pet === null || start === null) {
    live.isHovered = false
  }
  const spot = isLeft && start !== null ? { start, room: roomLeftOf(surface.beneath, start) } : null
  const standing: Standing = { hasRoom, isHovered: live.isHovered, spot }
  if (isKnown && !isSame(live.told, standing)) {
    live.told = standing
    surface.post(standing satisfies BesideMessage)
  }
  // A new mood starts its loop from the first frame, and so does a new outfit: the pet cheers
  // for it from the start.
  if (before.pet?.pictures !== props.pet?.pictures || before.outfit?.pictures !== props.outfit?.pictures) {
    live.frame = 0
  }
  keepTime(surface, live)

  const { pet, puff } = props
  if (pet === null || start === null) {
    live.hearts?.stop()
    live.puff?.stop()
    live.hearts = live.puff = null

    return <Box width={0} height={1} />
  }

  const frame = live.frame % pet.frames
  if (puff && before.puff && puff.calls > before.puff.calls && !surface.isMotionReduced) {
    const [dx, dy] = puff.pores[frame] ?? [0, 0]
    play(surface, live, 'puff', puff.sheet, dx, dy)
  }

  const draw = (rects: Rect[], dx = 0, dy = 0): RenderElement[] =>
    rects.map(r => (
      <Box
        position="absolute"
        left={Number((start + (r.x + dx - FIRST_COLUMN) / CELL.width).toFixed(3))}
        top={(r.y + dy + TOP) / CELL.height}
        width={Number((r.width / CELL.width).toFixed(4))}
        height={r.height / CELL.height}
        backgroundColor={r.colour}
      />
    ))

  return (
    <Box position="relative" width={isLeft ? surface.columns : COLUMNS} height={ROWS}>
      {draw(dressed(pet, props.outfit, pictureOf(live)))}
      {live.puff ? draw(rectsOf(live.puff.sheet, live.puff.frame), live.puff.dx, live.puff.dy) : null}
      {live.hearts ? draw(rectsOf(live.hearts.sheet, live.hearts.frame)) : null}
    </Box>
  )
}

export default Beside
