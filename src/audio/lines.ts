/**
 * Unit voice lines. All lines are original to Nations Through Fire.
 *
 * Voices are grouped by who is speaking (`VoiceGroup`) and by era band:
 * band 0 (Stone to Iron Age) speaks an invented "Old Tongue" murmur,
 * band 1 (Medieval and Gunpowder) speaks plain old-fashioned English and
 * band 2 (Industrial to Nuclear) speaks clipped military English.
 * Heroes always speak (campy) English and have a single band.
 *
 * Clip files live at `public/audio/voice/<group>/<band>/<event>-<n>.mp3`
 * (heroes: band "x"); `tools/audio/` builds them from this table.
 */

export type VoiceGroup = 'worker' | 'infantry' | 'archer' | 'cavalry' | 'crew' | 'healer' | 'hero-ashen' | 'hero-tide' | 'hero-sun' | 'hero-iron';
export type VoiceEvent = 'select' | 'move' | 'attack' | 'gather' | 'build';

export type LineSet = Partial<Record<VoiceEvent, string[]>>;

/** [band 0, band 1, band 2] for unit groups; a single set for heroes. */
export const LINES: Record<VoiceGroup, LineSet[]> = {
  worker: [
    {
      select: ['Mm? Ennu?', 'Ha. Ka-lo.'],
      move: ['Oru, oru.', 'Ka! Dumba-ti.'],
      gather: ['Mbala, mbala.', 'Hah. Kurua nai.'],
      build: ['Taka-taka!', 'Ennu dombo, ka.'],
    },
    {
      select: ['Aye, what needs doing?', 'Hands are free, master.'],
      move: ['On my way.', 'Right you are.'],
      gather: ["I'll fill the baskets.", 'Back with a full load.'],
      build: ['Hammer and nails, then.', "It'll stand by sundown."],
    },
    {
      select: ['Engineer here.', "Tools ready. What's the job?"],
      move: ['Heading over.', 'Copy, relocating.'],
      gather: ['Starting the haul.', 'Resources incoming.'],
      build: ['Laying foundations.', 'Construction underway.'],
    },
  ],
  infantry: [
    { select: ['Hrah?', 'Gorum ka!'], move: ['Oru-ta!', 'Dum, dum.'], attack: ['Tak! Tak-ra!', 'Ruka, ha-haa!'] },
    { select: ["Blade's ready.", 'Standing firm, my lord.'], move: ['Marching.', 'Forward, lads.'], attack: ['Into them!', 'Steel says hello!'] },
    { select: ['Squad standing by.', 'Boots on, rifles up.'], move: ['Squad moving.', 'Roger, on the move.'], attack: ['Engaging!', 'Contact! Open fire!'] },
  ],
  archer: [
    { select: ['Shh. Vee-sa.', 'Nai, kaho?'], move: ['Oru-li.', 'Ka, ka.'], attack: ['Fssst. Tak!', 'Sola-tak!'] },
    { select: ["String's dry, eyes sharp.", 'Bowmen at your call.'], move: ['Keeping our distance.', 'Off we go.'], attack: ['Loose!', 'Find your mark!'] },
    { select: ['Eyes on the field.', "Scope's clear."], move: ['Repositioning.', 'Shifting overwatch.'], attack: ['Target painted, firing.', 'Send it!'] },
  ],
  cavalry: [
    { select: ['Hoo-yah?', 'Ekka ru!'], move: ['Hyaa, oru!', 'Dumba-dumba!'], attack: ['Ekka TAK!', 'Raa-hoo!'] },
    { select: ['Saddled and eager.', "Name the field, we'll ride it."], move: ['Riding!', 'At the gallop!'], attack: ['Lances down!', 'Ride them through!'] },
    { select: ["Engine's warm.", 'Recon, ready to roll.'], move: ['Punching it!', "Wheels turning, let's go."], attack: ['Hitting them fast!', 'Coming in hot!'] },
  ],
  crew: [
    { select: ['Oomph. Bolo-ka?', 'Heave-na?'], move: ['Pushu-na!', 'Hngh. Oru.'], attack: ['Bolo... TAK!', 'Hrraa, bolo-tak!'] },
    { select: ["Crew's at the ropes.", "Powder's dry, sir."], move: ['Wheel her round!', 'Haul away.'], attack: ['Light the fuse!', 'Let her sing!'] },
    { select: ['Systems green.', 'Crew ready, all stations.'], move: ['Rolling.', 'Plotting course.'], attack: ['Target locked.', 'Rounds away!'] },
  ],
  healer: [
    { select: ['Ah. Na-hoa?', 'Vee-la, shh.'], move: ['Oru-na.', 'Ka-si.'] },
    { select: ["Who's bleeding?", 'Bandages and patience.'], move: ['Coming through.', "I'll follow the wounded."] },
    { select: ['Medic here.', "Kit's packed."], move: ['On my way to the wounded.', 'Moving up.'] },
  ],
  'hero-ashen': [
    {
      select: ['Brannagh! Who needs setting on fire?', 'Still unburnt. Still annoyed.'],
      move: ['Out of my way, trees!', 'Walking. Loudly.'],
      attack: ['Axe time!', "Hold still, I'm making you famous!"],
    },
  ],
  'hero-tide': [
    {
      select: ['Admiral Vane, polished and present.', 'Do mind the medals.'],
      move: ['Setting sail, figuratively.', 'Hard to starboard, chaps!'],
      attack: ["Fire at will! Or at Gerald, whoever's closer.", 'A broadside of manners!'],
    },
  ],
  'hero-sun': [
    {
      select: ['The Empress graces you.', 'Speak quickly. I glitter on a schedule.'],
      move: ['The sun goes where I go.', 'Clear the golden road!'],
      attack: ['Kneel, or be knelt upon!', 'Gild them in defeat!'],
    },
  ],
  'hero-iron': [
    {
      select: ['Gearwright! Mind the sparks.', 'Got a spanner for every problem.'],
      move: ['Hup, hup. Wheels and cogs.', 'On my way. Somebody bring snacks.'],
      attack: ["Let's test the new prototype!", 'Torque THIS!'],
    },
  ],
};

