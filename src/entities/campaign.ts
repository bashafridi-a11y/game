import { Biome } from './maptypes';

/**
 * The story campaign as data: "The Long Road", a chronicle of the river
 * village of Hollowmere from the Stone Age to the Nuclear Era, told by the
 * Wayfinder Maro Thistlewood (the training mission's mentor). Each chapter
 * is one scripted mission; its rules live in `systems/mission.ts` under the
 * same id, and its goals there use the ids of `goals` here.
 *
 * All characters, places and events are original to Epochs.
 */

export const CAMPAIGN = {
  title: 'The Long Road',
  subtitle: 'A chronicle of Hollowmere, from the first fire to the last',
  narrator: 'Maro Thistlewood',
  /** Every Hollowmere chapter is played as the river people. */
  faction: 'tide',
  epilogue:
    'And that is the chronicle of Hollowmere, as far as it goes. Ten thousand years, one village, and a stone that never quite went cold. The road does not end here, chieftain. It never does. It only waits for whoever picks it up next.',
};

/**
 * One line of a narrated story intro: the subtitle the narrator speaks, an
 * optional caption card (time and place), and where the camera looks.
 * Voice clips live at `public/audio/story/<chapter or 'prologue'>-<index>.mp3`.
 */
export interface StoryLine {
  text: string;
  caption?: string;
  /** Camera target: Hollowmere's start, the opponent's, or the land between. */
  focus?: 'home' | 'enemy' | 'between';
}

/** The campaign's opening, narrated before Chapter I. */
export const PROLOGUE: StoryLine[] = [
  { caption: 'Ten thousand years ago', text: 'Every road has a beginning. This one begins with a flood.', focus: 'between' },
  { text: 'I am Maro Thistlewood. I have walked the Long Road from the first fire to the last, and I have kept its chronicle.', focus: 'between' },
  { text: 'This is the story of Hollowmere: one small river village, six ages of the world, and a warm stone that never went cold.', focus: 'home' },
];

/** A character who speaks during missions. */
export interface Speaker {
  name: string;
  /** Feed colour. */
  color: string;
}

export const SPEAKERS: Record<string, Speaker> = {
  maro: { name: 'Maro Thistlewood', color: '#e3c06e' },
  ama: { name: 'Ama Reedhand', color: '#6fb6ff' },
  tamsin: { name: 'Tamsin Saltgiver', color: '#6fb6ff' },
  oren: { name: 'Captain Oren Ashby', color: '#6fb6ff' },
  vane: { name: 'Admiral Quillon Vane', color: '#6fb6ff' },
  pell: { name: 'Pell Marrow', color: '#6fb6ff' },
  ilse: { name: 'Director Ilse Varrow', color: '#6fb6ff' },
  scout: { name: 'Hollowmere Scout', color: '#9fd0ff' },
  raider: { name: 'Ashen Raider', color: '#ff7a5a' },
  brannagh: { name: 'Brannagh the Unburnt', color: '#ff7a5a' },
  saffira: { name: 'Empress Saffira', color: '#ffb347' },
  odo: { name: 'Odo Gearwright', color: '#c7c7c7' },
};

export interface GoalText {
  id: string;
  text: string;
  /** Secondary goals can fail without losing the chapter. */
  secondary?: boolean;
  /** Not shown until the script reveals it. */
  hidden?: boolean;
  /** A standing condition (keep something alive): never "done", it only fails. */
  keep?: boolean;
}

