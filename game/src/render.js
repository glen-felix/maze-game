// Rendering: stone corridors lit by a swinging lantern, fog beyond its
// reach, a gold exit beacon, and the parchment minimap that fills as you walk.

import { CELL, cellCenter } from './world.js';

const WALL = 12;

export function cameraFor(run, viewW, viewH) {
  const worldW = run.maze.cols * CELL;
  const worldH = run.maze.rows * CELL;
  const clampAxis = (value, world, view) => {
    if (world <= view) return (world - view) / 2;
    return Math.max(0, Math.min(world - view, value));
  };
  return {
    x: clampAxis(run.player.x - viewW / 2, worldW, viewW),
    y: clampAxis(run.player.y - viewH / 2, worldH, viewH),
  };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawFloor(ctx, run, cam, viewW, viewH) {
  const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1);
  const x1 = Math.min(run.maze.cols - 1, Math.ceil((cam.x + viewW) / CELL) + 1);
  const y1 = Math.min(run.maze.rows - 1, Math.ceil((cam.y + viewH) / CELL) + 1);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x * CELL - cam.x;
      const py = y * CELL - cam.y;
      const shade = hash2(x, y);
      const base = (x + y) % 2 === 0 ? [76, 84, 92] : [66, 74, 84];
      const lift = Math.floor(shade * 12);
      ctx.fillStyle = `rgb(${base[0] + lift},${base[1] + lift},${base[2] + lift})`;
      ctx.fillRect(px, py, CELL, CELL);
      ctx.strokeStyle = 'rgba(12,16,22,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      if (shade > 0.72) {
        ctx.fillStyle = 'rgba(96,150,104,0.35)';
        ctx.beginPath();
        ctx.ellipse(px + 10 + shade * 24, py + 34, 7, 3.5, shade, 0, Math.PI * 2);
        ctx.fill();
      }
      if (shade < 0.18) {
        ctx.strokeStyle = 'rgba(20,24,30,0.6)';
        ctx.beginPath();
        ctx.moveTo(px + 8, py + 38);
        ctx.lineTo(px + 20, py + 26);
        ctx.lineTo(px + 30, py + 30);
        ctx.stroke();
      }
    }
  }
}

function wallRects(run) {
  const rects = [];
  for (const cell of run.maze.cells) {
    const px = cell.x * CELL;
    const py = cell.y * CELL;
    if (cell.walls[0]) rects.push({ x: px - WALL / 2, y: py - WALL / 2, w: CELL + WALL, h: WALL });
    if (cell.walls[3]) rects.push({ x: px - WALL / 2, y: py - WALL / 2, w: WALL, h: CELL + WALL });
    if (cell.y === run.maze.rows - 1 && cell.walls[2]) {
      rects.push({ x: px - WALL / 2, y: py + CELL - WALL / 2, w: CELL + WALL, h: WALL });
    }
    if (cell.x === run.maze.cols - 1 && cell.walls[1]) {
      rects.push({ x: px + CELL - WALL / 2, y: py - WALL / 2, w: WALL, h: CELL + WALL });
    }
  }
  return rects;
}

export function solidRects(run) {
  const rects = wallRects(run);
  for (const door of run.doors) {
    if (door.open) continue;
    rects.push(doorRect(door));
  }
  return rects;
}

export function doorRect(door) {
  const a = cellCenter({ x: door.ax, y: door.ay });
  const b = cellCenter({ x: door.bx, y: door.by });
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  if (door.ax === door.bx) return { x: mx - CELL / 2, y: my - WALL / 2 - 2, w: CELL, h: WALL + 4 };
  return { x: mx - WALL / 2 - 2, y: my - CELL / 2, w: WALL + 4, h: CELL };
}

