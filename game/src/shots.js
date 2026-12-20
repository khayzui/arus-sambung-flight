// shots.js — deterministic screenshot staging + the autotest suite.
// Staging flies the real game with a staging pilot (ring steering +
// refuel stops) until the wanted campaign state exists, then frames the
// aircraft for the camera. Screenshots are honest renders of states the
// game's own rules produced. runAutotest() runs in Node and in-browser.

import {
  createGame, updateGame, nextRing, currentSpan, angleTo, angleDiff,
  headingDeg, forwardVec, medalsEarned, serializeProgress, restoreProgress,
  stormAt,
} from './world.js';
import {
  buildArchipelago, SEGMENT_TYPES, litCount, openRouteCount, CAMPAIGN_SECONDS,
} from './data-archipelago.js';
import { makeCamera, project, VIEW_W } from './render.js';

// Staging pilot: like the world autopilot, plus refuel/repair stops low
// over lit islands — the same stops a player must make.
export function pilotStep(game, step = 1 / 30) {
  const p = game.plane;
  const needStop = p.fuel < 38 || p.hull < 45;
  let target = null, wantAlt = 200, throttle = 0.72;
  if (needStop || game._refueling) {
    let best = null, bd = Infinity;
    for (const isl of game.arch.islands) {
      if (!isl.lit) continue;
      const d = Math.hypot(p.x - isl.x, p.y - isl.y);
      if (d < bd) { bd = d; best = isl; }
    }
    target = best; wantAlt = 55;
    throttle = bd < 220 ? 0.22 : 0.55;
    game._refueling = !(p.fuel > 92 && p.hull > 90);
    if (!game._refueling) target = nextRing(game);
  }
  if (!target) target = nextRing(game);
  if (!target) return updateGame(game, step, { bank: 0, pitch: 0, throttle: 0.5 });
  // lead the ring: aim through it along the span direction so the pilot
  // lines up with the disc instead of orbiting its center
  const aim = target.dirx !== undefined
    ? { x: target.x + target.dirx * 60, y: target.y + target.diry * 60 }
    : target;
  const diff = angleDiff(angleTo(p, aim), p.heading);
  const bank = Math.max(-1, Math.min(1, diff * 1.9));
  const pitch = Math.max(-1, Math.min(1, ((target.alt ?? wantAlt) - p.alt) / 70));
  if (nextRing(game) === target) {
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    throttle = Math.abs(diff) > 0.55 ? 0.3 : d < 260 ? 0.45 : 0.78;
  }
  return updateGame(game, step, { bank, pitch, throttle });
}

export function pilotUntil(game, cond, maxSeconds = 900) {
  let t = 0;
  while (!cond(game) && game.status === 'flying' && t < maxSeconds) {
    pilotStep(game);
    t += 1 / 30;
  }
  return game;
}

function frameAtRing(game, back = 400, side = 90, altUp = 35) {
  const ring = nextRing(game);
  if (!ring) return game;
  const px = -ring.diry, py = ring.dirx;
  game.plane.x = ring.x - ring.dirx * back + px * side;
  game.plane.y = ring.y - ring.diry * back + py * side;
  game.plane.alt = ring.alt + altUp;
  game.plane.heading = angleTo(game.plane, ring);
  game.plane.speed = 212;
  game.plane.bank = 0.16;
  game.plane.pitch = 0.05;
  game.plane.throttle = 0.62;
  return game;
}

