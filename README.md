<div align="center">

<img src="assets/sidekick/cast-1.svg" alt="Five pixel-art characters, each with its look: a waving robot for Factory Floor, an owl conductor with a lantern for Night Transit, an arcade cabinet for Night Drive and Night Drive Vector, a green LED for Breadboard and a drowsy potted plant for Candy Console"><br>
<img src="assets/sidekick/cast-2.svg" alt="Four more: a zebra for Datamatics, a coffee cup asleep for Mushroom Desk, a fox with a lantern for Pixel Almanac and a waving polar bear cub for Winter Cottage and Winter Cottage Painted"><br>
<img src="assets/sidekick/parade.svg" alt="Five pixel-art mushroom people, one per Claude model, hopping, bouncing, dozing and holding a lantern">

# claude-mods

**Mods for Claude Code that change Claude's own interface.**<br>
Themes behind the conversation, a pixel mascot by the message box, a sarcastic mate who reviews your prompts.

[Looks](#looks) ·
[Sidekick](#sidekick) ·
[Mordeczka](#mordeczka) ·
[Install](#install)

</div>

<br>

| Mod | What it does | Where it draws | Version |
| --- | --- | --- | --- |
| [**looks**](#looks) | Themes: a palette and an animated scene behind the conversation, switched with `/look` | Desktop and mobile apps | `0.37.3` |
| [**sidekick**](#sidekick) | A pixel mascot beside the message box or above it, moving by effort: a mushroom per model, or a character for each look of `looks` | Terminal and desktop | `0.20.0` |
| [**mordeczka**](#mordeczka) | One sarcastic line after each turn, in Polish or English | Every surface | `0.7.1` |

## Looks

Themes for the Claude desktop and mobile apps. A look recolours the whole app (surfaces, text,
status colours, code highlighting, git colours) and can draw an animated scene behind the
conversation. `/look <name>` switches at once, with no reload. 11 looks come with the
mod, and more install from the [shared look library](https://raurfang.github.io/claude-looks/).

In the desktop app a look that comes with the mod also draws a small moving picture in the row where
Claude works, beside the seconds of the turn: a train between its stops, a car on a night road, a
press stamping crates.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raurfang.github.io/claude-looks/look/raurfang/breadboard/preview-dark.png">
  <img src="https://raurfang.github.io/claude-looks/look/raurfang/breadboard/preview-light.png" alt="Breadboard: a conversation with a code block over the look's backdrop" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raurfang.github.io/claude-looks/look/raurfang/candy-console/preview-dark.png">
  <img src="https://raurfang.github.io/claude-looks/look/raurfang/candy-console/preview-light.png" alt="Candy Console: a conversation with a code block over the look's backdrop" width="100%">
</picture>

<sub><a href="https://raurfang.github.io/claude-looks/look/raurfang/breadboard/">Breadboard</a> and
<a href="https://raurfang.github.io/claude-looks/look/raurfang/candy-console/">Candy Console</a> in a window, drawn from the
looks' own files. Not screenshots of the app. Every look's gallery page has the same picture, in light
and dark.</sub>

<table>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/pixel-almanac-dark.svg">
  <img src="assets/looks/pixel-almanac-light.svg" alt="A pixel-art winter countryside: bare snowy trees, a pine, a snowman and snowfall" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/pixel-almanac/"><b>Pixel Almanac</b></a> <sub>(default)</sub> &nbsp;<code>/look pixel-almanac</code><br>
<sub>A 16-bit countryside whose season follows the calendar and whose light follows the hour: morning, day, evening and night.</sub></p>
</td>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/breadboard-dark.svg">
  <img src="assets/looks/breadboard-light.svg" alt="A breadboard along the bottom and right edges, with jumper wires, two chips, a push button, a lit green LED and a seven-segment clock" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/breadboard/"><b>Breadboard</b></a> &nbsp;<code>/look breadboard</code><br>
<sub>A white or black breadboard whose role colours are jumper wires, with chips, a push button, an LED and a seven-segment clock.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/candy-console-dark.svg">
  <img src="assets/looks/candy-console-light.svg" alt="A painted shelf: a pink mug with steam, a potted plant, two books and a notebook, and a desk lamp that is lit in dark mode" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/candy-console/"><b>Candy Console</b></a> &nbsp;<code>/look candy-console</code><br>
<sub>Warm graphite with candy accents that only ever mean state, and a desk still life with rising steam, lit by its lamp in dark mode.</sub></p>
</td>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/datamatics-dark.svg">
  <img src="assets/looks/datamatics-light.svg" alt="A black and white barcode field along the bottom with a sine line through it, and a column of numbers" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/datamatics/"><b>Datamatics</b></a> &nbsp;<code>/look datamatics</code><br>
<sub>Black and white only, so the status hues are the only colour; a barcode field drifts along the bottom with a sine line through it. A label asks for input while Claude waits.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/factory-floor-dark.svg">
  <img src="assets/looks/factory-floor-light.svg" alt="A press stamping copper and iron crates onto a conveyor belt, and a lamp hanging from a ceiling pipe" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/factory-floor/"><b>Factory Floor</b></a> &nbsp;<code>/look factory-floor</code><br>
<sub>Concrete gray with hazard yellow, a press stamping crates onto a conveyor, a lamp lit on the night shift, and a beacon that turns amber while Claude waits for you.</sub></p>
</td>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/mushroom-desk-dark.svg">
  <img src="assets/looks/mushroom-desk-light.svg" alt="A wooden desk under an arched window that looks out on a village with orange roofs, with a toadstool lamp on a green book and a cup of coffee" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/mushroom-desk/"><b>Mushroom Desk</b></a> &nbsp;<code>/look mushroom-desk</code><br>
<sub>A wooden desk by a window on a village with orange roofs: a toadstool lamp that lights while Claude works and breathes while it waits, and a cup of coffee.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/night-drive-dark.svg">
  <img src="assets/looks/night-drive-light.svg" alt="A pixel-art synthwave horizon: a striped sun setting behind mountains and palms over a grid" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/night-drive/"><b>Night Drive</b></a> &nbsp;<code>/look night-drive</code><br>
<sub>A synthwave horizon in pixel art: a striped sun setting over a grid at night, the same road at dawn in light mode. PRESS START blinks while Claude waits.</sub></p>
</td>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/night-drive-vector-dark.svg">
  <img src="assets/looks/night-drive-vector-light.svg" alt="A synthwave horizon: a striped sun setting behind mountains and palms over a moving grid" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/night-drive-vector/"><b>Night Drive Vector</b></a> &nbsp;<code>/look night-drive-vector</code><br>
<sub>The Night Drive horizon in smooth vector: a gradient sun with sliding stripes and a grid gliding toward you. A neon PRESS START while Claude waits.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/night-transit-dark.svg">
  <img src="assets/looks/night-transit-light.svg" alt="A transit diagram in the corner: red, blue, yellow and green lines through Merge Central, two trains and a signal beside them" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/night-transit/"><b>Night Transit</b></a> &nbsp;<code>/look night-transit</code><br>
<sub>Midnight-blue enamel, white by day, whose status colours are four line inks, with a small transit map in the corner, two slow trains and a signal that turns red while Claude waits for you.</sub></p>
</td>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/winter-cottage-dark.svg">
  <img src="assets/looks/winter-cottage-light.svg" alt="A small log cottage in pixel art under deep snow, its windows lit, smoke rising from the chimney and snow falling slowly" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/winter-cottage/"><b>Winter Cottage</b></a> &nbsp;<code>/look winter-cottage</code><br>
<sub>A snowed-in log cottage in pixel art: lit windows, a smoking chimney and slow snow, by day and by night.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/looks/winter-cottage-painted-dark.svg">
  <img src="assets/looks/winter-cottage-painted-light.svg" alt="A painted log cottage under deep snow beside a pine, its windows and lantern lit, smoke rising from the chimney and snow falling slowly" width="100%">
</picture>

<p><a href="https://raurfang.github.io/claude-looks/look/raurfang/winter-cottage-painted/"><b>Winter Cottage Painted</b></a> &nbsp;<code>/look winter-cottage-painted</code><br>
<sub>A snowed-in log cottage painted in gouache: lit windows, a smoking chimney and slow snow, by day and by night.</sub></p>
</td>
</tr>
</table>

<sub>Each card is the look's own scene on its own palette, with a conversation sketched in its text
and status colours. The cards are built from the look files, not taken from the app. GitHub shows
the light or dark card to match your theme. A look's name links to its gallery page.</sub>

| Command | What it does |
| --- | --- |
| `/look` | Lists the looks and marks the one on screen. If a look did not load, it says why. |
| `/look night-drive` | Switches to a look. `/look someone/harbor` switches to an installed one. |
| `/look here night-transit` | Gives the project you are in a look of its own, in all its worktrees, so you see at a glance which project a session belongs to. `/look here off` undoes it. |
| `/look install someone/harbor` | Downloads a look from the library, checks it, and switches to it. |
| `/look update` | Re-installs every library look with a newer version. Add a name for just that one. |
| `/look remove someone/harbor` | Takes a look off the list. Its files stay on disk; the reply names the folder to delete by hand. |
| `/look browse` | Opens a pane in the desktop app with a picture of every look. Preview one for 60 seconds, then keep it or revert. The Looks button under the message box opens it too, and its Only for this project box does what `/look here` does. |

The terminal draws no theme. Installed looks live in `~/.claude/looks/<author>/<id>/`.

<details>
<summary><b>The library is blocked where I work</b></summary>
<br>

Install by hand: download the look's zip from its gallery page, unpack it into
`~/.claude/looks/<author>/<id>/`, and run `/look <author>/<id>`. The mod checks the folder and lists
it as a local look, which `/look update` skips. The `library` option points the mod at another
library, such as a fork or a local server.

</details>

## Sidekick

A pixel-art mascot lives beside the message box on the desktop (`/sidekick left` and `/sidekick band` move it to the left of the box or above it) and above the prompt in the terminal. On its own it is a mushroom person, and the model picks the species, as in the parade
of mushrooms at the top of this page. With the `looks` mod it changes with the look on screen, as in the
two rows above the parade:

| Look | Mascot |
| --- | --- |
| Factory Floor | a robot |
| Night Transit | an owl conductor |
| Night Drive, Night Drive Vector | an arcade cabinet |
| Breadboard | a green LED |
| Candy Console | a potted plant |
| Datamatics | a zebra |
| Mushroom Desk | a coffee cup |
| Pixel Almanac | a fox |
| Winter Cottage, Winter Cottage Painted | a polar bear cub |
| Any other look | the mushroom |

The effort level picks how it moves:

| Effort | Pose |
| --- | --- |
| low | drowsy: a slow sway and one "z" |
| medium, or none yet | hop |
| high | bounce, with spores drifting up |
| xhigh, max | lantern: a steady stream of spores, a lantern, and a mushroom's gills glow |
| idle | naps (with the lantern set down after an xhigh or max turn) |

The puffball, Haiku's mushroom, also puffs a cloud of spores on every tool call. No character does. Press Pet on the band and pixel
hearts rise beside the mascot (a pink ♥ by the face in the terminal). Beside the message box a click
on it does the same, and pointing at it opens a speech bubble that says what Claude is doing. In the terminal the mascot is one line of text that steps on a clock.

Pets are counted across sessions, and they earn the mascot an outfit on the desktop: a bow at 10,
rubber boots at 50 and a crown at 100. It wears all it has earned.

When Claude runs your tests, the mascot reacts to the result: it cheers under confetti when they pass
and slumps under a small rain cloud when some fail. Beside the message box its bubble says so by itself. `/sidekick cheer` and `/sidekick sad` show both.

While Claude waits for your answer or a permission, the mascot hops and waves until you reply. On the desktop
it does so in the band above the message box, also when it stands beside the box otherwise, since the app hides
that place then. `/sidekick call` shows it.

On the desktop's New session screen, when Worktree is not selected, the mascot stands above the message box.
Until you send the first message it says so if the folder has uncommitted changes or is on another branch than
the default one.

<p align="center">
<img src="assets/sidekick/monsters.svg" alt="The four pixel monsters: a beetle, a snail, a ghost and a slime">
</p>

**Boss fight.** Code-review findings appear beside the mascot as pixel monsters, and Claude's
edits knock them out. `/sidekick fight` plays a sample fight.

| Option (`/config`) | What it does |
| --- | --- |
| Place on the desktop | `beside` (default): to the right of the message box. `left`: to its left. Where the window is too narrow, during a boss fight and while Claude waits for your answer, the mascot goes to the band above the box. `band`: always there. `/sidekick right`, `left` and `band` set it |
| Follow the look | On (default): the mascot changes with the look, as in the table above. Off: it is always a mushroom. `/sidekick look` flips it. |
| Random mushroom | When the mascot is a mushroom, a random species for each session instead of one per model. `/sidekick random` flips it. |
| Monster art | On desktop, draw the monsters as vectors (sharp at any size, with a hover face) or as PNGs. |

Until 0.20.0 this mod was `spore-buddy`. If you have it, [Update](#update) says how to move to the new name; your
options are kept. The command is now `/sidekick`, and the petting count starts again at zero.

## Mordeczka

After each turn, one sarcastic line appears above the prompt for a minute. Mordeczka ("mate", in
Polish street slang) is a lad from the block. He roasts how you wrote your prompt or what Claude ran
and changed. On a turn that changed no files he may keep quiet. Some of his lines when the model is
unreachable:

> Tests? In this economy?
>
> Brave. Wrong, but brave.
>
> Znowu refaktor? Przecież działało, człowieku.

Every other line is written fresh for the turn. Each one is a single call to Sonnet (under a cent a
line) or Haiku (about $0.0007, flatter jokes), made with your own Claude login. He swears freely in
both languages; babcia, the clerk, the coach and the priest never do.

He speaks Polish by default. Set the "Mordeczka's language" option to `en` and every character
becomes an English one of its own. The "Mordeczka's style" option, or `/mordeczka <style>`, swaps him
for someone else:

| Style | Polish (`pl`) | English (`en`) |
| --- | --- | --- |
| `mordeczka` | mordeczka from the block | a lad from a British estate |
| `wujek` | wujek Zdzichu at a wedding | Uncle Terry at a wedding |
| `babcia` | babcia | your nan |
| `urzedniczka` | pani z okienka | Brenda at the council desk |
| `komentator` | komentator sportowy | the football commentator |
| `coach` | coach z LinkedIna | the LinkedIn coach |
| `proboszcz` | proboszcz | the vicar |
| `narrator` | narrator przyrodniczy | the nature documentary narrator |
| `fatalista` | fatalista | the fatalist |
| `losowy` | a different one each turn | a different one each turn |

`/mordeczka` on its own switches him off and on.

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

`<mod>` is one of: `looks`, `sidekick`, `mordeczka`.

## Update

```bash
claude plugin marketplace update raurfang-mods
```

If you have `spore-buddy`, run this once in place of the next command. It installs the mod under its new name, with
your options. If you installed it for one project only, run it in that project's folder and add `--scope project`
(or `--scope local`).

```bash
claude plugin install sidekick@raurfang-mods
```

For the other mods:


```bash
claude plugin update <mod>@raurfang-mods
```

Then start a new session.

---

<sub>This repository is a published copy. The mods are developed elsewhere, so pull requests here
are overwritten by the next publish; open an issue instead.</sub>
