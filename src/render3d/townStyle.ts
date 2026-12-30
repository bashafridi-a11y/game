/**
 * How each nation builds. `paint` swaps the common surfaces for the nation's own (names from
 * townKit.ts), so every building on its towns shares one set of roofs, walls and timbers. `own` picks
 * the nation's own designs for its main buildings (townNations.ts); the others keep the common shapes.
 */
export interface TownStyle {
  paint: Record<string, string>;
  own?: 'rome' | 'east' | 'desert';
  /** Roof slopes curve up toward the eaves. */
  swept?: boolean;
  /** Tiles of the great roofs and domes. */
  dome: string;
  /** Desert nations: the shape of their domes. */
  shape?: 'onion' | 'pointed' | 'round';
}

const roofs = (r: string): Record<string, string> => ({ slates: r, tiles: r, team: r });

export const TOWN_STYLES: Record<string, TownStyle> = {
  // Highland clans: tarred shingles over red-ochre walls.
  ashen: { paint: { ...roofs('shingle'), lime: 'redEarth', ochre: 'redEarth', ashlar: 'ashlarWarm', render: 'redEarth' }, dome: 'shingle' },
  // Sea people: blue slate and whitewash.
  tide: { paint: { ...roofs('seaSlate'), ochre: 'whitewash', lime: 'whitewash', ashlar: 'ashlarPale', concrete: 'concreteCool', render: 'whitewash' }, dome: 'seaSlate' },
  // Sun kingdom: honey stone under amber tiles.
  sun: { paint: { ...roofs('amberTile'), ashlar: 'honey', rubble: 'honey', lime: 'cream', brick: 'brickPale', brickDark: 'brickPale', concrete: 'concreteSand', render: 'cream' }, dome: 'amberTile' },
  // Forge towns: near-black slate, dark brick and grey stone.
  iron: { paint: { ...roofs('forgeSlate'), lime: 'brickDark', ochre: 'brickDark', ashlar: 'ashlarDark', concrete: 'concreteCool', render: 'greyBrick' }, dome: 'forgeSlate' },
  rome: { paint: { ...roofs('romanTile'), ashlar: 'travertine', rubble: 'ashlarPale', lime: 'cream', ochre: 'pompeii', brick: 'brickRoman', brickDark: 'brickRoman', render: 'cream' }, own: 'rome', dome: 'romanTile' },
  china: { paint: { ...roofs('jadeTile'), beam: 'lacquer', ochre: 'whitewash', lime: 'whitewash', ashlar: 'greyBrick', rubble: 'greyBrick', brick: 'greyBrick', brickDark: 'greyBrick', render: 'greyBrick' }, own: 'east', swept: true, dome: 'goldTile' },
  persia: { paint: { ...roofs('turquoise'), ashlar: 'mudBrick', rubble: 'mudBrick', lime: 'sandWash', ochre: 'sandWash', brick: 'mudBrick', brickDark: 'mudBrick', concrete: 'concreteSand', render: 'sandWash' }, own: 'desert', dome: 'turquoise', shape: 'onion' },
  saracen: { paint: { ...roofs('oliveTile'), ashlar: 'sandstone', rubble: 'sandstone', lime: 'whitewash', ochre: 'cream', brick: 'sandstone', brickDark: 'sandstone', concrete: 'concreteSand', render: 'cream' }, own: 'desert', dome: 'oliveTile', shape: 'pointed' },
  ottoman: { paint: { ...roofs('romanTile'), ashlar: 'travertine', rubble: 'ashlarPale', lime: 'cream', ochre: 'roseWash', brick: 'brickPale', brickDark: 'brickRoman', render: 'roseWash' }, own: 'desert', dome: 'lead', shape: 'round' },
  // The powers of Part Two build in the common shapes, each with its own roofs, walls and stone.
  usa: { paint: { ...roofs('forgeSlate'), lime: 'cream', render: 'cream', brick: 'brickPale', concrete: 'concreteSand' }, dome: 'copper' },
  russia: { paint: { ...roofs('copper'), ochre: 'cream', lime: 'cream', render: 'ochre', brick: 'brickPale', brickDark: 'brickPale', ashlar: 'ashlarPale', concrete: 'concreteCool' }, dome: 'goldTile' },
  prc: { paint: { ...roofs('jadeTile'), ochre: 'whitewash', lime: 'whitewash', ashlar: 'greyBrick', brick: 'greyBrick', brickDark: 'greyBrick', render: 'whitewash' }, swept: true, dome: 'jadeTile' },
  britain: { paint: { ...roofs('slates'), ashlar: 'ashlarWarm', lime: 'brick', render: 'brick', concrete: 'concreteDark' }, dome: 'lead' },
  germany: { paint: { ...roofs('tiles'), ashlar: 'ashlarDark', ochre: 'whitewash', lime: 'whitewash', brick: 'brickDark', render: 'concreteCool' }, dome: 'copper' },
  france: { paint: { ...roofs('lead'), ashlar: 'honey', lime: 'cream', ochre: 'cream', brick: 'honey', brickDark: 'ashlarWarm', render: 'cream' }, dome: 'lead' },
  japan: { paint: { ...roofs('forgeSlate'), ochre: 'whitewash', lime: 'whitewash', ashlar: 'ashlarDark', brick: 'plankGrey', brickDark: 'plankGrey', render: 'whitewash' }, swept: true, dome: 'forgeSlate' },
  italy: { paint: { ...roofs('romanTile'), ashlar: 'travertine', ochre: 'roseWash', lime: 'sandWash', brick: 'roseWash', brickDark: 'brickRoman', render: 'sandWash' }, dome: 'romanTile' },
  portugal: { paint: { ...roofs('amberTile'), ashlar: 'ashlarPale', ochre: 'whitewash', lime: 'whitewash', brick: 'whitewash', brickDark: 'honey', render: 'whitewash' }, dome: 'amberTile' },
};
