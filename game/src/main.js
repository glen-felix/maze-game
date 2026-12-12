// Lanternfall — boot, the game loop, movement with wall collision, pickups,
// wisps, level flow, and the screenshot staging the maker used (?shot=...).

import { isMuted, setMuted, sounds } from './audio.js';
import { attachInput, clearPresses, consumePress, moveVector } from './input.js';
import { openNeighbours } from './maze.js';
import { cameraFor, drawGame, drawMinimap, solidRects } from './render.js';
import {
  CELL,
  LEVELS,
  blockedDoorEdges,
  cellCenter,
  createRun,
  mappedPercent,
  revealAround,
  scoreForRun,
  starsForRun,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const overlay = document.getElementById('overlay');
const toast = document.getElementById('toast');
const el = (id) => document.getElementById(id);

const SPEED = 215;
const RADIUS = 11;

const game = {
  mode: 'title',
  levelIndex: 0,
  seedBase: 20261212,
  run: null,
  totalScore: 0,
  totalTime: 0,
  totalSteps: 0,
  lastFrame: performance.now(),
  toastUntil: 0,
  stepSoundAt: 0,
};

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add('show');
  game.toastUntil = performance.now() + 2600;
}

function setObjective(text) {
  el('objective').textContent = text;
}

function showOverlay(html) {
  overlay.innerHTML = `<div class="card">${html}</div>`;
  overlay.classList.add('show');
  const button = overlay.querySelector('button');
  if (button) button.addEventListener('click', () => advance());
}

function hideOverlay() {
  overlay.classList.remove('show');
  overlay.innerHTML = '';
}

function startLevel(levelIndex) {
  game.levelIndex = levelIndex;
  game.run = createRun(levelIndex, game.seedBase);
  revealAround(game.run, game.run.start.x, game.run.start.y, 2);
  game.mode = 'playing';
  hideOverlay();
  setObjective(
    game.run.doors.length > 0
      ? 'Find the gold exit gate. A brass key in a dead end opens the locked shortcut.'
      : 'Find the gold exit gate before your lantern dies.',
  );
  updateHud();
}

function titleScreen() {
  game.mode = 'title';
  if (!game.run) {
    game.run = createRun(0, game.seedBase);
    revealAround(game.run, game.run.start.x, game.run.start.y, 3);
    // a partly-drawn map behind the title, so the promise reads at a glance
    for (const cell of game.run.solution.slice(0, 26)) revealAround(game.run, cell.x, cell.y, 1);
    const mid = game.run.solution[22] || game.run.start;
    const px = cellCenter(mid);
    game.run.player.x = px.x;
    game.run.player.y = px.y;
    game.run.time = 41.6;
    game.run.steps = 38;
    game.run.oil = 78;
  }
  showOverlay(`
    <h2>Lanternfall</h2>
    <p>Five dark mazes. One lantern. A blank map that fills in as you walk it.</p>
    <p>Reach the <strong>gold exit gate</strong> before the oil runs out. Dead ends hide
    brass keys, oil flasks, flares and star shards — and gloom wisps drink your light.</p>
    <p class="small">WASD / arrows or hold the mouse to walk · Space burns a flare ·
    every run is timed and step-counted</p>
    <button type="button">Light the lantern</button>
  `);
  updateHud();
}

function levelComplete() {
  const run = game.run;
  const score = scoreForRun(run);
  const stars = starsForRun(run);
  game.totalScore += score;
  game.totalTime += run.time;
  game.totalSteps += run.steps;
  sounds.finish();
  const last = game.levelIndex >= LEVELS.length - 1;
  game.mode = last ? 'victory' : 'complete';
  showOverlay(`
    <h2>${last ? 'The Heart is lit!' : 'Gate reached!'}</h2>
    <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <p>Level ${game.levelIndex + 1} · ${run.spec.name} — cleared in
    <strong>${formatTime(run.time)}</strong> over <strong>${run.steps} steps</strong>,
    with ${Math.round(run.oil)}% oil left and ${run.shards}/3 star shards.</p>
    <p class="small">Map filled ${mappedPercent(run)}% · level score ${score} ·
    total score ${game.totalScore}${last ? ` · all five mazes in ${formatTime(game.totalTime)} and ${game.totalSteps} steps` : ''}</p>
    <button type="button">${last ? 'Play again' : `Into level ${game.levelIndex + 2}: ${LEVELS[game.levelIndex + 1].name}`}</button>
  `);
  setObjective(last ? 'Every maze mapped. The lantern can rest.' : 'The next maze is bigger, darker, and hungrier.');
  updateHud();
}

