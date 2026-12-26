/**
 * Duneside: the Dust 2 floor plan at full size.
 *
 * Plan positions are in radar pixels (1024 across, y down) and heights in inches above
 * top mid, because that is how the original was measured. `px` and `up` turn them into
 * metres. The world's lowest point has to be 0, so everything is lifted by the pit's depth.
 */
export const SIZE = 1024;
/** Metres per radar pixel: 4.4 game units of one inch. */
export const CELL = 4.4 * 0.0254;
export const LIFT = 180;

export const px = (v: number): number => (v - SIZE / 2) * CELL;
export const up = (h: number): number => (h + LIFT) * 0.0254;
export const cellX = (col: number): number => px(col + 0.5);
export const cellZ = cellX;

type Point = readonly [number, number];
type Rect = readonly [number, number, number, number];

/** Edge of everything you can walk on. */
export const OUTER: ReadonlyArray<Point> = [
  [77, 15], [77, 181], [66, 181], [66, 208], [60, 210], [60, 264], [66, 266], [66, 329], [95, 329], [95, 413], [64, 413], [64, 503],
  [139, 503], [139, 518], [168, 518], [168, 573], [124, 573], [124, 595], [93, 595], [95, 757], [88, 757], [88, 846], [54, 881], [54, 974],
  [150, 974], [150, 980], [487, 980], [487, 1003], [606, 1003], [606, 966], [667, 966], [667, 877], [650, 877], [650, 822], [683, 822],
  [683, 830], [740, 830], [737, 763], [737, 675], [726, 667], [738, 664], [738, 568], [728, 563], [734, 558], [764, 558], [777, 574],
  [777, 594], [774, 596], [774, 691], [846, 691], [846, 699], [924, 699], [924, 670], [969, 670], [969, 500], [925, 495], [928, 357],
  [942, 331], [954, 330], [954, 318], [972, 318], [968, 215], [932, 215], [932, 102], [925, 102], [925, 35], [791, 35], [791, 101],
  [617, 101], [617, 151], [572, 151], [572, 191], [552, 210], [490, 210], [490, 149], [322, 149], [322, 115], [260, 115], [255, 99],
  [219, 78], [137, 78], [137, 15],
];

/** Buildings standing inside that edge. */
export const BLOCKS: ReadonlyArray<ReadonlyArray<Point>> = [
  // between mid and outside long
  [[490, 670], [575, 670], [588, 683], [588, 789], [582, 790], [581, 827], [568, 840], [550, 840], [546, 833], [493, 833], [480, 820], [480, 778], [476, 775], [476, 684]],
  // between tunnels and mid
  [[444, 427], [445, 477], [437, 478], [437, 536], [444, 538], [444, 568], [416, 569], [415, 615], [391, 618], [405, 692], [444, 693], [444, 876],
    [347, 877], [346, 769], [301, 769], [298, 790], [259, 790], [245, 776], [245, 741], [258, 728], [281, 726], [281, 696], [269, 621], [268, 594],
    [247, 593], [244, 573], [201, 573], [201, 518], [212, 517], [212, 503], [291, 503], [311, 497], [324, 485], [331, 472], [333, 438], [438, 438], [438, 427]],
  // between catwalk and long
  [[841, 279], [842, 325], [837, 329], [837, 384], [842, 387], [842, 457], [725, 457], [672, 469], [672, 554], [688, 560], [687, 568], [678, 568],
    [678, 664], [688, 665], [685, 673], [669, 673], [669, 623], [547, 623], [534, 610], [534, 447], [547, 434], [625, 434], [629, 430], [678, 430],
    [678, 272], [762, 271], [764, 279]],
  // between CT and catwalk
  [[625, 272], [625, 298], [616, 301], [616, 384], [580, 384], [578, 370], [531, 370], [529, 385], [490, 384], [490, 346], [504, 344], [504, 326],
    [490, 325], [491, 286], [561, 286], [584, 272]],
  // between B and the tunnels
  [[129, 329], [168, 329], [169, 371], [198, 372], [210, 349], [252, 304], [252, 266], [259, 264], [260, 254], [266, 254], [266, 264], [278, 265], [280, 271], [326, 271], [328, 264],
    [425, 264], [426, 360], [444, 362], [444, 395], [437, 395], [435, 383], [282, 383], [282, 433], [298, 438], [298, 441], [187, 441], [184, 413], [129, 413]],
  // the wall between B and CT mid
  [[260, 139], [266, 139], [266, 212], [260, 212]],
];