/** ElevenLabs premade voice per group (used only by the clip builder). */
export const VOICE_IDS: Record<VoiceGroup, string> = {
  worker: 'iP95p4xoKVk53GoZ742B', // Chris
  infantry: 'SOYHLrjzK2X1ezoPC6cr', // Harry
  archer: 'N2lVS1w4EtoT3dr4eOWO', // Callum
  cavalry: 'IKne3meq5aSn9XLyUdCD', // Charlie
  crew: 'onwK4e9ZLuTAKqWW03F9', // Daniel
  healer: 'XrExE9yKIg1WjnnlVkGX', // Matilda
  'hero-ashen': 'pNInz6obpgDQGcFmaJgB', // Adam
  'hero-tide': 'JBFqnCBsd6RMkjVDRZzb', // George
  'hero-sun': 'pFZP5JQG7iQjIQuC4Bku', // Lily
  'hero-iron': 'pqHfZKP75CvOlQylNhV4', // Bill
};

export const EVENTS: VoiceEvent[] = ['select', 'move', 'attack', 'gather', 'build'];

export function isHeroGroup(g: VoiceGroup): boolean {
  return g.startsWith('hero-');
}

/** Folder name of a band ("0", "1", "2", or "x" for heroes). */
export function bandDir(g: VoiceGroup, band: number): string {
  return isHeroGroup(g) ? 'x' : String(band);
}

/** Every clip as [path relative to public/, text], in a stable order. */
export function allClips(): { path: string; text: string; group: VoiceGroup; band: number; event: VoiceEvent; n: number }[] {
  const out: { path: string; text: string; group: VoiceGroup; band: number; event: VoiceEvent; n: number }[] = [];
  for (const group of Object.keys(LINES) as VoiceGroup[]) {
    LINES[group].forEach((set, band) => {
      for (const event of EVENTS) {
        (set[event] ?? []).forEach((text, n) => {
          out.push({ path: `audio/voice/${group}/${bandDir(group, band)}/${event}-${n}.mp3`, text, group, band, event, n });
        });
      }
    });
  }
  return out;
}
