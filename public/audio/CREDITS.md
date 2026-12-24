# Audio credits

All unit lines in `public/audio/voice` are original to Nations Through Fire (`src/audio/lines.ts`). Early eras speak an invented murmur language; later eras speak English.

- **Voices** (`audio/voice/**`): generated with ElevenLabs text-to-speech (model `eleven_multilingual_v2`) using stock ElevenLabs voices (Chris, Harry, Callum, Charlie, Daniel, Matilda, Adam, George, Lily, Bill). Voice: ElevenLabs.
- **Sound effects** (`audio/sfx/*.mp3`): generated with ElevenLabs text-to-sound (model `eleven_text_to_sound_v3`) from original text prompts. Sound effects: ElevenLabs.
- **Alarm bell** (`audio/sfx/bell.mp3`): original, synthesised by `tools/audio/bell.py`. Free of the licence note below.
- **Fire tower** (`audio/sfx/fire.mp3`): synthesised by `tools/audio/fire.py`, no samples.
- **Submarine war** (`audio/sfx/torpedo.mp3`, `waterblast.mp3`, `sonar.mp3`): synthesised by `tools/audio/sea.py`, no samples.

Licence note: these clips were made on the ElevenLabs free plan. The free plan requires attribution to ElevenLabs and does not grant a commercial licence. Before selling or publicly releasing Nations Through Fire, regenerate them on a paid plan or replace them with CC0 recordings.

Rebuild: `tools/audio/prompts.ts` makes the prompts, and `tools/audio/build.py` splits each take into clips, then trims and normalises them.
