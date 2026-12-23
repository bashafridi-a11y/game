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
  { text: 'This is the story of Hollowmere: one small river village, eight ages of the world, and a warm stone that never went cold.', focus: 'home' },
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
  kell: { name: 'Kell Reedhand', color: '#6fb6ff' },
  bryn: { name: 'Bryn Saltgiver', color: '#6fb6ff' },
  rowan: { name: 'Warden Rowan Hale', color: '#6fb6ff' },
  wren: { name: 'Captain Wren Ashby', color: '#6fb6ff' },
  edda: { name: 'Edda Marrow', color: '#6fb6ff' },
  jory: { name: 'Flight Captain Jory Fenwick', color: '#6fb6ff' },
  corin: { name: 'Marshal Corin Vale', color: '#6fb6ff' },
  clanless: { name: 'Clanless Bandit', color: '#ff7a5a' },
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
    id: 'hunt',
    number: 'Chapter II',
    title: 'The Flint Hills',
    era: 0,
    place: 'The wooded hills east of Hollowmere',
    map: 'wildwood',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 0.85 }],
    landNote: 'Deep green woods round Hollowmere; the Ashen hunting grounds lie in the frosted hills beyond.',
    seed: 4207,
    enemy: 'ashen',
    hero: 'kell',
    briefing: [
      'Hollowmere lived through its first winter, and in spring it discovered a new problem: its axes kept breaking. River stones are soft. Good flint, the old folk said, came from a quarry in the eastern hills, which nobody had seen since before the flood.',
      'Kell Reedhand, Ama’s grandson, volunteered to find it. Kell volunteered for everything; it was a family weakness. The trouble was that the Ashen hunters had found the hills first, and they did not like visitors.',
      'Lead Kell’s party into the hills, find the flint quarry, and claim it with a Stone Pit or a Cache Pit. Then bring home enough stone to make every axe in Hollowmere a proper axe.',
    ],
    intro: [
      { caption: 'The Stone Age · The flint hills', text: 'Hollowmere survived its first winter. In spring, every axe in the village broke.', focus: 'home' },
      { text: 'Somewhere in the eastern hills lay a flint quarry, lost since the flood, and the Ashen hunters were guarding it.', focus: 'between' },
      { text: 'Kell Reedhand, Ama’s grandson, volunteered to go and find it. Kell volunteered for everything.', focus: 'home' },
    ],
    goals: [
      { id: 'find', text: 'Find the flint quarry in the hills and clear its guards' },
      { id: 'claim', text: 'Build a Stone Pit or a Cache Pit beside the quarry' },
      { id: 'stone', text: 'Store 200 stone' },
      { id: 'band', text: 'Drive off the Ashen hunting band', hidden: true },
      { id: 'hearth', text: 'Keep the Hearth Camp standing', keep: true },
    ],
    debrief:
      'The flint quarry fed Hollowmere’s axes for three hundred years. Kell carved a little mark on the first stone out of it, a hand with too many fingers. Nobody knows why. It is still on the quarry wall.',
    defeat: 'The hills kept their flint. Kell would go back tomorrow, and so should you.',
  },
  {
    id: 'salt',
    number: 'Chapter III',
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
    id: 'caravan',
    number: 'Chapter IV',
    title: 'The Salt Caravan',
    era: 1,
    place: 'The long road to the market at Saltmouth',
    map: 'greenvale',
    lands: [],
    landNote: 'Open green country all the way to the sea market at Saltmouth.',
    seed: 5309,
    enemy: 'ashen',
    hero: 'bryn',
    briefing: [
      'With Brannagh’s treaty signed, the salt road was open, and Hollowmere sent its first great caravan to the market at Saltmouth: six carts of salt, and Bryn Saltgiver, Tamsin’s niece, who had never left the village and had packed four hats.',
      'Not every clan had signed the treaty. A band of outcasts calling themselves the Clanless had camped along the road. They had no warchief, no statue, and no manners at all.',
      'Get the salt carts to Saltmouth. At least four must arrive, or the trip will not pay for itself, and Bryn will never hear the end of it from her aunt.',
    ],
    intro: [
      { caption: 'The Bronze Age · The Saltmouth road', text: 'With the treaty signed, Hollowmere sent its first great caravan down the salt road.', focus: 'home' },
      { text: 'Six carts of salt, a handful of spears, and Bryn Saltgiver, who had packed four hats.', focus: 'home' },
      { text: 'Along the road waited the Clanless: outcasts who had signed nothing and wanted everything.', focus: 'between' },
    ],
    goals: [
      { id: 'deliver', text: 'Bring 4 salt carts to the market at Saltmouth' },
      { id: 'carts', text: 'Keep at least 4 salt carts alive', keep: true },
      { id: 'camp', text: 'Burn the Clanless camp', secondary: true },
      { id: 'hearth', text: 'Keep Hollowmere’s Longhouse standing', keep: true },
    ],
    debrief:
      'The salt sold for twice what anyone expected, mostly because Bryn haggled in a different hat each day. Saltmouth became Hollowmere’s first friend downriver. The road became safer, and the Clanless became, eventually, a very good band of caravan guards.',
    defeat: 'The salt never reached Saltmouth. Load the carts again, chieftain, and guard them closer.',
  },
  {
    id: 'ford',
    number: 'Chapter V',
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
    id: 'sands',
    number: 'Chapter VI',
    title: 'The Burning Road',
    era: 2,
    place: 'The Sunspire supply road, deep in the desert',
    map: 'dunesea',
    lands: [{ side: 'home', biome: Biome.Temperate, reach: 0.5 }],
    landNote: 'Sunspire desert from edge to edge. Only Oren’s oasis camp is green.',
    seed: 6411,
    enemy: 'sun',
    hero: 'oren',
    briefing: [
      'Greyford held, but Empress Saffira was not the kind to stay beaten. Her legions dug in across the river and waited for fresh grain and spears from the south, carried up the long desert road by her supply camps.',
      'Captain Oren Ashby had an idea. It was a bad idea, his sergeants told him, but it was the only one: cross the river, march into the desert, and burn the supply camps. No supplies, no legions.',
      'Oren has made camp at an oasis. Destroy the three Dominion supply camps before Saffira’s generals understand what is happening.',
    ],
    intro: [
      { caption: 'The Iron Age · The burning road', text: 'Greyford held. But the Empress was not finished, and her legions waited for supplies from the south.', focus: 'enemy' },
      { text: 'Captain Oren Ashby had an idea that his sergeants called a terrible idea: march into the desert.', focus: 'home' },
      { text: 'Three supply camps feed the Dominion army. Burn all three, and the legions go hungry.', focus: 'between' },
    ],
    goals: [
      { id: 'depots', text: 'Destroy the three Dominion supply camps' },
      { id: 'hearth', text: 'Keep the oasis camp standing', keep: true },
    ],
    debrief:
      'With its supply road in ashes, the Dominion army went home for the winter, and stayed home for a hundred years. Oren Ashby was promoted twice, once for courage and once, he said, to stop him having any more ideas.',
    defeat: 'The supply road still runs. Oren’s sergeants were right, this time. Prove them wrong.',
  },
  {
    id: 'banner',
    number: 'Chapter VII',
    title: 'The Black Banner',
    era: 3,
    place: 'The farm country of the Hollow vale',
    map: 'greenvale',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 0.8 }],
    landNote: 'The fat green farm country of the vale. The Ashen war camp sits on the frozen moor to the east.',
    seed: 7307,
    enemy: 'ashen',
    hero: 'rowan',
    briefing: [
      'The age of castles came to the Hollow vale, and with it came lords, and taxes, and a great many farms. The Ashen Clans watched the farms grow fat from the moors, and one autumn a Brannagh raised the Black Banner, which in clan custom means "everything I can carry".',
      'Warden Rowan Hale, who kept the vale’s farms, had five farmsteads, one castle, and no intention of handing over the harvest. She did, unfortunately, have a very small army.',
      'Keep the farmsteads alive through the raids. When Brannagh himself rides down from the moor, break him, and then burn the war camp so the banner never flies again.',
    ],
    intro: [
      { caption: 'The Medieval Era · The Hollow vale', text: 'In the age of castles, the Hollow vale grew rich with farms.', focus: 'home' },
      { text: 'On the moor, a Brannagh raised the Black Banner. In clan custom it means: everything I can carry.', focus: 'enemy' },
      { text: 'Warden Rowan Hale had five farmsteads, one castle, and no intention of sharing the harvest.', focus: 'home' },
    ],
    goals: [
      { id: 'farms', text: 'Keep at least 3 of the 5 farmsteads standing', keep: true },
      { id: 'warlord', text: 'Defeat Brannagh the Unburnt', hidden: true },
      { id: 'camp', text: 'Burn the Ashen war camp on the moor', hidden: true },
      { id: 'hearth', text: 'Keep the Keep standing', keep: true },
    ],
    debrief:
      'Brannagh limped home to the moor without his banner, which Rowan hung over her fireplace. The harvest came in, the taxes went out, and the vale ate well that winter. The next Brannagh, sadly, went looking for something more impressive than a banner.',
    defeat: 'The Black Banner flies over the vale. Rowan would not stand for it. Neither should you.',
  },
  {
    id: 'crown',
    number: 'Chapter VIII',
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
    id: 'guns',
    number: 'Chapter IX',
    title: 'The Guns of Greyford',
    era: 4,
    place: 'Greyford, held by the Dominion',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Desert, reach: 1 }],
    landNote: 'Greyford again. This time the Dominion holds the crossing, and the desert has crept up to its walls.',
    seed: 8107,
    enemy: 'sun',
    hero: 'wren',
    briefing: [
      'Four hundred years after Oren Ashby held it, Greyford fell. A new Saffira came north with a new invention, black powder, and her bombards knocked the old fort flat in an afternoon. The Dominion rebuilt it as a fortress of bastions and called it Saffira’s Gate.',
      'Captain Wren Ashby, Oren’s great-great-many-times granddaughter, took it personally. She bought the same black powder from the same merchants, at a price she still complains about, and built her own guns.',
      'Field your bombards, silence the four bastions round the crossing, and take Greyford back by destroying the Dominion citadel.',
    ],
    intro: [
      { caption: 'The Gunpowder Era · Saffira’s Gate', text: 'Four hundred years later, the Dominion came back north with a new invention: black powder.', focus: 'enemy' },
      { text: 'Their bombards knocked Greyford flat in an afternoon, and they rebuilt it as a fortress.', focus: 'between' },
      { text: 'Captain Wren Ashby, Oren’s descendant, has bought some black powder of her own.', focus: 'home' },
    ],
    goals: [
      { id: 'guns', text: 'Field 4 Bombards' },
      { id: 'bastions', text: 'Silence the four Dominion bastions', hidden: true },
      { id: 'citadel', text: 'Retake Greyford: destroy the Dominion Citadel', hidden: true },
      { id: 'hearth', text: 'Keep the Citadel of Hollowmere standing', keep: true },
    ],
    debrief:
      'Greyford changed hands for the last time that day. Wren Ashby had the bastions pulled down and the old stones put back where Oren had laid them. "Some things," she said, "are better small."',
    defeat: 'Saffira’s Gate still stands. Wren has more powder and less patience. Try again.',
  },
  {
    id: 'engine',
    number: 'Chapter X',
    title: 'Steam and Powder',
    era: 4,
    place: 'The coal valleys north of Hollowmere',
    map: 'greenvale',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1 }],
    landNote: 'Green coal valleys for Hollowmere; Ironmarch’s workshops sit in the snowy uplands to the north.',
    seed: 8209,
    enemy: 'iron',
    hero: 'edda',
    briefing: [
      'News came down from the northern uplands: a people called the Ironmarch League had built a machine that drank coal and breathed steam and did the work of forty horses. Their leader, the first Odo Gearwright, said that whoever built the most engines first would own the world.',
      'Edda Marrow, who ran Hollowmere’s mills and distrusted anything that breathed steam, read this twice and then rolled up her sleeves. If the world was going to be owned, Hollowmere would at least like a share.',
      'Grow your workshops and your stores, and lead Hollowmere into the Industrial Era. Do it before Ironmarch, if you can. Odo is not a patient neighbour, and he is not above sending raiders to slow you down.',
    ],
    intro: [
      { caption: 'The Gunpowder Era · The coal valleys', text: 'From the northern uplands came news of a machine that drank coal and breathed steam.', focus: 'enemy' },
      { text: 'The Ironmarch League, and the first Odo Gearwright, meant to build engines faster than anyone.', focus: 'enemy' },
      { text: 'Edda Marrow did not trust steam. She rolled up her sleeves anyway. Hollowmere would not be left behind.', focus: 'home' },
    ],
    goals: [
      { id: 'advance', text: 'Advance to the Industrial Era' },
      { id: 'first', text: 'Get there before Ironmarch does', secondary: true },
      { id: 'hearth', text: 'Keep the Citadel standing', keep: true },
    ],
    debrief:
      'Hollowmere built its first engine in a barn, and it blew the roof off. The second one worked. Edda Marrow never did learn to like steam, but she named the engine after her cat, and it ran for sixty years.',
    defeat: 'Ironmarch’s engines rolled on without you. Edda has a new plan and a fresh pot of tea.',
  },
  {
    id: 'smoke',
    number: 'Chapter XI',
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
    id: 'locks',
    number: 'Chapter XII',
    title: 'The Three Locks',
    era: 5,
    place: 'The river locks of the Hollow canal',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1 }],
    landNote: 'The Hollow canal: green fields downstream, Ironmarch’s cold works on the far bank.',
    seed: 8617,
    enemy: 'iron',
    hero: 'pell',
    briefing: [
      'The smelters were cold, but Odo Gearwright the Fourth was not a man who took no for an answer. He seized the three great locks on the Hollow canal and shut the gates. No barges, no coal, no trade: Hollowmere’s mills fell silent one by one.',
      'Pell Marrow pointed out that a lock is only a very large door, and that a door can be opened by whoever is standing next to it. She proposed to stand next to all three.',
      'Take each of the three locks: knock down the Ironmarch gun turret that guards it, then hold the ground with your soldiers until the gates are open.',
    ],
    intro: [
      { caption: 'The Industrial Era · The Hollow canal', text: 'Odo Gearwright did not take defeat well. He seized the three locks of the Hollow canal and shut the gates.', focus: 'enemy' },
      { text: 'No barges, no coal, no trade. One by one, Hollowmere’s mills fell silent.', focus: 'home' },
      { text: 'Pell Marrow noted that a lock is only a large door. She intended to open all three.', focus: 'between' },
    ],
    goals: [
      { id: 'lock1', text: 'Open the lower lock: destroy its turret and hold the ground' },
      { id: 'lock2', text: 'Open the middle lock: destroy its turret and hold the ground' },
      { id: 'lock3', text: 'Open the upper lock: destroy its turret and hold the ground' },
      { id: 'hearth', text: 'Keep the Town Hall standing', keep: true },
    ],
    debrief:
      'When the third gate swung open, the first barge through was full of coal, and the second was full of Hollowmere schoolchildren, cheering. Odo wrote a furious letter. Pell framed it.',
    defeat: 'The locks stay shut and the mills stay silent. Take them one at a time, chieftain.',
  },
  {
    id: 'skyfall',
    number: 'Chapter XIII',
    title: 'Wings over the Hollow',
    era: 6,
    place: 'The Ironmarch highlands',
    map: 'highlands',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1.2 }],
    landNote: 'Snowbound Ironmarch highlands with cliffs no tank can climb. Only the sky is open.',
    seed: 9107,
    enemy: 'iron',
    hero: 'jory',
    briefing: [
      'A century later, Ironmarch moved its works up into the highlands, behind cliffs that no tank could climb, and from there its guns could reach every town on the river. Hollowmere had one answer that the cliffs could not stop: it learned to fly.',
      'Flight Captain Jory Fenwick had flown the first Hollowmere gunship into a duck pond, and the second into a barn. The third one worked. Jory said that was the important part.',
      'Build an Airstrip, raise a wing of Gunships, and strike the Ironmarch Command Post in the highlands. Mind the anti-air towers. They do not care how brave you are.',
    ],
    intro: [
      { caption: 'The Modern Era · The Ironmarch highlands', text: 'A century later, Ironmarch hid its guns in the highlands, behind cliffs no tank could climb.', focus: 'enemy' },
      { text: 'Hollowmere had one answer the cliffs could not stop. It learned to fly.', focus: 'home' },
      { text: 'Flight Captain Jory Fenwick crashed the first two gunships. The third one worked.', focus: 'home' },
    ],
    goals: [
      { id: 'strip', text: 'Build an Airstrip' },
      { id: 'wing', text: 'Raise a wing of 5 Gunships' },
      { id: 'post', text: 'Destroy the Ironmarch Command Post', hidden: true },
      { id: 'hearth', text: 'Keep Hollowmere’s Command Post standing', keep: true },
    ],
    debrief:
      'The highland guns fell silent, and Hollowmere’s gunships flew home low over the river so everyone could wave. Jory Fenwick landed in the duck pond again. On purpose, Jory said. Nobody believed it.',
    defeat: 'The guns in the highlands still reach the river. Jory is already refuelling.',
  },
  {
    id: 'longnight',
    number: 'Chapter XIV',
    title: 'The Long Night',
    era: 6,
    place: 'The crossroads town of Fourways',
    map: 'fourwinds',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1 }],
    landNote: 'Open crossroads country; Ironmarch rolls in from the frozen north.',
    seed: 9311,
    enemy: 'iron',
    hero: 'corin',
    briefing: [
      'Then Ironmarch tried everything at once. Odo Gearwright the Seventh launched the Great Push: every tank, every gunship, every soldier, rolling south through the crossroads town of Fourways towards the river.',
      'Marshal Corin Vale had a garrison, a radio, and a promise from the river cities that help would come at dawn. Corin had read the chronicle. Corin knew what "soon" meant to an Ashby, and did not much like the odds.',
      'Hold Fourways through the night. Keep the Command Post standing and the town alive until the river armies arrive at dawn.',
    ],
    intro: [
      { caption: 'The Modern Era · Fourways', text: 'Then Ironmarch tried everything at once: the Great Push, every tank and gunship rolling south.', focus: 'enemy' },
      { text: 'Between them and the river stood one crossroads town, and Marshal Corin Vale.', focus: 'home' },
      { text: 'Help would come at dawn. Corin had read the chronicle, and knew exactly what that promise was worth.', focus: 'home' },
    ],
    goals: [
      { id: 'dawn', text: 'Hold Fourways until dawn' },
      { id: 'hearth', text: 'Keep the Command Post standing', keep: true },
    ],
    debrief:
      'Dawn came, and so did the river armies, and the Great Push broke against Fourways like a wave on a wall. Corin Vale slept for two days. When the Marshal woke, there was a letter from Ironmarch asking, very politely, for peace.',
    defeat: 'Fourways fell before the dawn. Dig in deeper, chieftain, and hold the night again.',
  },
  {
    id: 'lastfire',
    number: 'Chapter XV',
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
