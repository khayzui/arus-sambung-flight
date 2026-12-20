// autotest runner (Node ESM): imports the game's own test suite.
import { runAutotest } from './game/src/shots.js';

const results = runAutotest();
let failed = 0;
for (const r of results) {
  console.log((r.ok ? 'PASS' : 'FAIL') + ' ' + r.name);
  if (!r.ok) failed++;
}
console.log(results.length - failed + '/' + results.length + ' passed');
process.exitCode = failed ? 1 : 0;
