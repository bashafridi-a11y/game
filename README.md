# Nations Through Fire

An original isometric real-time strategy game for macOS, from the Stone Age to the Nuclear Era.
Gather wood, food, gold and stone, build up your settlement, advance through eight eras and
defeat the rival banner. Built with TypeScript, Vite and Canvas; packaged with Tauri.

```bash
npm install
npm run dev      # http://localhost:1420
npm test
npm run build
```

## How to play
- **Camera:** WASD / arrow keys or push the mouse to a screen edge; mouse wheel or trackpad pinch
  to zoom; two-finger trackpad scroll to pan; click the minimap to jump.
- **Select:** left-click, or drag a box around your units. Shift adds to the selection.
- **Orders (right-click):** ground = move, tree/bush/mine = gather, your construction site = help
  build, enemy = attack. With a building selected, right-click sets its rally point.
- **Commands panel:** the letter on each button (Q E R T G Z C V), F attack-move, H stop,
  X cancel the last queued item, L launch a charged strike from a silo, Esc cancels placement.
- **Factions:** pick one of four at the start. Each has economic bonuses, a unique unit
  (Medieval Era) and a hero (Iron Age, one at a time):
  - Ashen Clans (fast wood, fast infantry; Cinder Berserker; Brannagh the Unburnt)
  - Tidewardens (cheap buildings, rich farms; Harpoon Thrower; Admiral Quillon Vane)
  - Sunspire Dominion (fast gold, quick eras; Sun Lancer; Empress Saffira)
  - Ironmarch League (tough buildings and siege; Bombardier; Chief Engineer Odo Gearwright)
- **Eras unlock units:** cavalry and healers (Bronze), siege and heroes (Iron), unique units
  (Medieval), Factory and tanks (Industrial), Airport and aircraft (Industrial), Strike Silo (Nuclear).
- **Counters:** spears beat horses, horses beat archers and siege, archers beat infantry,
  siege and bombs flatten buildings, only archers/riflemen, aircraft, heroes and your capital
  can shoot at aircraft.
- **Win:** destroy every enemy building. Lose if all of yours fall.

Useful URL options: `?seed=42` (new map), `?faction=sun` (skip the menu), `?spectate` (watch AI vs AI), `?speed=8`, `?reveal`, `?renderer=2d` (the older pixel-art renderer instead of 3D), `?fx=low` (skip ambient occlusion on slower Macs).

## macOS app (Tauri)
On a Mac with Rust (`curl https://sh.rustup.rs -sSf | sh`) and Xcode command line tools:

```bash
npm install
npm run tauri dev                                    # run as a desktop app
npm run tauri build -- --target universal-apple-darwin   # .app + .dmg in src-tauri/target
```

For a universal build, add both targets first: `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.

See `CLAUDE.md` for architecture and conventions.

## Art credits

3D models, textures and sky lighting are free CC0 assets by Kay Lousberg (KayKit), Quaternius,
Kenney, ambientCG and Poly Haven. Thank you! The full list is in
[public/models/CREDITS.md](public/models/CREDITS.md).
