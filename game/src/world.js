// world.js — flight model and campaign rules for ARUS SAMBUNG.
// SAMBUNG is the verb: thread a span's 4 anchor rings in order and the
// light-bridge segment grows to the next island; the island lights up and
// its ferry routes start sailing. Storms damage hull and finished spans,
// fuel burns, and the second storm arrives when the campaign clock ends.

import {
  buildArchipelago, CAMPAIGN_SECONDS, WORLD_W, WORLD_H,
  litCount, openRouteCount, routeOpen,
} from './data-archipelago.js';

export const MAX_ALT = 720;
export const MIN_SPEED = 70;
export const MAX_SPEED = 330;

export function headingDeg(h) {
  return ((h * 180 / Math.PI) % 360 + 360) % 360;
}

export function forwardVec(h) { return { x: Math.sin(h), y: -Math.cos(h) }; }
export function rightVec(h) { return { x: Math.cos(h), y: Math.sin(h) }; }

export function angleTo(from, to) {
  return Math.atan2(to.x - from.x, -(to.y - from.y));
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createGame(seed = 20261220) {
  const arch = buildArchipelago(seed);
  const start = arch.islands[0];
  const game = {
    arch,
    seed,
    status: 'flying', // flying | won | lost
    loseReason: '',
    elapsed: 0,
    timeLeft: CAMPAIGN_SECONDS,
    plane: {
      x: start.x - 260, y: start.y + 60, alt: 230,
      heading: angleTo({ x: start.x - 260, y: start.y + 60 }, arch.rings[0]),
      speed: 185, bank: 0, pitch: 0, throttle: 0.55,
      fuel: 100, hull: 100,
    },
    integrity: 100,
    score: 0,
    ringsThreaded: 0,
    spansDone: 0,
    spanStartedAt: 0,
    spanClean: true,
    stormsEntered: new Set(),
    banner: '',
    bannerUntil: 0,
    lastEvent: '',
    shake: 0,
    windX: 0, windY: 0,
    refueling: false,
    ferryT: 0,
    events: [],
  };
  return game;
}

export function nextRing(game) {
  return game.arch.rings.find((r) => !r.threaded) || null;
}

export function currentSpan(game) {
  const ring = nextRing(game);
  return ring ? game.arch.spans[ring.span] : null;
}

function pushEvent(game, text) {
  game.lastEvent = text;
  game.banner = text;
  game.bannerUntil = game.elapsed + 3.2;
  game.events.push(text);
}

function awardMedal(game, pred) {
  const m = game.arch.medals.find((x) => !x.earned && pred(x));
  if (m) { m.earned = true; game.score += 150; pushEvent(game, `MEDALI: ${m.name}`); }
  return m;
}

export function medalsEarned(game) {
  return game.arch.medals.filter((m) => m.earned).length;
}

function threadRing(game, ring) {
  ring.threaded = true;
  game.ringsThreaded++;
  game.score += 100;
  const span = game.arch.spans[ring.span];
  span.ringsDone++;
  pushEvent(game, `CINCIN JANGKAR ${span.ringsDone}/${span.ringTotal} — segmen tumbuh`);
  if (span.ringsDone >= span.ringTotal) {
    span.done = true;
    game.spansDone++;
    const island = game.arch.islands[span.to];
    island.lit = true;
    game.score += 500;
    const took = game.elapsed - game.spanStartedAt;
    if (took <= 75) awardMedal(game, (m) => m.kind === 'cepat' && m.span === span.id);
    if (game.spanClean) awardMedal(game, (m) => m.kind === 'bersih' && m.span === span.id);
    game.spanStartedAt = game.elapsed;
    game.spanClean = true;
    pushEvent(game, `${island.name} MENYALA — feri mulai berlayar (${litCount(game.arch)}/24 pulau)`);
    if (litCount(game.arch) >= 24) {
      game.status = 'won';
      awardMedal(game, (m) => m.name === 'Jembatan Utuh');
      if (openRouteCount(game.arch) >= 36) awardMedal(game, (m) => m.name === 'Semua Feri Berlayar');
      pushEvent(game, 'JEMBATAN UTUH — 24 pulau tersambung sebelum Badai Kedua');
    }
  }
}

export function stormAt(game, x, y) {
  let best = null, bestK = 0;
  for (const s of game.arch.storms) {
    const d = Math.hypot(x - s.x, y - s.y);
    const k = Math.max(0, 1 - d / s.r) * s.strength;
    if (k > bestK) { bestK = k; best = s; }
  }
  return { storm: best, k: bestK };
}

function nearestLitIsland(game) {
  let best = null, bd = Infinity;
  for (const isl of game.arch.islands) {
    if (!isl.lit) continue;
    const d = Math.hypot(game.plane.x - isl.x, game.plane.y - isl.y);
    if (d < bd) { bd = d; best = isl; }
  }
  return { island: best, dist: bd };
}

export function updateGame(game, dt, input) {
  if (game.status !== 'flying') return game;
  const p = game.plane;
  game.elapsed += dt;
  game.timeLeft = Math.max(0, CAMPAIGN_SECONDS - game.elapsed);
  game.ferryT += dt;

  // --- flight controls ---
  const bankTarget = (input.right ? 0.85 : 0) + (input.left ? -0.85 : 0) + (input.bank || 0);
  p.bank += (Math.max(-1, Math.min(1, bankTarget)) - p.bank) * Math.min(1, dt * 5);
  p.heading += p.bank * 1.3 * dt * (150 / Math.max(90, p.speed));
  const pitchTarget = (input.up ? 0.6 : 0) + (input.down ? -0.6 : 0) + (input.pitch || 0);
  p.pitch += (Math.max(-1, Math.min(1, pitchTarget)) - p.pitch) * Math.min(1, dt * 4);
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.5);
  if (input.throttleDown) p.throttle = Math.max(0.12, p.throttle - dt * 0.5);
  if (typeof input.throttle === 'number') p.throttle = Math.max(0.12, Math.min(1, input.throttle));

  const targetSpeed = MIN_SPEED + p.throttle * (MAX_SPEED - MIN_SPEED) - p.pitch * 38;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.6);
  p.speed = Math.max(45, Math.min(360, p.speed));
  p.alt += p.pitch * 95 * dt + (p.speed < 85 ? -26 * dt : 0); // stall sink
  p.alt = Math.max(18, Math.min(MAX_ALT, p.alt));

  // --- wind + storms ---
  const { storm, k } = stormAt(game, p.x, p.y);
  game.windX = 6 + (storm ? storm.vx * k * 2.2 : 0);
  game.windY = -3 + (storm ? storm.vy * k * 2.2 : 0);
  game.shake = k;
  if (storm && k > 0.25) {
    p.hull -= k * 4.2 * dt;
    game.spanClean = false;
    if (!game.stormsEntered.has(storm.id)) {
      game.stormsEntered.add(storm.id);
      awardMedal(game, (m) => m.kind === 'badai' && m.storm === storm.id);
    }
    // storms chew the nearest finished span
    let near = null, nd = Infinity;
    for (const sp of game.arch.spans) {
      if (!sp.done) continue;
      const a = game.arch.islands[sp.from], b = game.arch.islands[sp.to];
      const d = Math.hypot(storm.x - (a.x + b.x) / 2, storm.y - (a.y + b.y) / 2);
      if (d < nd) { nd = d; near = sp; }
    }
    if (near && nd < storm.r * 1.6) near.health = Math.max(0, near.health - k * 1.5 * dt);
  }

  const f = forwardVec(p.heading);
  const v = p.speed * 0.8; // world units per second
  p.x += (f.x * v + game.windX) * dt;
  p.y += (f.y * v + game.windY) * dt;
  p.x = Math.max(40, Math.min(WORLD_W - 40, p.x));
  p.y = Math.max(40, Math.min(WORLD_H - 40, p.y));

  // --- storms drift and bounce off the world edge ---
  for (const s of game.arch.storms) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 200 || s.x > WORLD_W - 200) s.vx *= -1;
    if (s.y < 200 || s.y > WORLD_H - 200) s.vy *= -1;
    s.x = Math.max(160, Math.min(WORLD_W - 160, s.x));
    s.y = Math.max(160, Math.min(WORLD_H - 160, s.y));
  }

  // --- fuel + refuel low over a lit island runway ---
  p.fuel -= dt * (0.55 + p.throttle * 0.9);
  const { island, dist } = nearestLitIsland(game);
  game.refueling = false;
  if (island && dist < island.r * 0.95 && p.alt < 95 && p.speed < 170) {
    game.refueling = true;
    p.fuel = Math.min(100, p.fuel + dt * 16);
    p.hull = Math.min(100, p.hull + dt * 7);
    const sp = game.arch.spans.find((s) => s.done && (s.to === island.id || s.from === island.id) && s.health < 100);
    if (sp) sp.health = Math.min(100, sp.health + dt * 9);
  }

  // --- bridge integrity = mean health of finished spans ---
  const done = game.arch.spans.filter((s) => s.done);
  game.integrity = done.length ? done.reduce((a, s) => a + s.health, 0) / done.length : 100;

  // --- ring threading: pass through the ring disc ---
  const ring = nextRing(game);
  if (ring) {
    const d = Math.hypot(p.x - ring.x, p.y - ring.y);
    const altOk = Math.abs(p.alt - ring.alt) < ring.r * 1.05;
    if (d < ring.r && altOk) threadRing(game, ring);
  }

  // --- lose conditions ---
  if (p.fuel <= 0) { game.status = 'lost'; game.loseReason = 'Bahan bakar habis di atas laut'; }
  else if (p.hull <= 0) { game.status = 'lost'; game.loseReason = 'Badan pesawat rusak dihantam badai'; }
  else if (game.integrity <= 5 && done.length > 0) { game.status = 'lost'; game.loseReason = 'Jembatan cahaya putus dihantam badai'; }
  else if (game.timeLeft <= 0) { game.status = 'lost'; game.loseReason = 'Badai Kedua tiba sebelum jembatan utuh'; }
  if (game.status === 'lost') pushEvent(game, `PUTUS: ${game.loseReason}`);

  return game;
}