function lanternDied() {
  sounds.dark();
  game.mode = 'dark';
  showOverlay(`
    <h2>The lantern died</h2>
    <p>The dark keeps this maze — for now. You mapped ${mappedPercent(game.run)}% of it
    in ${formatTime(game.run.time)} and ${game.run.steps} steps.</p>
    <p class="small">Oil flasks hide in dead ends. A flare reveals the map around you.
    Wisps cost oil when they touch you.</p>
    <button type="button">Relight and retry level ${game.levelIndex + 1}</button>
  `);
  updateHud();
}

function advance() {
  clearPresses();
  if (game.mode === 'title') {
    game.totalScore = 0;
    game.totalTime = 0;
    game.totalSteps = 0;
    startLevel(0);
  } else if (game.mode === 'complete') {
    startLevel(game.levelIndex + 1);
  } else if (game.mode === 'victory') {
    game.totalScore = 0;
    game.totalTime = 0;
    game.totalSteps = 0;
    startLevel(0);
  } else if (game.mode === 'dark') {
    startLevel(game.levelIndex);
  } else if (game.mode === 'paused') {
    game.mode = 'playing';
    hideOverlay();
  }
}

function circleHitsRect(x, y, rect) {
  const nearX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const nearY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - nearX;
  const dy = y - nearY;
  return dx * dx + dy * dy < RADIUS * RADIUS;
}

function tryMove(run, dx, dy) {
  const rects = solidRects(run);
  const player = run.player;
  const hits = (x, y) => rects.some((rect) => circleHitsRect(x, y, rect));
  let bumped = false;
  if (dx !== 0) {
    if (!hits(player.x + dx, player.y)) player.x += dx;
    else bumped = true;
  }
  if (dy !== 0) {
    if (!hits(player.x, player.y + dy)) player.y += dy;
    else bumped = true;
  }
  return bumped;
}

function playerCell(run) {
  return {
    x: Math.max(0, Math.min(run.maze.cols - 1, Math.floor(run.player.x / CELL))),
    y: Math.max(0, Math.min(run.maze.rows - 1, Math.floor(run.player.y / CELL))),
  };
}

function collectPickups(run) {
  const cell = playerCell(run);
  for (const pickup of run.pickups) {
    if (pickup.taken || pickup.x !== cell.x || pickup.y !== cell.y) continue;
    pickup.taken = true;
    if (pickup.kind === 'oil') {
      run.oil = Math.min(100, run.oil + 38);
      showToast('Oil flask — lantern refilled +38');
      sounds.pickup();
    } else if (pickup.kind === 'key') {
      run.keys += 1;
      showToast('Brass key — walk into the locked gate to open the shortcut');
      sounds.key();
    } else if (pickup.kind === 'flare') {
      run.flares += 1;
      showToast('Flare picked up — press Space for a wide reveal');
      sounds.pickup();
    } else {
      run.shards += 1;
      showToast(`Star shard ${run.shards}/3 — dead ends pay off`);
      sounds.key();
    }
  }
}

function tryOpenGate(run) {
  if (run.keys <= 0) return;
  const cell = playerCell(run);
  for (const door of run.doors) {
    if (door.open) continue;
    const beside =
      (cell.x === door.ax && cell.y === door.ay) || (cell.x === door.bx && cell.y === door.by);
    if (!beside) continue;
    const a = cellCenter({ x: door.ax, y: door.ay });
    const b = cellCenter({ x: door.bx, y: door.by });
    const gateX = (a.x + b.x) / 2;
    const gateY = (a.y + b.y) / 2;
    if (Math.hypot(run.player.x - gateX, run.player.y - gateY) < CELL * 0.85) {
      door.open = true;
      run.keys -= 1;
      showToast('The brass gate swings open — shortcut unlocked');
      sounds.gate();
    }
  }
}

