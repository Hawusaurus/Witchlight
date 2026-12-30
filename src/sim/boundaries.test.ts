import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const simFolder = dirname(fileURLToPath(import.meta.url));

const sourceFiles = readdirSync(simFolder, { recursive: true, encoding: 'utf8' }).filter(
  (file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
);

const forbiddenGlobals = [
  /\bMath\.random\b/,
  /\bDate\.now\b/,
  /\bperformance\.now\b/,
  /\bwindow\b/,
  /\bdocument\b/,
];

// Strings are matched too, so that a `//` inside one is not taken for a comment.
const stringOrComment = /(['"`])(?:\\.|(?!\1)[^\\])*\1|\/\*[\s\S]*?\*\/|\/\/.*/g;

const importedModule = /(?:\bfrom|\b(?:import|require)\s*\(?)\s*(['"`])(.+?)\1/g;

function removeComments(source: string): string {
  return source.replace(stringOrComment, (match) => (match.startsWith('/') ? ' ' : match));
}

function isInsideSim(file: string, specifier: string): boolean {
  if (!specifier.startsWith('.')) return false;
  const target = join(simFolder, dirname(file), specifier);
  return !relative(simFolder, target).startsWith('..');
}

function findViolations(file: string): string[] {
  const code = removeComments(readFileSync(join(simFolder, file), 'utf8'));
  const outsideImports = [...code.matchAll(importedModule)]
    .map(([, , specifier = '']) => specifier)
    .filter((specifier) => !isInsideSim(file, specifier))
    .map((specifier) => `imports ${specifier}`);
  const globals = forbiddenGlobals
    .map((pattern) => code.match(pattern)?.[0])
    .filter((name) => name !== undefined)
    .map((name) => `uses ${name}`);
  return [...outsideImports, ...globals];
}

describe('src/sim boundaries', () => {
  it.each(sourceFiles)('%s stays independent of the rest of the game', (file) => {
    expect(findViolations(file)).toEqual([]);
  });
});
