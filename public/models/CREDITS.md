# Art credits

Every 3D model and ground texture in Epochs comes from free asset packs released under
**CC0 1.0 (public domain)**. Credit is not required by the licence, but we gladly give it.
The game's names, factions, heroes, maps, rules and text are original. No model was taken
from, or made to look like, another game.

## 3D models (`public/models`)

| Folder | Pack | Author | Licence |
| --- | --- | --- | --- |
| `human/` | Universal Animation Library (mannequin from volume 2, clips from volumes 1 and 2) | Quaternius ([quaternius.com](https://quaternius.com)) | CC0 1.0 |
| `ph/` | Rocks, shrubs, ferns, grass, stump, dead trunk, cannon, barrels, crate, fire pit | Poly Haven ([polyhaven.com](https://polyhaven.com)) | CC0 1.0 |
| `hex/` | KayKit Medieval Hexagon Pack 1.0 | Kay Lousberg ([kaylousberg.com](https://kaylousberg.com)) | CC0 1.0 |
| `city/` | KayKit City Builder Bits 1.0 | Kay Lousberg | CC0 1.0 |
| `space/` | KayKit Space Base Bits 1.0 | Kay Lousberg | CC0 1.0 |
| `rts/` | Ultimate Fantasy RTS | Quaternius ([quaternius.com](https://quaternius.com)) | CC0 1.0 |
| `vehicles/siege-*.glb` | Castle Kit 2.0 | Kenney ([kenney.nl](https://kenney.nl)) | CC0 1.0 |
| `real/horse-*.glb`, `real/bison.glb`, `real/caribou.glb`, `real/fox.glb`, `real/bomber.glb`, `real/stealth.glb` | models-realistic-cc0 (realistic rigged animals and aircraft; the horses' trot and fall clips are copied from its rigged cavalry horse) | civ-clone ([github.com/civ-clone/models-realistic-cc0](https://github.com/civ-clone/models-realistic-cc0)), made with Meshy | CC0 1.0 |
| `real/rider-knight.glb`, `real/rider-crusader.glb`, `real/rider-dragoon.glb`, `real/rider-cavalry.glb`, `real/inf-warrior.glb`, `real/inf-musketman.glb`, `real/inf-rifleman.glb`, `real/inf-marine.glb` | models-realistic-cc0 rigged riders on horses (one skin; idle, move, fight, die) | civ-clone, made with Meshy | CC0 1.0 |
| `real/inf-manatarms.glb`, `real/inf-crossbowman.glb` | medieval foot soldiers built by `tools/assets/graft.mjs` (recipes in `tools/assets/recipes`) from models-realistic-cc0 parts: the rigged `crusader` rider's helm, mail and surcoat (with his shield and sword for the Man-at-Arms; the horse and seated legs dropped) and the rigged `explorer`'s legs and boots (tinted), on the rigged `warrior`'s (Man-at-Arms) or `musketman`'s (Crossbowman) skeleton and clips | civ-clone, made with Meshy | CC0 1.0 |
| `real/rider-warrior.glb` | Stone and Bronze Age rider built by `tools/assets/graft.mjs` (`recipes/rider-warrior.json`): the rigged `warrior` seated on the bay horse, on the rigged `cavalry` rider's skeleton and clips | civ-clone, made with Meshy | CC0 1.0 |
| `real/worker-man.glb`, `real/worker-woman.glb` | villager man and woman cut from the models-realistic-cc0 rigged `settlers` group (idle, move, work, die) | civ-clone, made with Meshy | CC0 1.0 |
| `real/ship-sail.glb`, `real/ship-frigate.glb`, `real/ship-ironclad.glb`, `real/ship-transport.glb`, `real/fish-tuna.glb` | models-realistic-cc0 ships and fish (sailing ship, galleon-style frigate, ironclad, troop transport, tuna); the frigate is based on "A Spanish treasure galleon" by acaley from the Meshy community, the tuna on a ffish.asia scan | civ-clone, made with Meshy | CC0 1.0 |
| `real/deer.glb` | Deer Female (mesh, idle, run, die) | Čestmír Dammer (kelgar.org), via OpenGameArt | CC0 1.0 |
| `real/t12.glb` | T-12 soviet light tank lowpoly | OpenGameArt | CC0 1.0 |
| `real/abrams.glb` | Abrams tank (repainted olive) | OpenGameArt | CC0 1.0 |
| `real/gaz.glb` | Lowpoly soviet jeep (GAZ-67) | OpenGameArt | CC0 1.0 |
| `real/uaz.glb` | Soviet military off-road vehicle | OpenGameArt | CC0 1.0 |

Licence texts: `licenses/`. The pack files were converted to self-contained `.glb` with
textures capped at 512 px by `tools/assets/stage.sh`, which also lists each source file.
Poly Haven models were simplified and resized to 512 px with gltf-transform. The human
mannequin and clips were converted with `tools/assets/ual2.mjs` (see `tools/assets/README.md`).
Trees, grass and wheat are built in code (`src/render3d/trees.ts`) and textured with the
ambientCG leaf and bark sets below. Weapons, tools and helmets are procedural (`human.ts`).

## Ground textures (`public/textures`)

| File | Source | Licence |
| --- | --- | --- |
| `grass.jpg`, `grass_n.jpg` | ambientCG Grass004 | CC0 1.0 |
| `grass2.jpg` | ambientCG Grass001 | CC0 1.0 |
| `dirt.jpg` | Poly Haven forest_ground_04 | CC0 1.0 |
| `sand.jpg` | Poly Haven gravel_floor | CC0 1.0 |
| `pebbles.jpg` | Poly Haven floor_pebbles_01 | CC0 1.0 |
| `snow.jpg` | ambientCG Snow004 | CC0 1.0 |
| `desert.jpg` | ambientCG Ground033 | CC0 1.0 |
| `arid.jpg` | ambientCG Ground025 | CC0 1.0 |
| `jungle.jpg` | ambientCG Grass002 | CC0 1.0 |
| `path.jpg` | ambientCG Ground037 | CC0 1.0 |
| `cliff.jpg`, `cliff_n.jpg` | ambientCG Rock022 | CC0 1.0 |
| `cliff_warm.jpg`, `cliff_warm_n.jpg` | ambientCG Rock044 | CC0 1.0 |

Downscaled to 512 px.

## Surface materials (`public/textures/pbr`)

Colour (`_c`), normal (`_n`) and roughness (`_r`) maps, downscaled to 512 px.

| Files | ambientCG source | Licence |
| --- | --- | --- |
| `roof_clay_*` | RoofingTiles006 | CC0 1.0 |
| `roof_slate_*` | RoofingTiles013A | CC0 1.0 |
| `thatch_*` | ThatchedRoof001A | CC0 1.0 |
| `stone_block_*` | Bricks018 | CC0 1.0 |
| `stone_rubble_*` | Bricks003 | CC0 1.0 |
| `wood_dark_*` | Planks023A | CC0 1.0 |
| `wood_planks_*` | Planks012 | CC0 1.0 |
| `plaster_*` | Plaster005 | CC0 1.0 |
| `bark_oak_*` | Bark001 | CC0 1.0 |
| `bark_pine_*` | Bark012 | CC0 1.0 |
| `metal_painted_*` | Metal032 | CC0 1.0 |
| `metal_worn_*` | Metal009 | CC0 1.0 |
| `leaves_broad.*` | LeafSet024 | CC0 1.0 |
| `leaves_pine.*` | LeafSet019 | CC0 1.0 |
| `grass_blades.*` | Foliage001 | CC0 1.0 |

## Sky lighting (`public/textures/sky`)

| File | Source | Licence |
| --- | --- | --- |
| `day.hdr` | Poly Haven kloofendal_48d_partly_cloudy_puresky (1k) | CC0 1.0 |