function inside(poly: ReadonlyArray<Point>, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]!;
    const [bx, by] = poly[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
/** Is this radar position inside the map and outside every building? */
export const isOpen = (x: number, y: number): boolean => inside(OUTER, x, y) && !BLOCKS.some((b) => inside(b, x, y));

/** Paving: sand, dark cobbles, or the shaded floor of a tunnel. */
type Paving = 'sand' | 'cobble' | 'dark';

/** Flat ground: [area, height, paving]. Where areas overlap the higher one shows. */
export const FLATS: ReadonlyArray<readonly [Rect, number, Paving]> = [
  // T side
  [[54, 870, 440, 1004], 117, 'sand'], [[54, 840, 88, 872], 117, 'sand'], [[560, 874, 668, 1004], 0, 'sand'],
  [[88, 612, 283, 792], 10, 'sand'], [[160, 765, 348, 797], 132, 'sand'], [[92, 570, 270, 614], 35, 'sand'],
  // tunnels
  [[165, 500, 204, 575], 35, 'dark'], [[60, 410, 272, 520], 35, 'dark'], [[272, 441, 288, 472], 35, 'dark'], [[93, 333, 131, 414], 34, 'dark'],
  [[280, 381, 446, 505], -110, 'dark'],
  // B
  [[58, 180, 262, 374], 5, 'sand'], [[163, 76, 262, 182], 5, 'sand'], [[75, 13, 165, 180], 34, 'sand'], [[258, 200, 306, 272], 4, 'sand'],
  // mid and CT
  [[424, 360, 508, 446], -122, 'cobble'], [[424, 260, 508, 362], -122, 'cobble'], [[394, 140, 684, 290], -118, 'cobble'],
  // the open ground level with top mid: mid, catwalk, outside long, long doors
  [[389, 560, 742, 876], 0, 'sand'], [[506, 328, 682, 625], 0, 'sand'],
  [[670, 455, 972, 560], 0, 'sand'], [[758, 555, 846, 693], 0, 'sand'], [[838, 215, 974, 456], 0, 'cobble'], [[789, 188, 852, 281], 3, 'cobble'],
  // pit
  [[844, 676, 926, 701], -174, 'cobble'], [[924, 580, 971, 672], 58, 'sand'],
  // A
  [[678, 99, 852, 190], 98, 'sand'], [[615, 99, 680, 152], 98, 'sand'], [[795, 186, 852, 212], 98, 'sand'], [[789, 33, 927, 80], 128, 'sand'],
  [[614, 270, 682, 330], 98, 'sand'],
];

/** Slopes: [area, axis, height at the low-coordinate edge, height at the other, look]. */
export const SLOPES: ReadonlyArray<readonly [Rect, 'x' | 'z', number, number, Paving | 'stairs']> = [
  [[438, 874, 560, 1004], 'x', 117, 0, 'sand'], // T spawn down to long
  [[160, 796, 348, 878], 'z', 132, 117, 'sand'], // T platform
  [[86, 768, 160, 872], 'z', 10, 117, 'sand'], // T ramp
  [[157, 614, 213, 644], 'z', 35, 10, 'sand'], // up to the tunnel mouth
  [[93, 303, 131, 335], 'z', 5, 34, 'sand'], // tunnel exit down into B
  [[112, 165, 140, 200], 'z', 34, 5, 'sand'], // B platform
  [[434, 445, 508, 561], 'z', -122, 0, 'cobble'], // mid
  [[304, 140, 396, 272], 'x', 4, -118, 'cobble'], // CT mid up to B doors
  [[266, 142, 323, 214], 'z', 74, 4, 'sand'], // up to the window
  [[682, 188, 791, 281], 'x', -112, 3, 'cobble'], // under A
  [[850, 80, 934, 115], 'z', 128, 104, 'cobble'], [[850, 115, 934, 224], 'z', 104, 0, 'cobble'], // A ramp
  [[789, 78, 850, 106], 'z', 128, 98, 'sand'], // behind the site
  [[614, 328, 657, 366], 'z', 98, 0, 'stairs'], // short stairs
  [[844, 558, 926, 677], 'z', 0, -174, 'cobble'], // pit
  [[924, 556, 971, 582], 'z', 0, 58, 'stairs'], // side
];

/** The curved tunnel stairs: steps fan out around a corner, from the first angle to the last. */
export const FAN = { x: 285, y: 438, from: -14, to: 76, high: 34, low: -110, steps: 13, length: 72 } as const;

/** Upright boxes: [area, top, bottom, look]. */
type Look = 'low' | 'trim' | 'dark' | 'wall';
export const SLABS: ReadonlyArray<readonly [Rect, number, number, Look]> = [
  // Short crosses over the road from CT spawn to A
  [[614, 150, 682, 272], 98, 57, 'low'], [[678, 183, 683, 272], 130, 57, 'low'],
  // the building over CT spawn
  [[497, 146, 617, 290], 262, 57, 'wall'],
  // tunnel roofs, with a broken opening over the main hall
  [[92, 327, 132, 414], 262, 220, 'dark'], [[163, 502, 206, 577], 262, 220, 'dark'],
  [[60, 409, 106, 507], 345, 330, 'dark'], [[176, 409, 336, 507], 345, 330, 'dark'], [[106, 409, 176, 428], 345, 330, 'dark'],
  [[106, 446, 176, 451], 340, 328, 'trim'], [[106, 468, 176, 473], 340, 328, 'trim'], [[106, 488, 176, 507], 345, 330, 'dark'],
  [[280, 380, 446, 438], 262, 132, 'dark'], [[438, 394, 446, 428], 132, 55, 'trim'],
  [[93, 409, 131, 415], 345, 215, 'dark'], [[165, 500, 206, 506], 345, 215, 'dark'], [[294, 434, 336, 440], 345, 130, 'dark'],
  // lintels
  [[442, 360, 494, 368], 112, 44, 'trim'], [[256, 208, 270, 260], 262, 152, 'wall'],
  [[676, 660, 740, 669], 262, 152, 'wall'], [[676, 556, 740, 567], 262, 152, 'wall'],
  // sills and parapets
  [[256, 115, 270, 141], 128, 0, 'low'], [[266, 113, 324, 143], 78, 0, 'low'],
  [[503, 386, 511, 560], 27, -180, 'low'], [[444, 871, 484, 878], 148, 0, 'low'], [[484, 871, 522, 878], 108, 0, 'low'], [[522, 871, 562, 878], 66, 0, 'low'],
  [[154, 762, 163, 880], 167, 0, 'low'], [[154, 762, 245, 770], 167, 0, 'low'],
  [[92, 607, 157, 617], 68, 0, 'low'], [[213, 607, 270, 617], 68, 0, 'low'],
  [[163, 80, 171, 182], 70, 0, 'low'], [[77, 176, 112, 184], 70, 0, 'low'], [[140, 176, 171, 184], 70, 0, 'low'],
  [[680, 183, 800, 190], 132, 60, 'low'], [[795, 183, 801, 212], 132, 60, 'low'], [[795, 206, 853, 212], 132, 60, 'low'], [[846, 97, 853, 212], 132, 0, 'low'],
  [[843, 557, 849, 663], 28, -180, 'low'], [[843, 663, 849, 700], 262, -180, 'wall'],
  [[921, 560, 928, 663], 84, -180, 'low'], [[921, 663, 928, 700], 262, -180, 'wall'],
  // pillars in the tunnel hall
  [[163, 440, 169, 446], 332, 0, 'trim'], [[163, 497, 169, 503], 332, 0, 'trim'],
];

/** Loose cover: [kind, x, y, width, depth, degrees clockwise, bottom, top]. */
type Kind = 'crate' | 'blue' | 'barrel' | 'car' | 'truck' | 'door';
export const COVER: ReadonlyArray<readonly [Kind, number, number, number, number, number, number, number]> = [
  // B
  ['crate', 124, 31, 17, 17, 0, 34, 98], ['crate', 115, 47, 17, 9, -5, 34, 74], ['crate', 95, 87, 13, 13, 0, 34, 80], ['crate', 94, 171, 18, 9, 0, 34, 66],
  ['barrel', 159, 103, 9, 9, 0, 34, 76], ['barrel', 144, 136, 9, 9, 0, 34, 76], ['barrel', 150, 129, 9, 9, 0, 34, 76],
  ['crate', 152, 195, 23, 23, 0, 5, 102], ['crate', 203, 110, 16, 16, 25, 5, 64], ['crate', 191, 157, 15, 15, 0, 5, 69], ['crate', 191, 157, 13, 13, 9, 69, 131],
  ['crate', 148, 319, 17, 15, 0, 5, 108], ['car', 202, 309, 19, 44, 62, 5, 58], ['crate', 199, 347, 16, 16, 45, 5, 62],
  ['barrel', 253, 196, 8, 8, 0, 5, 47], ['barrel', 253, 204, 8, 8, 0, 5, 47],
  ['crate', 236, 141, 17, 17, 0, 5, 50], ['crate', 250, 146, 13, 13, 0, 5, 92], ['crate', 278, 130, 13, 20, 0, 78, 126],
  // CT
  ['crate', 314, 262, 17, 18, 0, -30, 56], ['crate', 299, 263, 14, 16, 0, 0, 40], ['crate', 316, 130, 9, 24, 0, 78, 142],
  ['truck', 457, 166, 22, 58, -84, -120, -10], ['crate', 521, 222, 20, 20, 6, -120, -56], ['crate', 570, 211, 23, 23, 45, -120, -56], ['crate', 537, 277, 15, 15, 0, -120, -60],
  // A
  ['blue', 798, 160, 15, 15, 12, 98, 152], ['blue', 797, 175, 14, 14, 0, 98, 152], ['blue', 837, 165, 14, 14, 0, 98, 152],
  ['crate', 701, 112, 14, 14, 0, 98, 150], ['crate', 718, 112, 14, 14, 0, 98, 136],
  ['barrel', 686, 153, 9, 9, 0, 98, 140], ['barrel', 681, 144, 9, 9, 0, 98, 140], ['barrel', 728, 179, 8, 8, 0, 98, 140], ['barrel', 737, 179, 8, 8, 0, 98, 140],
  ['barrel', 757, 109, 9, 9, 0, 98, 140], ['barrel', 752, 118, 9, 9, 0, 98, 140], ['barrel', 634, 111, 9, 9, 0, 98, 140], ['barrel', 644, 109, 9, 9, 0, 98, 140], ['barrel', 626, 111, 9, 9, 0, 98, 140],
  ['barrel', 857, 90, 9, 9, 0, 118, 164], ['barrel', 867, 89, 9, 9, 0, 118, 164],
  ['crate', 693, 200, 16, 22, 0, -118, -38], ['crate', 711, 197, 20, 16, 0, -110, 14], ['crate', 697, 196, 14, 14, 0, -38, 14],
  ['crate', 667, 281, 16, 16, 0, 98, 136], ['crate', 667, 411, 16, 13, 0, 0, 40], ['crate', 667, 424, 16, 12, 0, 0, 40],
  // long
  ['car', 945, 273, 19, 46, -14, 0, 56], ['blue', 745, 473, 42, 28, 0, 0, 98], ['crate', 774, 465, 17, 17, 0, 0, 46], ['barrel', 748, 550, 9, 9, 0, 0, 42],
  ['crate', 725, 589, 26, 16, 0, 0, 52], ['crate', 730, 589, 14, 14, 0, 52, 96], ['crate', 959, 504, 14, 6, 0, 0, 30],
  // outside long
  ['truck', 712, 746, 20, 48, -17, 0, 96], ['crate', 596, 740, 17, 15, 0, 0, 60], ['crate', 595, 754, 15, 14, 0, 0, 42], ['barrel', 595, 728, 9, 9, 0, 0, 42],
  ['crate', 732, 820, 10, 12, 0, 0, 40], ['barrel', 644, 870, 9, 9, 0, 0, 42],
  // mid
  ['crate', 492, 411, 22, 22, 0, -122, -25], ['crate', 494, 430, 18, 15, 0, -122, -70], ['barrel', 509, 606, 9, 9, 0, 0, 42], ['barrel', 518, 606, 9, 9, 0, 0, 42],
  ['crate', 430, 579, 18, 17, 0, 0, 52], ['crate', 409, 685, 7, 11, -10, 0, 40], ['crate', 455, 757, 12, 26, 12, 0, 60], ['crate', 451, 775, 9, 9, 0, 0, 36],
  // tunnels
  ['crate', 295, 396, 16, 16, 0, -110, -58], ['crate', 313, 396, 16, 16, 0, -110, -70], ['crate', 375, 428, 16, 16, 0, -110, -56],
  ['crate', 82, 429, 31, 28, 0, 34, 104], ['crate', 153, 444, 14, 17, 35, 34, 76], ['crate', 268, 451, 15, 16, 8, 35, 82], ['crate', 257, 453, 8, 17, 0, 35, 66],
  ['crate', 145, 603, 9, 9, 10, 35, 78],
  // T side
  ['crate', 249, 723, 16, 14, -40, 10, 60], ['crate', 238, 736, 12, 16, 12, 10, 60], ['crate', 237, 755, 12, 16, 0, 10, 48],
  ['crate', 173, 797, 17, 17, 0, 132, 176], ['crate', 189, 778, 16, 16, 8, 132, 184], ['barrel', 204, 774, 8, 8, 0, 132, 172], ['barrel', 211, 778, 8, 8, 0, 132, 172],
  ['truck', 333, 851, 19, 46, 0, 118, 212], ['crate', 308, 776, 12, 12, 0, 132, 172], ['barrel', 340, 776, 9, 9, 0, 132, 172], ['crate', 352, 886, 14, 13, 0, 117, 160],
  ['car', 121, 937, 19, 42, 90, 117, 172],
  // doors, all ajar: each leaf hangs on the edge of its opening
  ['door', 452.7, 374.6, 22.4, 2.5, 28, -122, 44], ['door', 481.0, 366.0, 22.4, 2.5, -156, -122, 44],
  ['door', 265.6, 219.8, 20.4, 2.5, 62, 4, 152], ['door', 257.4, 246.2, 20.4, 2.5, -118, 4, 152],
  ['door', 694.1, 664.6, 20.4, 2.5, -30, 0, 152], ['door', 721.4, 673.4, 20.4, 2.5, 150, 0, 152],
  ['door', 695.6, 556.6, 20.4, 2.5, -30, 0, 152], ['door', 722.9, 565.4, 20.4, 2.5, 150, 0, 152],
];

/** Taller buildings standing on the rooftops, for the skyline: [area, metres above the roof]. */
export const SKYLINE: ReadonlyArray<readonly [Rect, number]> = [
  [[548, 460, 655, 605], 3.4], [[500, 690, 565, 815], 2.8], [[692, 290, 830, 445], 4], [[300, 285, 412, 372], 2.8], [[305, 520, 422, 560], 3.6],
  [[360, 705, 432, 860], 2.4], [[500, 300, 600, 360], 3], [[345, 40, 478, 138], 4.4], [[640, 15, 780, 90], 3.6], [[945, 15, 1015, 200], 3], [[985, 330, 1030, 480], 4],
  [[0, 540, 82, 740], 3.4], [[-10, 150, 48, 400], 3.8], [[100, 992, 470, 1040], 2.6], [[690, 845, 880, 1000], 4.2], [[545, 55, 606, 135], 2.8], [[-10, 860, 42, 1000], 3],
];
export const ROOF = 262;
/** Rooms taller than the rooftops: their walls reach this high. */
export const HALL: Rect = [58, 408, 337, 508];
export const HALL_TOP = 345;

const holds = ([x0, y0, x1, y1]: Rect, x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
/** Under a tunnel roof, for shading. */
export const inTunnel = (x: number, y: number): boolean =>
  holds(HALL, x, y) || holds([280, 378, 440, 440], x, y) || holds([92, 336, 132, 414], x, y) || holds([163, 502, 206, 570], x, y);

/** Ground height in metres at a world position, below any bridge or roof. */
export function floorAt(wx: number, wz: number): number {
  const x = wx / CELL + SIZE / 2;
  const y = wz / CELL + SIZE / 2;
  let h = -LIFT;
  for (const [area, height] of FLATS) if (holds(area, x, y)) h = Math.max(h, height);
  for (const [area, axis, a, b] of SLOPES) {
    if (!holds(area, x, y)) continue;
    const t = axis === 'x' ? (x - area[0]) / (area[2] - area[0]) : (y - area[1]) / (area[3] - area[1]);
    h = Math.max(h, a + (b - a) * t);
  }
  const angle = (Math.atan2(x - FAN.x, y - FAN.y) * 180) / Math.PI;
  if (Math.hypot(x - FAN.x, y - FAN.y) < FAN.length && y > FAN.y && angle < FAN.to) {
    const step = Math.max(0, Math.floor(((angle - FAN.from) / (FAN.to - FAN.from)) * FAN.steps));
    h = Math.max(h, FAN.high + ((FAN.low - FAN.high) * step) / FAN.steps);
  }
  return up(h);
}

export const SITES: Record<'A' | 'B', Rect> = { A: [779, 138, 847, 207], B: [171, 82, 257, 174] };
export function siteAt(x: number, z: number): 'A' | 'B' | null {
  const c = x / CELL + SIZE / 2;
  const r = z / CELL + SIZE / 2;
  if (holds(SITES.A, c, r)) return c < 798 && r > 187 ? null : 'A'; // that corner is the road below
  return holds(SITES.B, c, r) ? 'B' : null;
}

/** Radar positions, one list per side. */
export const SPAWNS: Record<'t' | 'ct', ReadonlyArray<Point>> = {
  t: [[385, 915], [405, 928], [425, 912], [365, 930], [345, 915]],
  ct: [[598, 236], [622, 215], [606, 252], [640, 236], [630, 192]],
};
export const YAW = { t: -Math.PI / 2, ct: Math.PI / 2 } as const;

export const FFA_CELLS: ReadonlyArray<Point> = [
  [105, 60], [90, 240], [230, 285], [390, 190], [462, 320], [600, 245], [660, 125], [890, 60], [905, 250], [810, 520], [945, 640], [885, 685],
  [810, 650], [690, 790], [640, 940], [280, 930], [200, 830], [185, 690], [105, 470], [360, 405], [465, 720], [600, 410], [470, 600],
];
export const FFA_SPAWNS: ReadonlyArray<{ x: number; z: number }> = FFA_CELLS.map(([c, r]) => ({ x: cellX(c), z: cellZ(r) }));

/** An upright box that may be turned. `yaw` follows three.js: anticlockwise seen from above. */
export interface Block {
  x: number;
  z: number;
  hw: number;
  hd: number;
  h: number;
  y0: number;
  yaw?: number;
}
/** A top you can stand on, `y` high. */
export type Platform = Pick<Block, 'x' | 'z' | 'hw' | 'hd' | 'yaw'> & { y: number };
export interface Ramp {
  axis: 'x' | 'z';
  x: number;
  z: number;
  hw: number;
  hd: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

const block = ([x0, y0, x1, y1]: Rect, top: number, bottom: number): Block => ({
  x: px((x0 + x1) / 2), z: px((y0 + y1) / 2), hw: ((x1 - x0) * CELL) / 2, hd: ((y1 - y0) * CELL) / 2, h: up(top), y0: Math.max(0, up(bottom)),
});

/** The steps of the curved stairs. Each reaches back under the one above it. */
export function fanSteps(): Block[] {
  const { from, to, high, low, steps, length } = FAN;
  return Array.from({ length: steps }, (_, i) => {
    const a = ((from + ((to - from) * (i + 1)) / steps) * Math.PI) / 180;
    const back = 9;
    // out along the leading edge, then half a step back towards the higher ones
    const x = FAN.x + (Math.sin(a) * length) / 2 - (Math.cos(a) * back) / 2;
    const y = FAN.y + (Math.cos(a) * length) / 2 + (Math.sin(a) * back) / 2;
    return { x: px(x), z: px(y), hw: (back * CELL) / 2, hd: (length * CELL) / 2, h: up(high + ((low - high) * i) / steps), y0: 0, yaw: a };
  });
}

/** Everything that stops players, bullets and grenades, and everything you can stand on. */
export function solids(): { obstacles: Block[]; platforms: Platform[]; ramps: Ramp[] } {
  const obstacles: Block[] = [];
  const platforms: Platform[] = [];
  const ramps: Ramp[] = [];
  const stand = (b: Block) => {
    obstacles.push(b);
    platforms.push({ x: b.x, z: b.z, hw: b.hw, hd: b.hd, yaw: b.yaw, y: b.h });
  };
  for (const [area, h] of FLATS) stand(block(area, h, -LIFT));
  for (const b of fanSteps()) stand(b);
  for (const [area, axis, a, b] of SLOPES) {
    const [x0, y0, x1, y1] = area;
    const { x, z, hw, hd } = block(area, 0, 0);
    ramps.push({ axis, x, z, hw, hd, x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, y0: up(a), y1: up(b) });
    // slices kept just under the surface, so shots and grenades hit the hill
    const n = Math.ceil(Math.abs(b - a) / 8);
    for (let i = 0; i < n; i++) {
      const top = Math.min(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n);
      const cut = (lo: number, hi: number, k: number) => lo + ((hi - lo) * k) / n;
      obstacles.push(block(axis === 'x' ? [cut(x0, x1, i), y0, cut(x0, x1, i + 1), y1] : [x0, cut(y0, y1, i), x1, cut(y0, y1, i + 1)], top, -LIFT));
    }
  }
  for (const [area, top, bottom] of SLABS) {
    const b = block(area, top, bottom);
    if (top < 200) stand(b);
    else obstacles.push(b);
  }
  for (const [, x, y, w, d, deg, bottom, top] of COVER) {
    const b = block([x - w / 2, y - d / 2, x + w / 2, y + d / 2], top, bottom);
    if (deg) b.yaw = (-deg * Math.PI) / 180;
    stand(b);
  }
  for (const e of walls()) {
    const thick = 0.5;
    const len = Math.hypot(e.x1 - e.x0, e.z1 - e.z0);
    obstacles.push({
      x: (e.x0 + e.x1) / 2 + (e.nx * thick) / 2, z: (e.z0 + e.z1) / 2 + (e.nz * thick) / 2,
      hw: len / 2, hd: thick / 2, h: e.top, y0: 0, yaw: Math.atan2(e.z0 - e.z1, e.x1 - e.x0),
    });
  }
  return { obstacles, platforms, ramps };
}

export interface Wall {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Unit vector into the building. */
  nx: number;
  nz: number;
  top: number;
  mx: number;
  my: number;
}
/** One face per edge of the plan. */
export function walls(): Wall[] {
  return [OUTER, ...BLOCKS].flatMap((loop) =>
    loop.map(([ax, ay], i) => {
      const [bx, by] = loop[(i + 1) % loop.length]!;
      const len = Math.hypot(bx - ax, by - ay);
      let nx = (by - ay) / len;
      let nz = -(bx - ax) / len;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      if (isOpen(mx + nx * 1.2, my + nz * 1.2)) { nx = -nx; nz = -nz; }
      return { x0: px(ax), z0: px(ay), x1: px(bx), z1: px(by), nx, nz, mx, my, top: up(holds(HALL, mx, my) ? HALL_TOP : ROOF) };
    }),
  );
}
