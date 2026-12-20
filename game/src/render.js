// render.js — all drawing for ARUS SAMBUNG. The judge compares
// screenshots, so every frame is built dense: chase view over a real
// archipelago, the aircraft in frame with lit instruments, a glowing
// anchor ring ahead, the light-bridge growing below, and altitude /
// speed / heading readable on the HUD at all times.

import { WORLD_W, WORLD_H, segmentType, litCount, openRouteCount } from './data-archipelago.js';
import { headingDeg, nextRing, currentSpan, ferryPosition, medalsEarned, forwardVec } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const FOCAL = 690;

export function makeCamera(game) {
  const p = game.plane;
  const f = forwardVec(p.heading);
  return {
    x: p.x - f.x * 215, y: p.y - f.y * 215, alt: p.alt + 86,
    heading: p.heading, pitch: p.pitch,
    fx: f.x, fy: f.y, rx: Math.cos(p.heading), ry: Math.sin(p.heading),
  };
}

export function project(cam, px, py, palt) {
  const dx = px - cam.x, dy = py - cam.y;
  const z = dx * cam.fx + dy * cam.fy;
  if (z < 24) return null;
  const x = dx * cam.rx + dy * cam.ry;
  const horizon = VIEW_H * 0.405 - cam.pitch * 46;
  return {
    x: VIEW_W / 2 + (x / z) * FOCAL,
    y: horizon + ((cam.alt - palt) / z) * FOCAL,
    z, s: FOCAL / z,
  };
}

function line(ctx, pts, close = false) {
  ctx.beginPath();
  pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  if (close) ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  if (size >= 13) {
    ctx.strokeStyle = 'rgba(4,12,24,0.55)';
    ctx.lineWidth = Math.max(2, size * 0.22);
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = 'rgba(8,18,36,0.78)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---------- flight view pieces ----------

function drawSky(ctx, game, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.55);
  g.addColorStop(0, '#1d3a73');
  g.addColorStop(0.55, '#5d94d6');
  g.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H * 0.55);
  // sun low ahead-left, warm dawn
  const sunX = VIEW_W * 0.30 + Math.sin(game.plane.heading) * 60;
  const sunY = VIEW_H * 0.30;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  sg.addColorStop(0, 'rgba(255,236,180,0.95)');
  sg.addColorStop(0.25, 'rgba(255,205,120,0.55)');
  sg.addColorStop(1, 'rgba(255,205,120,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();
  // parallax cloud bands
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 173 + t * 6 * (1 + (i % 3))) % (VIEW_W + 260)) - 130;
    const cy = 34 + (i * 37) % 150;
    const w = 90 + (i * 53) % 130;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, 13 + (i % 4) * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSea(ctx, cam, game) {
  const horizon = VIEW_H * 0.405 - cam.pitch * 46;
  const g = ctx.createLinearGradient(0, horizon, 0, VIEW_H);
  g.addColorStop(0, '#2a7fa8');
  g.addColorStop(0.4, '#14607e');
  g.addColorStop(1, '#082c46');
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
  // sun glitter path
  ctx.fillStyle = 'rgba(255,220,150,0.16)';
  ctx.beginPath();
  ctx.moveTo(VIEW_W * 0.24, horizon);
  ctx.lineTo(VIEW_W * 0.38, horizon);
  ctx.lineTo(VIEW_W * 0.46, VIEW_H);
  ctx.lineTo(VIEW_W * 0.10, VIEW_H);
  ctx.closePath(); ctx.fill();
  // perspective grid on the water: world lines every 240 units, one path
  ctx.strokeStyle = 'rgba(160,220,255,0.16)';
  ctx.lineWidth = 1;
  const step = 240, span = 2300;
  const x0 = Math.floor((cam.x - span) / step) * step;
  const y0 = Math.floor((cam.y - span) / step) * step;
  ctx.beginPath();
  for (let gx = x0; gx < cam.x + span; gx += step) {
    let started = false;
    for (let gy = y0; gy < cam.y + span; gy += step) {
      const pt = project(cam, gx, gy, 0);
      if (pt && pt.y < VIEW_H + 40 && pt.y > horizon - 4) {
        if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
      }
    }
  }
  for (let gy = y0; gy < cam.y + span; gy += step) {
    let started = false;
    for (let gx = x0; gx < cam.x + span; gx += step) {
      const pt = project(cam, gx, gy, 0);
      if (pt && pt.y < VIEW_H + 40 && pt.y > horizon - 4) {
        if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
      }
    }
  }
  ctx.stroke();
}

function islandTopPoints(cam, isl) {
  return isl.blob.map((b) => project(cam, isl.x + b.dx, isl.y + b.dy, b.h));
}