// Deterministic autopilot: steer at the next ring, manage altitude and
// throttle. Used by the autotest and by screenshot staging so staged
// frames are real flights, not posed states.
export function autopilotInput(game) {
  const p = game.plane;
  const ring = nextRing(game);
  if (!ring) return { bank: 0, pitch: 0, throttle: 0.5 };
  const want = angleTo(p, ring);
  const diff = angleDiff(want, p.heading);
  const bank = Math.max(-1, Math.min(1, diff * 1.7));
  const altErr = ring.alt - p.alt;
  const pitch = Math.max(-1, Math.min(1, altErr / 90));
  const d = Math.hypot(p.x - ring.x, p.y - ring.y);
  const throttle = d < 260 ? 0.42 : 0.72;
  return { bank, pitch, throttle };
}

export function flyAutopilot(game, seconds, step = 1 / 30) {
  let t = 0;
  while (t < seconds && game.status === 'flying') {
    updateGame(game, step, autopilotInput(game));
    t += step;
  }
  return game;
}

export function ferryPosition(game, route) {
  const a = game.arch.islands[route.a], b = game.arch.islands[route.b];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const speed = 26;
  const cycle = (game.ferryT * speed / len + route.id * 0.37) % 2;
  const t = cycle < 1 ? cycle : 2 - cycle;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, t, open: routeOpen(game.arch, route) };
}

export function serializeProgress(game) {
  return JSON.stringify({
    seed: game.seed, score: game.score,
    lit: game.arch.islands.map((i) => i.lit),
    rings: game.arch.rings.map((r) => r.threaded),
    medals: game.arch.medals.map((m) => m.earned),
    status: game.status,
  });
}

export function restoreProgress(json) {
  const data = JSON.parse(json);
  const game = createGame(data.seed);
  data.lit.forEach((v, i) => { game.arch.islands[i].lit = v; });
  data.rings.forEach((v, i) => { game.arch.rings[i].threaded = v; });
  data.medals.forEach((v, i) => { game.arch.medals[i].earned = v; });
  game.arch.spans.forEach((sp) => {
    sp.ringsDone = game.arch.rings.filter((r) => r.span === sp.id && r.threaded).length;
    sp.done = sp.ringsDone >= sp.ringTotal;
  });
  game.ringsThreaded = data.rings.filter(Boolean).length;
  game.spansDone = game.arch.spans.filter((s) => s.done).length;
  game.score = data.score;
  return game;
}
