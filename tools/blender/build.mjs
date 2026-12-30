// Rebuilds the game's models from their Blender scripts: npm run models [-- trees]
// Set BLENDER to use a Blender that is not in the usual place.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const output = join(folder, '../../assets/models');
/** Used by the model scripts, but no models themselves. */
const SHARED = ['common.py', 'shapes.py'];

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const base = join(process.env.ProgramFiles ?? 'C:/Program Files', 'Blender Foundation');
  if (!existsSync(base)) return undefined;
  return readdirSync(base)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    .map((name) => join(base, name, 'blender.exe'))
    .find((path) => existsSync(path));
}

const blender = findBlender();
if (!blender) {
  console.error('Blender was not found. Install it, or set BLENDER to its program file.');
  process.exit(1);
}

const all = readdirSync(folder)
  .filter((file) => file.endsWith('.py') && !SHARED.includes(file))
  .map((file) => file.slice(0, -3));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !all.includes(name));
if (unknown.length > 0) {
  console.error(`Unknown model script: ${unknown.join(', ')}. There is: ${all.join(', ')}`);
  process.exit(1);
}

for (const name of wanted.length > 0 ? wanted : all) {
  console.log(`Building ${name} ...`);
  const args = ['--background', '--factory-startup', '--python-exit-code', '1'];
  const result = spawnSync(blender, [...args, '--python', join(folder, `${name}.py`), '--', output], { encoding: 'utf8' });
  const lines = `${result.stdout ?? ''}${result.stderr ?? ''}`.split(/\r?\n/);
  if (result.status !== 0) {
    console.error(lines.slice(-30).join('\n'));
    process.exit(1);
  }
  console.log(lines.filter((line) => line.startsWith('MODEL ')).join('\n'));
}
