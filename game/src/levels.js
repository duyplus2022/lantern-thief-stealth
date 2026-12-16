// The three night-market levels. Map glyphs: # stall wall, C crate cover, B bush cover,
// . open lane, S player start, E exit boat, L lantern to steal, G guard post.
// Each guard patrols its waypoint loop (tile coordinates) at its own pace.
import { FIELD } from './config.js';

const LEVEL_1 = {
  name: 'Lantern Row',
  map: [
    '################################',
    '#S.....CC......##......CC......#',
    '#......CC......##......CC...L..#',
    '#..##..........##..........##..#',
    '#..##....BB....##....BB....##..#',
    '#........BB..........BB........#',
    '#....CC......####......CC......#',
    '#....CC......#..#......CC...G..#',
    '#............#..#..............#',
    '#..L....BB...#..#...BB.....##..#',
    '#.......BB...####...BB.....##..#',
    '#..............................#',
    '#....####......CC......####....#',
    '#....#..#......CC......#..#....#',
    '#....####..............####....#',
    '#.........BB....G....BB........#',
    '#..CC.....BB.........BB....CC..#',
    '#..CC......................CC..#',
    '#......L..........##......E....#',
    '################################',
  ],
  guards: [
    { post: [28, 11], route: [[28, 11], [23, 11], [23, 8], [28, 8]] },
    { post: [10, 11], route: [[10, 11], [16, 11], [16, 17], [10, 17]] },
  ],
};

const LEVEL_2 = {
  name: 'Silk Alley',
  map: [
    '################################',
    '#S....##......CC......##....L..#',
    '#.....##......CC......##.......#',
    '#..BB.....####....####....BB...#',
    '#..BB.....#..#....#..#....BB...#',
    '#.........####....####.........#',
    '#....CC..........G.....CC......#',
    '#....CC....##......##....CC....#',
    '#..........##..BB..##..........#',
    '#..##......##..BB..##......##..#',
    '#..##......................##..#',
    '#......####....CC....####......#',
    '#......#..#....CC....#..#...G..#',
    '#......####..........####......#',
    '#..L........BB....BB.......L...#',
    '#...........BB....BB...........#',
    '#....##..........##......##....#',
    '#....##....CC....##......##....#',
    '#..........CC..........##...E..#',
    '################################',
  ],
  guards: [
    { post: [16, 6], route: [[16, 6], [16, 10], [20, 10], [20, 6]] },
    { post: [28, 12], route: [[28, 12], [28, 16], [24, 16], [24, 12]] },
    { post: [7, 10], route: [[7, 10], [7, 14], [11, 14], [11, 10]] },
  ],
};

const LEVEL_3 = {
  name: 'The Harbor Gate',
  map: [
    '################################',
    '#S...CC....##......##....CC....#',
    '#....CC....##..L...##....CC....#',
    '#..BB......##......##......BB..#',
    '#..BB....####....####....BB....#',
    '#........#..#....#..#..........#',
    '#....G...####....####...G......#',
    '#..............................#',
    '#..CC....BB....##....BB....CC..#',
    '#..CC....BB....##....BB....CC..#',
    '#..............##..............#',
    '#....####......##......####....#',
    '#....#..#...L..##..L...#..#....#',
    '#....####......##......####....#',
    '#.........BB.......BB..........#',
    '#....G....BB...G...BB....G.....#',
    '#..............................#',
    '#..##......CC......CC......##..#',
    '#..##......CC......CC......##.E#',
    '################################',
  ],
  guards: [
    { post: [6, 6], route: [[6, 6], [6, 10], [11, 10], [11, 6]] },
    { post: [24, 6], route: [[24, 6], [24, 10], [19, 10], [19, 6]] },
    { post: [6, 15], route: [[6, 15], [6, 11], [11, 11], [11, 15]] },
    { post: [16, 15], route: [[16, 15], [16, 11], [20, 11], [20, 15]] },
    { post: [26, 15], route: [[26, 15], [26, 11], [22, 11], [22, 15]] },
  ],
};

export const LEVELS = [LEVEL_1, LEVEL_2, LEVEL_3];

export function tileCenter(col, row) {
  return { x: (col + 0.5) * FIELD.tile, y: (row + 0.5) * FIELD.tile };
}

/** Parse a level map into walls, cover, start, exit and lantern positions. */
export function parseLevel(level) {
  const walls = new Set();
  const crates = new Set();
  const bushes = new Set();
  const lanterns = [];
  let start = { x: 60, y: 60 };
  let exit = { x: FIELD.width - 60, y: FIELD.height - 60 };
  level.map.forEach((line, row) => {
    [...line].forEach((glyph, col) => {
      const key = `${col},${row}`;
      if (glyph === '#') walls.add(key);
      else if (glyph === 'C') crates.add(key);
      else if (glyph === 'B') bushes.add(key);
      else if (glyph === 'S') start = tileCenter(col, row);
      else if (glyph === 'E') exit = tileCenter(col, row);
      else if (glyph === 'L') lanterns.push({ ...tileCenter(col, row), taken: false });
    });
  });
  return { name: level.name, walls, crates, bushes, lanterns, start, exit, guardSpecs: level.guards };
}

export function tileKeyAt(x, y) {
  return `${Math.floor(x / FIELD.tile)},${Math.floor(y / FIELD.tile)}`;
}

export function isSolid(level, x, y) {
  const key = tileKeyAt(x, y);
  return level.walls.has(key) || level.crates.has(key);
}

export function blocksSight(level, x, y) {
  const key = tileKeyAt(x, y);
  return level.walls.has(key) || level.crates.has(key);
}

export function inBush(level, x, y) {
  return level.bushes.has(tileKeyAt(x, y));
}
