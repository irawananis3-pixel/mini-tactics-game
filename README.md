# Lantern Wardens — Turn-Based Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/irawananis3-pixel/mini-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/irawananis3-pixel/mini-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Raiders are looting the night market before the festival, and four lantern
wardens hold the ground: **Sari** the Blade, **Bimo** the Archer, **Lila**
the Ember Mage and **Dewi** the Dawn Healer. A complete turn-based tactics
game on an 11×8 grid — move, strike, heal, and out-think the enemy turn.

## How to play

1. Pick a mission. On your turn, click a warden: blue tiles are where they
   can move (terrain costs apply), red enemies are in weapon range.
2. Hover an enemy for the **combat forecast** — damage, hit chance, cover,
   and the counterattack you would eat. Click to attack.
3. Each warden has an ability on a cooldown (**Q**): Whirlwind, Piercing
   Shot, Ember Nova (3×3 blast) and Great Mend.
4. Press **E** / End Turn and the raiders take their turn with real AI:
   they path around the river, focus your wounded, take cover, and their
   hexer leaves burning wounds.
5. Win by clearing the map; lose if all four wardens fall. Score rewards
   kills, surviving HP and fast victories, with a 1–3 star rating.

### Terrain matters

| Tile | Effect |
|------|--------|
| Bamboo grove | Cover: −30% to be hit, +1 DEF, costs 2 to enter |
| Market stall | Cover: −20% to be hit, +1 DEF, costs 2 |
| Hill | +2 ATK, +10% hit, +1 DEF, costs 2 |
| River / stone wall | Impassable; walls also block arrows and spells |
| Plank bridge | The only way across the river |
| Lantern shrine | Mend 4 HP at the start of your turn |

### Missions

1. **The River Market** — cross the bridges, fight stall to stall (5 foes).
2. **Bamboo Grove Ambush** — cover everywhere, a hexer and a brute (6 foes).
3. **The Captain's Fort** — walls, flanking lanes, and Captain Guntur (7 foes).

### Controls

- **Mouse** — select, move, attack, buttons; hover shows forecasts
- **Arrows / WASD + Enter** — move the cursor and confirm
- **Tab** next warden · **Q** ability · **Space** wait · **E** end turn
- **R** restart · **M** mute · **Esc** cancel / mission select

Sound is synthesised with WebAudio (swords, arrows, ember magic, heal
chimes, win/lose stingers). No audio files, no network requests, no build
step — the game is plain static files under `game/`.

## Run it

```sh
node serve.ts        # http://localhost:8080
```

Or open `game/index.html` in a desktop browser. `node main.ts` is the
make.fun hand-in program: it copies `game/` and `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` using the
vendored `vendor/makefun-game.ts`.

Screenshot mode is built in: `?shot=cover|grove|fort|victory&seed=N`
auto-plays real battles with the game's own AI and freezes mid-decision,
so screenshots are genuine renders of genuine gameplay. `?test=1` runs the
auto-player over all three missions (plus a passive-heroes defeat check)
and reports the results in the DOM.

## Files

- `game/index.html`, `game/style.css` — page shell (one canvas)
- `game/src/data.js` — roles, terrain, the three missions
- `game/src/engine.js` — pure rules: movement, combat, forecast, enemy AI, auto-player
- `game/src/render.js` — board, units, panel, turn order, forecast, screens
- `game/src/main.js` — input, turn flow, animation, screenshot/test modes
- `game/src/audio.js` — synthesised WebAudio sound bank
- `game/src/rng.js` — seeded RNG (mulberry32)
- `main.ts` — hand-in program (copies game + screenshots, writes dossier)
- `serve.ts` — tiny static server for local play
- `shots.json` — screenshot list and the queries that produce them
- `screenshots/` — real renders of the game
- `vendor/makefun-game.ts` — make.fun kit library (unchanged)

## License

MIT — see [LICENSE](LICENSE).