function updateWisps(run, dt) {
  const blocked = blockedDoorEdges(run);
  for (const wisp of run.wisps) {
    wisp.t += dt * wisp.speed;
    if (wisp.t >= 1) {
      wisp.cell = {
        x: Math.floor(wisp.to.x / CELL),
        y: Math.floor(wisp.to.y / CELL),
      };
      const options = openNeighbours(run.maze, wisp.cell.x, wisp.cell.y, blocked);
      if (options.length > 0) {
        const player = playerCell(run);
        options.sort((a, b) => {
          const da = Math.abs(a.x - player.x) + Math.abs(a.y - player.y);
          const db = Math.abs(b.x - player.x) + Math.abs(b.y - player.y);
          return da - db;
        });
        const chase = run.rng() < 0.45;
        const next = chase ? options[0] : options[Math.floor(run.rng() * options.length)];
        wisp.from = { ...wisp.to };
        wisp.to = cellCenter(next);
        wisp.t = 0;
      } else {
        wisp.t = 1;
      }
    }
    const wx = wisp.from.x + (wisp.to.x - wisp.from.x) * Math.min(1, wisp.t);
    const wy = wisp.from.y + (wisp.to.y - wisp.from.y) * Math.min(1, wisp.t);
    const now = performance.now();
    if (
      Math.hypot(wx - run.player.x, wy - run.player.y) < 26 &&
      now > run.invulnerableUntil &&
      game.mode === 'playing'
    ) {
      run.oil = Math.max(0, run.oil - 13);
      run.invulnerableUntil = now + 1600;
      run.hurtFlash = 0.35;
      showToast('A gloom wisp drank your oil — −13');
      sounds.hurt();
    }
  }
}

function update(dt, now) {
  const run = game.run;
  if (!run) return;
  if (toast.classList.contains('show') && now > game.toastUntil) toast.classList.remove('show');
  run.hurtFlash = Math.max(0, run.hurtFlash - dt * 0.5);
  if (game.mode !== 'playing') return;

  run.time += dt;
  run.oil = Math.max(0, run.oil - (100 / run.spec.oilSeconds) * dt);
  if (run.oil <= 0) {
    lanternDied();
    return;
  }

  const cam = cameraFor(run, canvas.width, canvas.height);
  const vector = moveVector({ x: run.player.x - cam.x, y: run.player.y - cam.y });
  run.player.moving = vector.x !== 0 || vector.y !== 0;
  if (run.player.moving) {
    if (vector.x !== 0) run.player.facing = vector.x > 0 ? 1 : -1;
    const bumped = tryMove(run, vector.x * SPEED * dt, vector.y * SPEED * dt);
    run.player.walkPhase += dt * 11;
    if (bumped && now - game.stepSoundAt > 350) {
      sounds.bump();
      game.stepSoundAt = now;
    } else if (now - game.stepSoundAt > 300) {
      sounds.step();
      game.stepSoundAt = now;
    }
  }

  const cell = playerCell(run);
  if (cell.x !== run.lastCell.x || cell.y !== run.lastCell.y) {
    run.steps += 1;
    run.lastCell = cell;
  }
  revealAround(run, cell.x, cell.y, 2);
  collectPickups(run);
  tryOpenGate(run);
  updateWisps(run, dt);

  if (cell.x === run.exit.x && cell.y === run.exit.y) {
    const centre = cellCenter(run.exit);
    if (Math.hypot(run.player.x - centre.x, run.player.y - centre.y) < 24) {
      run.finished = true;
      levelComplete();
      return;
    }
  }
  updateHud();
}

function updateHud() {
  const run = game.run;
  if (!run) return;
  el('level-name').textContent = `Level ${game.levelIndex + 1} of ${LEVELS.length} · ${run.spec.name} · ${run.maze.cols}×${run.maze.rows}`;
  el('stat-time').textContent = formatTime(run.time);
  el('stat-steps').textContent = String(run.steps);
  el('stat-keys').textContent = String(run.keys);
  el('stat-flares').textContent = String(run.flares);
  el('stat-shards').textContent = `${run.shards}/3`;
  const oilFill = el('oil-fill');
  oilFill.style.width = `${run.oil}%`;
  oilFill.classList.toggle('low', run.oil < 28);
  const mapped = mappedPercent(run);
  el('map-percent').textContent = `Mapped ${mapped}%`;
  el('map-fill').style.width = `${mapped}%`;
  el('score-line').textContent = `Score ${game.totalScore}`;
}