function drawWalls(ctx, run, cam) {
  for (const rect of wallRects(run)) {
    const px = rect.x - cam.x;
    const py = rect.y - cam.y;
    if (px + rect.w < -20 || py + rect.h < -20 || px > 920 || py > 640) continue;
    const grad = ctx.createLinearGradient(px, py, px, py + rect.h);
    grad.addColorStop(0, '#a0845e');
    grad.addColorStop(0.35, '#7a6447');
    grad.addColorStop(1, '#46351f');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, rect.w, rect.h);
    ctx.fillStyle = 'rgba(255,226,170,0.28)';
    if (rect.w > rect.h) ctx.fillRect(px, py, rect.w, 2);
    else ctx.fillRect(px, py, 2, rect.h);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    if (rect.w > rect.h) ctx.fillRect(px, py + rect.h - 2, rect.w, 2);
    else ctx.fillRect(px + rect.w - 2, py, 2, rect.h);
  }
}

function drawGate(ctx, run, cam, now) {
  for (const door of run.doors) {
    const rect = doorRect(door);
    const px = rect.x - cam.x;
    const py = rect.y - cam.y;
    ctx.save();
    if (door.open) {
      ctx.strokeStyle = 'rgba(217,164,65,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, rect.w - 4, rect.h - 4);
    } else {
      ctx.fillStyle = '#3a2c18';
      ctx.fillRect(px, py, rect.w, rect.h);
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 2.5;
      const horizontal = rect.w > rect.h;
      const bars = 5;
      for (let i = 0; i < bars; i += 1) {
        ctx.beginPath();
        if (horizontal) {
          const bx = px + ((i + 0.5) / bars) * rect.w;
          ctx.moveTo(bx, py + 1);
          ctx.lineTo(bx, py + rect.h - 1);
        } else {
          const by = py + ((i + 0.5) / bars) * rect.h;
          ctx.moveTo(px + 1, by);
          ctx.lineTo(px + rect.w - 1, by);
        }
        ctx.stroke();
      }
      const cx = px + rect.w / 2;
      const cy = py + rect.h / 2;
      const pulse = 1 + Math.sin(now / 300) * 0.08;
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.arc(cx, cy, 8 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a3410';
      ctx.beginPath();
      ctx.arc(cx, cy - 1.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 1.4, cy, 2.8, 5.5);
    }
    ctx.restore();
  }
}

function drawPickup(ctx, pickup, cam, now) {
  const centre = cellCenter(pickup);
  const px = centre.x - cam.x;
  const py = centre.y - cam.y + Math.sin(now / 420 + pickup.x * 1.7 + pickup.y) * 3;
  ctx.save();
  ctx.translate(px, py);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
  const colours = { key: '255,200,87', oil: '255,140,66', flare: '87,199,184', shard: '160,220,255' };
  glow.addColorStop(0, `rgba(${colours[pickup.kind]},0.55)`);
  glow.addColorStop(1, `rgba(${colours[pickup.kind]},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-26, -26, 52, 52);
  if (pickup.kind === 'oil') {
    ctx.fillStyle = '#8a4a1e';
    ctx.fillRect(-6, -8, 12, 17);
    ctx.fillStyle = '#c97b35';
    ctx.fillRect(-6, -8, 12, 5);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(-2.5, -13, 5, 5);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(0, 1, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (pickup.kind === 'key') {
    ctx.strokeStyle = '#ffc857';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(-6, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(13, 0);
    ctx.moveTo(9, 0);
    ctx.lineTo(9, 6);
    ctx.moveTo(13, 0);
    ctx.lineTo(13, 7);
    ctx.stroke();
  } else if (pickup.kind === 'flare') {
    ctx.fillStyle = '#1f6f63';
    ctx.fillRect(-4, -4, 8, 15);
    ctx.fillStyle = '#57c7b8';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(5, -4);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eafffa';
    ctx.beginPath();
    ctx.arc(0, -8, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#bfe9ff';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(5, -3);
    ctx.lineTo(13, -3);
    ctx.lineTo(6.5, 2.5);
    ctx.lineTo(9, 12);
    ctx.lineTo(0, 6);
    ctx.lineTo(-9, 12);
    ctx.lineTo(-6.5, 2.5);
    ctx.lineTo(-13, -3);
    ctx.lineTo(-5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5aa7d6';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawExit(ctx, run, cam, now) {
  const centre = cellCenter(run.exit);
  const px = centre.x - cam.x;
  const py = centre.y - cam.y;
  ctx.save();
  const beam = ctx.createLinearGradient(px, py - 130, px, py + 24);
  beam.addColorStop(0, 'rgba(255,200,87,0)');
  beam.addColorStop(1, 'rgba(255,200,87,0.4)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(px - 7, py + 20);
  ctx.lineTo(px + 7, py + 20);
  ctx.lineTo(px + 30, py - 130);
  ctx.lineTo(px - 30, py - 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c2114';
  ctx.strokeStyle = '#ffc857';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px - 17, py + 21);
  ctx.lineTo(px - 17, py - 6);
  ctx.quadraticCurveTo(px, py - 27, px + 17, py - 6);
  ctx.lineTo(px + 17, py + 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const inner = ctx.createRadialGradient(px, py + 4, 2, px, py + 4, 20);
  inner.addColorStop(0, '#fff7d6');
  inner.addColorStop(0.55, '#ffc857');
  inner.addColorStop(1, 'rgba(255,140,66,0.15)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(px - 11, py + 20);
  ctx.lineTo(px - 11, py - 4);
  ctx.quadraticCurveTo(px, py - 19, px + 11, py - 4);
  ctx.lineTo(px + 11, py + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', px, py - 34 + Math.sin(now / 500) * 2);
  ctx.restore();
}

function drawWisp(ctx, wisp, cam, now) {
  const t = Math.min(1, wisp.t);
  const x = wisp.from.x + (wisp.to.x - wisp.from.x) * t - cam.x;
  const y = wisp.from.y + (wisp.to.y - wisp.from.y) * t - cam.y + Math.sin(now / 260 + wisp.phase) * 4;
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  glow.addColorStop(0, 'rgba(143,216,255,0.75)');
  glow.addColorStop(1, 'rgba(74,163,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-34, -34, 68, 68);
  ctx.fillStyle = 'rgba(190,232,255,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.quadraticCurveTo(11, -4, 8, 7);
  ctx.quadraticCurveTo(4, 15, 0, 9);
  ctx.quadraticCurveTo(-4, 16, -8, 7);
  ctx.quadraticCurveTo(-11, -4, 0, -15);
  ctx.fill();
  ctx.fillStyle = '#123a5e';
  ctx.beginPath();
  ctx.arc(-3.4, -3, 1.9, 0, Math.PI * 2);
  ctx.arc(3.4, -3, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExplorer(ctx, run, cam, now) {
  const p = run.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(now / 600) * 1.2;
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(p.facing * 1.3, 1.3);
  // cloak
  ctx.fillStyle = '#35a58c';
  ctx.beginPath();
  ctx.moveTo(0, -16 - bob);
  ctx.quadraticCurveTo(12, -8 - bob, 10, 13);
  ctx.quadraticCurveTo(0, 17, -10, 13);
  ctx.quadraticCurveTo(-12, -8 - bob, 0, -16 - bob);
  ctx.fill();
  ctx.fillStyle = '#24584e';
  ctx.beginPath();
  ctx.moveTo(0, -16 - bob);
  ctx.quadraticCurveTo(12, -8 - bob, 10, 13);
  ctx.quadraticCurveTo(4, 15, 2, 4);
  ctx.quadraticCurveTo(3, -8 - bob, 0, -16 - bob);
  ctx.fill();
  // hood and face
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(1, -11 - bob, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d4a41';
  ctx.beginPath();
  ctx.arc(0, -13 - bob, 8.4, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(8, -8 - bob, 5, -6 - bob);
  ctx.quadraticCurveTo(0, -10 - bob, -5, -6 - bob);
  ctx.quadraticCurveTo(-8, -8 - bob, -8.4, -13 - bob);
  ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(3.6, -11 - bob, 1.15, 0, Math.PI * 2);
  ctx.fill();
  // scarf
  ctx.fillStyle = '#ffc857';
  ctx.fillRect(-5, -5 - bob, 11, 3.6);
  // arm holding the lantern out front
  const swing = p.moving ? Math.sin(p.walkPhase) * 3 : Math.sin(now / 500) * 1.6;
  ctx.strokeStyle = '#24584e';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(5, -2 - bob);
  ctx.lineTo(14, 3 + swing * 0.4);
  ctx.stroke();
  ctx.translate(16, 7 + swing * 0.4);
  ctx.strokeStyle = '#6e532f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -1);
  ctx.stroke();
  ctx.fillStyle = '#3a2c18';
  ctx.fillRect(-5, -1, 10, 13);
  const flame = ctx.createRadialGradient(0, 5, 1, 0, 5, 8);
  flame.addColorStop(0, '#fff7d6');
  flame.addColorStop(0.6, '#ffc857');
  flame.addColorStop(1, '#ff8c42');
  ctx.fillStyle = flame;
  ctx.fillRect(-3.4, 1, 6.8, 9);
  ctx.restore();
}

function drawFog(ctx, run, cam, viewW, viewH, now) {
  const p = run.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  const flaring = now < run.flareUntil;
  const oilFactor = 0.55 + (run.oil / 100) * 0.45;
  const flicker = 1 + Math.sin(now / 90) * 0.012 + Math.sin(now / 37) * 0.008;
  const radius = (flaring ? 620 : 430) * oilFactor * flicker;
  const fog = ctx.createRadialGradient(px, py, radius * 0.32, px, py, radius);
  fog.addColorStop(0, 'rgba(4,6,12,0)');
  fog.addColorStop(0.62, 'rgba(4,6,12,0.18)');
  fog.addColorStop(0.86, 'rgba(4,6,12,0.62)');
  fog.addColorStop(1, 'rgba(3,4,10,0.88)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, viewW, viewH);
  const warm = ctx.createRadialGradient(px, py, 10, px, py, radius * 0.85);
  warm.addColorStop(0, 'rgba(255,190,90,0.30)');
  warm.addColorStop(0.5, 'rgba(255,150,60,0.12)');
  warm.addColorStop(1, 'rgba(255,140,66,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, viewW, viewH);
  if (run.hurtFlash > 0) {
    ctx.fillStyle = `rgba(120,190,255,${Math.min(0.35, run.hurtFlash)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}

function drawFireflies(ctx, run, cam, now) {
  ctx.save();
  for (let i = 0; i < 26; i += 1) {
    const seedX = hash2(i, 7) * run.maze.cols * CELL;
    const seedY = hash2(i, 13) * run.maze.rows * CELL;
    const x = seedX + Math.sin(now / 1400 + i * 2.1) * 26 - cam.x;
    const y = seedY + Math.cos(now / 1700 + i * 1.3) * 20 - cam.y;
    if (x < 0 || y < 0 || x > 880 || y > 600) continue;
    const alpha = 0.25 + 0.55 * Math.abs(Math.sin(now / 700 + i));
    ctx.fillStyle = `rgba(255,220,140,${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawGame(ctx, run, now) {
  const viewW = ctx.canvas.width;
  const viewH = ctx.canvas.height;
  const cam = cameraFor(run, viewW, viewH);
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, viewW, viewH);
  drawFloor(ctx, run, cam, viewW, viewH);
  // start marker: a worn rug where you entered
  const start = cellCenter(run.start);
  ctx.fillStyle = 'rgba(46,111,99,0.55)';
  ctx.beginPath();
  ctx.ellipse(start.x - cam.x, start.y - cam.y, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('START', start.x - cam.x, start.y - cam.y + 3.5);
  for (const pickup of run.pickups) {
    if (!pickup.taken) drawPickup(ctx, pickup, cam, now);
  }
  drawWalls(ctx, run, cam);
  drawGate(ctx, run, cam, now);
  drawExit(ctx, run, cam, now);
  for (const wisp of run.wisps) drawWisp(ctx, wisp, cam, now);
  drawExplorer(ctx, run, cam, now);
  drawFog(ctx, run, cam, viewW, viewH, now);
  drawFireflies(ctx, run, cam, now);
  // the exit beacon stays findable through the dark
  const exit = cellCenter(run.exit);
  const ex = exit.x - cam.x;
  const ey = exit.y - cam.y;
  if (ex > -40 && ex < viewW + 40 && ey > -60 && ey < viewH + 40) {
    const beacon = ctx.createRadialGradient(ex, ey, 2, ex, ey, 54);
    beacon.addColorStop(0, 'rgba(255,220,140,0.5)');
    beacon.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = beacon;
    ctx.fillRect(ex - 54, ey - 54, 108, 108);
  } else {
    // off-screen exit marker: a gold diamond pinned to the screen edge,
    // pointing the way out through the dark
    const mx = Math.max(34, Math.min(viewW - 34, ex));
    const my = Math.max(34, Math.min(viewH - 34, ey));
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffc857';
    ctx.strokeStyle = '#7a5410';
    ctx.lineWidth = 2;
    const s = 17 + Math.sin(now / 320) * 2;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
    ctx.fillStyle = '#ffe9b8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', mx, my + 30);
  }
  return cam;
}

export function drawMinimap(ctx, run, now) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#171008';
  ctx.fillRect(0, 0, w, h);
  const pad = 8;
  const cellW = (w - pad * 2) / run.maze.cols;
  const cellH = (h - pad * 2) / run.maze.rows;
  const cell = Math.min(cellW, cellH);
  const ox = (w - cell * run.maze.cols) / 2;
  const oy = (h - cell * run.maze.rows) / 2;
  for (const c of run.maze.cells) {
    const px = ox + c.x * cell;
    const py = oy + c.y * cell;
    if (run.explored.has(`${c.x},${c.y}`)) {
      ctx.fillStyle = (c.x + c.y) % 2 === 0 ? '#e8d5a8' : '#dec794';
      ctx.fillRect(px, py, cell, cell);
      ctx.strokeStyle = '#4a3418';
      ctx.lineWidth = Math.max(1.4, cell * 0.22);
      ctx.beginPath();
      if (c.walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (c.walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (c.walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (c.walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      ctx.stroke();
    } else {
      ctx.fillStyle = '#241809';
      ctx.fillRect(px, py, cell, cell);
      ctx.fillStyle = 'rgba(232,213,168,0.10)';
      ctx.fillRect(px + cell * 0.42, py + cell * 0.42, 1.6, 1.6);
    }
  }
  for (const pickup of run.pickups) {
    if (pickup.taken || !run.explored.has(`${pickup.x},${pickup.y}`)) continue;
    const colours = { key: '#b97e14', oil: '#d96a25', flare: '#1f8a7a', shard: '#3d8fc4' };
    ctx.fillStyle = colours[pickup.kind];
    ctx.beginPath();
    ctx.arc(ox + (pickup.x + 0.5) * cell, oy + (pickup.y + 0.5) * cell, Math.max(2.2, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const door of run.doors) {
    if (door.open) continue;
    const mx = ox + ((door.ax + door.bx) / 2 + 0.5) * cell;
    const my = oy + ((door.ay + door.by) / 2 + 0.5) * cell;
    ctx.fillStyle = '#b97e14';
    ctx.fillRect(mx - 3, my - 3, 6, 6);
  }
  // exit: always marked, the one promise the map makes
  const ex = ox + (run.exit.x + 0.5) * cell;
  const ey = oy + (run.exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(now / 320) * 0.18;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffc857';
  ctx.strokeStyle = '#7a5410';
  ctx.lineWidth = 1.4;
  const s = Math.max(4.5, cell * 0.42) * pulse;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  const px = ox + (run.player.x / CELL) * cell;
  const py = oy + (run.player.y / CELL) * cell;
  ctx.fillStyle = 'rgba(255,180,70,0.35)';
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.strokeStyle = '#7a5410';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
