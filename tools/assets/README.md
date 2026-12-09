# Asset pipeline

Only CC0 assets. Credit every file in `public/models/CREDITS.md`.
From the cloud only GitHub is reachable, so packs come from CC0 mirrors on GitHub
(see `stage.sh`; Poly Haven and ambientCG files come from the `zuujis-cc0` mirrors,
each with a `MANIFEST.tsv`).

- `stage.sh`: KayKit, Quaternius and Kenney packs to `public/models/<folder>`.
- Poly Haven models (`public/models/ph`):
  `gltf-transform weld`, `simplify --ratio 0.25 --error 0.002`, `resize --width 512 --height 512`, `prune`,
  then `node clean.mjs in.glb out.glb` to drop accessors left orphaned by prune.
- Humans (`public/models/human`), from the Quaternius Universal Animation Library:
  - `node ual2.mjs UAL2.glb mannequin.glb "<clip,clip,...>" 0 1` keeps the mesh and the named clips.
  - The UAL1 clips are converted from `AL_Standard.fbx` with FBX2glTF (npm `fbx2gltf`), then
    `node ual2.mjs AL_Standard.glb anims2.glb "<clips>" 1 100` drops the mesh and scales
    pelvis translations by 100 to match the UAL2 skeleton.
  - The script strips finger, ball, leaf, scale and non-pelvis translation tracks, then resamples,
    prunes and dedups.
- Textures (`public/textures/pbr`): ambientCG 1K sets resized to 512 px jpg (`_c` colour,
  `_n` OpenGL normal, `_r` roughness). Leaf atlases keep alpha as png.
- Realistic animals and vehicles (`public/models/real`):
  - civ-clone/models-realistic-cc0 (GitHub): rigged horses, bison, caribou, fox, bombers.
    `node addclips.mjs horse.glb cavalry.glb out.glb move,die mount_` copies the cavalry horse's
    trot and fall onto the riderless horses (same `mount_` skeleton).
  - OpenGameArt CC0 entries come from the `zuujis-cc0/opengameart-3d-art-*` mirrors (MANIFEST.tsv).
    `.blend`/`.fbx` files are converted with Blender as a Python module (`pip install bpy`):
    `python conv.py -- src out.glb maxTris [excludeRegex] [rotZ] [paintHex]` joins, decimates,
    centres on the ground and exports GLB. FBX animations use FBX2glTF plus `addclips.mjs`.
  - `node graft.mjs recipe.json out.glb` builds a foot soldier from parts of rigged models-realistic-cc0 figures that
    share bone names (a rider's torso on another figure's legs) on one skeleton and its clips; the recipe format is
    at the top of the script. Recipes: `recipes/manatarms.json` (`real/inf-manatarms.glb`), `recipes/crossbowman.json`
    (`real/inf-crossbowman.glb`), `recipes/rider-warrior.json` (`real/rider-warrior.glb`, a figure seated on a horse). Put the source rigs (`models/rigged/*.glb` from civ-clone/models-realistic-cc0) in
    `recipes/cc0/` first. Needs `@gltf-transform/core`, `@gltf-transform/functions` and `gl-matrix`.
    A rig whose clips aim a long gun with a `prop` bone can hold a procedural weapon there (`UnitSpec.held`).
