# claude-mods

Mods for Claude Code: plugins that change how Claude's own interface looks and behaves.

- `looks`: Themes for the Claude desktop and mobile apps, switched with /look and no reload. Eight come with the mod: Pixel Almanac, a 16-bit countryside whose season follows the calendar; Night Drive, a synthwave horizon in pixel art or smooth vector; Candy Console, graphite with candy accents and a desk still life; Night Transit, midnight enamel with a transit map in the corner; Factory Floor, concrete and hazard yellow with a press and conveyor at work; Datamatics, black and white with a drifting barcode field; Breadboard, jumper-wire colours on a white or black breadboard with a clock. More install from the shared look library with /look install or /look browse.
  Draws in the desktop and mobile apps; the terminal shows no theme.
- `spore-buddy`: A pixel-art mushroom-person mascot above the prompt: its species follows the model (or a random pick, as an option), its motion the effort; naps while idle.
- `mordeczka`: One sarcastic line after each turn, in Polish or English, about how you wrote your prompt or what Claude ran and changed, from mordeczka or one of eight other characters, in a row above the prompt, written by Sonnet or Haiku.
  Speaks Polish by default; set his language option to en for English, for him and all eight other characters. Each line is one Sonnet call (or Haiku, if you pick it) made with your own Claude login.

## Install

At the prompt of a Claude Code session in a terminal:

```
/plugin install <mod> --marketplace raurfang/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope loads the mod in every session).

From a shell:

```bash
claude plugin install <mod> --marketplace raurfang/claude-mods
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `raurfang/claude-mods`,
then Add plugin.

`<mod>` is one of: `looks`, `spore-buddy`, `mordeczka`.

## Update

```bash
claude plugin marketplace update raurfang-mods
```

```bash
claude plugin update <mod>@raurfang-mods
```

Then start a new session.

This repository is a published copy. The mods are developed elsewhere, so pull requests here are
overwritten by the next publish; open an issue instead.
