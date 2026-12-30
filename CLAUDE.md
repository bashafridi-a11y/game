# Nations Through Fire — project rules for Claude

An original isometric real-time strategy game for macOS that spans eras from
the Stone Age to the Nuclear Era. Classic-RTS genre (economy, base building,
armies), but **its story, leaders, special units, rules, music and maps are original**.
Five playable nations come from real history (Romans, Chinese, Persians, Saracens, Ottomans): their
weapons and dress follow history, while their leaders, special units' names, bonuses and art are our own.
Part Two is played by nine powers (USA, Russia, China, Britain, Germany, France, Japan, Italy, Portugal) under the same rule:
real arms and dress as a guide, invented leaders, never a real person, party, flag or emblem.
Do not copy names, rosters, art or factions from existing games (e.g. Age of
Empires, Red Alert); use them only as genre inspiration.
3D models and ground textures come from **CC0 asset packs** (KayKit, Quaternius,
Kenney, ambientCG, Poly Haven), credited in `public/models/CREDITS.md`. Only add
CC0 assets, credit them there, and never use assets that imitate another game.

Stack: TypeScript, Vite, three.js (real-time 3D, CC0 models and PBR textures), Canvas 2D for overlays and the HUD, Vitest.
Desktop: Tauri (macOS Apple Silicon / Universal).

The game was called Epochs until December 2026. The internal ids keep that name on purpose, because saved
games, campaign progress and settings are stored under them: the Tauri identifier `com.epochs.game`,
the `epochs.*` localStorage keys, the `epochs-saves` IndexedDB and `SAVE_MAGIC`. Never rename them.

## Commands
- `npm run dev` — dev server on http://localhost:1420 (fixed port for Tauri)
- `npm run typecheck` — `tsc --noEmit`, must stay at zero errors
- `npm test` — Vitest unit tests (sim + math; no DOM)
- `npm run build` — typecheck + production bundle in `dist/` (three.js core and add-ons are separate chunks)
- CI (`.github/workflows/ci.yml`) runs typecheck, tests and build on every PR; keep it green.
- URL params: `?seed=123` map seed, `?renderer=2d` pixel renderer, `?fx=low` no ambient occlusion, `?faction=rome|china|persia|saracen|ottoman|ashen|tide|sun|iron` (Part One) or `usa|russia|prc|britain|germany|france|japan|italy|portugal` (starts Part Two) skip the start menu, `?spectate` AI vs AI with the map revealed, `?part=1|2` one part of the game, `?reveal` no fog, `?speed=8` fast-forward, `?size=small|wide|grand` map size, `?map=riverlands` land type (see `entities/maptypes.ts`).

## Folder structure
```
src/
  engine/    core sim plumbing: iso math, seeded RNG, map gen, GameState, commands, fixed-step loop
  systems/   simulation systems; `step(state, commands)` advances exactly one tick
  entities/  static data: entity kinds/stats (types.ts), eras (eras.ts)
  render/    Canvas renderer, camera, procedural sprite generator, palette
  ui/        DOM HUD, minimap, input, procedural HUD textures/icons
  main.ts    wiring only: creates state, renderer, HUD, input; starts the loop
tests/       Vitest tests (node env, no DOM)
```

## Architecture rules (do not break)
1. **Simulation is decoupled from rendering.** The sim runs at a fixed
   **20 ticks/sec** (`SIM_HZ`, `SIM_DT_MS` in `engine/state.ts`), driven by the
   accumulator in `engine/loop.ts`. Rendering runs on `requestAnimationFrame`
   and gets an interpolation `alpha`.
2. **Determinism.** Code under `src/engine`, `src/systems`, `src/entities` must
   never use `Math.random`, `Date`, `performance.now`, DOM, or anything from
   `src/render` / `src/ui`. Randomness comes from `engine/rng.ts` (seeded,
   state stored in `GameState.rng`).
3. **State is plain, serializable data.** `GameState` holds only plain objects,
   arrays and typed arrays: no classes, closures, or canvas objects.
   Entities are integer ids; components live in `state.c.<component>[id]`
   (struct-of-records ECS). `serialize`/`deserialize` must round-trip (tested).
4. **Input reaches the sim only as `Command`s** (`engine/commands.ts`), queued
   by UI and drained at the start of each tick. Render/UI code reads state but
   never writes it. Selection, hover and camera are UI state, not sim state.
5. **Eras are data.** Add eras, per-era names and unlocks in
   `entities/eras.ts`; systems look things up by id, never hard-code an era.
   Entity display names come from `eraName(kind, era, fallback)`.
6. Art: CC0 models in `public/models` (staged by `tools/assets/stage.sh`), CC0 textures in
   `public/textures`. The procedural low-poly shapes in `src/render3d` (kit, buildings3d,
   units3d, nature) remain as stand-ins while models load.

## Isometric math (2:1 diamond, TILE_W = 64, TILE_H = 32)
World = tile coordinates (floats OK). Tile (0,0) is the top corner of the map;
+x runs down-right on screen, +y runs down-left.
```
screenX = (x - y) * TILE_W / 2        x = screenY / TILE_H + screenX / TILE_W
screenY = (x + y) * TILE_H / 2        y = screenY / TILE_H - screenX / TILE_W
```
- `worldToScreen(x, y)` gives the tile's **top corner**; a tile's centre is `(x+0.5, y+0.5)`.
- Painter's order: sort by depth `x + y` (buildings use their front edge,
  `pos.x + pos.y + size`), ties by screen x.
- A tile canvas is drawn at `(screenX - TILE_W/2, screenY)`.
- Camera (`render/camera.ts`) stores the view centre in zoom-1 screen pixels;
  `viewToScreen(vx, vy) = ((vx - viewW/2) / zoom + cam.x, (vy - viewH/2) / zoom + cam.y)`.
- The renderer draws the world 1:1 into a back buffer, then scales it to the
  screen with smoothing off (crisp pixels, no seams between tiles).
- Minimap uses the same projection scaled by `a = size / (2 * mapWidth)`.