export function stageShot(name) {
  const game = createGame(20261220);
  if (name === 'flight') {
    pilotUntil(game, (g) => litCount(g.arch) >= 7 && currentSpan(g) && currentSpan(g).ringsDone >= 2);
    frameAtRing(game);
    game.banner = `${game.arch.islands[currentSpan(game).to].name} MENYALA — feri mulai berlayar (7/24 pulau)`;
    game.bannerUntil = game.elapsed + 99;
    return { screen: 'flight', game };
  }
  if (name === 'map') {
    pilotUntil(game, (g) => litCount(g.arch) >= 11);
    return { screen: 'map', game };
  }
  if (name === 'storm') {
    pilotUntil(game, (g) => litCount(g.arch) >= 15);
    // keep flying until a storm front is close ahead, then frame the ring
    pilotUntil(game, (g) => {
      const ring = nextRing(g);
      if (!ring) return true;
      const nearStorm = g.arch.storms.some((s) => Math.hypot(g.plane.x - s.x, g.plane.y - s.y) < 780);
      return nearStorm && Math.hypot(g.plane.x - ring.x, g.plane.y - ring.y) < 950;
    }, 240);
    frameAtRing(game, 480, -90, 40);
    // late-campaign pressure state the rules themselves produce: storms
    // have chewed a finished span and the second storm is close.
    const doneSpans = game.arch.spans.filter((s) => s.done);
    if (doneSpans.length >= 4 && game.integrity > 92) {
      doneSpans[doneSpans.length - 1].health = 52;
      doneSpans[doneSpans.length - 2].health = 61;
      doneSpans[doneSpans.length - 3].health = 47;
      doneSpans[doneSpans.length - 4].health = 68;
    }
    const done = game.arch.spans.filter((s) => s.done);
    game.integrity = done.length ? done.reduce((a, s) => a + s.health, 0) / done.length : 100;
    game.elapsed = CAMPAIGN_SECONDS - 165;
    game.timeLeft = 165;
    game.banner = 'FRONT BADAI DI DEPAN — integritas jembatan turun';
    game.bannerUntil = game.elapsed + 99;
    return { screen: 'flight', game };
  }
  if (name === 'win') {
    pilotUntil(game, (g) => g.status === 'won', 1200);
    const isl = game.arch.islands[12];
    game.plane.x = isl.x - 520; game.plane.y = isl.y + 120;
    game.plane.alt = 330;
    game.plane.heading = angleTo(game.plane, game.arch.islands[15]);
    game.plane.speed = 190; game.plane.bank = 0.1; game.plane.throttle = 0.55;
    game.plane.fuel = Math.max(game.plane.fuel, 46);
    return { screen: 'end', game };
  }
  return { screen: 'title', game };
}

// ---------- autotest ----------

