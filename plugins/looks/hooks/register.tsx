import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { runLook } from './commands'
import { applyCurrent } from './lib/apply'
import { libraryBase } from './lib/library'
import { drawnSource, paced, tapped } from './lib/tap'
import { lockSnapshot, registerPane, syncPane } from './pane'

export const PLUGIN = 'looks'

// The same atom lib/apply.ts writes (the engine's scan wants it written in each file that uses
// it); keep the shape tag the same in both.
const sceneAtom = atom({ plugin: 'looks', key: 'scene' } as const, null, { shape: 'scene-4' })

export const register: Register = (on, options) => {
  const base = libraryBase(options.library)

  on('session.start', async ($, e, next) => {
    // A set made before a desktop client attaches still stands and draws once one does,
    // so isDrawn: false here is not worth reporting.
    await applyCurrent($, new Date())
    // The pane state survives a hot reload, the preview does not: drop a Keep and Revert left
    // for a look no longer on screen.
    await syncPane($, base, false)

    try {
      await $.command.register({
        name: 'look',
        description: 'Switch, install or browse looks for the desktop and mobile apps',
        argumentHint: '[<look>|install <author>/<id>|update|remove <look>|browse]',
      })
    } catch {
      // Without the command the stored look still draws.
    }

    return next(e)
  })

  on('command.run', { command: 'look' }, async ($, e) => {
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
    // A click on Candy Console changes `values` alone: the source stays, so the shader runs on.
    return scene.shader === 'candy-paint' && e.surface === 'desktop' ? (
      <Shader module="./looks/candy-paint.ts" values={{ flip: scene.taps % 2 }}>
        {svg}
      </Shader>
    ) : (
      svg
    )
  })

  // `waiting` is Claude waiting for the person, so nothing works then either.
  on('session.state', async ($, e, next) => {
    await update($, sceneAtom, scene => paced(scene, e.status === 'busy', Date.now()))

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
