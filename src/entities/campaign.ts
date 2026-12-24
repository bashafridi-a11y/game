import { Biome } from './maptypes';

/**
 * The story campaign as data: "The Long Road", a chronicle of the river
 * village of Hollowmere from the Stone Age to the Nuclear Era, told by the
 * Wayfinder Maro Thistlewood (the training mission's mentor). Each chapter
 * is one scripted mission; its rules live in `systems/mission.ts` under the
 * same id, and its goals there use the ids of `goals` here.
 *
 * Some chapters leave Hollowmere to follow a friend of the road: the Persians,
 * Chinese, Saracens and Ottomans lead their own chapters, and the Romans come
 * to the river as opponents. They borrow the arms and manner of the real
 * nations, but all characters, places and events are original to Nations Through Fire.
 */

export const CAMPAIGN = {
  title: 'The Long Road',
  subtitle: 'A chronicle of Hollowmere, from the first fire to the last',
  narrator: 'Maro Thistlewood',
  /** Chapters are played as the river people of Hollowmere unless `ChapterDef.people` says otherwise. */
  faction: 'tide',
  home: 'Hollowmere',
  epilogue:
    'And that is the chronicle of Hollowmere, as far as it goes. Ten thousand years, one village, and a stone that never quite went cold. Beside it in the museum now stand five gifts: a courier’s bell from Persia, a Roman milestone, a beacon lamp from the Chinese wall, a Saracen lens, and one very large Ottoman cannonball that nobody has managed to move. The road does not end here, chieftain. It never does. It only waits for whoever picks it up next.',
};

/**
 * One line of a narrated story intro: the subtitle the narrator speaks, an
 * optional caption card (time and place), and where the camera looks.
 * Voice clips live at `public/audio/story/<chapter or 'prologue'>-<index>.mp3`.
 */
