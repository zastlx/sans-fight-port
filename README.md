# Sans fight
made entirely by opus 5.6 and tears 

Open `dist/index.html` in a browser. No server is needed; keep the four files in `dist/` together.

| | Keyboard | Xbox | PlayStation | Switch |
|---|---|---|---|---|
| Move | Arrows or WASD | D-pad or left stick | same | same |
| Confirm | Z or Enter | A | Cross | A |
| Skip text / move slowly | X or Shift | B | Circle | B |
| Skip dialogue | V | X | Square | Y |
| Restart | C or Ctrl | Y | Triangle | X |
| Back to the title menu | Esc | Menu | Options | + |

The game shows the buttons of whatever was used last. Settings can pick a different set of icons, or make B
confirm on Switch. Skip dialogue works in Sans's intro too; skip text does not, as in the original.

## Restarting

Normal starts the whole fight over when you die, Practice repeats the attack, and Single Attack repeats when you die or
finish. Choosing a mode asks for its hit limit, which each mode remembers: the hit after the last one allowed restarts.
At the limit, Normal restarts the fight, or just the turn with HP, KR and items as they were when it began; its hits are
then counted per turn instead of over the whole fight. Practice heals fully after every attack and restart, or a restart
gives back the HP and KR the attack began with. The restart button in Normal always restarts the whole fight.
Practice and Single Attack show SUCCESS or FAIL after each attack. The idea and lettering (`icons/DamageFont.png`) come
from [Jcw87/c2-sans-fight](https://github.com/Jcw87/c2-sans-fight).

## Frame rate

The fight always runs at 30 ticks a second. With Settings > Frame rate at 60 FPS the page also draws the positions in
between, at whatever rate the screen refreshes (`src/engine/motion.ts`). That shows each tick
slightly late: about 17 ms on a 60 Hz screen, 26 ms at 144 Hz.

## Loadout

Burnt Pan, Cloudy Glasses, Butterscotch Pie, Instant Noodles, Face Steak, 2 Snowman Pieces and 3 Legendary Heroes.
Settings on the title menu can swap the pan for the Torn Notebook, one Hero for Sea Tea, and one Hero for a third
Snowman Piece. The browser remembers the choice. Items are defined in `src/loadout.ts`.

## Working on it

Needs [Bun](https://bun.sh).

- `bun install` once, then `bun run build` rebuilds `dist/`
- `bun test tests` runs every attack, both full fights and the restart rules; `bun run check` type-checks
- `bun run port` regenerates `src/fight/` from the decompiled GML in `code/`, and overwrites edits there

`src/fight/` is the game's own code, translated line by line (`host.ts` is the hand-written part).
`src/engine/` reproduces the GameMaker: Studio 1.4 rules it relies on. `src/game.ts` holds the three modes and
dialogue skipping, `src/prompts.ts` the button icons (from `icons/icons.png`).