## Gameplay data (Step 4)
- Kinds and stats: `entities/types.ts` (`KINDS`). Unit HP/damage scale by era (`eraScale`).
- Per-era display names and art style buckets: `entities/eras.ts` (`eraStyle`: 0 primitive, 1 classic, 2 modern).
- **Gatherers find new work** (`findNewWork` in `systems/economy.ts`): a source that runs out or can't be reached sends the worker to more of the same resource, else to what the player is shortest of (explored tiles within 20, away from known enemy buildings). Computer players' workers go idle instead, because `systems/ai.ts` reassigns them.
- Gather rates and carry cap: `engine/resources.ts`. World queries (placement, drop sites, nearest resource): `engine/world.ts`.
- Commands: move, stop, gather, build, buildLine, help, train, cancel, rally, attack, attackMove, guard, fell, strike, scan, survey, garrison, ungarrison, trade, decree, alarm, dig, dive, base, relocate, putDown (`engine/commands.ts`, applied in `systems/commands.ts`).
- **Mouse (classic RTS):** left-click selects (Shift toggles), drag-box selects own units (Shift adds), double-click selects every own unit of that kind on screen, left-click places buildings and presses buttons. Right-click (also two-finger click, and Control-click on a Mac: `isSecondary` in `ui/selection.ts`) gives the context order (`ui/orders.ts`): attack an enemy, gather a resource, build/repair an own building or drop off at a drop site (`help` command), otherwise move; with only buildings selected it sets the rally point, marked by a waving flag while the building is selected (`ui/rally.ts`, `render/rally.ts`) (workers rallied onto a resource start gathering); during placement or targeting it cancels. Right-click on the minimap orders the selection there. The normal arrow turns into a tool showing what right-click will do (`ui/cursors.ts`: axe, pick, basket, sickle, hammer, sack, sword, garrison; 24 px, Retina-sharp). Tool and resource icons (cursors, top bar, the load mark over a hauling worker) are all vector glyphs in `render/glyphs.ts`.
- **Controls settings** (`ui/settings.ts`, window in `ui/controls.ts`): mouse style (`classic`: right-click orders; `alternate`: left-click also orders, right-click clears; `trackpad`: two-finger scroll pans), edge scroll on/off and speed, pan/zoom speed, invert zoom, double-click time, formation march, and every hotkey (`keyOf(action)`, `slotKey(i)` for command buttons, `isKey(e, action)`). Saved in localStorage. Never hard-code a hotkey letter.
- **Attack lines** (`ui/attackLines.ts` picks them, `render/attackLines.ts` draws them): red lines run from the selected units to the target they were ordered to attack (`combat.forced`), bright for a moment after the order, quieter on the march, gone once a unit trades blows. Never drawn to a target the player cannot see.
- Camera (`ui/input.ts`): mouse wheel zooms toward the cursor, pinch zooms, Shift/Alt + wheel pans, middle-drag pans, zoom keys (= / -). Edge scrolling ramps up over a 22 px strip (`edgePush`) and holds for 0.7 s after the pointer slips out of the window.
- **Idle workers** (`ui/workers.ts`): the top bar counts them (`idleWorkers`), a click jumps to the next; `workerJob` is the unit panel's wording and part of its refresh key, so the text always follows the job.
- **Groups** (`ui/groups.ts`, UI state): Cmd/Ctrl + 1-9 assigns, Shift + number adds, number selects, double-tap centres; `.` next idle worker, `,` all military; Cmd/Ctrl + double-click selects a kind across the map; the unit panel's kind buttons filter the selection. Badges via `Renderer3D.groupBadge`.
- **Formation:** `move`/`attackMove` carry `formation`: `true` (plain ranks, used by the AI, `groupMove`) or a `Drill` (`entities/formations.ts`: shape ranks/line/arrow/diamond/column, and `order`, the arms front to back). A drill goes through `systems/march.ts`: `marchTo` finds one road for the group and gives everyone their own place along it; `marchSystem` keeps them level (`Mover.march`, `togo`, `pace`: those ahead slow down), so shape and order hold on the way. The player's choice is in settings (`formation`, `shape`, `order`); send group orders through `sendMarch` (`ui/drill.ts`), and `reform` re-forms the selection when the choice changes. HUD: the Formation page (K).
- **Windows** (`ui/modal.ts`): manual (`ui/manual.ts`, content in `ui/manualData.ts`, generated from game data), Controls, the game menu (the save/load screen in `src/save`, with Help and Controls added via `saves.addMenuAction`). While one is open the sim is paused and game keys are ignored (`modalOpen()`).
- **Tech tree** (`ui/techTree.ts` window, `ui/techTreeData.ts` pure and tested): a row per building, a column per era, with what each building makes and researches when; opens with `'` (`techTree` key), the top bar button or the game menu. Everything is worked out from `KINDS`, `STUDIES`, `LINES` and the faction patches, so new kinds appear by themselves; only a new special job in `trains` (like `'strike'`) wants a line in `POWERS`. Pictures are stills of the real 3D models (`render3d/pictures.ts`, `Renderer3D.picture`), taken in the game's own scene a couple per frame.
- **New game** (`ui/menu.ts` `showSetupMenu`): your people (nations of history first, keys 1 to 9 in that order, details beside the tiles), opponent (or random), difficulty, Campaign, Training. URL: `?difficulty=easy|normal|hard`, `?opponent=<id>`, `?training`.
- **Two parts** (`entities/parts.ts`, BASH's idea): Part One is the Stone Age to World War I (eras 0 to 5), Part Two runs from the end of that war to today (5 to 7). `PARTS` holds the eras; a skirmish's part is `GameState.part`, absent in training, missions and older saves, which climb the whole ladder. Ask `firstEra(s)`, `lastEra(s)` and `nextEra(s, player)`, never `ERAS.length` or `ERAS[era + 1]`, for what a game can reach; `needsEra` words what waits for a later era. Part Two sides open with `layTown` (`engine/opening.ts`). Decrees count from the part's first era; the tech tree leaves out later eras. The campaign shares its chapters out with `partOfChapter` (I to XVII, XVIII to XXVII), each part opens on its own (`unlockedChapter`). URL: `?part=1|2` with `?faction=` or `?spectate`.
- **Difficulty** (`entities/difficulty.ts`, `AiState.level`): Easy, Normal, Hard, Brutal. Think rate, worker targets, economy rebalancing, first attack and wave gap, wave size, army cap, research habits, scouting, counter-picking, attack edge, mustering, retreat threshold, rider raids, and (Hard and up) fight micro: focus fire and pulling back the wounded. No resource cheats. URL `?difficulty=brutal`.
- **Training mission:** `createGame(..., { scenario: 'training' })` (passive raider camp, richer start); script in `ui/tutorialSteps.ts` (pure checks over game/UI state, tested), guide panel in `ui/tutorial.ts` (mentor Maro Thistlewood, HUD glows via `.cmd[data-tag=...]`, map ring).
- **Story campaign** ("The Long Road", 27 chapters): one plot through both parts. A teller and a counter sat by the first fire; Maro comes from the teller, the counter's line became the Counting House (the Combine in Part Two), which arms both sides in every age and keeps the Ledger. Hollowmere and the five dynasties lead Part One, the nine powers Part Two and Hollowmere its last chapter (`ChapterDef.people`). No real nation is the villain; the enemy's name can be set with `foe`.
  - **BASH's rule: no chapter is won or lost on a clock.** No countdowns, no "hold for so many minutes". `assaults` (kit) sends the next attack only when the last is broken; ticks may only space out dialogue.
  - Shape and speakers: `entities/campaign.ts`. Texts: `entities/story/partOne.ts`, `partTwo.ts`. Scripts under the same ids: `systems/story/partOne.ts`, `partTwo.ts`, built from the parts in `systems/story/kit.ts` (`town`, `site`, `captives`, `assaults`, `taken`, `razed`, `brought`, `broken`, `defect`, `joins`, ...). Runner: `systems/mission.ts` (`startMission(id, difficulty, past)`, `missionSystem` once a second). Events run twice a second-step: use `once` or tick conditions, never a plain count.
  - Every chapter has a **decision** (`ChapterDef.choice`, put to the player with `ask(m)`, answered by the `choose` command, read with `pick(m)`; the window is `showChoice` in `ui/campaign.ts`) and an optional **page of the Ledger** (`leaf`). `skip` voids the goals of the road not taken. Decisions of finished chapters are kept in the progress store and reach later chapters as `was(m, chapter)`: `smoke` and `locks`, `locks` and `lastfire`, `vault` and `lastfire`.
  - A check made with `counted` (or `have`, `razed`, `broken`, ...) shows its count in the objectives panel (`goalCount`).
  - Rewriting chapters: raise `STORY_REV`; a save from the older telling begins its chapter again (`retold`).
  - Tests: `tests/storyDriver.ts` plays every chapter by its goals, on both roads. `npx vitest run -c tools/balance/vitest.config.ts story` (env ONLY, LEVEL, OPTION, LOG) has a computer player fight them for real.
  - Progress is in localStorage (`epochs.campaign.v1`). URL: `?campaign`, `?mission=<id>&difficulty=...`. `mission.places` names fixed spots (Saltmouth, relay stations): label and ring in `render/places.ts`, stalls in `render3d/places3d.ts` (`plain`, `short`, `wait`). `ChapterDef.follow` names the units the story turns on. Kinds with `KindDef.story` (the Salt Cart) appear only in scripts. All story content must stay original.
- **Named places in the story** (`storyPlaces(s)` in `systems/mission.ts`): `MissionState.places` holds the fixed ones (Saltmouth, the relay stations); a script's `marks(s, m)` works out the rest from the open goals, so saves need no change. Every goal that sends the player somewhere gets a mark. Both renderers, the minimap and the unit panel read `storyPlaces`. The captives' pen (`captives`) is scenery (`Places3D`, `StoryPlace.pen`); the farmers become units when freed. `startMission` moves anyone who starts walled in (`letOut`); `tests/campaignPlaces.test.ts` checks that every place can be walked to.
- **Technology in the campaign** (`entities/campaignTech.ts`): each chapter has a ceiling. `CEILING` is the era its people may reach (default: the chapter's own; only `engine` leads into the next), `DEBUT` holds kinds back to a later chapter of their era, `RESEARCH_DEBUT` opens each era's research. Anything not listed opens with its era, and every chapter must bring something (`tests/campaignTech.test.ts`). `systems/unlocks.ts` applies it to a game (both sides; nothing is held back outside missions): use `available(s, player, kind)` and `nextEra(s, player)` in the sim and AI, not `unlocked` or `ERAS[era + 1]` alone; `itemLock` gives the chapter that opens a queue item. `ui/lockBadge.ts` draws the padlock on buttons and in the tech tree; briefings and debriefs list what is new.
- **Story intro** (`ui/storyIntro.ts`): each chapter opens with a narrated, letterboxed intro (camera drifts over the revealed map, caption card for era and place, subtitles). Lines are data (`PROLOGUE` and `ChapterDef.intro` in `entities/campaign.ts`; the prologue plays before Chapter I). Voice clips are `public/audio/story/<prologue|chapter>-<i>.mp3`; a missing clip falls back to the system speech voice, except in chapters marked `unvoiced`, which show their lines as text. Skip with Esc, advance with Space, replay from the game menu, `?nostory` skips it.
- HUD hotkeys by default avoid WASD: buttons use Q E R T G Z C V Y I by position, F attack-move, / guard, L launch strike or satellite scan, P drones patrol, X cancel, H stop, U shelter / let out, O alarm / all clear, N wall, M gate (both also work without opening the Defences page), B upgrades (also raises a selected tower, castle or mint), K formation, ; dig in / pack up, \ move a building, F1 help, F10 menu (also Quit: `ui/quit.ts`, app exit via the `quit_app` Tauri command), Esc cancels placement / clears selection / opens the menu.
- **Unlocks:** `KindDef.minEra`; check with `unlocked(kind, era)`; `blockReason()` in `systems/production.ts` is the single source of truth for whether an item can be queued (the HUD shows its text).
- **Factions** (`entities/factions.ts`): economic multipliers plus per-kind stat patches (unique unit, hero). Always read stats through `kindDef(kind, faction)` / `defOf(s, id)`, costs through `costOf`/`itemCost`, names through `displayName(kind, era, faction)`. Never index `KINDS` for a player-owned entity's stats.
- **Nations and their arms**: `ORIGINALS` (`ashen`, `tide`, `sun`, `iron`, in `factions.ts`) and `NATIONS` (`rome`, `china`, `persia`, `saracen`, `ottoman`, in `entities/nations.ts`) make up `FACTIONS`; new nations go last, and default games draw from `ORIGINALS` (from `POWERS` in Part Two).
  - **The powers of Part Two** (`entities/powers.ts`, `part: 2`; looks in `render3d/powers3d.ts`, joined into the same tables): BASH's list. Ids `usa`, `russia`, `prc` (named China; `china` is the dynasties), `britain`, `germany`, `france`, `japan`, `italy`, `portugal`. The dynasties and original peoples play Part One only: `peoplesOf(part)` and `partOfFaction(id)` decide who is offered in the menu, as an opponent and in the tech tree. Their names and looks begin with the Industrial Era; headgear is in `buildHat`, war engines of motor carriers only are `MODERN_WEAPONS`. Balance: `PART=2 ... duels -t "mixed armies"`.
  - Names per nation, kind and era: `ARSENAL` in `entities/arsenal.ts`, read by `displayName`.
  - `signature` is the nation's own war engine (siege workshop, Medieval Era on; patch per nation, like `unique`). `KindDef.fires` says what flies from a weapon (`bolt`, `rocket`, `flame`, `sunbeam`, `greatshot`, `firepot`, `organ`, `bullet`) for `shots.ts`, the effects and the sounds. Use `isSiege(kind)` for both engines.
  - Looks: `render3d/nations3d.ts` is the data table: `LOOKS` (foot soldiers per era as `FolkSpec`, headgear over sculpted soldiers and riders, uniform dye, `livery`), `CHAMPIONS` (unique and hero), `WAR_ENGINES`. Weapons are in `props.ts`, headgear in `folk.ts` (`wearHat` puts it on any rig), engines in `engines3d.ts` (`proc/<weapon>-<cart|carriage|crawler|nova>`, one chassis per age).
  - `Livery` (coat, mark, pattern) paints `olive`, `grey`, `ceramic`, `navy` and `sail` surfaces in the craft shader; the owner's colour stays on `owner` parts. The crusader rigs bear a cross: never use them for nations that would not (`tests/looks.test.ts`).
  - A new nation: a `FactionDef`, rows in `ARSENAL`, `LOOKS`, `CHAMPIONS` and `WAR_ENGINES`, a pattern in `mark()` (`craftKit.ts`); the menu and tech tree pick it up. Balance: `duels.sim.ts -t "mixed armies"` (env ERAS).
- **Counters:** `COUNTERS[attackerRole][targetRole]` multiplier in `entities/types.ts`; `vsBuildings`, `antiAir`, `flying`, `heal`, `regen`, `maxOne` flags on `KindDef`.
- **Ballistics** (`entities/ballistics.ts` data, `systems/shots.ts`): everything with a reach of 2+ tiles (`rangeFor`), bombers and dug-in machine guns `loose` a `Shot` into `state.shots`; it does its damage when it lands, even if the shooter has died. `shotStyle(kind, era, fires)` names the shot, `flightTicks`/`arcHeight` its speed and arc. Aimed shots follow their target and go on into an enemy within `STRAY_RADIUS` if it falls first; `lobbed` ones (heavy stones and shells, fire pots, great shot, bombs) land at a fixed spot, led by `LEAD[rank]` (towers: Ballistics study level), and miss beyond `HIT_RADIUS`. Light (`instant`) strikes at once and stays in the list with power 0, only to be drawn. Shooters skip targets that are `doomed` by shots in flight. Both renderers draw `state.shots`; a shot gone from the list has landed (`drawShots`/`impact` in world3d.ts). Homing missiles and salvos stay in `missiles.ts`.
- **Strikes:** silos queue `'strike'` to charge `production.ready`; the `strike` command spends one and adds a pending `Strike` that lands after `STRIKE.warnTicks` (`strikeSystem` in `systems/combat.ts`).
- **Commander chatter:** `say(s, from, to, text)` appends to `s.messages` (to = -1 means everyone). AI taunts live in the faction data; keep them campy and original.
- **Soldier upgrades** (`entities/upgrades.ts`, applied via `engine/stats.ts`):
  - Veterancy: fighting units (not workers) keep `state.c.vet[id] = { xp, rank }`, rank 0..3 (`RANKS`: Recruit, Blooded, Hardened, Storied). XP comes from damage dealt (scaled by the target's worth), kills, damage survived and healing (`gainXp` in `systems/combat.ts`).
  - Each rank is a clear step in attack and defence (`RANKS`: up to +60% damage, 25% armour) and in aim (`LEAD`). A promotion of an own unit shows its gains over its head (`drawPromotions` in world3d.ts).
  - Ranks also raise speed and attack rate (`speedFor`, `cooldownTicks`). At Hardened a unit learns its role's battle move (`ABILITY_BY_ROLE`: Shield Wall, Volley, Charge, Bombard, Overdrive, Rapid Fire, Triage), used automatically; `vet.cd`/`vet.active`/`vet.used` track recharge, effect time and last use.
  - Morale (`systems/morale.ts`, `MORALE` in upgrades.ts): `vet.morale` 0..100 drops with damage taken and nearby ally deaths, rises with kills and calm (faster near own hero; ranks resist losses). Below 40 a unit wavers (less attack); below 18 it routs (`vet.rout` ticks): flees to its capital and ignores commands, then rallies. Heroes, tanks and aircraft never rout.
  - Research: per unit line (`LINES`: foot and missile at the barracks, mounted at the stables, siege at the workshop, vehicle at the factory, air at the airfield, naval at the dock) players research `'<line>.<stat>'` (attack, armour, vitality, range; 3 levels, era-gated). Levels live in `player.tech`.
  - New eras (`systems/advance.ts`): everything a player owns moves into the new era at once and for free, on the field too (there are no refits). `KindDef.becomes: { era, kind }` turns a unit into another kind when its owner reaches that era, keeping its id, orders, rank and share of health: `cavalry` becomes `tank` in the Industrial Era. From then on the kind `cavalry` is a light vehicle (Armoured Car, Recon Buggy, Hover Bike; ask `motorised(kind, era)`). `KindDef.firearm: { era, range, cooldown }` makes hand-to-hand soldiers shoot from an era on (Rifleman): read reach through `baseReach(s, id)` / `reachOf(def, era)`, never `attack.range`.
  - Always read a unit's max HP, damage, range and armour through `maxHpFor`/`damageFor`/`rangeFor`/`armourFor`, its era through `unitEra`, and its visual upgrade state through `unitLook(s, id)`. Wrap anything that changes max HP in `keepHealthRatio`.
  - HUD: military buildings get an Upgrades page (B cycles lines); ranked units show chevron badges (`render/rank.ts`).
- **Navy** (`dock`, `fisher`, `warship`, `siegeship`, `transport`; `KindDef.naval`, `KindDef.coastal`; per-era names from Canoe Landing / Fishing Raft to Sea Citadel / Rail Dreadnought in `entities/eras.ts`):
  - Ships move on `isSailable` tiles (Water, Ford, Bridge) via `passFor(s, id)`; their movement key is `SEA` (`moveKey`, `regionLabels`, `canReach` in `engine/world.ts`). `groupMove` sends ships and land units in separate groups. A dock needs open sea (`SEA_MIN` tiles) along one side (`onCoast`); ships launch on the nearest water tile.
  - Fishing boats are workers (`WorkerJob`) that gather only `ResourceKind.Fish` (`canGather`, `FISH_CARRY`) and drop off only at docks (`dropFor`). Fish shoals come from `placeFish` in `engine/map.ts`.
  - Transports carry 8 foot units with the garrison commands: boarders walk to the shore by the ship (`garrison.ts`), passengers ride along, `ungarrison` lands them within 2 tiles of shore, and they drown if the ship sinks out at sea. Right-click an own transport to board (`canBoard`).
  - Combat: land melee cannot hit ships; the `naval` role has its own counters; ships research the `naval` line at the dock.
  - Map type `inlandsea` (Inland Sea) puts a sea band between the starts (`MapTypeDef.sea`), land bridges at the ends.
  - Modern fleet: `submarine` and `destroyer` (Industrial Era), `carrier` and `missileship` (Modern Era). `KindDef.needs` names a building the owner must have first (`hasNeeds` in `production.ts`): an airfield for the carrier, an academy for the missile ship.
  - Under water (`engine/depth.ts`): submarines (`dives`) keep `state.c.sub[id]` (`up`, and `seen[player]`, the tick until which that side sees them). `underwater`, `hiddenFrom`: ask these before showing or targeting. Things with `sonar` find them; firing gives them away (`giveAway`). Only kinds with `depth` can hit one, at that share of their damage: destroyers are the hunters, warships are poor at it. The `dive` command (default key `'`) goes down or up.
  - Missiles (`systems/missiles.ts`): a kind with `missile: { speed, under? }` does no damage at once; its shot flies in `GameState.missiles` and lands later (`under` = torpedo, `seaOnly` targets). A missile ship shoots further than it sees, at whatever its side has in sight. Drawing: `render3d/missiles3d.ts` (one `LOOKS` row per kind).
  - Carriers (`deck`) train fighters and bombers and mend them. `state.c.base[plane]` is the ship a plane circles and returns to (`carrierOf` in `systems/flight.ts`, `base` command, right-click); any move order ends it.
  - AI (`systems/aiNavy.ts`, `navyThink`): builds a dock near the coast, fishes (not into a blockade), and when the sea reaches the enemy coast trains a fleet (`nextShip`, `FLEET_MIX`; more destroyers when submarines were heard), then one carrier with its planes, guards home waters and sails out in waves (`AiState.nextFleet`). It returns the price of the next ship, which `think` keeps back from the land army. Report: `tools/balance/fleet.sim.ts` (`-t duels`, `-t "late war"`; env SEEDS, MINUTES, LEVEL).
  - 3D: every ship is built in code with `Craft` (`{ afloat: true }`: the waterline is y = 0) and registered as `proc/*` in the `SHIPS` table of `navy3d.ts`. `shipKit.ts` has the shared parts (`Hull` lofted from `Lines`, sails, rigging, oars, crew, boats, funnels); fleets are in `shipsSail.ts` (eras 0-4), `shipsSteam.ts` (5-7), `shipsFleet.ts` (submarines, escorts, missile ships) and `shipsCarrier.ts`. Moving parts are named groups: `turret` (rests where it was built, so aft guns look astern, and keeps to its arc), `recoil`, `stroke` (oars), `smoke` (funnel tops), `spin-*`. Judge ships at zoom 1.5 to 2 first: big guns, broad owner bands, `ink` size option keeps the outline off small fittings.
  - `UnitSpec.float` sets ships at the waterline with bob; `UnitSpec.deck` adds a catapult or trebuchet; `UnitSpec.broadside` turns the ship's side to its target and fires along it. `wake.ts` draws foam and wake from the hull's `waterline`; sunk ships list and go under (`Dying.sink`). `sink` in `world3d.ts` lowers a dived submarine and `diveShade.ts` draws its shape in the water. `yard3d.ts` holds the shipyard parts of the docks (slipway, gantry, stores) and `makePier`. Models are checked in `tests/ships.test.ts`.
  - Command button 11 (`slot11`, default Y) holds the dock in the build menu. Headless report: `tools/balance/navy.sim.ts` (env MAP, SEEDS, MINUTES).
- **Frontier** (skirmishes only: `createGame(..., { frontier: true })`, state in `GameState.frontier`; absent in the campaign and training):
  - Waystones (`entities/frontier.ts`, `systems/frontier.ts`): up to three stone circles between the homes, balanced on walking distance. Soldiers alone in the circle claim it (`hold`, `side`, `owner`); the holder gets income, sight, and mending (Valour). Laid out by `engine/frontier.ts` on ground both sides can walk to; `canPlace` keeps the circles clear.
  - Caches: mirrored pairs of one-off finds, opened by the first unit to walk up.
  - Decrees (`entities/decrees.ts`, `systems/decrees.ts`): one of three per era reached, via the `decree` command. `decreeOffer(s, player)` derives the pending choice from `player.decrees.length`. Read effects through `decreeMul` / `decreeSpeed` (already inside `stats.ts`, gathering, building and training).
  - The AI sends parties (`partyThink` in `systems/ai.ts`; `firstParty`, `partyGap`, `partySize` per difficulty) and fetches only caches it has explored.
  - UI: `ui/frontier.ts` (holder list, decree cards), `render/frontier.ts` (overlay), `render3d/frontier3d.ts` (models). Pacing report: `npx vitest run -c tools/balance/vitest.config.ts tools/balance/pace.sim.ts` (`PLAIN=1` turns the frontier off).
- **Trade and arms buildings:** every job has its own building.
  - Drop sites: `lumberyard` (wood) and `quarry` (stone, gold) take only what `KindDef.accepts` lists and credit each load ×`YARD_BONUS`; `storehouse` and `capital` take everything. Ask `takes(kind, res)`; `nearestDropSite` wants the carried resource.
  - Arms: `barracks` trains foot and missile soldiers and the unique unit, `stable` cavalry (Bronze Age; the Motor Pool from the Industrial Era, which builds tanks too), `workshop` siege (Iron Age); each researches its own `LINES`. Sunspire's mounted unique unit trains at its stables. Castles still train their mix. Read `kindDef(kind, faction).trains`, never a fixed list; `trains: []` means a building that only researches.
  - Studies (`entities/studies.ts`): every other building researches its own trade, three levels each (axes at the lumber yard, picks at the quarry, farming at the storehouse, bigger homes at a house, nets at the dock, sciences at the `academy`, ...). Queue item `study.<id>`, level in `player.tech`, effect through `studyMul` / `studyAdd`. A new study is one row in `STUDIES` plus the place that reads it. Icons: `render/studyIcons.ts`.
  - HUD: the worker menu has pages `main`, `trade` (C), `military` (I) and `defences` (V); studies sit on each building's main page.
  - AI: puts yards by distant work, one stable, workshop and academy, holds cavalry and siege to a share of the army, and studies from spare stock (Easy skips academy and studies).
  - Campaign: `armsYards` in `systems/mission.ts` gives sides that open with a barracks their stables and workshop too.
  - Looks: `render3d/works3d.ts` (one design per era on the town kit; horses, engines and vehicles in the yard are loaded models listed as `Prop`s). The Artillery Works (`gunFoundry`) and the Motor Works (`townModern.ts`) must stay different in outline: olive hall, blast furnace and great gun against red brick, saw-tooth roof and twin chimneys.
- **Market and mint** (`entities/trade.ts` data, `systems/trade.ts` rules; both on the worker's Trade page with the academy, slot 7):
  - `market` (Bronze Age): the `trade` command swaps `amount` (100 or 500) of `give` for `get`. `WORTH` is the usual price, `player.prices` how far each has moved: both shift by `MARKET.slip` per 100 that change hands and settle over `MARKET.settle` seconds. Prices must move with the amounts bought and sold, not per swap: a flat step per swap let a round trip make money (`tests/trade.test.ts`). The traders' `fee` falls with the study `bargaining`. `tradeYield` is what the buttons show.
  - `mint` (Iron Age): gold per tick at `MINT.perMinute[level]`, raised with `'fortify'` like a tower (it is not a stronghold; `describeLevel` words it). `KindDef.limit` caps how many a player may own (`limitReached` in `engine/world.ts`).
  - AI: one market and up to two mints (Iron Age on, not on Easy), from spare stock; `marketThink` sells what lies in heaps for what is short, never what the next era costs.
  - Looks: `render3d/trade3d.ts`; a mint's level shows in its yard and roof (`level` in `makeWorks`). `render/coins.ts` floats "+6 gold" over the player's own mints.
- **Repair workshop** (`repairshop`, Iron Age on, Military page; `systems/mend.ts`): the `mend` command (right-click with the wrench cursor, or the Repair button, `]`) sends damaged machines there. `motorised(kind, era)` in `types.ts` says what counts: siege engines, vehicles and motor cavalry; never people, horses, aircraft or ships.
  - `state.c.mend[id]` = shop, `since` (-1 on the way or waiting), `broke` when its owner cannot pay. `MEND`: 4 at a time, 5 % of full health a second (study `overhaul` speeds it up), a full repair costs 35 % of the unit's price. Under repair a unit shoots but never drives off; any other order ends it (`clearOrders`). Repaired machines go to the workshop's rally point if it has one.
  - AI: one workshop once it owns two machines; worn machines at home go in when no enemy is near and stay out of waves meanwhile.
- **Reconnaissance** (Modern Era on; `systems/recon.ts`): `satstation` (3x3, Military page) sees 13 tiles, builds `drone` and lines up satellite scans.
  - `drone`: unarmed, `flying`, role `air`, no veterancy; only `antiAir` attackers reach it. `state.c.survey[id]` marks one on patrol (`survey` command, Patrol button, default P; new drones without a rally point start on it). `nextLeg` picks unexplored land first, then land out of sight, on flights that miss the anti-air buildings its side has found. Any other order ends the patrol (`clearOrders`).
  - Scans: queue item `'scan'` (`SCAN` in `types.ts`) charges `production.ready`; the `scan` command spends one and adds to `state.scans`, which `revealAll` lights until `until`. The enemy is not told. Aimed with the strike key (L) and the plain arrow; rings in `render/scans.ts`.
  - Studies `optics`, `widebeam`, `constellation`: read through `sightOf` and `scanRadius` (`engine/state.ts`) and `frontTime`. Never read `def.sight` for what an entity sees now.
  - AI: one station (not on Easy), two drones on patrol, a scan of the enemy's home before an attack; drones neither ring the raid bell nor count in `gatherIntel`.
  - Looks: `satstation` in `townModern.ts` with `stationDish` as a separate turning part (`ModelBuilding.dish`); drones in `render3d/recon3d.ts` (`rotor` parts spin).
- Farms finish as walkable crop tiles (`ResourceKind.Crop`) gathered like berries.
- **Lands** (`entities/maptypes.ts`): map types (Greenvale, Riverlands, Highlands, Wildwood, Dune Sea, Frostmark, Inland Sea, Four Winds) set climate, river, highlands, lakes and forest; picked in the start menu or with `?map=`.
  - `TileMap` layers: `terrain` (Grass, Water, Shore, Ford, Bridge, Cliff), `biome` (Temperate, Jungle, Desert, Snow; looks only), `elev` (half levels: even = flat level `elev/2`, odd = ramp), `gate` (owner+1 on gate tiles).
  - Water and Cliff block; fords slow ground units (`FORD_SPEED`); bridges are plain ground. Buildings need Grass/Shore on one flat level (`canPlace`). `connectRegions` in `engine/map.ts` cuts ramps so every open tile is reachable (tested for every map type).
  - High ground: a shooter on a higher level deals `HIGH_GROUND` (×1.25) damage.
- **Map sizes** (`MAP_SIZES` in `entities/maptypes.ts`): Small 120, Medium 200, Vast 268 tiles a side (default; ids `small`, `wide`, `grand`); every chapter of the story plays on `STORY_TILES` (268). BASH's rule: smaller in two steps from 480 x 480 (30%, then 20%), opponents far apart. Training, older saves and `createGame`'s default stay at `BASE_TILES` (64), and saves of 120, 144, 200, 336 and 480 tiles are still played, so never assume a size:
  - Homes come from `startSpots(size)` (far corners: about 280 tiles, 3½ minutes on foot at 268), sea reach from `coastRange(size)`; waystones, caches, wild mines and river crossings grow with the map. Anything timed by a march (columns, last waves) adds `longerRoad(s)`, which is 0 at 64.
  - **Story sites lie on the real road** (`systems/story/kit.ts`): `roadTo` walks it, `along(road, share, side)` is a spot beside it, `closeBy` keeps what the player must guard within reach of home, `column` puts a wave on the road about two minutes out (never march one from the far corner). A share of the straight line drifts into woods and water. After changing a chapter's seed or layout, play it in a test (`tests/campaign*.test.ts`) and look at its opening in a screenshot. `clearView` fells trees that would hide the player's people.
  - Nothing may cost a look at every tile per tick or frame (230,000 of them in a save of 480) beyond one plain loop. `regionLabels` is patched for single tiles and filled anew only when regions join or split (compare labels, never keep them for later ticks); `findPath` leans toward far goals; `openGoal` swaps a goal nobody can walk to for the nearest open tile (above 200 tiles a search would walk the whole land); `groupMove` finds one road and the others near it join it (`byRoad`), each scattered band adding its own; `connectRegions` uses one flood fill and a union-find.
  - Drawing follows the view: ground and water squares of 24 tiles are made as they come near (`stream` in `terrain3d.ts`, `landMesh` with an `Area`), splat maps are a window that travels with the camera, `scatter.ts` scans only the chunks in view plus a few more a frame, wildlife appears near the view, fog is projected in blocks.
  - `serialize` writes map layers as runs (`r`); `deserialize` also reads the plain lists (`d`) of older saves.
  - A loaded save may have another size than the running game: `Camera.setMap` and `Minimap.layOut` follow it.
- **Fortifications**: `wall`, `gate` (1 tile, built in lines with the `buildLine` command, two clicks in the HUD) and the towers and castle below. `KindDef.fortification` marks walls and gates: they don't keep a player alive and soldiers prefer them as targets. A gate lets its owner through (`isPassable(m, x, y, player)`; movement uses `passableFn(s, owner)`).
- **Towers and castles** (`entities/defences.ts`): guard towers come in two types only (BASH's rule): `tower` (arrows, then bullets; hits aircraft) and `bombard` (stones, then shells: long-range blast, `minRange`, no anti-air), which becomes `rockettower` in the Modern Era. Air defence (`flak`) and the ground launchers are separate. `castle`: 4×4, era 3, 4 to 6 shots at once, garrison 15, housing 10, trains unique, cavalry, siege and hero.
  - `KindDef.becomes` (`kind`, `era`): with `retired`, the kind can no longer be built from that era (`unlocked`), and `renewTowers` (`engine/stats.ts`) turns standing ones into the new kind, keeping level, garrison and share of health. `normalizeState` turns the removed repeater and fire towers of older saves into `tower`.
  - `KindDef.shots` and `splash` are per level; `volley` in `systems/combat.ts` fires them (`Combat.extra` lists the extra targets for the renderers). `bonus` works on buildings too.
  - Each building is raised to level II and III with the queue item `'fortify'` (`state.c.level[id]`, absent = I; read it with `levelOf`). Era, cost and bonuses come from `DEFENCE_LEVELS`, `defenceEra` and `defenceCost`.
  - HUD: workers have a Defences page (`openDefences` in `ui/hud.ts`). Use `isTower` / `isStronghold` rather than `kind === 'tower'`, and `hasRally` for buildings that send units out.
  - Looks: `render3d/castle3d.ts` (`dressTower` adds the level's plinth, banners and braziers; `specialTower`; `fortress` for the modern castle) and `render3d/stoneCastle.ts` (medieval and gunpowder castle: `Face` places detail on a wall by out/up/along), built with the `Kit` in `render3d/fortKit.ts`; `turret` parts turn to the target. Models are cached per look in `makeFort`. Stone, slate and concrete use the `'masonry'` mode of `realSurface` (streaks, moss, tone patches). `render/shots.ts` is the shared table of projectile styles.
  - AI: builds the two guard tower types in turn, one castle, and upgrades out of spare stone.
- **Moving buildings** (`systems/relocate.ts`, `relocate` command, `state.c.moving[id]`, `\` key): any finished building goes to another place for free. It stays the same entity (level, damage, queue, rally point) and becomes a construction site there that finishes by itself (`moveSeconds`; workers speed it up without mending it), so every check on `state.c.construction` treats it as out of action; houses keep their housing.
  - `moveBlock` (can it move at all) and `moveSpotBlock` (can it go there) are the only rules, shared by the sim, the button and the preview (`Placement.startMove`, `note`): no enemies its owner knows of within `MOVE_FOES`, explored, level and free ground (its own footprint counts as free: `canPlace(..., self)`), and the same land region.
  - Its garrison steps out; aircraft wait in the air (`closed` in `airport.ts`). The AI does not use it.
- **Killing own units** (`systems/putDown.ts`, `putDown` command, Delete key): the Kill button in the corner of the command panel (not one of the twelve slots, which a worker already fills) asks on the first press and kills on the second (`ui/killConfirm.ts`: same units, within `KILL_CONFIRM_MS`). No refund, no morale loss. Buildings are left out, and so are units a chapter is lost without (`storyNeeds` in `systems/mission.ts`: script groups that share their name with an unsettled goal).
- **Guard** (`systems/guard.ts`, `guard` command, `state.c.guard[id]`, `/` key): any fighting unit or healer (foot, riders, siege, vehicles, aircraft, ships; not workers) guards a spot, an own building or an own unit. Guards get posts round it, engage enemies within `GUARD_RADIUS` (7) of it and whoever strikes it, chase no further than `GUARD_LEASH` (13), then walk back; an escort keeps pace with a moving unit. If the ward is lost they hold the spot. Any other order ends it (`clearOrders`). Marks: `render/guard.ts` + `ui/guard.ts`.
- **Clearing trees** (`systems/fell.ts`, `fell` command, `state.c.fell[id]`): Control + click on trees sends the selected siege engines (`isSiege`) to bring down those within `FELL_RADIUS` of the spot; the wood is lost. It is caught in `SelectionController` before the Mac's Control-click = right-click rule, and only when a tree is under the pointer (`treeUnder`) and no unit or building is. The shots are ordinary ones with `Shot.fell` (radius). They ignore enemies until done (`cb.passive`). The AI does not use it.
- **Air war** (`systems/flight.ts`, `systems/aiAir.ts`):
  - Attack: `airfield` (the Airport, 5x5, Industrial Era) builds `fighter` (Pursuit Fighter, Interceptor, Arrowhead: hunts aircraft), `bomber` (Twin-Engine Bomber, Heavy Bomber, Night Wing: drops `splash` bombs on ground targets only) and, from the Modern Era, the hovering gunship `aircraft`. Defence: `flak` (2×2 battery on the Defences page, raised with `'fortify'`) and `flaktrack` (flak vehicle from the factory).
  - `KindDef.flying` things are hit only by `antiAir` attackers; `airOnly` attackers hit nothing else. A `bonus.air` of 2 or more makes a kind pick aircraft first. `flightAlt(kind)` is how high a kind flies.
  - `KindDef.winged` (turn rate, rad/s) marks aeroplanes: in the air they never stop. `fly` steers them (circle, or pass over the target and come round), heading in `state.c.flight[id].h`; they fire only at what is `ahead`. Other flyers hover and move like ground units in a straight line.
  - `mendAircraft`: flyers near their own finished airport mend after 5 s without a hit, twice as fast when parked.
  - **Airport life** (`systems/airport.ts`, ground plan and `bayCount(era)` in `entities/airport.ts`): every aircraft built there has a bay (4, 6, 8 by era; `blockReason` stops training when all are taken). `state.c.base[id]` is the airport, `state.c.berth[id]` the bay, `phase` (`parked`, `roll`, `air`, `home`, `land`, `taxi`) and `alt` 0..1; `state.c.runway[field]` spaces take-offs and landings. After a fight it flies home by itself (`due`, `homeward`: no new targets on the way, except near the airport); a move without a fight stays out; right-click on an airport (`base` command) moves in or calls back. Ask `grounded` (cannot be hit) and `airborne` (may fire). If the airport falls, its aircraft stay up and `claim` a free bay elsewhere. Carriers still keep their planes circling.
  - Drawn: `render3d/airport3d.ts` (one design per era, painted to the same ground plan), `Ent.air.up` and `Ent.parked` in `world3d.ts` (height, and smaller in the bay so it fits), `ModelUnit.throttle` stops propellers.
  - Studies: `payload` (airfield), `radar` (flak battery and flak vehicle range).
  - AI: `airThink` builds flak against aircraft it has seen, trains bombers with escorts, guards the home sky and raids what `bombTarget` picks away from known flak; `think` keeps back the price of the next aircraft (`AIR_GUARD`). Report: `tools/balance/air.sim.ts` (env ERA, LEVEL, SEEDS, MINUTES).
  - 3D: `render3d/craftKit.ts` holds `Craft`, the builder for every machine: metres, nose to +Z, ground at y = 0; each part names a `FINISHES` paint; one mesh and one draw call per craft plus one per moving part, all with the shared `craftPaint(owner, shade)` material (seams, camouflage, rivets, wear, wood grain drawn in the shader). Change owner with `repaint(root, owner)`. `craftShade.ts` measures each finished shape in a small volume that the shader reads for dark corners, dirt and worn edges.
  - Moving parts are groups made with `Craft.sub(name)`: `spin-x|y|z` turn all the time, `turret` aims, `recoil` / `recoil-short` kick, `arm`, `arm-long`, `hang` and `load` throw. `action.ts` moves them (`makeAction`), `world3d.ts` calls `aim` and `fire`; a unit with a turret keeps its hull still while it shoots.
  - `air3d.ts` builds all aircraft; `vehicles3d.ts` the tanks (Industrial Era on), scout car and skimmer; `arms3d.ts` the flak vehicles, catapult, trebuchet, field cannon, howitzer, rocket truck, rail crawler and the guns on flak batteries, bombard towers and castles (`towerGun(kind, era, level, owner)`).
  - Look: weighty, muted and readable at zoom 1.5 to 2, judged there first and close up second. Khaki field paint (the `olive` finishes), never grass green; hulls widened with `new Craft(dust, { stout })`; turrets drawn larger than life by `turretAt(c, ringY, z, make, k)`; guns thickened with `within(..., { scale: [x, y, z] })`; the owner's colour in bold stripes (fender, turret, wing `stripe`, nose), never a real or borrowed emblem.
  - Outline: every craft mesh has an `ink` twin (inside-out shell, about one pixel at any zoom, `inkWidth`); `Craft.add` leaves it off thin detail and cloth. Code that walks a machine's meshes should skip `name === 'ink'`.
  - `trims3d.ts` adds what research and promotion bolt on, fitted to each machine's hull, turret and barrel (`TRIMS`, keyed by model, applied by `fitTrim`; a new machine needs a row, checked in `tests/machines.test.ts`). `ModelUnit.lean` banks and pitches; shots at aircraft end at `Combat.shotAlt` and burst in the air; shot-down craft spin to the ground (`Dying.fall`).
- **Launchers** (Modern Era on): `salvotruck` and `missiletruck` (factory), `rocketpost`, `rockettower` and `missilesite` (Defences page, levels like every tower).
  - `KindDef.salvo` (`rockets` per level, `reach`, `gap`): `salvo` in `systems/missiles.ts` puts one entry per rocket in `GameState.missiles`, dealt out over the enemies round the target, on the ground or in the air. `attack.damage` is one rocket. A rocket whose target is gone turns to the nearest enemy (`seek`); rockets not yet launched (`start` ahead) are lost with the launcher.
  - Long-range missiles use the ships' `KindDef.missile`; a missile site fires with `launch`, blast by level. Both reach further than they see: someone must spot the target (`spotted`), and nothing inside `minRange` is hit.
  - Drawn by `missiles3d.ts` (a row in `LOOKS` per kind; `arc` flattens small rockets). Models in `render3d/launchers3d.ts`: `trackingHead` is shared by truck, post and tower; a part named `missile` is gone until the next one is loaded (`action.ts`). `isVehicle(kind)` says what drives on wheels or tracks.
  - AI: one rocket post and one missile site from the Modern Era (not on Easy), trucks by `SHARE`.
- **Garrison**: buildings with `KindDef.garrison` (capital 10, tower 5, castle 15) shelter infantry, archers, workers and healers (`garrison` / `ungarrison` commands; `state.c.enter` while walking in, `state.c.inside` while sheltered). Sheltered units are hidden, untargetable, heal 2 %/s, and add firepower (`garrisonBoost`: +40 % per soldier, +20 % per worker; `KindDef.garrisonFire` overrides it, 15 % at a castle). A destroyed building ejects its garrison (`ejectAll`). The garrison also adds shots (`crewShots`: one per two soldiers, at most 6, not for blast weapons) that split the volley's boosted damage over more enemies.
  - The order itself comes from `planGarrison` (`ui/garrison.ts`): the right-click, the `garrison` cursor and the tag beside the pointer (`GarrisonTip`: who fits, firepower before and after, or why not) all read it. Overflow and riders wait outside. `SelectionController.pick` also hits the walls of buildings with a garrison (`heightOf`), and `render/crew.ts` draws the "5/15" plate (own buildings only). `render3d/garrisonFlag.ts` flies a flag over every visible building, of any owner, that holds soldiers (`mannedBuildings`; sheltering workers do not count); it stands on the highest roof point found by raycast, clear of a turret.
- **Digging in** (`entities/digin.ts`, `systems/digin.ts`): the `dig` command sends infantry and archers (`canDigIn`) to one free tile each, where they raise cover in `DIG.ticks` and hold until an order moves them (`clearOrders` drops it) or they rout. `state.c.dug[id]` is -1 on the way, then the tick work began; ask `dugIn` / `dugGun` in `engine/stats.ts`.
  - Dug-in units take the `COVER` share of a hit (`throughCover`; siege, bombs and fire get through), gain range and damage, lose less morale and never chase. From `DIG.gunEra` foot soldiers fire a machine gun. Hard and Brutal AI bowmen dig in when defending home.
  - Looks per era (`COVER_BY_ERA`: stakes, shields, gabions, sandbags, energy barrier): `render3d/digin3d.ts` (one shared mesh per look, tilted to the slope, raised by `showCover` in `world3d.ts`), `render/digin.ts` for the 2D renderer and the button icon.
- **Alarm** (`systems/alarm.ts`): the capital's Alarm button (O, works with nothing selected) issues `alarm` with `on`: every worker on foot runs to its nearest capital, castle or tower with room (`assignShelter`, closest pairs first; those without room keep working). `state.c.recall[id]` keeps the job each worker left; All clear, letting it out, or finding no shelter restores it (`resumeWork`), a new order drops it.
- AI (`systems/ai.ts`): packs houses into town blocks round its capital (`townLot`), rings it with farms (`farmSpot`), builds towers toward the enemy, one wall arc with a gate from era 2, and rings a raid bell that sends workers into shelter.
- AI tactics (`systems/ai.ts`): `gatherIntel` keeps fading counts of enemy roles seen (`AiState.intel`, `foePower`); `counterScore` picks units against them; a scout (`ai.scout`) rides to the enemy base; riders raid outlying storehouses and fields (`ai.raiders`); waves muster at a rally point, then launch (`ai.wave`, `wavePower`), break through the nearest reachable building when stuck, and fall back home when beaten (`retreatAt`, faction `taunts.retreat`); a repelled attack brings a quick counter-attack. Idle workers rebalance toward `goalOf(era)`. Buildings are only placed where `keepsPaths` (never plug the only gap in a forest).
- Maps: `forestRoad` in `engine/map.ts` cuts a road through trees if forests would seal a start off (tested for every map type).
- Balance tools (not part of `npm test`): `npx vitest run -c tools/balance/vitest.config.ts duels` prints equal-cost duel matrices per era and unique units vs the basic lines; `... games` runs AI vs AI games (env `MATCHES=ashen:iron`, `LEVELS=2:1`, `SEEDS=1,2`, `MINUTES=40`, `PEACE=1` for era pacing, `TUNE='{"2":{"edge":0}}'` to try difficulty tweaks).

## Save / load (`src/save`)
- `format.ts` (pure, tested): a save is `{ magic, version, meta, state: serialize(state), extras }`. Bump
  `SAVE_VERSION` and add a `MIGRATIONS` step when the layout changes. `normalizeState` fills anything an
  old save lacks from a fresh `createGame` template, so new plain-data sim state (top-level keys,
  component tables, player/AI fields, per-entity record fields) is saved and back-filled automatically.
- UI state that should survive a save (camera, control groups) registers with `registerSaveExtra(key, { save, load })`
  in `extras.ts`; `load` must accept `undefined` for older saves.
- `manager.ts`: F5 / Cmd+S quick save, F9 quick load, F10 or the Menu button open the Save/Load screen
  (pauses the sim), autosave every 3 game minutes into 3 rotating slots. Loading swaps the state into the
  existing `GameState` object in place (`replaceState`) and calls `onLoaded` so main resets UI memory.
- `storage.ts`: Tauri app writes `<slot>.sav` + `<slot>.meta.json` under the app data dir via the Rust
  commands in `src-tauri/src/lib.rs`; the browser uses IndexedDB.

## Coding conventions
- TypeScript strict mode, ES modules, no default exports.
- `const enum` for compact sim enums (`Terrain`, `ResourceKind`).
- Keep files focused; one system per function in `src/systems`.
- New sim behaviour gets a Vitest test (determinism + serialization stay green).
- Verify visual changes in a headless browser (Playwright) before shipping.

## Rendering (real-time 3D)
- `render3d/world3d.ts` (`Renderer3D`): three.js scene on a WebGL canvas (`#world3d`) under the
  2D `#world` canvas. Input stays on `#world`. The 2D canvas is a transparent overlay for fog
  (`render/fog.ts`), water glints, HP bars, projectiles/fires (`render/effects.ts`), strikes and the drag box.
- `render3d/camera3d.ts`: an orthographic camera at yaw 45°, pitch 30° that matches the 2D
  projection exactly (`project(x, height, z)` = zoom-1 screen px; tested in `tests/camera3d.test.ts`).
  So `render/camera.ts`, picking, minimap and overlays need no 3D code. three X = tile x, Z = tile y, Y = up.
- Models: `assets.ts` loads every `.glb` at startup (`Assets.fitted()` scales a copy to a footprint,
  height or length). `catalog.ts` is the data table: which model, weapon, mount and animation clip
  each kind/era/faction uses (`buildingSpec`, `unitSpec`, `clipFor`). `models3d.ts` builds animated
  units and buildings with team banners, scaffolding and rubble. The renderer's forward axis is +X;
  `rideYaw` turns a model to face it.
- People: every person is a sculpted rig. Professional soldiers and riders are `real/inf-*` and `real/rider-*` with their own clips; everyone else (gatherers, healers, bowmen, slingers, spearmen, swordsmen, pikemen, unique units, two heroes) is a villager rig (`real/worker-man.glb`, `real/worker-woman.glb`) dressed by `folk.ts` from a `Dress` in `catalog.ts` (`folk()`).
  - `dressMaterial` repaints the baked texture from bind-pose coordinates (coat, trousers, shirt, mail, plate, hide, vest, apron, team sash and kerchief). Hats, mantles, capes, back baskets and packs are modelled in the mesh's bind space and hung on bones by `Wardrobe.put`; skirts are skinned to hips and thighs. Accessories are merged per material and shared (`piece`).
  - `makePoser` runs two-bone arm IK over the rig's idle and walk clips; `poseFor(stance, anim, tool, t)` is the pure pose table (tested). Props (`props.ts`) are built along +Y with the blade or shield face toward +Z.
  - **Reading at playing distance:** people are `H` = 0.8 tiles tall (`RIDER` scales riders) and a little broad (`STOUT` in `models3d.ts`); `HEFT` in `props.ts` thickens each weapon; `figureShade.ts` (`lightFigure`) draws a lit and a dark edge; cloth takes `clothDye(color)`, deeper than the owner's paint colour on machines.
  - **Gatherer badge:** wide straw hat (yellow hard hat and safety vest from the Modern Era), back basket, pale clothes, tool on the shoulder, haul heaped in the basket. No other unit may wear these (`tests/folk.test.ts`).
  - three.js strips the dot from Blender bone names (`hand.R` is `handR`; the woman's bones start `woman_`): use `boneOf` in `gear.ts`. Buildings stand on a trodden-earth `apron` (world3d.ts).
- **Town buildings** (`town3d.ts` `makeTown`): capital, house, storehouse, barracks, factory, airfield, silo and dock are built in code for every era, in `townEarly.ts` (eras 0-2), `townClassic.ts` (3-4) and `townModern.ts` (5-7), with several house designs per era (`HOUSES`). Only when no design exists does `makeModelBuilding` fall back to the pack models.
  - `townKit.ts` (`TownKit`, on top of the `Kit` in `fortKit.ts`) holds the shared parts: roofs, timber framing, windows, doors, chimneys, yard props. Surfaces are names from `PHOTO` (photo or painted pattern) and `FLAT` (plain colour), or `#rrggbb`; `tests/town.test.ts` catches unknown names.
  - One building is one mesh and one draw call: all surfaces share one material, with the photos in a texture array and a palette row number (`surf`) on each vertex. Never add a second material per building.
  - The camera sees the +X and +Z walls and the tops, so doors, signs and yards go there. Team colour belongs on flags, banners, awnings and trim (`cloth`, `awning`, `team`); keep other blues and reds muted.
  - **Nation styles:** `townStyle.ts` (`TOWN_STYLES`, one row per faction id) swaps the common surfaces for a nation's own roofs and walls; `TownKit` takes the style and applies it in `build`. `townNations.ts` holds whole designs from the Iron Age to the Gunpowder Era: `rome`, `east` (swept roofs, `sweptRoof`, `hall`) and `desert` (`cube`, `dome`, `iwan`) for the house, storehouse, barracks, capital, stable, workshop and academy (`nationTown`, `nationWorks`). Other kinds and eras keep the common shape in the nation's surfaces. A new nation needs a row in `TOWN_STYLES` (`tests/town.test.ts`). Pass `faction` to `makeModelBuilding`.
  - `k.smokeAt` marks chimneys (`ModelBuilding.smoke`). `apron` in `world3d.ts` is the worn ground round a building, tinted by biome. `makePier` in `yard3d.ts` builds the era's jetty or quay.
- `pbr.ts`: `realSurface()` re-skins flat-coloured pack models with triplanar photo materials
  (roof, wood, plaster, stone, metal from `textures/pbr`), classifying each pixel by its pack colour.
- `trees.ts`: procedural broadleaf and pine trees (tube trunks with bark textures, leaf cards from
  ambientCG atlases, wind sway in the vertex shader), berry bushes and grass clumps.
- `fields.ts`: farms. Each crop tile is ploughed earth (`soilTile`, ragged on its open sides) with half rows of
  wheat; `standing(amount)` says how many are uncut, the rest show as stubble and sheaves. `youngField` is the
  farm under construction and under the cursor. The wheat is a painted card, solid at the foot, so it never thins to specks.
- `minerals.ts`: gold (dark rock, veins drawn in the shader, nuggets) and stone (pale crags, squared blocks),
  textured by `rockTextured` in `pbr.ts`; they shrink in thirds as they are mined (`levelOf` in `scatter.ts`).
- `scatter.ts`: places trees, mines, berries, fields, dense grass and ground clutter (Poly Haven rocks,
  shrubs, ferns) as InstancedMeshes, in chunks.
- `gear.ts`: procedural war gear. `dressHorse` adds tack per `UnitSpec.tack` (blanket, saddle, barded with caparison/chanfron/crinet/peytral, shabraque) on the `mount_*` bones.
  Rank and upgrade looks: the unit model key includes `unitLook(s, id)` rank and gear; `adornRank` dresses sculpted rigs per rank (epaulettes, sash and plume, cape and crest), `steelMaterial(src, grade)` gilds plate with gear and rank, `ownerMaterial(src, color, ornate)` sets cloth embroidery, dressed villager soldiers gain pauldrons and heavier armour, and `trims3d.ts` fits machines with armour plates, stores, pennants and victory rings.
- `wildlife.ts`: render-only herds (deer, wild horses, bison, caribou, foxes) that graze, wander and flee from units; hidden outside vision.
- `effects3d.ts`: GPU-instanced particles (smoke, fire, sparks, dust, debris, muzzle flash, heal),
  pooled point lights for explosions, and 3D projectiles (arrows, balls, tracers, rockets).
- **Weapon fire looks**: `shotLooks.ts` (pure, tested) is the table of streaks behind each `ShotStyle` and says what burns
  (Medieval engines throw burning boulders, castles shoot fire arrows; looks only, damage is the sim's). `streaks.ts` has the
  instanced `Streaks` (glowing or dusty tapering lines) and `GroundMarks` (shock rings, burnt patches). `Effects3D` builds on
  them: `gunfire` (tongue of flame and powder smoke along the barrel), `explode`, `ground` (soil, lumps, a splash on water),
  `sparks`, `trail`. Puffs along a flight are spaced by distance (`puffsBetween`), never by frame, so none pile up while paused.
  `Effects3D.jolts` shakes the drawn view up to 3 px for heavy blows (`shudder` in world3d.ts; off with the system's reduced
  motion setting). Shots at a building end on its near wall (`endOf`).
- `terrain3d.ts`: textured ground. Splat maps baked from the map blend grass, forest floor, sand, gravel, jungle, desert,
  snow and roads; in the shader `hb()` thresholds each soft weight by fine noise and the photo's grain, so edges are crisp
  (never fade two grounds with a plain `mix`). Photos are read with `textureGrad`, so each climate is only sampled where it lies.
  High ground is tinted paler and slopes show worn treads, so up and down read at a glance.
  - `cliffs.ts` (pure, tested): the drawn height. Walkable ground is exactly `groundY`; only cliff tiles are carved (ledges,
    wandering foot and lip). `landMesh` uses a fine grid on cliff tiles and fans elsewhere, meeting point for point.
  - `tracks.ts` (pure, tested): worn roads joining towns, mines and ramps; looks only, no effect on movement.
  - `groundFields.ts`: noise and the `meadow` fields (bare, lush, dry, bloom) shared by the shader maps and the planting.
  - `water3d.ts`: clear shallows, deep water, foam, fords (kept shallow) and ice shelves in the snow.
  - `meadowPlants.ts`: wild flowers, reeds and dry tufts as solid coloured shapes. Catalog names like `ph/fern_02@1` pick one
    mesh out of a scanned set; placing a whole set shows its display rows.
  Everything placed on the ground uses `groundY(map, x, y)`; `cam.liftAt` lifts picking and overlays.
- `fort3d.ts`: procedural walls, gates and towers per era (palisade → stone → concrete → force wall),
  joined to neighbours by an 8-way mask, re-skinned with `realSurface`; also wooden bridges.
- `trees.ts`/`scatter.ts` pick trees and clutter by biome: palms and cacti in desert, snowy pines in the north, dense undergrowth in jungle.
- Lighting: ACES tone mapping, image-based light from `textures/sky/day.hdr` (Poly Haven), one sun (`SUN`: from the left, toward the viewer, so the +Z walls are lit and the +X walls shaded)
  with shadows whose frustum follows the view.
- Shader warm-up (`warmUp` in `world3d.ts`): every building and unit look of this era and the next is compiled a few frames apart. Compile with the composer's buffer bound as render target; shaders compiled for the screen are not reused there.
- Post-processing (`world3d.ts`): GTAO ambient occlusion, bloom, colour grade (haze, S-curve,
  split tone, vignette), SMAA. `?fx=low` skips ambient occlusion for slower machines.
- **Unit feel** (`render3d/motion.ts`, `gait.ts`, both pure and tested): the drawn unit follows the sim through `follow()` (tight on a path, softer when standing so nudges do not show), looks along its path (`lookAhead`), and walks only when really moving. `gaitFor(speed)` matches step rate and stride length to ground speed so feet do not skate; `makeGait` widens the thigh swing past the clip. `Renderer3D.heed(state, cmd)` (called from main's `commands.push` wrapper) turns ordered units in the next frame, before the sim tick, and colours the click marker. `hoverId` gives a hover ring. Never drive poses from raw position deltas.
- In the sim, marching units are shouldered aside but not pushed backwards (`nudge` in `systems/movement.ts`), and a melee fighter trading blows holds contact up to `GRIP` beyond its reach (`systems/combat.ts`).
- **Crowds** (`render3d/stitch.ts`): `stitch` sews everything a person or rider wears onto its skeleton, one skinned mesh per material, geometry shared by all figures built alike (its `key` must name everything that changes the shape), and adds one `shape` mesh that casts the shadow and serves as the see-through twin. Build new gear from small meshes as before; it is sewn in at the end of `makeModelUnit`. Give pieces of one kind one shared material (a material made per unit cannot be shared), and mark a group that turns or changes by itself `userData.loose`. A hundred promoted riders cost 6,000 draw calls without it and about 900 with it.
- **Hidden units** (`render3d/xray.ts`): land units covered by trees or buildings show as a dotted shape in their owner's colour. Each mesh gets a twin sharing its geometry and skeleton, drawn where scenery is nearer (`GreaterDepth`) and before the units themselves (render order: scenery 0, twins 1, units 2). Twins exist and draw only when `behindCover` finds a tree or building toward the camera.
- Fallen buildings: `render3d/rubble.ts` heaps stone blocks (stone forts) or concrete slabs (Industrial Era on); timber buildings use the pack's wrecked frame.
- **Drawing cost:** `scatter.ts` keeps plants in 8x8-tile chunks and submits only those in view (`inView`, also used for units, buildings and wildlife); only changed chunks are replanted. Ambient occlusion reuses the picture's depth buffer (no extra scene pass) at one sample per point. `quality.ts` lowers the 3D resolution when frames run late and restores it. `warmUp` compiles this era's and the next era's unit materials ahead of time. Trim scanned clutter with `tools/assets/simplify.mjs`.
  - The window of a large map is full of land, so the number of triangles is what counts there, not the size of the map. `seenLand.ts` (pure, tested) leaves out
    ground and plants under solid fog (more than 8 tiles from anything explored); `lighten.ts` (pure, tested) makes lighter copies of rocks, shrubs and trees,
    drawn below `FAR_ZOOM` and for the shadows at any zoom. A new scanned plant or rock wants a row in its `WAYS`. Ground squares go to the graphics card whole
    (`send` in `terrain3d.ts`), never with `addUpdateRange`, which makes a call per row.
- Fallback: until `Assets.done`, the procedural stand-ins (`kit.ts`, `buildings3d.ts`, `units3d.ts`,
  `nature.ts`) and the baked ground are shown.
- Anim, facing and tools are derived from sim state each frame; render keeps only UI memory (yaw, dying list).

## Audio (`src/audio`, UI-side only)
- `installAudio()` (index.ts) wraps `commands.push` for order voices and listens for selection changes. It never writes sim state.
- `lines.ts` holds the original voice lines per group (worker, infantry, archer, cavalry, crew, healer, 4 heroes) × era band (`eraStyle`). `voices.ts` (`VoiceDirector`) plays one voice at a time, a hero wins, and the same line never plays twice in a row.
- `sfx.ts` (`SfxDirector`) works out shots, impacts, deaths, gathering, engines, hooves and strikes from changes in state each frame. It skips fogged positions. `spatial.ts` sets gain and pan from the camera.
- `mixer.ts` handles Web Audio with master, voice and sfx buses. Settings live in localStorage `epochs.audio` and are not part of saves. `panel.ts` adds the speaker button; the Mute key (J by default, rebindable in Controls) mutes.
- Clips are in `public/audio` (credits in `public/audio/CREDITS.md`). Regenerate with `tools/audio`.

## Roadmap
1. ✅ Scaffold, CLAUDE.md, fixed-tick loop, serializable state
2. ✅ Isometric map, procedural terrain/resources, camera, retro HUD, minimap
3. ✅ Selection box, right-click move, A* pathfinding (`engine/pathfinding.ts`), soft unit separation (`systems/movement.ts`)
4. ✅ Economy (`systems/economy.ts`): gather → carry → drop-off loop, training queues + era advancement (`systems/production.ts`), placement ghost (`ui/placement.ts`), era-styled art (`render/buildings.ts`)
5. ✅ Combat (`systems/combat.ts`), computer opponent (`systems/ai.ts`, issues normal Commands),
   3-state fog (`systems/fog.ts`, drawn via `ui/visibility.ts`), victory when a side has no buildings.
   Tauri macOS packaging: config in `src-tauri/`, build on a Mac (see README).
6. ✅ Factions (4, with unique units and heroes), cavalry/healers/siege, Factory/tanks, Airfield/aircraft,
   Strike Silo, counter system, campy commander taunts, faction-select menu (`ui/menu.ts`),
   unit sprites (`render/units.ts`). Navy is step 17 below.
7. ✅ Real-time 3D renderer (`src/render3d`), see "Rendering" above. `?renderer=2d` keeps the old pixel renderer.
8. ✅ CC0 model packs, textured terrain, water and post-processing.
9. ✅ Realism pass: realistic humans, photo materials, procedural trees, HDRI light, 3D effects, glass HUD.
10. ✅ Realistic animals and war machines (`public/models/real`), ambient wildlife (`render3d/wildlife.ts`), warm saturated grade.
11. ✅ Varied lands (map types, biomes, rivers with bridges and fords, cliffs and ramps), walls, gates, towers, garrisons, AI towns with farm rings and defences.
12. ✅ Sculpted rigged infantry and riders, rank and upgrade looks for soldiers and machines.
13. ✅ Story campaign: The Long Road (`entities/story`, `systems/story`, `ui/campaign.ts`).
14. ✅ Players' comforts: veterancy, morale and upgrades; controls settings, manual, control groups, training mission; save/load with autosave; audio (voices, SFX, mixer); Quit.
15. ✅ Difficulty levels Easy to Brutal, balance pass from equal-cost duels, smarter AI (`tools/balance`).
16. ✅ CI on GitHub (`.github/workflows/ci.yml`: typecheck, tests, build on every PR and push to main); three.js split into its own cached chunks (`vite.config.ts`).
17. ✅ Navy: docks, fishing boats, warships, bombard ships and transports in every era; Inland Sea map; AI fleets.
18. ✅ Castles, guard towers and tower levels (`entities/defences.ts`, `render3d/castle3d.ts`).
19. ✅ Trade and arms buildings (lumber yard, quarry, stables, siege workshop, academy) and studies at every building (`entities/studies.ts`, `render3d/works3d.ts`).
20. ✅ Air war: fighters, bombers, flak batteries and flak vehicles, air raids by the computer (`systems/flight.ts`, `systems/aiAir.ts`, `render3d/air3d.ts`).
21. ✅ Satellite station, recon drones and satellite scans (`systems/recon.ts`, `render3d/recon3d.ts`).
22. ✅ Infantry dig in behind cover of their era, with machine guns from the Industrial Era (`entities/digin.ts`, `render3d/digin3d.ts`).
23. ✅ Submarines, destroyers, aircraft carriers and missile ships (`engine/depth.ts`, `systems/missiles.ts`, `render3d/shipsFleet.ts`).
24. ✅ Rocket and missile launchers on trucks, on the ground and on towers (`systems/missiles.ts`, `render3d/launchers3d.ts`).
25. ✅ Nations of history (Romans, Chinese, Persians, Saracens, Ottomans), arms and dress per nation, signature war engines and liveries (`entities/nations.ts`, `render3d/nations3d.ts`, `render3d/engines3d.ts`).
26. ✅ A new era converts the army and its buildings: riders to tanks, foot soldiers to riflemen, stables to a Motor Pool (`systems/advance.ts`).
27. ✅ Repair workshop for damaged siege engines and vehicles (`systems/mend.ts`, `render3d/works3d.ts`).
28. ✅ Airport with bays: aircraft park, take off, fly home and land (`systems/airport.ts`, `render3d/airport3d.ts`).
29. ✅ Finished buildings and towers can be moved (`systems/relocate.ts`).
30. ✅ Lands of 120 to 268 tiles, the whole story on 268, homes in far corners (`MAP_SIZES`).
31. ✅ Two parts, with nine modern powers in Part Two (`entities/parts.ts`, `entities/powers.ts`).
32. ✅ The story rewritten: 27 chapters, one plot, decisions, no clocks (`entities/story`, `systems/story`).
