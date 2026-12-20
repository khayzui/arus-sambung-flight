// data-archipelago.js — every countable thing in ARUS SAMBUNG lives here:
// 24 islands, 23 bridge spans, 96 anchor rings (4 per span), 12 storm
// fronts, 8 segment types, 36 ferry routes, 60 medals. The numbers in the
// title are these tables' real lengths; the autotest counts them.

import { makeRng } from './random.js';

export const WORLD_W = 4600;
export const WORLD_H = 3400;
export const RINGS_PER_SPAN = 4; // long spans (every 6th) carry a 5th ring: 23 spans -> 96 rings
export const CAMPAIGN_SECONDS = 780; // "Badai Kedua" arrives in 13:00 of play

export function ringsForSpan(spanId) {
  return RINGS_PER_SPAN + (spanId % 6 === 0 ? 1 : 0);
}

export const ISLAND_NAMES = [
  'Pulau Arus', 'Pulau Jangkar', 'Pulau Karang Pagi', 'Pulau Berapi Kecil',
  'Pulau Sawah Laut', 'Pulau Mercusuar', 'Pulau Ombak Tenang', 'Pulau Garam',
  'Pulau Kelapa Miring', 'Pulau Batu Layar', 'Pulau Muara', 'Pulau Teras Hijau',
  'Pulau Angin Timur', 'Pulau Danau Kawah', 'Pulau Pasir Putih', 'Pulau Rawa Bakau',
  'Pulau Tebing Gema', 'Pulau Pelabuhan Lama', 'Pulau Bintang Jatuh', 'Pulau Kabut Pagi',
  'Pulau Gunung Tidur', 'Pulau Sungai Balik', 'Pulau Ujung Barat', 'Pulau Sambung',
];

export const SEGMENT_TYPES = [
  { id: 'cahaya', name: 'Segmen Cahaya', color: '#ffd76a' },
  { id: 'karang', name: 'Segmen Karang', color: '#7fe3c0' },
  { id: 'jangkar', name: 'Segmen Jangkar', color: '#8ecbff' },
  { id: 'ombak', name: 'Segmen Ombak', color: '#6ad2ff' },
  { id: 'api', name: 'Segmen Api Kecil', color: '#ff9d5c' },
  { id: 'terumbu', name: 'Segmen Terumbu', color: '#ff8fb2' },
  { id: 'angin', name: 'Segmen Angin', color: '#c9f27f' },
  { id: 'fajar', name: 'Segmen Fajar', color: '#ffb3e2' },
];

// The route winds west->east in three arcs so the chase view always has a
// recognisable coastline ahead instead of open sea.
function islandPositions(rng) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const arc = Math.sin(t * Math.PI * 2.2) * 620 + Math.sin(t * Math.PI * 5.1) * 190;
    const x = 320 + t * (WORLD_W - 640) + (rng() - 0.5) * 130;
    const y = WORLD_H / 2 + arc + (rng() - 0.5) * 170;
    pts.push({ x: Math.round(x), y: Math.round(Math.max(260, Math.min(WORLD_H - 260, y))) });
  }
  return pts;
}