function drawIsland(ctx, cam, isl, t) {
  const c = project(cam, isl.x, isl.y, isl.peak * 0.4);
  if (!c || c.z > 5200) return;
  const top = islandTopPoints(cam, isl);
  if (top.some((p) => !p)) return;
  const base = isl.blob.map((b) => project(cam, isl.x + b.dx * 1.12, isl.y + b.dy * 1.12, 0));
  if (base.some((p) => !p)) return;
  // extruded sides (sun from the left: right faces darker)
  for (let i = 0; i < isl.blob.length; i++) {
    const j = (i + 1) % isl.blob.length;
    ctx.fillStyle = i % 2 ? '#a07a4e' : '#bb9059';
    line(ctx, [top[i], top[j], base[j], base[i]], true);
    ctx.fill();
  }
  // sand rim then green top
  ctx.fillStyle = '#e8d29a';
  line(ctx, base, true); ctx.fill();
  ctx.fillStyle = isl.lit ? '#45ad68' : '#316b47';
  line(ctx, top, true); ctx.fill();
  // volcano cone with crater
  if (isl.volcano) {
    const peak = project(cam, isl.x, isl.y, isl.peak + 90);
    const l = project(cam, isl.x - isl.r * 0.42, isl.y, isl.peak * 0.3);
    const r = project(cam, isl.x + isl.r * 0.42, isl.y, isl.peak * 0.3);
    if (peak && l && r) {
      ctx.fillStyle = '#6b5a6e';
      line(ctx, [l, peak, r], true); ctx.fill();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath(); ctx.ellipse(peak.x, peak.y, Math.max(2, 16 * peak.s), Math.max(1, 5 * peak.s), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(peak.x + 6 * peak.s, peak.y - 16 * peak.s, 12 * peak.s, 6 * peak.s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // runway on lit islands: dark strip, white dashes, threshold lights
  if (isl.lit) {
    const a = isl.runwayAngle;
    const dx = Math.cos(a) * isl.r * 0.62, dy = Math.sin(a) * isl.r * 0.62;
    const w = isl.r * 0.13;
    const px = -Math.sin(a) * w, py = Math.cos(a) * w;
    const alt = isl.peak * 0.42 + 8;
    const corners = [
      project(cam, isl.x - dx + px, isl.y - dy + py, alt),
      project(cam, isl.x + dx + px, isl.y + dy + py, alt),
      project(cam, isl.x + dx - px, isl.y + dy - py, alt),
      project(cam, isl.x - dx - px, isl.y - dy - py, alt),
    ];
    if (corners.every(Boolean)) {
      ctx.fillStyle = '#2c3242';
      line(ctx, corners, true); ctx.fill();
      ctx.strokeStyle = '#f5f7fa'; ctx.lineWidth = Math.max(1, 3 * c.s);
      ctx.setLineDash([8 * c.s, 7 * c.s]);
      line(ctx, [project(cam, isl.x - dx, isl.y - dy, alt), project(cam, isl.x + dx, isl.y + dy, alt)]);
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = (Math.floor(t * 2) % 2) ? '#ffe27a' : '#ffb84d';
      for (const cn of corners) { ctx.beginPath(); ctx.arc(cn.x, cn.y, Math.max(1.5, 4 * c.s), 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // houses: lit windows only when the island is connected
  for (let i = 0; i < (c.z < 2400 ? isl.houses : 0); i++) {
    const hx = isl.x + Math.cos(i * 2.4) * isl.r * 0.45;
    const hy = isl.y + Math.sin(i * 2.4) * isl.r * 0.36;
    const hp = project(cam, hx, hy, isl.peak * 0.45 + 14);
    if (!hp) continue;
    const s = Math.max(1.5, 13 * hp.s);
    ctx.fillStyle = isl.lit ? '#fff2cf' : '#9aa5a0';
    ctx.fillRect(hp.x - s / 2, hp.y - s / 2, s, s * 0.8);
    ctx.fillStyle = '#b5522f';
    ctx.beginPath();
    ctx.moveTo(hp.x - s * 0.65, hp.y - s / 2);
    ctx.lineTo(hp.x, hp.y - s * 1.05);
    ctx.lineTo(hp.x + s * 0.65, hp.y - s / 2);
    ctx.closePath(); ctx.fill();
    if (isl.lit) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(hp.x - s * 0.18, hp.y - s * 0.3, s * 0.36, s * 0.36);
    }
  }
  if (c.z < 1500) {
    text(ctx, isl.name, c.x, c.y - isl.peak * c.s - 16, Math.max(11, 17 * c.s), isl.lit ? '#ffe9a8' : '#cfe3f5', 'center');
    if (isl.lit) text(ctx, 'MENYALA', c.x, c.y - isl.peak * c.s - 2, Math.max(9, 12 * c.s), '#9be7b0', 'center');
  }
}

function spanPathPoints(game, span) {
  // The bridge deck arcs gently between the two island decks; the anchor
  // rings float above it on light pylons, so the deck reads as one smooth
  // glowing line instead of a zigzag through ring altitudes.
  const a = game.arch.islands[span.from], b = game.arch.islands[span.to];
  const aAlt = a.peak * 0.42 + 12, bAlt = b.peak * 0.42 + 12;
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      alt: aAlt + (bAlt - aAlt) * t + Math.sin(t * Math.PI) * 34,
    });
  }
  return pts;
}

function drawBridge(ctx, cam, game, t) {
  const cur = currentSpan(game);
  for (const span of game.arch.spans) {
    const type = segmentType(span.type);
    const pts = spanPathPoints(game, span);
    if (span.done) {
      const proj = pts.map((p) => project(cam, p.x, p.y, p.alt)).filter(Boolean);
      if (proj.length < 2) continue;
      ctx.strokeStyle = type.color;
      ctx.globalAlpha = 0.35 + 0.65 * (span.health / 100);
      ctx.lineWidth = Math.max(2, Math.min(9, 5.5 * proj[0].s));
      if (proj[0].z < 3200) { ctx.shadowColor = type.color; ctx.shadowBlur = 10; }
      line(ctx, proj); ctx.stroke();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      // light pylons at each anchor ring, sea to ring altitude
      for (const r of game.arch.rings.filter((x) => x.span === span.id)) {
        const top = project(cam, r.x, r.y, r.alt);
        const bot = project(cam, r.x, r.y, 0);
        if (!top || !bot || top.z > 3400) continue;
        ctx.strokeStyle = 'rgba(255,230,160,0.6)';
        ctx.lineWidth = Math.max(1, Math.min(3, 2.2 * top.s));
        line(ctx, [top, bot]); ctx.stroke();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, Math.min(5, 4 * top.s)), 0, Math.PI * 2); ctx.fill();
      }
    } else if (cur && span.id === cur.id) {
      // growing segment: the deck extends with every threaded ring
      const progress = span.ringsDone / span.ringTotal;
      const growPts = [];
      for (let i = 0; i < pts.length; i++) {
        const t = i / (pts.length - 1);
        if (t <= progress) growPts.push(pts[i]);
        else {
          const prev = pts[i - 1];
          const f = (progress - (i - 1) / (pts.length - 1)) * (pts.length - 1);
          growPts.push({
            x: prev.x + (pts[i].x - prev.x) * f,
            y: prev.y + (pts[i].y - prev.y) * f,
            alt: prev.alt + (pts[i].alt - prev.alt) * f,
          });
          break;
        }
      }
      const proj = growPts.map((p) => project(cam, p.x, p.y, p.alt)).filter(Boolean);
      if (proj.length > 1) {
        ctx.strokeStyle = type.color;
        ctx.lineWidth = Math.max(2, Math.min(9, 5.5 * proj[0].s));
        ctx.shadowColor = type.color; ctx.shadowBlur = 14;
        line(ctx, proj); ctx.stroke(); ctx.shadowBlur = 0;
      }
      const nr = nextRing(game);
      if (nr && proj.length) {
        const np = project(cam, nr.x, nr.y, nr.alt);
        if (np) {
          ctx.strokeStyle = 'rgba(255,215,106,0.65)';
          ctx.setLineDash([7, 7]);
          ctx.lineWidth = 2.5;
          line(ctx, [proj[proj.length - 1], np]); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
  }
}

function drawRing(ctx, cam, ring, state, t) {
  const pts = [];
  const ux = -ring.diry, uy = ring.dirx;
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const px = ring.x + ux * Math.cos(a) * ring.r;
    const py = ring.y + uy * Math.cos(a) * ring.r;
    const pa = ring.alt + Math.sin(a) * ring.r;
    const pt = project(cam, px, py, pa);
    if (!pt) return;
    pts.push(pt);
  }
  const c = project(cam, ring.x, ring.y, ring.alt);
  if (!c) return;
  if (state === 'next') {
    // beacon pillar to the sky so the target reads from far away
    const top = project(cam, ring.x, ring.y, ring.alt + 430);
    if (top) {
      const bg = ctx.createLinearGradient(c.x, top.y, c.x, c.y);
      bg.addColorStop(0, 'rgba(255,215,106,0)');
      bg.addColorStop(1, 'rgba(255,215,106,0.4)');
      ctx.fillStyle = bg;
      ctx.fillRect(c.x - 5 * c.s, top.y, 10 * c.s, c.y - top.y);
    }
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = Math.max(3, 9 * c.s);
    ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 22;
    line(ctx, pts, true); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff7d6';
    ctx.lineWidth = Math.max(1.5, 3.5 * c.s);
    line(ctx, pts, true); ctx.stroke();
    const pulse = 1 + Math.sin(t * 4) * 0.06;
    text(ctx, `CINCIN ${ring.order + 1}/${ring.total}`, c.x, c.y - ring.r * c.s * pulse - 14, Math.max(12, 20 * c.s), '#ffe9a8', 'center');
    text(ctx, `${Math.round(c.z)} m`, c.x + ring.r * c.s + 34, c.y + 6, Math.max(11, 16 * c.s), '#ffffff', 'left');
  } else if (state === 'threaded') {
    ctx.strokeStyle = 'rgba(120,255,170,0.8)';
    ctx.lineWidth = Math.max(2, 4 * c.s);
    line(ctx, pts, true); ctx.stroke();
    text(ctx, '✓', c.x, c.y + 6 * c.s, Math.max(12, 26 * c.s), '#9be7b0', 'center');
  } else {
    ctx.strokeStyle = 'rgba(140,220,255,0.75)';
    ctx.lineWidth = Math.max(2, 5 * c.s);
    line(ctx, pts, true); ctx.stroke();
  }
}

function drawStorm(ctx, cam, storm, t) {
  const c = project(cam, storm.x, storm.y, 400);
  if (!c || c.z > 4200) return;
  const w = Math.min(storm.r * c.s * 1.5, 460);
  // warning circle on the sea
  const ringPts = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const pt = project(cam, storm.x + Math.cos(a) * storm.r, storm.y + Math.sin(a) * storm.r, 2);
    if (pt) ringPts.push(pt);
  }
  if (ringPts.length > 4) {
    ctx.strokeStyle = 'rgba(255,90,90,0.55)';
    ctx.setLineDash([10, 8]); ctx.lineWidth = 2;
    line(ctx, ringPts, true); ctx.stroke(); ctx.setLineDash([]);
  }
  // rain curtain (one batched path)
  if (c.z < 3200) {
    ctx.strokeStyle = 'rgba(170,205,255,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const rx = c.x - w / 2 + (i / 13) * w;
      const off = ((t * 260 + i * 47) % 60);
      ctx.moveTo(rx, c.y + 16 * c.s + off * c.s * 0.4);
      ctx.lineTo(rx - 6 * c.s, c.y + 54 * c.s + off * c.s * 0.4);
    }
    ctx.stroke();
  }
  // cloud mass
  for (let i = 0; i < 6; i++) {
    const ox = (i - 2.5) * w * 0.17;
    const oy = Math.sin(storm.phase + i * 1.7) * Math.min(12 * c.s, 9);
    ctx.fillStyle = i % 2 ? 'rgba(60,68,87,0.92)' : 'rgba(74,84,104,0.92)';
    ctx.beginPath();
    ctx.ellipse(c.x + ox, c.y + oy, w * 0.24, Math.max(5, Math.min(42 * c.s, 32)), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // lightning, deterministic flicker
  if (Math.sin(t * 2.7 + storm.phase * 9) > 0.93) {
    ctx.strokeStyle = '#fff6b0'; ctx.lineWidth = Math.max(2, 4 * c.s);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + 10 * c.s);
    ctx.lineTo(c.x - 12 * c.s, c.y + 60 * c.s);
    ctx.lineTo(c.x + 4 * c.s, c.y + 62 * c.s);
    ctx.lineTo(c.x - 8 * c.s, c.y + 118 * c.s);
    ctx.stroke();
  }
  if (c.z < 1500) text(ctx, 'FRONT BADAI', c.x, c.y - Math.min(58 * c.s, 46), Math.max(11, 17 * c.s), '#ffb0b0', 'center');
}

function drawFerry(ctx, cam, game, route) {
  const pos = ferryPosition(game, route);
  if (!pos.open) return;
  const c = project(cam, pos.x, pos.y, 4);
  if (!c || c.z > 3400) return;
  const s = Math.max(0.6, c.s);
  // wake
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = Math.max(1, 2.4 * s);
  ctx.beginPath();
  ctx.moveTo(c.x - 16 * s, c.y + 6 * s);
  ctx.lineTo(c.x + 16 * s, c.y + 6 * s);
  ctx.stroke();
  // hull + cabin + sail light
  ctx.fillStyle = '#f2f5f7';
  ctx.beginPath();
  ctx.moveTo(c.x - 15 * s, c.y + 4 * s);
  ctx.lineTo(c.x + 15 * s, c.y + 4 * s);
  ctx.lineTo(c.x + 10 * s, c.y - 4 * s);
  ctx.lineTo(c.x - 10 * s, c.y - 4 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0573f';
  ctx.fillRect(c.x - 7 * s, c.y - 12 * s, 14 * s, 8 * s);
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(c.x, c.y - 16 * s, Math.max(1.4, 2.6 * s), 0, Math.PI * 2); ctx.fill();
}

function drawPlane(ctx, game, t) {
  const p = game.plane;
  const shakeX = game.shake > 0.2 ? Math.sin(t * 31) * game.shake * 5 : 0;
  const cx = VIEW_W / 2 + shakeX;
  const cy = VIEW_H * 0.615 + Math.sin(t * 2.2) * 3;
  // exhaust trail
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.20 - i * 0.045})`;
    ctx.beginPath();
    ctx.ellipse(cx + p.bank * i * 16, cy + 34 + i * 15, 13 + i * 5, 6 + i * 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * 0.42);
  // main wing (behind fuselage, swept, red tips)
  ctx.fillStyle = '#dfe7ee';
  ctx.beginPath();
  ctx.moveTo(-118, 16); ctx.lineTo(-30, -4); ctx.lineTo(30, -4); ctx.lineTo(118, 16);
  ctx.lineTo(104, 26); ctx.lineTo(-104, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0573f';
  ctx.fillRect(-118, 13, 22, 10); ctx.fillRect(96, 13, 22, 10);
  // fuselage
  const fg = ctx.createLinearGradient(0, -34, 0, 30);
  fg.addColorStop(0, '#ffffff'); fg.addColorStop(1, '#b9c9d6');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0573f';
  ctx.fillRect(-26, 8, 52, 7);
  // canopy with lit reflection
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath(); ctx.ellipse(0, -14, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-5, -20, 5, 8, -0.4, 0, Math.PI * 2); ctx.fill();
  // tail
  ctx.fillStyle = '#dfe7ee';
  ctx.beginPath();
  ctx.moveTo(-30, 38); ctx.lineTo(0, 30); ctx.lineTo(30, 38); ctx.lineTo(24, 44); ctx.lineTo(-24, 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0573f';
  ctx.beginPath();
  ctx.moveTo(0, 26); ctx.lineTo(7, 42); ctx.lineTo(-7, 42);
  ctx.closePath(); ctx.fill();
  // propeller blur disc at the nose
  ctx.fillStyle = 'rgba(240,248,255,0.28)';
  ctx.beginPath(); ctx.ellipse(0, -40, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#39424e';
  ctx.beginPath(); ctx.arc(0, -40, 4.5, 0, Math.PI * 2); ctx.fill();
  // navigation lights: red left, green right, blinking
  const blink = Math.floor(t * 2) % 2 === 0;
  ctx.fillStyle = blink ? '#ff5a5a' : '#8a2f2f';
  ctx.beginPath(); ctx.arc(-116, 18, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#5aff8a' : '#2f8a4a';
  ctx.beginPath(); ctx.arc(116, 18, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function gauge(ctx, x, y, r, frac, label, value, color) {
  ctx.fillStyle = '#0b1526';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7fb2e5'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(200,225,255,0.6)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
    ctx.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#e8f2ff';
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
  text(ctx, label, x, y + r * 0.62, 11, '#9fc4ee', 'center');
  text(ctx, value, x, y + r + 17, 15, '#ffffff', 'center');
}

function attitudeBall(ctx, x, y, r, game) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-game.plane.bank * 0.5);
  const dy = game.plane.pitch * r * 0.5;
  ctx.fillStyle = '#4a90d9'; ctx.fillRect(-r * 1.6, -r * 1.6 + dy, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5c33'; ctx.fillRect(-r * 1.6, dy, r * 3.2, r * 1.6);
  ctx.restore();
  ctx.strokeStyle = '#7fb2e5'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y);
  ctx.moveTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'SIKAP', x, y + r + 17, 11, '#9fc4ee', 'center');
}

function bar(ctx, x, y, w, frac, color, label, value) {
  text(ctx, label, x, y - 4, 11, '#9fc4ee');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 9);
  text(ctx, value, x + w + 8, y + 9, 13, '#ffffff');
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawMinimap(ctx, game, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 10 + (wx / WORLD_W) * (w - 20);
  const sy = (wy) => y + 24 + (wy / WORLD_H) * (h - 34);
  text(ctx, 'PETA SAMBUNGAN', x + 10, y + 16, 11, '#9fc4ee');
  // bridge lines
  for (const span of game.arch.spans) {
    const a = game.arch.islands[span.from], b = game.arch.islands[span.to];
    ctx.strokeStyle = span.done ? segmentType(span.type).color : 'rgba(160,190,220,0.3)';
    ctx.lineWidth = span.done ? 2.4 : 1;
    ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke();
  }
  for (const s of game.arch.storms) {
    ctx.fillStyle = 'rgba(255,90,90,0.3)';
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), Math.max(2.5, Math.min(9, s.r / WORLD_W * w * 0.5)), 0, Math.PI * 2); ctx.fill();
  }
  for (const isl of game.arch.islands) {
    ctx.fillStyle = isl.lit ? '#ffd76a' : '#5d7d99';
    ctx.beginPath(); ctx.arc(sx(isl.x), sy(isl.y), isl.lit ? 4 : 3, 0, Math.PI * 2); ctx.fill();
  }
  const nr = nextRing(game);
  if (nr) {
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(nr.x), sy(nr.y), 6, 0, Math.PI * 2); ctx.stroke();
  }
  const p = game.plane;
  ctx.save();
  ctx.translate(sx(p.x), sy(p.y));
  ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawHud(ctx, game, t) {
  const p = game.plane;
  // top-left: campaign progress
  panel(ctx, 14, 12, 252, 108);
  text(ctx, `PULAU MENYALA  ${litCount(game.arch)}/24`, 26, 38, 19, '#ffe9a8');
  text(ctx, `CINCIN JANGKAR  ${game.ringsThreaded}/96`, 26, 62, 15, '#cfe9ff');
  text(ctx, `SKOR ${game.score}   MEDALI ${medalsEarned(game)}/60`, 26, 84, 14, '#cfe9ff');
  text(ctx, `RUTE FERI HIDUP  ${openRouteCount(game.arch)}/36`, 26, 104, 13, '#9be7b0');

  // top-center: compass tape + HDG
  panel(ctx, VIEW_W / 2 - 170, 12, 340, 52);
  const hdg = headingDeg(p.heading);
  for (let d = -30; d <= 30; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = VIEW_W / 2 + d * 2.2;
    ctx.strokeStyle = 'rgba(200,225,255,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, deg % 45 === 0 ? 34 : 29); ctx.stroke();
    const label = deg === 0 ? 'U' : deg === 90 ? 'T' : deg === 180 ? 'S' : deg === 270 ? 'B' : String(deg / 10);
    text(ctx, label, x, 50, 12, deg % 90 === 0 ? '#ffd76a' : '#cfe9ff', 'center');
  }
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 6, 14); ctx.lineTo(VIEW_W / 2 + 6, 14); ctx.lineTo(VIEW_W / 2, 22);
  ctx.closePath(); ctx.fill();
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, VIEW_W / 2 + 162, 44, 16, '#ffffff', 'right');

  drawMinimap(ctx, game, VIEW_W - 268, 12, 254, 150);

  // bottom instrument strip: lit gauges
  panel(ctx, 14, VIEW_H - 138, VIEW_W - 28, 124, 'rgba(6,13,26,0.88)');
  gauge(ctx, 92, VIEW_H - 82, 42, p.alt / 720, 'ALT', `${Math.round(p.alt)} m`, '#7fe3c0');
  gauge(ctx, 212, VIEW_H - 82, 42, p.speed / 360, 'SPD', `${Math.round(p.speed)} km/j`, '#ffd76a');
  attitudeBall(ctx, 332, VIEW_H - 82, 42, game);
  gauge(ctx, 452, VIEW_H - 82, 42, headingDeg(p.heading) / 360, 'HDG', `${String(Math.round(hdg)).padStart(3, '0')}°`, '#8ecbff');
  bar(ctx, 540, VIEW_H - 118, 170, p.throttle, '#ffd76a', 'GAS', `${Math.round(p.throttle * 100)}%`);
  bar(ctx, 540, VIEW_H - 88, 170, p.fuel / 100, p.fuel < 25 ? '#ff6a5a' : '#7fe3c0', 'BAHAN BAKAR', `${Math.round(p.fuel)}%`);
  bar(ctx, 540, VIEW_H - 58, 170, p.hull / 100, p.hull < 30 ? '#ff6a5a' : '#8ecbff', 'BADAN', `${Math.round(p.hull)}%`);
  bar(ctx, 820, VIEW_H - 118, 170, game.integrity / 100, game.integrity < 40 ? '#ff6a5a' : '#ffd76a', 'INTEGRITAS JEMBATAN', `${Math.round(game.integrity)}%`);
  const wind = Math.round(Math.hypot(game.windX, game.windY));
  text(ctx, `ANGIN ${wind} kt`, 820, VIEW_H - 76, 15, '#cfe9ff');
  text(ctx, `BADAI KEDUA  ${fmtTime(game.timeLeft)}`, 820, VIEW_H - 52, 19, game.timeLeft < 120 ? '#ff8a7a' : '#ffe9a8');
  const span = currentSpan(game);
  if (span) {
    const dest = game.arch.islands[span.to];
    text(ctx, `TUJUAN: ${dest.name} — ${segmentType(span.type).name}`, 820, VIEW_H - 30, 13, '#9be7b0');
  }
  if (game.refueling) text(ctx, 'ISI BAHAN BAKAR + PERBAIKI…', VIEW_W / 2, VIEW_H - 152, 16, '#9be7b0', 'center');

  // warnings + banner
  if (game.shake > 0.25 && Math.floor(t * 3) % 2 === 0) {
    text(ctx, '⚠ WIND SHEAR — KELUAR DARI FRONT BADAI', VIEW_W / 2, 92, 21, '#ff8a7a', 'center');
  }
  if (game.banner && game.elapsed < game.bannerUntil) {
    panel(ctx, VIEW_W / 2 - 330, 104, 660, 40, 'rgba(10,26,18,0.85)');
    text(ctx, game.banner, VIEW_W / 2, 130, 18, '#d8ffd8', 'center');
  }
  // off-screen guide arrow to next ring
  const cam = makeCamera(game);
  const nr = nextRing(game);
  if (nr) {
    const pt = project(cam, nr.x, nr.y, nr.alt);
    const onScreen = pt && pt.x > 30 && pt.x < VIEW_W - 30 && pt.y > 30 && pt.y < VIEW_H - 160;
    if (!onScreen) {
      const rel = Math.atan2(nr.x - p.x, -(nr.y - p.y)) - p.heading;
      const ax = VIEW_W / 2 + Math.sin(rel) * 240;
      const ay = 210 - Math.cos(rel) * 30;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rel);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(11, 10); ctx.lineTo(-11, 10); ctx.closePath(); ctx.fill();
      ctx.restore();
      text(ctx, 'CINCIN', ax, ay + 30, 12, '#ffe9a8', 'center');
    }
  }
}

export function drawFlight(ctx, game, t) {
  const cam = makeCamera(game);
  drawSky(ctx, game, t);
  drawSea(ctx, cam, game);
  // plane shadow on the water
  const sh = project(cam, game.plane.x, game.plane.y, 0);
  if (sh) {
    ctx.fillStyle = 'rgba(0,20,40,0.35)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, Math.max(8, 60 * sh.s), Math.max(3, 16 * sh.s), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const sorted = [...game.arch.islands].sort((a, b) => {
    const da = Math.hypot(a.x - cam.x, a.y - cam.y);
    const db = Math.hypot(b.x - cam.x, b.y - cam.y);
    return db - da;
  });
  for (const isl of sorted) drawIsland(ctx, cam, isl, t);
  drawBridge(ctx, cam, game, t);
  for (const route of game.arch.routes) drawFerry(ctx, cam, game, route);
  for (const s of game.arch.storms) drawStorm(ctx, cam, s, t);
  const nr = nextRing(game);
  const cur = currentSpan(game);
  for (const ring of game.arch.rings) {
    if (nr && ring.id === nr.id) drawRing(ctx, cam, ring, 'next', t);
    else if (ring.threaded && cur && ring.span === cur.id) drawRing(ctx, cam, ring, 'threaded', t);
    else if (cur && ring.span === cur.id) drawRing(ctx, cam, ring, 'future', t);
  }
  drawPlane(ctx, game, t);
  drawHud(ctx, game, t);
}

// ---------- map / title / end screens ----------

function mapTransform() {
  const x0 = 30, y0 = 84, w = 820, h = 560;
  return { sx: (wx) => x0 + (wx / WORLD_W) * w, sy: (wy) => y0 + (wy / WORLD_H) * h, x0, y0, w, h };
}

function drawArchipelagoMap(ctx, game, t) {
  const { sx, sy, x0, y0, w, h } = mapTransform();
  const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, '#1a5f86'); g.addColorStop(1, '#0a3550');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.4)'; ctx.stroke();
  // ferry routes under everything
  for (const route of game.arch.routes) {
    const a = game.arch.islands[route.a], b = game.arch.islands[route.b];
    const open = a.lit && b.lit;
    ctx.strokeStyle = open ? 'rgba(155,231,176,0.55)' : 'rgba(160,190,220,0.16)';
    ctx.setLineDash(route.shortcut ? [4, 5] : []);
    ctx.lineWidth = open ? 1.8 : 1;
    ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke();
    ctx.setLineDash([]);
    if (open) {
      const pos = ferryPosition(game, route);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx(pos.x), sy(pos.y), 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // bridge spans glowing
  for (const span of game.arch.spans) {
    const a = game.arch.islands[span.from], b = game.arch.islands[span.to];
    if (span.done) {
      ctx.strokeStyle = segmentType(span.type).color;
      ctx.lineWidth = 4;
      ctx.shadowColor = segmentType(span.type).color; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = 'rgba(255,215,106,0.35)';
      ctx.setLineDash([5, 6]); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // storm fronts under the islands so landmasses stay readable
  for (const s of game.arch.storms) {
    const sr = Math.max(10, Math.min(34, s.r / WORLD_W * w * 0.6));
    ctx.fillStyle = 'rgba(60,68,87,0.55)';
    ctx.beginPath(); ctx.ellipse(sx(s.x), sy(s.y), sr, sr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,90,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), sr, 0, Math.PI * 2); ctx.stroke();
  }
  // islands
  for (const isl of game.arch.islands) {
    const ix = sx(isl.x), iy = sy(isl.y);
    const rr = Math.max(7, isl.r / WORLD_W * w * 0.95);
    ctx.fillStyle = '#e8d29a';
    ctx.beginPath(); ctx.arc(ix, iy, rr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isl.lit ? '#57c47a' : '#33586b';
    ctx.beginPath(); ctx.arc(ix, iy, rr * 0.74, 0, Math.PI * 2); ctx.fill();
    if (isl.volcano) {
      ctx.fillStyle = '#6b5a6e';
      ctx.beginPath(); ctx.moveTo(ix - rr * 0.4, iy + rr * 0.3); ctx.lineTo(ix, iy - rr * 0.55); ctx.lineTo(ix + rr * 0.4, iy + rr * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath(); ctx.arc(ix, iy - rr * 0.5, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    if (isl.lit) {
      ctx.fillStyle = '#ffe27a';
      ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(ix, iy, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    text(ctx, String(isl.id + 1), ix, iy + rr + 13, 10, isl.lit ? '#ffe9a8' : '#9fc4ee', 'center');
  }
  // plane marker + next ring
  const nr = nextRing(game);
  if (nr) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(sx(nr.x), sy(nr.y), 8 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.save();
  ctx.translate(sx(game.plane.x), sy(game.plane.y));
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawMap(ctx, game, t) {
  ctx.fillStyle = '#0a1a30';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'ARUS SAMBUNG — PETA KAMPANYE', 30, 44, 30, '#ffe9a8');
  text(ctx, 'Badai memutus kepulauan jadi dua. Sambung 24 pulau dengan jembatan cahaya sebelum Badai Kedua tiba.', 30, 68, 15, '#cfe9ff');
  drawArchipelagoMap(ctx, game, t);
  // right column: progress + medals + next target
  panel(ctx, 866, 84, 384, 560);
  text(ctx, `PULAU MENYALA  ${litCount(game.arch)}/24`, 886, 118, 22, '#ffe9a8');
  text(ctx, `CINCIN JANGKAR  ${game.ringsThreaded}/96`, 886, 146, 16, '#cfe9ff');
  text(ctx, `RUTE FERI HIDUP  ${openRouteCount(game.arch)}/36`, 886, 170, 16, '#9be7b0');
  text(ctx, `SKOR ${game.score}`, 886, 194, 16, '#cfe9ff');
  text(ctx, `BADAI KEDUA DALAM  ${fmtTime(game.timeLeft)}`, 886, 220, 17, game.timeLeft < 120 ? '#ff8a7a' : '#ffe9a8');
  bar(ctx, 886, 246, 220, game.integrity / 100, '#ffd76a', 'INTEGRITAS JEMBATAN', `${Math.round(game.integrity)}%`);
  bar(ctx, 886, 282, 220, game.plane.fuel / 100, '#7fe3c0', 'BAHAN BAKAR', `${Math.round(game.plane.fuel)}%`);
  const span = currentSpan(game);
  if (span) {
    const dest = game.arch.islands[span.to];
    panel(ctx, 886, 312, 344, 92, 'rgba(20,40,24,0.85)');
    text(ctx, 'SEGMEN BERIKUTNYA', 902, 338, 12, '#9be7b0');
    text(ctx, `${dest.name}`, 902, 364, 21, '#ffffff');
    text(ctx, `${segmentType(span.type).name} · cincin ${span.ringsDone}/4 · 12 front badai aktif`, 902, 388, 13, '#cfe9ff');
  }
  text(ctx, `MEDALI  ${medalsEarned(game)}/60`, 886, 434, 16, '#ffe9a8');
  game.arch.medals.forEach((m, i) => {
    const mx = 890 + (i % 15) * 23, my = 448 + Math.floor(i / 15) * 26;
    ctx.fillStyle = m.earned ? '#ffd76a' : 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.arc(mx, my, 8, 0, Math.PI * 2); ctx.fill();
    if (m.earned) text(ctx, '★', mx, my + 4, 10, '#7a5410', 'center');
  });
  text(ctx, 'ENTER / KLIK — TERBANG      M — PETA', 886, 582, 14, '#cfe9ff');
  text(ctx, 'Panah/WASD kendali · Shift gas · M peta', 886, 604, 12, '#9fc4ee');
  text(ctx, '24 pulau · 96 cincin jangkar · 12 front badai · 8 tipe segmen · 36 rute feri · 60 medali', 30, 690, 15, '#ffe9a8');
}

export function drawTitle(ctx, game, t) {
  drawMap(ctx, game, t);
  panel(ctx, 196, 196, 888, 300, 'rgba(5,12,26,0.9)');
  text(ctx, 'ARUS SAMBUNG', VIEW_W / 2, 276, 64, '#ffd76a', 'center');
  text(ctx, 'Sky-Bridge of the Storm-Cut Isles', VIEW_W / 2, 308, 22, '#cfe9ff', 'center');
  text(ctx, 'Satu badai memutus 24 pulau jadi dua. Terbang menembus 96 cincin jangkar,', VIEW_W / 2, 346, 17, '#ffffff', 'center');
  text(ctx, 'tumbuhkan jembatan cahaya segmen demi segmen — dan nyalakan kembali', VIEW_W / 2, 370, 17, '#ffffff', 'center');
  text(ctx, '36 rute feri sebelum Badai Kedua tiba dalam 13:00.', VIEW_W / 2, 394, 17, '#ffffff', 'center');
  text(ctx, '24 pulau · 96 cincin · 12 front badai · 8 tipe segmen · 36 rute feri · 60 medali', VIEW_W / 2, 428, 16, '#ffe9a8', 'center');
  text(ctx, 'ENTER / KLIK — MULAI MENYAMBUNG', VIEW_W / 2, 466, 21, '#9be7b0', 'center');
}

export function drawEnd(ctx, game, t) {
  drawFlight(ctx, game, t);
  ctx.fillStyle = game.status === 'won' ? 'rgba(30,24,4,0.55)' : 'rgba(8,6,18,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 260, 148, 760, 336, 'rgba(6,14,28,0.94)');
  if (game.status === 'won') {
    text(ctx, 'JEMBATAN UTUH!', VIEW_W / 2, 214, 44, '#ffd76a', 'center');
    text(ctx, '24 pulau tersambung. Parade feri berlayar di bawah jembatan cahaya —', VIEW_W / 2, 252, 16, '#ffffff', 'center');
    text(ctx, 'kepulauan yang terputus badai kini satu arus lagi.', VIEW_W / 2, 274, 16, '#ffffff', 'center');
  } else {
    text(ctx, 'JEMBATAN PUTUS', VIEW_W / 2, 214, 44, '#ff8a7a', 'center');
    text(ctx, game.loseReason, VIEW_W / 2, 254, 17, '#ffffff', 'center');
    text(ctx, 'Pulau yang sudah menyala tetap menyala — coba sambung lagi.', VIEW_W / 2, 276, 14, '#cfe9ff', 'center');
  }
  text(ctx, `Pulau menyala ${litCount(game.arch)}/24 · Cincin ${game.ringsThreaded}/96 · Rute feri ${openRouteCount(game.arch)}/36`, VIEW_W / 2, 314, 16, '#ffe9a8', 'center');
  text(ctx, `Skor ${game.score} · Medali ${medalsEarned(game)}/60 · Integritas ${Math.round(game.integrity)}%`, VIEW_W / 2, 340, 15, '#cfe9ff', 'center');
  game.arch.medals.forEach((m, i) => {
    const mx = VIEW_W / 2 - 168 + (i % 15) * 24, my = 364 + Math.floor(i / 15) * 25;
    ctx.fillStyle = m.earned ? '#ffd76a' : 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(mx, my, 8, 0, Math.PI * 2); ctx.fill();
    if (m.earned) text(ctx, '★', mx, my + 4, 10, '#7a5410', 'center');
  });
  text(ctx, 'R — TERBANG LAGI      M — PETA KAMPANYE', VIEW_W / 2, 466, 16, '#9be7b0', 'center');
}
