import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { runLook } from './commands'
import { applyAgain, applyCurrent, followProject, isLookLost, unpublish } from './lib/apply'
import { libraryBase } from './lib/library'
import { doingOf, drawnSource, paced, tapped } from './lib/tap'
import { endTurn, resumeTurn, secondsShown, startTurn, STRIP_HEIGHT, STRIP_WIDTH, stripFor, timeRun } from './lib/work-row'
import { keepPane, lockSnapshot, putPaneBack, registerPane, syncPane } from './pane'

export const PLUGIN = 'looks'

// The same atom lib/apply.ts writes (the engine's scan wants it written in each file that uses
// it); keep the shape tag the same in both.
const sceneAtom = atom({ plugin: 'looks', key: 'scene' } as const, null, { shape: 'scene-5' })

// The same atom lib/work-row.ts writes, for the same reason.
const turnAtom = atom({ plugin: 'looks', key: 'turn' } as const, null, { shape: 'turn-1' })

// Whether a conversation ended whose $.state may still be emptied under the look.
let hasEnded = false
// Whether the browse pane still waits to be put back after that.
let isPaneDue = false

export const register: Register = (on, options) => {
  const base = libraryBase(options.library)

  on('session.start', async ($, e, next) => {
    // A set made before a desktop client attaches still stands and draws once one does,
    // so isDrawn: false here is not worth reporting.
    await applyCurrent($, new Date())
    // The pane state survives a hot reload, the preview does not: drop a Keep and Revert left
    // for a look no longer on screen.
    await syncPane($, base, false)
    await resumeTurn($)

    try {
      await $.command.register({
        name: 'look',
        description: 'Switch, install or browse looks for the desktop and mobile apps',
        argumentHint: '[<look>|here [<look>|off]|install <author>/<id>|update|remove <look>|browse]',
      })
    } catch {
      // Without the command the stored look still draws.
    }

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'unload') {
      await unpublish($)
    } else {
      hasEnded = true
      // The rows kept now are for after this end, not for a write still due from the one before.
      isPaneDue = false
      await keepPane($)
    }

    return next(e)
  })

  on('command.run', { command: 'look' }, async ($, e) => {
    await followProject($, new Date())
    const lock = await lockSnapshot($)
    const text = await runLook($, e.args, new Date(), base)

    // A switch from the prompt ends any preview in the browse pane and moves its current mark;
    // an install or remove from the prompt changes its rows.
    await syncPane($, base, (await lockSnapshot($)) !== lock)

    return { text }
  })

  registerPane(on, base)

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isOurs = e.props.plugin === PLUGIN || e.props.plugin.startsWith(`${PLUGIN}@`)

    if (!isOurs || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }
    // Read before deciding, so a later write redraws this backdrop.
    const scene = await read($, sceneAtom)

    if (scene === null || scene.key !== e.props.scene) {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    const svg = <Svg source={drawnSource(scene)} alt={scene.alt} isInteractive />

    // The Svg is a finished scene by itself: it shows alone on mobile, under Reduce Motion
    // and wherever the shader does not play. The module path must be a literal.
    // A click on Candy Console, or a wait, changes `values` alone: the source stays, so the shader runs on.
    return scene.shader === 'candy-paint' && e.surface === 'desktop' ? (
      <Shader module="./looks/candy-paint.ts" values={{ flip: scene.taps % 2, wait: scene.isWaiting ? 1 : 0 }}>
        {svg}
      </Shader>
    ) : (
      svg
    )
  })

  // The row in the chat while Claude works. The app gives it one line of text, and a tree of ours takes
  // the place of the app's own mark and seconds. So the seconds are drawn here, before the words: a
  // long step is cut at the right edge.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.message !== null) {
      return next(e)
    }
    const scene = await read($, sceneAtom)
    const strip = scene === null ? undefined : stripFor(scene.key)

    if (strip === undefined) {
      return next(e)
    }
    // Read last, so the count draws no row again but this one.
    const turn = await read($, turnAtom)
    const time = turn === null ? undefined : timeRun(await secondsShown($, turn.since))
    const { Box, Svg, Text } = $.ui.resolve(e)

    // The source stays the same from second to second: a new one would start the strip over. So does the
    // place of the seconds: digits differ in width, and the words would move with them.
    return (
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Svg source={strip} alt="Claude is working" width={STRIP_WIDTH} height={STRIP_HEIGHT} />
        {time === undefined ? null : (
          <Box width={time.length} flexShrink={0}>
            <Text dimColor>{time}</Text>
          </Box>
        )}
        {await next(e)}
      </Box>
    )
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (await followProject($, new Date())) {
        await syncPane($, base, false)
      }
      await startTurn($)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await endTurn($)
    }

    return next(e)
  })

  // While Claude waits for the person nothing works either, and every scene shows it.
  // /clear and /resume empty $.state while the look stays, and no session.start follows. They do it once
  // every mod is through with session.end, so a timer from there can come too early; this comes after.
  on('session.state', async ($, e, next) => {
    // hasEnded once more after the wait: another change of the session may have started this meanwhile.
    const isLost = hasEnded && (await isLookLost($)) && hasEnded

    // Each on its own: the pane comes back where the look does not, and the look where the pane does not.
    // What fails is tried again at the next change.
    if (isLost) {
      hasEnded = false
      isPaneDue = true
    }
    if (isPaneDue) {
      isPaneDue = false
      try {
        await putPaneBack($)
        // Drops a try that ended meanwhile.
        await syncPane($, base, false)
      } catch (error) {
        isPaneDue = true
        $.ui.log(`looks: the browse pane is not back after the end of a conversation and is tried again: ${String(error)}`)
      }
    }
    if (isLost) {
      try {
        await applyAgain($)
      } catch (error) {
        hasEnded = true
        $.ui.log(`looks: the look on screen is not back after the end of a conversation and is tried again: ${String(error)}`)
      }
    }
    await update($, sceneAtom, scene => paced(scene, doingOf(e), Date.now()))

    return next(e)
  })

  // On the desktop alone: a phone's window shape is outside what lib/tap.ts's areas cover.
  on('ui.pointer', async ($, e, next) => {
    if (e.surface === 'desktop') {
      await update($, sceneAtom, scene => tapped(scene, e, Date.now()))
    }

    return next(e)
  })
}