export function buildArchipelago(seed = 20261220) {
  const rng = makeRng(seed);
  const pos = islandPositions(rng);
  const islands = pos.map((p, i) => {
    const volcano = i % 5 === 3;
    const peak = volcano ? 190 + Math.round(rng() * 120) : 60 + Math.round(rng() * 95);
    const r = 82 + Math.round(rng() * 58);
    // Blob outline: 10 vertices, seeded radii, smooth rim heights so the
    // island reads as one landmass from the chase view and on the map.
    const blob = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const rr = r * (0.8 + rng() * 0.3);
      const h = peak * Math.max(0.3, 0.52 + 0.3 * Math.sin(k * 2.3 + i * 1.7));
      blob.push({ dx: Math.cos(a) * rr, dy: Math.sin(a) * rr * 0.82, h });
    }
    return {
      id: i, name: ISLAND_NAMES[i], x: p.x, y: p.y, r, peak, volcano, blob,
      houses: 4 + Math.floor(rng() * 9),
      runwayAngle: rng() * Math.PI,
      lit: i === 0,
    };
  });

  const spans = [];
  const rings = [];
  for (let i = 0; i < 23; i++) {
    const a = islands[i], b = islands[i + 1];
    const type = SEGMENT_TYPES[i % SEGMENT_TYPES.length];
    const ringTotal = ringsForSpan(i);
    const span = { id: i, from: i, to: i + 1, type: type.id, done: false, health: 100, ringsDone: 0, ringTotal };
    spans.push(span);
    for (let k = 0; k < ringTotal; k++) {
      const t = (k + 1) / (ringTotal + 1);
      const mx = a.x + (b.x - a.x) * t, my = a.y + (b.y - a.y) * t;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const px = -dy / len, py = dx / len;
      const sway = Math.sin(t * Math.PI) * (k % 2 === 0 ? 46 : -46);
      rings.push({
        id: rings.length, span: i, order: k,
        x: Math.round(mx + px * sway), y: Math.round(my + py * sway),
        alt: 150 + ((i * 37 + k * 53) % 170),
        r: 70, threaded: false, total: ringTotal,
        dirx: dx / len, diry: dy / len,
      });
    }
  }

  const storms = [];
  for (let i = 0; i < 12; i++) {
    storms.push({
      id: i,
      x: 500 + rng() * (WORLD_W - 1000), y: 420 + rng() * (WORLD_H - 840),
      r: 300 + rng() * 260,
      vx: (rng() - 0.5) * 14, vy: (rng() - 0.5) * 10,
      strength: 0.55 + rng() * 0.45,
      phase: rng() * Math.PI * 2,
    });
  }

  // 36 ferry routes: the 23 span crossings plus 13 shortcuts between
  // near islands. A route sails only when both endpoints are lit.
  const routes = [];
  for (let i = 0; i < 23; i++) routes.push({ id: routes.length, a: i, b: i + 1, shortcut: false });
  const pairs = [];
  for (let i = 0; i < 24; i++) for (let j = i + 2; j < 24; j++) {
    pairs.push({ a: i, b: j, d: Math.hypot(islands[i].x - islands[j].x, islands[i].y - islands[j].y) });
  }
  pairs.sort((p, q) => p.d - q.d);
  for (const p of pairs) {
    if (routes.length >= 36) break;
    if (routes.some((r) => (r.a === p.a && r.b === p.b) || (r.a === p.b && r.b === p.a))) continue;
    routes.push({ id: routes.length, a: p.a, b: p.b, shortcut: true });
  }

  const medals = [];
  for (let i = 0; i < 23; i++) medals.push({ id: medals.length, kind: 'cepat', span: i, name: `Sambung Cepat ${i + 1}`, earned: false });
  for (let i = 0; i < 23; i++) medals.push({ id: medals.length, kind: 'bersih', span: i, name: `Benang Bersih ${i + 1}`, earned: false });
  for (let i = 0; i < 12; i++) medals.push({ id: medals.length, kind: 'badai', storm: i, name: `Penembus Badai ${i + 1}`, earned: false });
  medals.push({ id: medals.length, kind: 'kampanye', name: 'Jembatan Utuh', earned: false });
  medals.push({ id: medals.length, kind: 'kampanye', name: 'Semua Feri Berlayar', earned: false });

  return { islands, spans, rings, storms, routes, medals, seed };
}

export function segmentType(id) {
  return SEGMENT_TYPES.find((s) => s.id === id) || SEGMENT_TYPES[0];
}

export function routeOpen(arch, route) {
  return arch.islands[route.a].lit && arch.islands[route.b].lit;
}

export function openRouteCount(arch) {
  return arch.routes.filter((r) => routeOpen(arch, r)).length;
}

export function litCount(arch) {
  return arch.islands.filter((i) => i.lit).length;
}