export interface StoryLine {
  text: string;
  caption?: string;
  /** Camera target: Hollowmere's start, the opponent's, the land between, or the chapter's named place. */
  focus?: 'home' | 'enemy' | 'between' | 'place';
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
  mirren: { name: 'Mirren Saltgiver', color: '#6fb6ff' },
  // The nations of the road. Leaders carry the names of the heroes in entities/factions.ts.
  parvaneh: { name: 'Shahbanu Parvaneh', color: '#c79bff' },
  dara: { name: 'Dara the Courier', color: '#c79bff' },
  varro: { name: 'Legate Cassian Varro', color: '#ff8f7a' },
  yulan: { name: 'General Shen Yulan', color: '#ffd76a' },
  linbao: { name: 'Lin Bao, Keeper of Beacons', color: '#ffd76a' },
  zahir: { name: 'Emir Zahir ibn Faris', color: '#7fd89a' },
  idris: { name: 'Master Idris', color: '#7fd89a' },
  orhan: { name: 'Orhan Demir Pasha', color: '#7fd6d0' },
  nesrin: { name: 'Nesrin the Founder', color: '#7fd6d0' },
  // Their descendants, in the modern chapters.
  livia: { name: 'Tribune Livia Varro', color: '#ff8f7a' },
  shen: { name: 'Colonel Shen Bao', color: '#ffd76a' },
  roshan: { name: 'Captain Roshan Dara', color: '#c79bff' },
  farid: { name: 'Wing Captain Farid Zahir', color: '#7fd89a' },
  aylin: { name: 'Major Aylin Demir', color: '#7fd6d0' },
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
  /** Who leads the player's side in this chapter (a SPEAKERS key). */
  hero: string;
  /** The nation the player leads, when it isn't Hollowmere: a faction id (entities/factions.ts). */
  people?: string;
  /** The intro has no recorded narration: show it as text instead of using the system's speech voice. */
  unvoiced?: boolean;
  /** Maro's narration on the briefing screen, one paragraph per entry. */
  briefing: string[];
  /** The narrated intro played when the chapter starts (voiced, with subtitles). */
  intro: StoryLine[];
  goals: GoalText[];
  /** Units the story turns on (a script group): `name` floats over each and marks it on the minimap, `title` heads its panel. */
  follow?: { group: string; name: string; title: string };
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
      { caption: 'The Bronze Age · The Saltmouth road', text: 'With the treaty signed, Hollowmere sent its first great caravan down the salt road.', focus: 'place' },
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
      'With its supply road in ashes, the Dominion army went home for the winter, and did not look at the river again for a hundred years. It looked at other people’s roads instead. Oren Ashby was promoted twice, once for courage and once, he said, to stop him having any more ideas.',
    defeat: 'The supply road still runs. Oren’s sergeants were right, this time. Prove them wrong.',
  },
  {
    id: 'kingsroad',
    number: 'Chapter VII',
    title: 'The King’s Road',
    era: 2,
    place: 'The Persian royal road, east of the Sunspire desert',
    map: 'dunesea',
    lands: [{ side: 'home', biome: Biome.Temperate, reach: 0.45 }],
    landNote: 'Walled gardens round the palace, then open desert, with a relay station every few hours’ ride.',
    seed: 6521,
    people: 'persia',
    enemy: 'sun',
    hero: 'parvaneh',
    unvoiced: true,
    briefing: [
      'Now the road leaves Hollowmere for a while, chieftain, because I did too. A hungry army has to eat somebody’s lunch. When Oren burned the Dominion’s supply camps, the Dominion turned east and began to rob the finest road in the world.',
      'The Persians had built it: relay stations from the palace to the western gate, with a fresh horse waiting at every one. A letter could cross the empire in nine days. Shahbanu Parvaneh ruled from the saddle and read her post before breakfast, and one morning there was no post.',
      'Lead the Persians. Train riders, then see Dara the courier past all four relay stations to the end of the road. When the letter is through, burn out the robber camps so that the next one has an easier trip.',
    ],
    intro: [
      { caption: 'The Iron Age · The King’s Road', text: 'East of the desert, the Persians had built a road so good that a letter could cross an empire in nine days.', focus: 'home' },
      { text: 'Then the Dominion lost its own supplies, and began to help itself to other people’s.', focus: 'between' },
      { text: 'Shahbanu Parvaneh had one letter, one courier named Dara, and no patience for robbers.', focus: 'home' },
    ],
    goals: [
      { id: 'riders', text: 'Train 4 riders at the Stables' },
      { id: 'ride', text: 'Bring Dara the courier past all four relay stations, in order', hidden: true },
      { id: 'camps', text: 'Burn the two Dominion robber camps', hidden: true },
      { id: 'courier', text: 'Dara the courier must survive', keep: true },
      { id: 'hearth', text: 'Keep the palace standing', keep: true },
    ],
    follow: { group: 'courier', name: 'Dara', title: 'Dara the Courier' },
    debrief:
      'The letter arrived. I was there when it was opened: it was an invitation, to a river village nobody at court had heard of, asking if the empire would care to buy some salt. Dara rode back with the answer and a small bronze bell. The answer was yes. The bell still rings.',
    defeat: 'The letter never arrived. Saddle a fresh horse, Shahbanu. The road is still there.',
  },
  {
    id: 'eagle',
    number: 'Chapter VIII',
    title: 'The Eagle’s Road',
    era: 2,
    place: 'The south bank of the Hollow River',
    map: 'riverlands',
    lands: [],
    landNote: 'Hollowmere’s own green country, with a very straight Roman road coming through the middle of it.',
    seed: 6637,
    enemy: 'rome',
    hero: 'mirren',
    unvoiced: true,
    briefing: [
      'A hundred years of quiet, and then Hollowmere heard hammering. The Romans were building a road. It was perfectly straight, it was beautifully drained, and it was pointed directly at the village.',
      'Legate Cassian Varro was polite about it. He explained that Hollowmere was going to be a province, that provinces got baths, and that his legion would put up a fort every few miles until everybody agreed. Mirren Saltgiver, who had the family gift for replies, said that Hollowmere already had a river.',
      'The Romans raise a new road fort every few minutes, each one closer than the last, with ballistas behind them. Tear three of them down to stop the road, then march on the legion’s own fortress.',
    ],
    intro: [
      { caption: 'The Iron Age · The south bank', text: 'After a hundred quiet years, Hollowmere woke to the sound of hammering. The Romans were building a road.', focus: 'home' },
      { text: 'It was a very good road, and it was pointed straight at the village, with a fort every few miles.', focus: 'between' },
      { text: 'Legate Cassian Varro offered baths and a governor. Mirren Saltgiver said no, thank you, to both.', focus: 'enemy' },
    ],
    goals: [
      { id: 'forts', text: 'Tear down 3 Roman road forts' },
      { id: 'mile', text: 'Never let 3 road forts stand at once', secondary: true, keep: true },
      { id: 'fortress', text: 'Destroy the legion’s fortress', hidden: true },
      { id: 'hearth', text: 'Keep the Stockade Hall standing', keep: true },
    ],
    debrief:
      'Varro asked for terms under a very clean white flag. Mirren let his legion march home with its eagle, on one condition: finish the road first. It ran both ways, after all. The last milestone stands in our market square, and the Romans have been good friends and terrible singers ever since.',
    defeat: 'The road reached the village, and so did the governor. Mirren has not finished replying. Try again.',
  },
  {
    id: 'banner',
    number: 'Chapter IX',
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
    follow: { group: 'warlord', name: 'Brannagh', title: 'Brannagh the Unburnt' },
    debrief:
      'Brannagh limped home to the moor without his banner, which Rowan hung over her fireplace. The harvest came in, the taxes went out, and the vale ate well that winter. The next Brannagh, sadly, went looking for something more impressive than a banner.',
    defeat: 'The Black Banner flies over the vale. Rowan would not stand for it. Neither should you.',
  },
  {
    id: 'crown',
    number: 'Chapter X',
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
    follow: { group: 'admiral', name: 'Vane', title: 'Admiral Quillon Vane' },
    debrief:
      'The Cinder Crown was melted down and recast as a very ugly bell, which Hollowmere rings at every new year. The Ashen and the river folk have been rude to each other ever since, but they have not been at war.',
    defeat: 'The Cinder Crown still sits on Brannagh’s head. The Admiral would like another go.',
  },
  {
    id: 'beacons',
    number: 'Chapter XI',
    title: 'The Beacon Wall',
    era: 3,
    place: 'The northern wall of the Chinese dynasties',
    map: 'greenvale',
    lands: [{ side: 'enemy', biome: Biome.Snow, reach: 1.1 }],
    landNote: 'Green terraces behind the old wall; beyond it, the frozen steppe and the Ashen riders.',
    seed: 7564,
    people: 'china',
    enemy: 'ashen',
    hero: 'yulan',
    unvoiced: true,
    briefing: [
      'With their crown melted into a bell, some of the Ashen Clans decided the west had become embarrassing. They rode the other way, for two years, until they came to a wall. I had followed them with a mule and a notebook, and I can tell you that it was a great deal of wall.',
      'It was also asleep. Three of its beacon towers had fallen down in the long peace, and a wall that cannot call for help is only a very long fence. General Shen Yulan arrived with a small garrison, looked at the ruins, looked at the dust on the horizon, and asked who was good at bricks.',
      'Lead the Chinese. Raise a tower at each of the three ruined stretches of wall, and build rocket carts to stand behind them. Then hold until the autumn moon, when the beacon fires will bring the army of the south.',
    ],
    intro: [
      { caption: 'The Medieval Era · The northern wall', text: 'Some of the Ashen Clans rode east for two years, until they came to a wall.', focus: 'enemy' },
      { text: 'It was the greatest wall in the world, and three of its beacon towers had fallen down.', focus: 'between' },
      { text: 'General Shen Yulan had a small garrison, a great many bricks, and carts full of rocket arrows.', focus: 'home' },
    ],
    goals: [
      { id: 'beacons', text: 'Build a tower at each of the three ruined stretches of wall' },
      { id: 'carts', text: 'Field 3 Hundred Arrow Carts from the Siege Workshop' },
      { id: 'moon', text: 'Hold until the autumn moon', hidden: true },
      { id: 'hearth', text: 'Keep the General’s castle standing', keep: true },
    ],
    debrief:
      'The beacons were lit, one after another, all the way to the southern sea, and the army of the south came up the road singing. General Shen gave me a beacon lamp to carry home. A powder merchant gave me a recipe, for a fee. I have sometimes wondered which of the two lit more.',
    defeat: 'The beacons stayed dark, and nobody came. Bricks first, General. Then rockets.',
  },
  {
    id: 'lanterns',
    number: 'Chapter XII',
    title: 'The House of Lanterns',
    era: 3,
    place: 'The three wells, on the road to the House of Lanterns',
    map: 'dunesea',
    lands: [{ side: 'home', biome: Biome.Temperate, reach: 0.4 }],
    landNote: 'Orchards round the emir’s city, then deep desert. Between them there are exactly three wells.',
    seed: 7639,
    people: 'saracen',
    enemy: 'sun',
    hero: 'zahir',
    unvoiced: true,
    briefing: [
      'On my way home I stopped in the city of Emir Zahir ibn Faris, because it had the best library I had ever seen, and because my mule refused to leave. The Emir’s scholars had measured the stars, mended eyes, and ground a mirror that could set fire to a ship. They were very modest about it.',
      'A new Saffira wanted the library for her palace. She did not mean to read it; she thought the bindings would match the curtains. Her soldiers had already taken the three desert wells, so nobody could carry the books out without dying of thirst.',
      'Lead the Saracens. Free the three wells, and hold each one until the water skins are full. Then bring the six scholars and their books across the desert to the House of Lanterns. Four must arrive, or too much will be lost.',
    ],
    intro: [
      { caption: 'The Medieval Era · The three wells', text: 'In the city of Emir Zahir ibn Faris stood the finest library in the world.', focus: 'home' },
      { text: 'The Sunspire Empress wanted it for decoration, and her soldiers had seized every well in the desert.', focus: 'between' },
      { text: 'Far across the sand, the House of Lanterns kept a lamp burning for the scholars and their books.', focus: 'enemy' },
    ],
    goals: [
      { id: 'well1', text: 'Free the near well: destroy its tower and hold the ground' },
      { id: 'well2', text: 'Free the middle well: destroy its tower and hold the ground' },
      { id: 'well3', text: 'Free the far well: destroy its tower and hold the ground' },
      { id: 'books', text: 'Bring 4 scholars to the House of Lanterns', hidden: true },
      { id: 'scholars', text: 'Keep at least 4 of the 6 scholars alive', keep: true },
      { id: 'hearth', text: 'Keep the Emir’s Keep standing', keep: true },
    ],
    follow: { group: 'scholars', name: 'Scholar', title: 'Scholar of the House of Lanterns' },
    debrief:
      'The books were on their new shelves by moonrise, in the right order, because Master Idris would not let anybody sleep until they were. He gave me a lens the size of a coin. It went home to Hollowmere, where a miller’s daughter used it to build a clock, and things have been getting more complicated ever since.',
    defeat: 'The lamp at the House of Lanterns is still burning, and the shelves are still empty. Try again, Emir.',
  },
  {
    id: 'guns',
    number: 'Chapter XIII',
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
      'Captain Wren Ashby, Oren’s great-great-many-times granddaughter, took it personally. The recipe had come down the long road from the Chinese wall, one merchant at a time, and every merchant had added something to the price. Wren bought it anyway, complained about it for the rest of her life, and built her own guns.',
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
    id: 'greatgun',
    number: 'Chapter XIV',
    title: 'The Great Gun',
    era: 4,
    place: 'The Golden Gate, on the southern strait',
    map: 'riverlands',
    lands: [{ side: 'enemy', biome: Biome.Desert, reach: 1 }],
    landNote: 'A narrow strait with the Ottoman camp on the green shore, and the Dominion’s walls on the sand beyond.',
    seed: 8173,
    people: 'ottoman',
    enemy: 'sun',
    hero: 'orhan',
    unvoiced: true,
    briefing: [
      'When Saffira lost Greyford, she went home to the Golden Gate and shut it. It sat on the southern strait, where every ship in the world had to pass, and she raised the toll until only she could afford it. Salt, silk, lamp oil, letters: everything stopped.',
      'Orhan Demir Pasha of the Ottomans had tried asking. He had tried asking again, louder. Then a bell-founder named Nesrin came to his tent with a drawing of a gun so large that he turned the paper round twice, looking for the part where she was joking.',
      'Lead the Ottomans. The Great Gun is cast and waiting in your camp. Drill a company of Kapikulu Gunners to guard it, bring down the three gate towers, and open the Golden Gate for everyone.',
    ],
    intro: [
      { caption: 'The Gunpowder Era · The Golden Gate', text: 'After Greyford, the Empress went home to the Golden Gate, and shut it on the whole world’s trade.', focus: 'enemy' },
      { text: 'Orhan Demir Pasha asked her to open it. He asked twice. He was a patient man, but not three times patient.', focus: 'home' },
      { text: 'Then a bell-founder named Nesrin brought him a drawing of a very, very large gun.', focus: 'home' },
    ],
    goals: [
      { id: 'gunners', text: 'Train 6 Kapikulu Gunners' },
      { id: 'towers', text: 'Bring down the three gate towers' },
      { id: 'gate', text: 'Open the Golden Gate: destroy the Dominion Citadel', hidden: true },
      { id: 'gun', text: 'Keep Nesrin’s Great Gun in one piece', secondary: true, keep: true },
      { id: 'hearth', text: 'Keep the Ottoman Citadel standing', keep: true },
    ],
    follow: { group: 'gun', name: 'Great Gun', title: 'Nesrin’s Great Gun' },
    debrief:
      'The first ship through the open gate was a Hollowmere salt barge, forty years overdue and full of complaints. Orhan set the toll at one coin, and never raised it. Nesrin sent the village a cannonball as a keepsake. It took nineteen people to unload, and it is exactly where they dropped it.',
    defeat: 'The Golden Gate is still shut. Nesrin says the drawing was right and the aim was wrong. Try again, Pasha.',
  },
  {
    id: 'engine',
    number: 'Chapter XV',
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
      'Edda Marrow, who ran Hollowmere’s mills by a Saracen star clock and distrusted anything that breathed steam, read this twice and then rolled up her sleeves. If the world was going to be owned, Hollowmere would at least like a share.',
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
    number: 'Chapter XVI',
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
    number: 'Chapter XVII',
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
    number: 'Chapter XVIII',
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
      'Build an Airport, raise a wing of Gunships, and strike the Ironmarch Command Post in the highlands. Mind the anti-air towers. They do not care how brave you are.',
    ],
    intro: [
      { caption: 'The Modern Era · The Ironmarch highlands', text: 'A century later, Ironmarch hid its guns in the highlands, behind cliffs no tank could climb.', focus: 'enemy' },
      { text: 'Hollowmere had one answer the cliffs could not stop. It learned to fly.', focus: 'home' },
      { text: 'Flight Captain Jory Fenwick crashed the first two gunships. The third one worked.', focus: 'home' },
    ],
    goals: [
      { id: 'strip', text: 'Build an Airport' },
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
    number: 'Chapter XIX',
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
      'Marshal Corin Vale had a garrison, a radio, and a promise from the river cities that help would come at dawn. The Marshal used the radio to call everyone Hollowmere had ever been kind to. It was a longer list than Ironmarch expected. Corin had read the chronicle. Corin knew what "soon" meant to an Ashby, and did not much like the odds.',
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
      'Dawn came, and so did the river armies, and the Great Push broke against Fourways like a wave on a wall. Roman engineers, Ottoman gunners, Chinese rocket crews, a Persian column and one Saracen pilot had breakfast together in the ruins of the town hall, and argued about the coffee. Corin Vale slept for two days. When the Marshal woke, there was a letter from Ironmarch asking, very politely, for peace.',
    defeat: 'Fourways fell before the dawn. Dig in deeper, chieftain, and hold the night again.',
  },
  {
    id: 'lastfire',
    number: 'Chapter XX',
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
      'The silo is charging. When the countdown ends it will fire on Hollowmere, and there will be no chronicle left to tell. Five old friends of the road have sent what they could. Strike first. Destroy the Doomsday Silo before the clock runs out.',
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
