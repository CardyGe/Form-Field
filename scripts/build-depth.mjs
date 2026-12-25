// Builds build/depth: the native depth helper and its Core ML model (Depth Anything V2 Small, Apache-2.0). Run once: node scripts/build-depth.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), output = path.join(root, 'build', 'depth');
const vendor = path.join(root, 'work', 'vendor-source', 'depth-anything-v2-small.mlpackage');
// The 364 × 210 conversion: near enough 16:9, and its answer is raw. Apple's own divides every frame by its nearest point, so a hand at the lens would push the whole room back.
const from = 'https://huggingface.co/rhythmic-visions/depth-anything-v2-small-coreml/resolve/6785c6d72663e2d8ba5a4cc34c00fbffde7e1406/DepthAnythingV2SmallF16_364x210.mlpackage';
const parts = {
  'Manifest.json': 'c01d9f10b489d7dd41e05efad58131e78f1ceef0e648367862d53358cd4c19bf',
  'Data/com.apple.CoreML/model.mlmodel': 'e5ab804a36e5c5c255571a2f6b78da53575672c80ffff997749ea26d6dbc302f',
  'Data/com.apple.CoreML/weights/weight.bin': 'd3cfc25b40df2c2aade386bdc8f7b008fac63b8141edf1ddf51866d3b8b71f58',
};
if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('This build recipe targets native Apple Silicon macOS.');
const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
for (const [name, sha256] of Object.entries(parts)) {
  const file = path.join(vendor, name);
  await fs.mkdir(path.dirname(file), { recursive: true });
  try { await fs.access(file); } catch { run('curl', ['-fLsS', '--retry', '2', '-o', file, `${from}/${name}`]); }
  if (crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex') !== sha256) throw new Error(`Checksum mismatch for ${name}.`);
}
await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });
run('xcrun', ['coremlcompiler', 'compile', vendor, output]);
run('xcrun', ['swiftc', '-O', '-target', 'arm64-apple-macos14.0', path.join(root, 'native', 'depth-helper.swift'), '-o', path.join(output, 'depth-helper')]);
const libraries = execFileSync('otool', ['-L', path.join(output, 'depth-helper')], { encoding: 'utf8' }).split('\n').slice(1).map(line => line.trim().split(' ')[0]).filter(Boolean);
if (libraries.some(name => !name.startsWith('/usr/lib/') && !name.startsWith('/System/Library/'))) throw new Error(`The helper needs more than macOS: ${libraries.join(', ')}`);
await fs.writeFile(path.join(output, 'NOTICE.txt'), `Depth Anything V2 Small, by Lihe Yang and others (https://github.com/DepthAnything/Depth-Anything-V2), Apache License 2.0.
Core ML conversion at 364 x 210: ${from}
The licence: https://www.apache.org/licenses/LICENSE-2.0\n`);
console.log(`Depth helper and model in ${path.relative(root, output)}`);
