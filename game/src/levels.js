// The three night-market levels. Map glyphs: # stall wall, C crate cover, B bush cover,
// . open lane, S player start, E exit boat, L lantern to steal, G guard post.
// Each guard patrols its waypoint loop (tile coordinates) at its own pace.
// Difficulty ramps per level: Lantern Row is a gentle introduction with two
// slower watchmen, Silk Alley adds a third guard at full pace, and the
// Harbor Gate fields five guards with slightly longer sight and faster
// suspicion, so each night asks a little more of the thief.
import { FIELD } from './config.js';

const LEVEL_1 = {
  name: 'Lantern Row',
  difficulty: { patrolMul: 0.9, chaseMul: 0.95, visionMul: 0.92, detectionMul: 0.9 },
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
  difficulty: { patrolMul: 1, chaseMul: 1, visionMul: 1, detectionMul: 1 },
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
    { post: [16, 6], route: [[16, 6], [16, 10], [18, 10], [18, 6]] },
    { post: [28, 12], route: [[28, 12], [28, 15], [25, 15], [25, 12]] },
    { post: [7, 10], route: [[7, 10], [5, 10], [5, 14], [11, 14], [11, 10]] },
  ],
};

const LEVEL_3 = {
  name: 'The Harbor Gate',
  difficulty: { patrolMul: 1.08, chaseMul: 1.05, visionMul: 1.06, detectionMul: 1.08 },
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
    { post: [6, 6], route: [[6, 6], [6, 10], [8, 10], [8, 6]] },
    { post: [24, 6], route: [[24, 6], [24, 10], [21, 10], [21, 6]] },
    { post: [6, 15], route: [[6, 15], [4, 15], [4, 10], [9, 10], [9, 15]] },
    { post: [16, 15], route: [[16, 15], [14, 15], [14, 13], [20, 13], [20, 15]] },
    { post: [26, 15], route: [[26, 15], [27, 15], [27, 10], [21, 10], [21, 15]] },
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
  return {
    name: level.name,
    difficulty: level.difficulty ?? { patrolMul: 1, chaseMul: 1, visionMul: 1, detectionMul: 1 },
    walls, crates, bushes, lanterns, start, exit, guardSpecs: level.guards,
  };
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
