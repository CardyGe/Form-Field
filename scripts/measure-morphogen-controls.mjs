// Measures how much each Morphogen control (and macro) changes the picture after 2 s. Run: npm run measure:morphogen
// Writes work/morphogen/control-sweep.json and sweep-sheet.png.
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchSweep, runSweep, sweepOut } from './morphogen-sweep.mjs';

await fs.mkdir(sweepOut, { recursive: true });
const sweep = await launchSweep();
try {
  const { result, sheet } = await runSweep(sweep);
  await fs.writeFile(path.join(sweepOut, 'control-sweep.json'), JSON.stringify(result, null, 2));
  await fs.writeFile(path.join(sweepOut, 'sweep-sheet.png'), sheet);
  const fmt = v => v.toFixed(4).padStart(7);
  console.log('control'.padEnd(16), '   diff  low..high');
  for (const [key, r] of Object.entries(result).sort((a, b) => b[1].diff - a[1].diff))
    console.log(key.padEnd(16), fmt(r.diff), `${r.low}..${r.high}`, r.diffDown === undefined ? '' : `(down ${fmt(r.diffDown).trim()}, up ${fmt(r.diffUp).trim()})`);
  if (sweep.errors.length) { console.error('page errors:', sweep.errors); process.exitCode = 1; }
} finally { await sweep.close(); }