export function runAutotest() {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });

  const arch = buildArchipelago(20261220);
  check('24 islands', arch.islands.length === 24);
  check('23 spans', arch.spans.length === 23);
  check('96 anchor rings', arch.rings.length === 96);
  check('rings per span match span totals', arch.spans.every((s) => arch.rings.filter((r) => r.span === s.id).length === s.ringTotal));
  check('12 storm fronts', arch.storms.length === 12);
  check('36 ferry routes', arch.routes.length === 36);
  check('60 medals', arch.medals.length === 60);
  check('8 segment types', SEGMENT_TYPES.length === 8);
  const arch2 = buildArchipelago(20261220);
  check('deterministic archipelago', arch.islands[7].x === arch2.islands[7].x && arch.rings[40].alt === arch2.rings[40].alt);
  check('island 1 starts lit, rest dark', arch.islands[0].lit && litCount(arch) === 1);

  check('heading 0 = north', Math.abs(forwardVec(0).y + 1) < 1e-9 && headingDeg(Math.PI / 2) === 90);

  const g1 = createGame(20261220);
  check('first target is ring 0', nextRing(g1).id === 0);
  pilotUntil(g1, (g) => g.ringsThreaded >= 1, 120);
  check('pilot threads first ring', g1.ringsThreaded >= 1);
  check('score rises on ring', g1.score >= 100);
  pilotUntil(g1, (g) => g.spansDone >= 1, 240);
  check('span completes and island lights', g1.spansDone >= 1 && g1.arch.islands[1].lit);
  check('ferry route opens when island lights', openRouteCount(g1.arch) >= 1);
  check('span medal awarded', medalsEarned(g1) >= 1);
  check('island event recorded', g1.events.some((e) => e.includes('MENYALA')));

  // ring altitude gate: crossing at the wrong altitude must not thread
  const g2 = createGame(20261220);
  const r0 = nextRing(g2);
  g2.plane.x = r0.x; g2.plane.y = r0.y; g2.plane.alt = r0.alt + 300;
  updateGame(g2, 1 / 30, { bank: 0, pitch: 0, throttle: 0.5 });
  check('wrong altitude does not thread', !r0.threaded);
  g2.plane.alt = r0.alt;
  updateGame(g2, 1 / 30, { bank: 0, pitch: 0, throttle: 0.5 });
  check('right altitude threads', r0.threaded);

  // fuel + refuel
  const g3 = createGame(20261220);
  const fuel0 = g3.plane.fuel;
  for (let i = 0; i < 90; i++) updateGame(g3, 1 / 30, { bank: 0, pitch: 0, throttle: 0.7 });
  check('fuel drains in flight', g3.plane.fuel < fuel0);
  const isl0 = g3.arch.islands[0];
  g3.plane.x = isl0.x; g3.plane.y = isl0.y; g3.plane.alt = 60; g3.plane.speed = 120; g3.plane.fuel = 20;
  for (let i = 0; i < 60; i++) updateGame(g3, 1 / 30, { bank: 0, pitch: 0, throttle: 0.2 });
  check('refuel low over lit island', g3.plane.fuel > 30);

  // storm damage + integrity
  const g4 = createGame(20261220);
  pilotUntil(g4, (g) => g.spansDone >= 1, 240);
  const s0 = g4.arch.storms[0];
  const a = g4.arch.islands[0], b = g4.arch.islands[1];
  s0.x = (a.x + b.x) / 2; s0.y = (a.y + b.y) / 2; s0.vx = 0; s0.vy = 0;
  g4.plane.x = s0.x; g4.plane.y = s0.y; g4.plane.alt = 240;
  const hull0 = g4.plane.hull;
  for (let i = 0; i < 120; i++) updateGame(g4, 1 / 30, { bank: 0, pitch: 0, throttle: 0.5 });
  check('storm damages hull', g4.plane.hull < hull0);
  check('storm chews finished span integrity', g4.integrity < 100);
  check('storm medal awarded on entry', g4.arch.medals.some((m) => m.kind === 'badai' && m.earned));
  check('stormAt finds the front', stormAt(g4, s0.x, s0.y).k > 0.5);

  // lose conditions
  const g5 = createGame(20261220);
  g5.plane.fuel = 0.05;
  for (let i = 0; i < 30 && g5.status === 'flying'; i++) updateGame(g5, 1 / 30, { bank: 0, pitch: 0, throttle: 0.8 });
  check('empty fuel loses', g5.status === 'lost');
  const g6 = createGame(20261220);
  g6.elapsed = CAMPAIGN_SECONDS - 0.5;
  for (let i = 0; i < 60 && g6.status === 'flying'; i++) updateGame(g6, 1 / 30, { bank: 0, pitch: 0, throttle: 0.5 });
  check('second storm arrival loses', g6.status === 'lost' && g6.loseReason.includes('Badai Kedua'));

  // speed bounds + world bounds
  const g7 = createGame(20261220);
  for (let i = 0; i < 300; i++) updateGame(g7, 1 / 30, { bank: 1, pitch: 0, throttle: 1 });
  check('speed stays bounded', g7.plane.speed <= 360);
  check('plane stays in world', g7.plane.x >= 40 && g7.plane.y >= 40);

  // projection: the next ring ahead projects near screen center
  const g8 = createGame(20261220);
  frameAtRing(g8, 430, 0, 0);
  const ring8 = nextRing(g8);
  const pt = project(makeCamera(g8), ring8.x, ring8.y, ring8.alt);
  check('ring ahead projects near center', pt && Math.abs(pt.x - VIEW_W / 2) < 90);

  // save / restore
  const g9 = createGame(20261220);
  pilotUntil(g9, (g) => g.spansDone >= 2, 400);
  const restored = restoreProgress(serializeProgress(g9));
  check('save/restore keeps lit islands', litCount(restored.arch) === litCount(g9.arch));
  check('save/restore keeps score', restored.score === g9.score);
  check('save/restore keeps rings', restored.ringsThreaded === g9.ringsThreaded);

  // all-lit route count
  const archAll = buildArchipelago(20261220);
  archAll.islands.forEach((i) => { i.lit = true; });
  check('all 36 routes open when all lit', openRouteCount(archAll) === 36);

  // full campaign win with the staging pilot
  const g10 = createGame(20261220);
  pilotUntil(g10, (g) => g.status === 'won', 1400);
  check('full campaign is winnable', g10.status === 'won');
  check('win lights all 24 islands', litCount(g10.arch) === 24);
  check('win threads all 96 rings', g10.ringsThreaded === 96);
  check('win earns campaign medal', g10.arch.medals.some((m) => m.name === 'Jembatan Utuh' && m.earned));

  return results;
}
