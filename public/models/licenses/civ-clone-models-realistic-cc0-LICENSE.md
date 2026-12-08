# Licence

This repository holds two kinds of work under two licences.

## The models: CC0 1.0

`models/`, `manifest.json` and `CREDITS.md` are dedicated to the public domain under the Creative Commons CC0 1.0
Universal Public Domain Dedication: https://creativecommons.org/publicdomain/zero/1.0/ (all but NASA's Saturn V, below,
which isn't mine to dedicate).

They come from these sources, all CC0 but NASA's Saturn V, which NASA publishes free of copyright in the US:
- **Made for civ.one:** I generated these in [Meshy](https://www.meshy.ai) on a paid plan: from each text prompt,
  Meshy made an image with Google's Nano Banana, then a model from the image. Meshy's terms (section 3.2) make what I
  generate on a paid plan mine, and I dedicate them to the public domain. They're made with AI.
- **Four Meshy community models:** the Frigate, and the mallard by simon (a post with no title, its page titled by its
  prompt, "I photorealistic male mallard peacefully swimming…"), are posts on Meshy's community, CC0 under section 3.3
  of Meshy's Terms of Service (as updated on 19 September 2026), as Meshy's records of them say. The Settlers' shovel,
  "Worn Iron Digging Shovel", by Nope, and the bison by miguel.parra2000.mp (a post with no title, its page titled by
  its prompt, "Hyper-realistic 3D model of an American bison…"), are posts their authors dedicated to the public domain
  under CC0, as their pages and their records say. All four are made with AI.
- **Lowpoly Molotov:** by [Lucian Pavel](https://opengameart.org/content/lowpoly-molotov) on OpenGameArt, CC0.
- **Wooden Handle Saber:** by Ulan Cabanilla on [Poly Haven](https://polyhaven.com/a/wooden_handle_saber), CC0, for
  the Cavalry.
- **Yellowfin Tuna:** a scan of a real fish by ffish.asia / floraZia.com on
  [Sketchfab](https://sketchfab.com/3d-models/cc0-yellowfin-tuna-thunnus-albacares-d4eeea976932414d91fc786ce6cec547),
  CC0, for the Fish special.
- **Made in Blender:** five Wonders and five specials I made in Blender from scripts in `tools/made/`, not with AI,
  which I dedicate to the public domain. Two of them build on others' work:
  - the Apollo Program's rocket is NASA's [Saturn V](https://science.nasa.gov/3d-resources/saturn-v/) (NASA/Michael D.
    Carbajal, NASA 3D Resources), which NASA publishes free of copyright in the US;
  - the Silk special's mulberry is Poly Haven's [shrub_04](https://polyhaven.com/a/shrub_04) by Rico Cilliers, CC0.

I made these changes, and dedicate them to the public domain under CC0 1.0 too:
- **Fewer triangles:** each is cut down, part by part or wrapped in one new surface, to no more than `roster.json`
  says, and its colour baked into one texture.
- **Placing:** each is turned to face `+z` (the Cavalry mirrored first), sized in metres, and stood on the ground,
  floated at its waterline (the duck cut flat there), or, the tuna, centred on its middle.
- **Assembly:** the molotov, the sabre and the weapons I generated apart are put in hands (the Dragoons' carbine is
  the Musketmen's musket, scaled down).
- **The owner's colour:** on each unit, the faces that take their owner's colour, as `roster.json` says, are a
  primitive of their own, with a PNG of their own whose alpha is 0 where the colour goes.
- **Recolouring:** the bay and grey horses are the chestnut's texture, tinted.
- **Poses and clips:** the people and riders are posed, and some rigged with clips, as the README says.
- **Format:** each is a glTF binary with JPEG textures (and that PNG), carrying its credit in `asset.copyright` and
  `asset.extras`.

You may use, change and share them, for any purpose, with no conditions (NASA's Saturn V as NASA allows: it's free of
copyright in the US). A credit, though none is needed:

> Models generated for civ.one by dom111 with Meshy, four Meshy community models, Lucian Pavel's Lowpoly Molotov, Ulan
> Cabanilla's Wooden Handle Saber (Poly Haven) and ffish.asia's scan of a yellowfin tuna, all CC0 1.0; five Wonders
> dom111 made in Blender, one of them on NASA's Saturn V (NASA/Michael D. Carbajal, NASA 3D Resources, free of copyright
> in the US); and five specials dom111 made in Blender, one of them on Poly Haven's shrub_04 by Rico Cilliers (CC0):
> reduced, rebaked, recoloured and converted by dom111. All but the molotov, the sabre, the tuna and the ten made in
> Blender are made with AI.
> Credits: https://github.com/civ-clone/models-realistic-cc0/blob/main/CREDITS.md

[CREDITS.md](CREDITS.md) lists every source.

CC0 covers only the rights that I, and the other sources' authors, hold. It grants nothing in anyone else's designs or
trademarks, such as those of the real aircraft and ships some of these depict. NASA's Saturn V, the Apollo Program's
rocket, isn't dedicated under CC0: NASA publishes it free of copyright in the US.

## The tools: MIT

`tools/`, `roster.json` (what's built, and how), and the files about the repository (`README.md`, `LICENSE.md`,
`package.json`, `.github/`, `.gitignore`, `.gitattributes`) are mine:

MIT License

Copyright (c) 2026 dom111

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
