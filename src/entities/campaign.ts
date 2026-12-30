import type { Biome } from './maptypes';
import { PARTS, type PartDef } from './parts';
import { PART_ONE } from './story/partOne';
import { PART_TWO } from './story/partTwo';

/**
 * The story campaign as data: "The Long Road", told by the Wayfinder Maro
 * Thistlewood (the training mission's mentor). This file has the shape of a
 * chapter, the speakers, the opening and the ending; the chapters are in
 * `story/partOne.ts` and `story/partTwo.ts`, and the rules of each are in
 * `systems/story/` under the same id, its goals by the ids of `goals` here.
 *
 * One plot runs through both parts. Two children sat by the first fire: one
 * told what happened, the other counted what it cost. Maro comes from the
 * teller. The counter's line became the Counting House, which sells arms to
 * both sides in every age and writes it all in a Ledger; its head is the
 * Tallyman, and in Part Two the Auditor of the Combine. The dynasties lead
 * Part One beside Hollowmere, the nine powers lead Part Two. They borrow the
 * arms and manner of the real nations, but all characters, places and events
 * are original to Nations Through Fire, and no real nation is the villain.
 */

export const CAMPAIGN = {
  title: 'The Long Road',
  subtitle: 'A chronicle of Hollowmere, from the first fire to the last',
  narrator: 'Maro Thistlewood',
  /** Chapters are played as the river people of Hollowmere unless `ChapterDef.people` says otherwise. */
  faction: 'tide',
  home: 'Hollowmere',
  /** Maro's last words, by what the player did with the Ledger (the choice of the last chapter). */
  epilogue: [
    'It took a long time to burn. Ten thousand years is a good deal of paper. Perpetua watched it to the end, and when it was ash she said, "I do not know what I am for now." Ilse gave her a broom, which was a start. Some nights I miss that book. There are names in it that I never had, and now nobody has. But the children of the river owe nothing to anybody, and the first page is blank. The road does not end here, chieftain. It never does. It only waits for whoever picks it up next.',
    'The two books stand on one shelf in the museum now, next to the stone. Anybody may read them. On winter evenings I tell it, and Perpetua sits beside me and says, "Forty-one. It was forty-one baskets," and I say that nobody cares, and the children shout that they do. It turns out that people behave a good deal better when somebody is counting, as long as somebody is also telling. The road does not end here, chieftain. It never does. It only waits for whoever picks it up next.',
  ],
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
  { caption: 'Ten thousand years ago', text: 'Every road has a beginning. This one begins with a flood, and a fire, and two children sitting beside it.', focus: 'between' },
  { text: 'One of them told stories. The other one counted baskets. We forgot about the second one. That was the mistake.', focus: 'between' },
  { text: 'I am Maro Thistlewood, and I keep the chronicle. This is the story of Hollowmere, and of a warm stone that never went cold.', focus: 'home' },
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
  jory: { name: 'Flight Captain Jory Fenwick', color: '#6fb6ff' },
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
  // The other side of the fire.
  stranger: { name: 'The Counting Man', color: '#b9b9c4' },
  tally: { name: 'The Tallyman', color: '#b9b9c4' },
  auditor: { name: 'The Auditor', color: '#b9b9c4' },
  elder: { name: 'Ashen Elder', color: '#ff9a7a' },
  villager: { name: 'Oasis Villager', color: '#ffb347' },
  surveyor: { name: 'Roman Surveyor', color: '#ff8f7a' },
  yusuf: { name: 'Yusuf the Copyist', color: '#7fd89a' },
  linmei: { name: 'Lin Mei, Engineer', color: '#ffd76a' },
  foreman: { name: 'The Night Foreman', color: '#6fb6ff' },
  dara2: { name: 'Captain Dara the Younger', color: '#c79bff' },
  nesrin2: { name: 'Nesrin Demir', color: '#7fd6d0' },
  // Part Two. The powers' leaders carry the names of the heroes in entities/powers.ts.
  odette: { name: 'Colonel Odette Marchais', color: '#8fb4ff' },
  teodoro: { name: 'Almirante Teodoro Vagas', color: '#7fd89a' },
  keeper: { name: 'Rosa Quental, Lighthouse Keeper', color: '#7fd89a' },
  augusta: { name: 'Dame Augusta Pell', color: '#e0a0b0' },
  klara: { name: 'Ingenieur Klara Eisenbach', color: '#e6d27a' },
  yefim: { name: 'Marshal Yefim Morozko', color: '#ffa08a' },
  tamara: { name: 'Tamara Belova, Engineer', color: '#ffa08a' },
  hattie: { name: 'General Hattie Colborne', color: '#9fd0ff' },
  sayo: { name: 'Captain Sayo Minazuki', color: '#f2b8c6' },
  qiaoyun: { name: 'General Lin Qiaoyun', color: '#ffd76a' },
  technician: { name: 'The Night Technician', color: '#d0d0d8' },
  ginevra: { name: 'Contessa Ginevra Altieri', color: '#a8dc9a' },
  shen: { name: 'Colonel Shen Bao', color: '#ffd76a' },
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
  /** The decision the script puts before the player (`ask` in systems/story/kit.ts); later chapters remember it. */
  choice?: { who: string; title: string; text: string; options: [{ label: string; text: string }, { label: string; text: string }] };
  /** The page of the Ledger hidden in this chapter (the secondary goal `leaf`). */
  leaf?: { title: string; text: string };
  /** What the opponent is called here, when it isn't its faction's own name. */
  foe?: string;
  /** Maro's closing words after a victory. */
  debrief: string;
  /** Said after a defeat. */
  defeat: string;
}

/** The whole story in order: Part One to the Great War, Part Two from there to today. */
export const CHAPTERS: ChapterDef[] = [...PART_ONE, ...PART_TWO];

/** The part of the game a chapter belongs to. Both parts have chapters in the Industrial Era. */
export function partOfChapter(c: ChapterDef): PartDef {
  return PARTS[PART_ONE.includes(c) ? 0 : 1];
}

export function chapterById(id: string): ChapterDef | undefined {
  return CHAPTERS.find((c) => c.id === id);
}