function handleActionKeys() {
  if (consumePress('KeyM')) {
    setMuted(!isMuted());
    showToast(isMuted() ? 'Sound off' : 'Sound on');
  }
  if (game.mode === 'playing') {
    if (consumePress('Space')) {
      const run = game.run;
      if (run.flares > 0) {
        run.flares -= 1;
        run.flareUntil = performance.now() + 5200;
        const cell = playerCell(run);
        revealAround(run, cell.x, cell.y, 6);
        showToast('Flare away — the map drinks in the light');
        sounds.flare();
        updateHud();
      } else {
        showToast('No flares left — teal pickups in dead ends restock them');
      }
    }
    if (consumePress('KeyP')) {
      game.mode = 'paused';
      showOverlay('<h2>Paused</h2><p>The lantern waits, and so does the dark.</p><button type="button">Keep walking</button>');
    }
    if (consumePress('KeyR')) startLevel(game.levelIndex);
  } else if (consumePress('Enter') || consumePress('Space')) {
    advance();
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - game.lastFrame) / 1000);
  game.lastFrame = now;
  handleActionKeys();
  update(dt, now);
  if (game.run) {
    drawGame(ctx, game.run, now);
    drawMinimap(minimapCtx, game.run, now);
  }
  requestAnimationFrame(frame);
}

// Screenshot staging: deterministic, real game states the maker captured.
// ?shot=cover | flare | complete | title
function stageShot(name) {
  if (name === 'title') {
    titleScreen();
    return;
  }
  if (name === 'complete') {
    startLevel(1);
    const run = game.run;
    for (const cell of run.solution) revealAround(run, cell.x, cell.y, 2);
    const exitPx = cellCenter(run.exit);
    run.player.x = exitPx.x;
    run.player.y = exitPx.y;
    run.time = 96.4;
    run.steps = 121;
    run.oil = 57;
    run.shards = 2;
    run.keys = 1;
    game.totalScore = 1840;
    levelComplete();
    return;
  }
  const level = name === 'flare' ? 2 : 1;
  startLevel(level);
  const run = game.run;
  const path = run.solution;
  let at = Math.floor(path.length * (name === 'flare' ? 0.52 : 0.68));
  if (name === 'cover') {
    // stand where the gold exit gate itself is in frame, late in the run
    for (let i = path.length - 4; i > path.length * 0.4; i -= 1) {
      if (path[i].x >= run.maze.cols - 10 && path[i].x <= run.maze.cols - 5 && path[i].y >= 3 && path[i].y <= 8) { at = i; break; }
    }
  }
  for (const cell of path.slice(0, at + 1)) revealAround(run, cell.x, cell.y, 2);
  // a few honest wrong turns on the map, the way a real run looks
  for (const cell of path.slice(4, at, 3)) revealAround(run, Math.max(0, cell.x - 3), cell.y, 2);
  const here = cellCenter(path[at]);
  run.player.x = here.x;
  run.player.y = here.y;
  run.player.facing = 1;
  run.lastCell = { ...path[at] };
  run.time = name === 'flare' ? 88.2 : 63.7;
  run.steps = name === 'flare' ? 104 : 79;
  run.oil = name === 'flare' ? 64 : 72;
  run.keys = 1;
  run.shards = name === 'flare' ? 2 : 1;
  run.flares = name === 'flare' ? 0 : 2;
  game.totalScore = 1240;
  if (name === 'flare') {
    run.flareUntil = performance.now() + 60000;
    revealAround(run, path[at].x, path[at].y, 6);
    showToast('Flare away — the map drinks in the light');
  } else {
    showToast('Brass key — walk into the locked gate to open the shortcut');
  }
  updateHud();
}

attachInput(canvas, null);
const params = new URLSearchParams(window.location.search);
if (params.has('seed')) game.seedBase = Number(params.get('seed')) || game.seedBase;
if (params.has('shot')) stageShot(params.get('shot'));
else titleScreen();
updateHud();
requestAnimationFrame(frame);

// Exposed for the maker's headless playtest; harmless in normal play.
window.__lanternfall = { game, startLevel, advance, playerCell };
