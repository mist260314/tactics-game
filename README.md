[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mist260314/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mist260314/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# CHAINLINE — telegraphed friendly-fire tactics

No dice. No misses. Enemy fire is fully telegraphed in red — and every hero
attack **shoves**. Push enemies into pits, exploding barrels and walls, or
into their own squad's red lines of fire so they shoot each other. The
telegraph moves with the shooter: that is the whole game.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). Pure mouse, left button only:

1. Click a hero, then a blue cell to move.
2. Click a gold ◎ target to see the **exact preview** — damage, shove path,
   crash, chain blast, and who is still standing in red.
3. Click the target again (or CONFIRM) to strike. UNDO takes back a move.
4. END TURN: red cells fire — friendly fire counts — survivors reposition
   and telegraph their next attack.

Keys: `1/2/3` select hero · `E` end turn · `U` undo move · `Enter` confirm ·
`Esc` cancel · `M` mute · `?` help.

## The squad vs the squad

- **⬢ VANGUARD** (move 3) — punch: 1 dmg, shove 2. Into a barrel, a wall, a pit.
- **➤ RAILGUNNER** (move 2) — piercing line shot: every enemy in the line
  takes 1 and is shoved 1. Shoot the barrel at the end of the line.
- **◎ WARPER** (move 3) — swap places with any unit within 3 — it hovers over pits, so swap foes into the void. Park a LANCER
  in its own beam, or trade places with the BRUTE about to crush you.

Enemies telegraph, then fire: **BRUTE** crushes one cell, **LANCER** beams a
whole line, **MORTAR** blasts a cross, and the mission-5 **TITAN** does both
and cannot be shoved — crash its escorts into it instead.

Terrain matters deterministically: cover plates blunt enemy fire by 1, high
ground adds +1 damage, walls and bodies cause crash damage, barrels blast 2
to everything beside them and chain, and the void (pits and the island edge)
is fatal.

## Structure

5 missions on an isometric 8×7 floating island, an upgrade choice between
missions (Heavy Pistons, Overcharge, Phase Shock, Momentum Core, Reactive
Plating, Servo Legs), attract mode behind the title (AI vs AI), synthesized
WebAudio sound, zero network requests, zero dependencies.

- `game/` — the playable game (`index.html` + `src/engine.js` pure logic,
  `src/main.js` rendering/input, `src/audio.js` synth SFX)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
- `tests.mjs` — headless engine tests (`node tests.mjs`)
- `shots.json` — screenshot poses (`?shot=start|play|chain|boss`)

MIT licensed. Original idea, art, names and sounds.
