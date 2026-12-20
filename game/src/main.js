// main.js — boot, screen flow and the render loop for ARUS SAMBUNG.
// Screens: title -> flight <-> map -> end. ?shot=flight|map|storm|win
// stages a deterministic screenshot state; ?test=1 runs the autotest.

import { createGame, updateGame, nextRing } from './world.js';
import { drawFlight, drawTitle, drawMap, drawEnd, VIEW_W, VIEW_H } from './render.js';
import { createInput } from './input.js';
import { stageShot, runAutotest } from './shots.js';
import {
  ensureAudio, setEngine, ringChime, islandFanfare, medalSound, loseSound, winSound,
} from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const statusEl = document.getElementById('status');

let screen = 'title';
let game = createGame(20261220);
let prevRings = 0, prevLit = 1, prevMedals = 0;

function announce(text) { if (statusEl) statusEl.textContent = text; }

if (params.get('test') === '1') {
  window.__autotest = runAutotest();
}

if (shot) {
  const staged = stageShot(shot);
  game = staged.game;
  screen = staged.screen;
  window.__staged = { shot, screen, rings: game.ringsThreaded, status: game.status };
}

const input = createInput(canvas, {
  onStart() {
    ensureAudio();
    if (screen === 'title' || screen === 'map') { screen = 'flight'; announce('Terbang: sambung cincin jangkar berikutnya.'); }
    else if (screen === 'end') { restart(); }
  },
  onMap() {
    if (screen === 'flight') screen = 'map';
    else if (screen === 'map') screen = 'flight';
    else if (screen === 'end') screen = 'map';
  },
  onRestart() { restart(); },
});

function restart() {
  game = createGame(20261220);
  prevRings = 0; prevLit = 1; prevMedals = 0;
  screen = 'flight';
  announce('Kampanye baru: sambung 24 pulau sebelum Badai Kedua.');
}

function soundEvents() {
  if (game.ringsThreaded > prevRings) {
    const ring = game.arch.rings[game.ringsThreaded - 1];
    ringChime(ring ? ring.order : 0);
    prevRings = game.ringsThreaded;
  }
  const lit = game.arch.islands.filter((i) => i.lit).length;
  if (lit > prevLit) { islandFanfare(); prevLit = lit; announce(game.lastEvent); }
  const medals = game.arch.medals.filter((m) => m.earned).length;
  if (medals > prevMedals) { medalSound(); prevMedals = medals; }
  if (game.status === 'won' && screen === 'flight') { winSound(); screen = 'end'; }
  if (game.status === 'lost' && screen === 'flight') { loseSound(); screen = 'end'; }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (screen === 'flight') {
    updateGame(game, dt, input);
    soundEvents();
  }
  setEngine(game.plane.throttle, screen === 'flight');
  if (screen === 'title') drawTitle(ctx, game, t);
  else if (screen === 'map') drawMap(ctx, game, t);
  else if (screen === 'end') drawEnd(ctx, game, t);
  else drawFlight(ctx, game, t);
  requestAnimationFrame(frame);
}

if (shot) {
  // staged frames: render once, frozen, so captures are deterministic
  const t = 42.5;
  if (screen === 'title') drawTitle(ctx, game, t);
  else if (screen === 'map') drawMap(ctx, game, t);
  else if (screen === 'end') drawEnd(ctx, game, t);
  else drawFlight(ctx, game, t);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

announce('ARUS SAMBUNG: sambung 24 pulau dengan jembatan cahaya. Tekan Enter untuk terbang.');
