// World state: five escalating mazes, the lantern's oil economy, pickups in
// dead ends, locked shortcut gates, and the gloom wisps that drink your oil.

import { deadEnds, distanceField, edgeKey, generateMaze, makeRng, solveMaze } from './maze.js';

export const CELL = 46;

export const LEVELS = [
  { name: 'The Sunken Steps', cols: 17, rows: 13, loops: 5, wisps: 1, oilSeconds: 170, parSteps: 95 },
  { name: 'Mosslight Halls', cols: 21, rows: 15, loops: 7, wisps: 2, oilSeconds: 200, parSteps: 130 },
  { name: 'The Drowned Library', cols: 25, rows: 17, loops: 9, wisps: 2, oilSeconds: 235, parSteps: 170 },
  { name: 'Emberdeep Galleries', cols: 29, rows: 19, loops: 12, wisps: 3, oilSeconds: 270, parSteps: 215 },
  { name: 'The Lanternfall Heart', cols: 33, rows: 21, loops: 15, wisps: 4, oilSeconds: 310, parSteps: 265 },
];

export function cellCenter(cell) {
  return { x: (cell.x + 0.5) * CELL, y: (cell.y + 0.5) * CELL };
}

function pickSpread(rng, candidates, count, taken) {
  const pool = candidates.filter((c) => !taken.has(`${c.x},${c.y}`));
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    // Prefer far-apart spots so exploring always pays somewhere new.
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < Math.min(pool.length, 14); i += 1) {
      const candidate = pool[Math.floor(rng() * pool.length)];
      let nearest = 999;
      for (const other of picked) {
        nearest = Math.min(nearest, Math.abs(other.x - candidate.x) + Math.abs(other.y - candidate.y));
      }
      const score = nearest + rng() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    picked.push(best);
    taken.add(`${best.x},${best.y}`);
    pool.splice(pool.indexOf(best), 1);
  }
  return picked;
}

export function createRun(levelIndex, seedBase) {
  const spec = LEVELS[levelIndex];
  const seed = (seedBase + levelIndex * 7919) >>> 0;
  const maze = generateMaze(spec.cols, spec.rows, seed, spec.loops);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const start = { x: 0, y: spec.rows - 1 };
  const exit = { x: spec.cols - 1, y: 0 };

  // Lock one braided shortcut with a brass gate. The key waits in a dead end,
  // so the gate is a choice: spend the key for the short way, or walk around.
  const doors = [];
  const blocked = new Set();
  const loopEdges = maze.loops.filter((edge) => {
    const nearStart = Math.abs(edge.ax - start.x) + Math.abs(edge.ay - start.y) < 5;
    const nearExit = Math.abs(edge.bx - exit.x) + Math.abs(edge.by - exit.y) < 5;
    return !nearStart && !nearExit;
  });
  if (loopEdges.length > 0) {
    const edge = loopEdges[Math.floor(rng() * loopEdges.length)];
    doors.push({ ...edge, open: false });
    blocked.add(edgeKey(edge.ax, edge.ay, edge.bx, edge.by));
  }

  const solution = solveMaze(maze, start, exit, blocked);
  const fromStart = distanceField(maze, start, blocked);
  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  for (const cell of solution) {
    if (rng() < 0.55) taken.add(`${cell.x},${cell.y}`);
  }

  const ends = deadEnds(maze).filter((cell) => (fromStart.get(`${cell.x},${cell.y}`) || 0) > 6);
  const keySpots = doors.length > 0 ? pickSpread(rng, ends, 1, taken) : [];
  const shardSpots = pickSpread(rng, ends, 3, taken);
  const oilSpots = pickSpread(rng, ends, 3, taken);
  const flareSpots = pickSpread(rng, ends, 2, taken);

  const pickups = [
    ...keySpots.map((c) => ({ kind: 'key', x: c.x, y: c.y, taken: false })),
    ...shardSpots.map((c) => ({ kind: 'shard', x: c.x, y: c.y, taken: false })),
    ...oilSpots.map((c) => ({ kind: 'oil', x: c.x, y: c.y, taken: false })),
    ...flareSpots.map((c) => ({ kind: 'flare', x: c.x, y: c.y, taken: false })),
  ];

  const wispSpots = pickSpread(
    rng,
    maze.cells.filter((c) => (fromStart.get(`${c.x},${c.y}`) || 0) > spec.cols * 0.7),
    spec.wisps,
    taken,
  );
  const wisps = wispSpots.map((spot, i) => ({
    cell: { x: spot.x, y: spot.y },
    from: cellCenter(spot),
    to: cellCenter(spot),
    t: 1,
    speed: 0.55 + i * 0.09 + levelIndex * 0.05,
    phase: rng() * Math.PI * 2,
  }));

  const startPx = cellCenter(start);
  return {
    levelIndex,
    spec,
    maze,
    start,
    exit,
    solution,
    doors,
    pickups,
    wisps,
    player: { x: startPx.x, y: startPx.y, vx: 0, vy: 0, facing: 1, walkPhase: 0, moving: false },
    explored: new Set(),
    lastCell: { ...start },
    time: 0,
    steps: 0,
    oil: 100,
    keys: 0,
    flares: 1,
    shards: 0,
    flareUntil: 0,
    invulnerableUntil: 0,
    hurtFlash: 0,
    finished: false,
    rng,
  };
}

export function blockedDoorEdges(run) {
  const blocked = new Set();
  for (const door of run.doors) {
    if (!door.open) blocked.add(edgeKey(door.ax, door.ay, door.bx, door.by));
  }
  return blocked;
}

export function revealAround(run, cellX, cellY, radius) {
  for (let y = cellY - radius; y <= cellY + radius; y += 1) {
    for (let x = cellX - radius; x <= cellX + radius; x += 1) {
      if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) continue;
      if (Math.abs(x - cellX) + Math.abs(y - cellY) <= radius + 1) {
        run.explored.add(`${x},${y}`);
      }
    }
  }
}

export function mappedPercent(run) {
  return Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100);
}

export function scoreForRun(run) {
  const timeBonus = Math.max(0, Math.round((run.spec.oilSeconds - run.time) * 4));
  const stepBonus = Math.max(0, (run.spec.parSteps - run.steps) * 6);
  return 500 + timeBonus + stepBonus + run.shards * 150 + Math.round(run.oil) * 3;
}

export function starsForRun(run) {
  let stars = 1;
  if (run.steps <= run.spec.parSteps * 1.35) stars += 1;
  if (run.shards >= 2 && run.oil >= 25) stars += 1;
  return stars;
}
