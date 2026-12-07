# Epochs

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
- **Commands panel:** Q / E / R for the first three buttons (train, build, advance era),
  F attack-move, H stop, X cancel the last queued item, Esc cancels placement.
- **Win:** destroy every enemy building. Lose if all of yours fall.

Useful URL options: `?seed=42` (new map), `?spectate` (watch AI vs AI), `?speed=8`, `?reveal`.

## macOS app (Tauri)
On a Mac with Rust (`curl https://sh.rustup.rs -sSf | sh`) and Xcode command line tools:

```bash
npm install
npm run tauri dev                                    # run as a desktop app
npm run tauri build -- --target universal-apple-darwin   # .app + .dmg in src-tauri/target
```

For a universal build, add both targets first: `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.

See `CLAUDE.md` for architecture and conventions.
