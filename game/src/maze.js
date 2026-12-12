// Maze generation: a seeded recursive backtracker, braided with a few loops
// so a wrong turn can still recover — at the cost of lantern oil.

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 }, // north
  { dx: 1, dy: 0, wall: 1, opposite: 3 }, // east
  { dx: 0, dy: 1, wall: 2, opposite: 0 }, // south
  { dx: -1, dy: 0, wall: 3, opposite: 1 }, // west
];

export function makeRng(seed) {
  let state = seed >>> 0 || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function generateMaze(cols, rows, seed, loopCount) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const maze = { cols, rows, cells, loops: [] };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (inBounds(maze, nx, ny) && !cells[cellIndex(maze, nx, ny)].visited) {
        options.push(dir);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = cells[cellIndex(maze, current.x + dir.dx, current.y + dir.dy)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid: knock through a few extra walls. Those openings become the
  // shortcuts a brass key can lock, and the loops a wisp patrols.
  let knocked = 0;
  let guard = 0;
  while (knocked < loopCount && guard < loopCount * 60) {
    guard += 1;
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (!inBounds(maze, nx, ny) || !cell.walls[dir.wall]) continue;
    const neighbour = cells[cellIndex(maze, nx, ny)];
    cell.walls[dir.wall] = false;
    neighbour.walls[dir.opposite] = false;
    maze.loops.push({ ax: cell.x, ay: cell.y, bx: nx, by: ny });
    knocked += 1;
  }
  for (const cell of cells) cell.visited = false;
  return maze;
}

export function openNeighbours(maze, x, y, blockedEdges) {
  const cell = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (blockedEdges && blockedEdges.has(edgeKey(x, y, nx, ny))) continue;
    out.push({ x: nx, y: ny });
  }
  return out;
}

export function edgeKey(ax, ay, bx, by) {
  return ax < bx || (ax === bx && ay < by) ? `${ax},${ay}|${bx},${by}` : `${bx},${by}|${ax},${ay}`;
}

export function solveMaze(maze, start, goal, blockedEdges) {
  const cameFrom = new Map();
  const queue = [start];
  const seen = new Set([`${start.x},${start.y}`]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) {
      const path = [current];
      let key = `${current.x},${current.y}`;
      while (cameFrom.has(key)) {
        const prev = cameFrom.get(key);
        path.push(prev);
        key = `${prev.x},${prev.y}`;
      }
      return path.reverse();
    }
    for (const next of openNeighbours(maze, current.x, current.y, blockedEdges)) {
      const key = `${next.x},${next.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cameFrom.set(key, current);
      queue.push(next);
    }
  }
  return [];
}

export function distanceField(maze, from, blockedEdges) {
  const dist = new Map([[`${from.x},${from.y}`, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift();
    const d = dist.get(`${current.x},${current.y}`);
    for (const next of openNeighbours(maze, current.x, current.y, blockedEdges)) {
      const key = `${next.x},${next.y}`;
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push(next);
    }
  }
  return dist;
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => cell.walls.filter(Boolean).length === 3);
}