export interface ChapterDef {
  id: string;
  /** "Chapter I" and so on. */
  number: string;
  title: string;
  /** Index into ERAS the chapter is played in. */
  era: number;
  place: string;
  /** Land type (entities/maptypes.ts) and map seed. */
  map: string;
  /**
   * Each people on its own kind of land: a climate painted round Hollowmere's
   * start ('home') or the opponent's ('enemy'), out to `reach` (1 = the midline).
   */
  lands: Array<{ side: 'home' | 'enemy'; biome: Biome; reach: number }>;
  /** One line on the briefing screen about the land. */
  landNote: string;
  seed: number;
  /** Opponent faction. */
  enemy: string;
  /** Who leads Hollowmere in this chapter (a SPEAKERS key). */
  hero: string;
  /** Maro's narration on the briefing screen, one paragraph per entry. */
  briefing: string[];
  /** The narrated intro played when the chapter starts (voiced, with subtitles). */
  intro: StoryLine[];
  goals: GoalText[];
  /** Maro's closing words after a victory. */
  debrief: string;
  /** Said after a defeat. */
  defeat: string;
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: 'flood',
    number: 'Chapter I',
    title: 'The Flood Year',
    era: 0,
    place: 'The river meadows above the drowned valley',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 0.75 }],
    landNote: 'Green river meadows; the raiders come down from the cold eastern hills.',
    seed: 4101,
    enemy: 'ashen',
    hero: 'ama',
    briefing: [
      'Every chronicle starts with a fire, chieftain, and this one starts with a flood. The river rose for forty days and took the valley with it: the huts, the herds, the old stories. What it left was a handful of people on a hill, and one warm stone from the hearth that Ama Reedhand would not let go of.',
      'Ama set that stone down in a high meadow and said, "Here." That was the founding of Hollowmere. It was not much of a speech. It was a very good stone.',
      'But winter was coming, and the Ashen raiders who had lost their own valley were hungry too. Build shelter, fill the stores, and keep the hearth burning. Whatever comes over the hill, it must not go out.',
    ],
    intro: [
      { caption: 'The Stone Age · The river meadows', text: 'The river rose for forty days and took the valley with it.', focus: 'between' },
      { text: 'On a hill above the water, Ama Reedhand set down a warm hearthstone and said one word: here.', focus: 'home' },
      { text: 'Winter is coming, and so are the Ashen raiders from the cold hills. Build, gather, and keep the hearth burning.', focus: 'enemy' },
    ],
    goals: [
      { id: 'huts', text: 'Raise 2 huts for the survivors' },
      { id: 'people', text: 'Grow the village to 7 gatherers' },
      { id: 'food', text: 'Store 250 food for the winter' },
      { id: 'raid', text: 'Drive off the Ashen raiding party', hidden: true },
      { id: 'camp', text: 'Burn the raiders’ camp to the east', hidden: true },
      { id: 'hearth', text: 'Keep the Hearth Camp standing', keep: true },
    ],
    debrief:
      'The raiders scattered into the hills, and the winter was long, but nobody in Hollowmere starved. Ama Reedhand lived to be very old and very bossy. The warm stone went into the hearth of the first longhouse, and there it stayed.',
    defeat: 'The hearth went cold. But chronicles are kind to the stubborn: tell it again, and tell it better.',
  },
  {
    id: 'salt',
    number: 'Chapter II',
    title: 'Salt and Bronze',
    era: 1,
    place: 'The salt road on the Hollow River',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1 }],
    landNote: 'The Hollow River: Hollowmere’s green salt marshes on one bank, the Ashen Clans’ frozen hills on the other.',
    seed: 5203,
    enemy: 'ashen',
    hero: 'tamsin',
    briefing: [
      'A thousand years on, Hollowmere had learned two things: how to cast bronze, and how to boil salt from the marsh springs. Salt meant trade, trade meant boats, and boats meant Hollowmere was suddenly worth robbing.',
      'The Ashen Clans had a new warchief. Every Ashen warchief takes the name Brannagh the Unburnt; it saves on paperwork. This one sent a message demanding half of all the salt, forever, and a statue.',
      'Tamsin Saltgiver, who ran the salt store and most other things, sent back a very small statue. Now the clans are coming. Guard the salt road with watchtowers, raise an army, and take the fight to Brannagh’s longhouse.',
    ],
    intro: [
      { caption: 'The Bronze Age · The salt road', text: 'A thousand years later, Hollowmere boiled salt from the marshes and sold it down the river.', focus: 'home' },
      { text: 'Across the water, the Ashen warchief Brannagh demanded half the salt, forever. And a statue.', focus: 'enemy' },
      { text: 'Tamsin Saltgiver sent him a very small statue. Now the clans are coming.', focus: 'between' },
    ],
    goals: [
      { id: 'towers', text: 'Build 2 Watchtowers to guard the salt road' },
      { id: 'army', text: 'Muster an army of 10 soldiers' },
      { id: 'longhouse', text: 'Destroy Brannagh’s Longhouse', hidden: true },
      { id: 'store', text: 'Keep the Salt Store standing', secondary: true },
      { id: 'hearth', text: 'Keep Hollowmere’s Longhouse standing', keep: true },
    ],
    debrief:
      'Brannagh’s longhouse burned, and the new Brannagh signed a treaty with a great deal of grumbling. The salt road stayed open for six hundred years. The small statue, Tamsin insisted, was still a statue.',
    defeat: 'The salt road fell to the clans. Tamsin would not have accepted that, and neither should you. Try again.',
  },
  {
    id: 'ford',
    number: 'Chapter III',
    title: 'The Hold at Greyford',
    era: 2,
    place: 'Greyford, the only crossing of the Hollow River',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Desert, reach: 1 }],
    landNote: 'The river is the border: green Hollowmere country behind you, the Sunspire’s sun-baked plains across the water.',
    seed: 6307,
    enemy: 'sun',
    hero: 'oren',
    briefing: [
      'The Iron Age brought the Sunspire Dominion north. Every Sunspire empress takes the name Saffira, and this one wanted the whole river, from the mountains to the sea, preferably by Thursday.',
      'Between her legions and Hollowmere stood Greyford: one stone crossing, one old fort, and Captain Oren Ashby, who had been told the relief column from the coast would arrive "soon". Soldiers have been told "soon" since the first army marched.',
      'Wall the ford with stone, man your towers, and hold. The Dominion will come in waves, each heavier than the last. If Greyford stands until the relief column arrives, the river stays free.',
    ],
    intro: [
      { caption: 'The Iron Age · Greyford', text: 'In the age of iron, the Sunspire Dominion marched north out of the desert.', focus: 'enemy' },
      { text: 'Only Greyford stood in the way: one stone crossing, one old fort, and Captain Oren Ashby.', focus: 'between' },
      { text: 'Wall the ford and hold it until the relief column comes. They promised it would be soon.', focus: 'home' },
    ],
    goals: [
      { id: 'wall', text: 'Wall the crossing: finish 8 sections of wall or gate' },
      { id: 'hold', text: 'Hold Greyford until the relief column arrives' },
      { id: 'hearth', text: 'Keep the Stockade Hall standing', keep: true },
    ],
    debrief:
      'The relief column arrived on the twelfth minute of the third day, which Oren said was "soon, technically". The Dominion legions went home. Greyford’s wall is still there, though these days it mostly holds up a tea house.',
    defeat: 'Greyford fell, and the river with it. Wall it tighter, chieftain, and hold it longer.',
  },
  {
    id: 'crown',
    number: 'Chapter IV',
    title: 'The Cinder Crown',
    era: 3,
    place: 'The Ashen highlands',
    map: 'highlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1.7 }],
    landNote: 'Deep in the Ashen highlands: snow, cliffs and high ground. Only the Admiral’s camp sits on green land.',
    seed: 7411,
    enemy: 'ashen',
    hero: 'vane',
    briefing: [
      'In the age of castles the Ashen Clans found a crown. It was made of black iron, it was very ugly, and whoever wore it could unite every clan in the highlands. The latest Brannagh put it on and marched on the river villages.',
      'They took Hollowmere’s outer farms in a single night and carried off the farmers to their stockade in the hills. Admiral Quillon Vane, commander of the river fleet, was on land at the time, which he considered a personal insult.',
      'Vane has his knights and a camp in the highlands. Free the captives at the Ashen stockade first; then break the Cinder Crown by burning the Ashen Keep. And keep the Admiral alive. Hollowmere has only one of him, which most days is plenty.',
    ],
    intro: [
      { caption: 'The Medieval Era · The Ashen highlands', text: 'In the age of castles, the Ashen Clans found an iron crown, and a new Brannagh put it on.', focus: 'enemy' },
      { text: 'They burned Hollowmere’s farms and carried the farmers off into the snowy highlands.', focus: 'between' },
      { text: 'Admiral Quillon Vane is going after them. On land. He is not happy about it.', focus: 'home' },
    ],
    goals: [
      { id: 'rescue', text: 'Free the captives at the Ashen stockade' },
      { id: 'keep', text: 'Break the Cinder Crown: destroy the Ashen Keep', hidden: true },
      { id: 'admiral', text: 'Admiral Quillon Vane must survive', keep: true },
      { id: 'hearth', text: 'Keep the highland camp standing', keep: true },
    ],
    debrief:
      'The Cinder Crown was melted down and recast as a very ugly bell, which Hollowmere rings at every new year. The Ashen and the river folk have been rude to each other ever since, but they have not been at war.',
    defeat: 'The Cinder Crown still sits on Brannagh’s head. The Admiral would like another go.',
  },
  {
    id: 'smoke',
    number: 'Chapter V',
    title: 'The River Runs Black',
    era: 5,
    place: 'The frozen headwaters of the Hollow River',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1.25 }],
    landNote: 'Upriver, Ironmarch’s smelters sit in the frozen headwaters. Hollowmere’s green valley lies downstream.',
    seed: 8513,
    enemy: 'iron',
    hero: 'pell',
    briefing: [
      'Then came the age of engines. Upriver, the Ironmarch League built three great smelters, and soon the Hollow River ran black from the mountains to the sea. The fish left. The salt went grey. Even the ducks moved away and wrote angry letters.',
      'Pell Marrow, Hollowmere’s best engineer and worst cook, went to see Chief Engineer Odo Gearwright about it. (He is the fourth Odo Gearwright. Ironmarch is very proud of its traditions.) Odo explained that progress has a price, and that the price would be paid by somebody else.',
      'Pell came home and built a Motor Works. Build Landships, march upriver, and shut those smelters down for good.',
    ],
    intro: [
      { caption: 'The Industrial Era · The headwaters', text: 'Then came the age of engines. Upriver, in the frozen headwaters, Ironmarch built three great smelters.', focus: 'enemy' },
      { text: 'The Hollow River ran black from the mountains to the sea.', focus: 'between' },
      { text: 'Pell Marrow, Hollowmere’s best engineer, has built a Motor Works. Time to shut those smelters down.', focus: 'home' },
    ],
    goals: [
      { id: 'works', text: 'Build a Motor Works' },
      { id: 'landships', text: 'Roll out 4 Landships' },
      { id: 'smelters', text: 'Destroy the three Ironmarch smelters', hidden: true },
      { id: 'hearth', text: 'Keep Hollowmere’s Town Hall standing', keep: true },
    ],
    debrief:
      'With the smelters cold, the river ran clear again in three summers. Pell Marrow received a medal, which she melted down to make a better gearbox. The ducks came back, but they never apologised.',
    defeat: 'The smelters still smoke. Pell has already drawn up a better plan. Try again.',
  },
  {
    id: 'lastfire',
    number: 'Chapter VI',
    title: 'The Last Fire',
    era: 7,
    place: 'The glass desert, where the sea used to be',
    map: 'dunesea',
    lands: [{ side: 'home', biome: Biome.Temperate, reach: 0.55 }],
    landNote: 'The glass desert. Hollowmere’s forward base keeps a little green round it; the rest belongs to Ironmarch.',
    seed: 9619,
    enemy: 'iron',
    hero: 'ilse',
    briefing: [
      'Ten thousand years after the flood, Hollowmere was a city of glass towers, and the old warm stone sat in a museum case with a small brass label. Ironmarch had built something new in the southern desert: the Doomsday Silo. Odo Gearwright the Ninth called it "a very persuasive argument".',
      'Director Ilse Varrow of the Hollowmere Defence Office read the intelligence twice and then went down to the museum, alone, to look at the stone for a while. When she came back up she said, "Not this time."',
      'The silo is charging. When the countdown ends it will fire on Hollowmere, and there will be no chronicle left to tell. Strike first. Destroy the Doomsday Silo before the clock runs out.',
    ],
    intro: [
      { caption: 'The Nuclear Era · The glass desert', text: 'Ten thousand years after the flood, the old hearthstone sits in a museum case in Hollowmere.', focus: 'home' },
      { text: 'In the desert, Ironmarch has built a Doomsday Silo, and it is counting down.', focus: 'enemy' },
      { text: 'Director Ilse Varrow looked at the stone for a long time. Then she said: not this time.', focus: 'home' },
    ],
    goals: [
      { id: 'silo', text: 'Destroy the Doomsday Silo before the countdown ends' },
      { id: 'hearth', text: 'Keep the Command Hub standing', keep: true },
    ],
    debrief:
      'The silo fell silent with ninety seconds to spare, or so the story goes; the story always says ninety seconds. Ilse Varrow went back to the museum that night and put her hand on the glass over the old stone. It was warm. It always is.',
    defeat: 'The last fire was lit. But this is a chronicle, chieftain, and a chronicle can be told again.',
  },
];

export function chapterById(id: string): ChapterDef | undefined {
  return CHAPTERS.find((c) => c.id === id);
}
