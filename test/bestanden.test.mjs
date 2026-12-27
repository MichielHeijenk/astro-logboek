// De app wordt zonder bouwstap gepubliceerd: controleer of alles wat hij nodig heeft er ook is.

import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const wortel = join(import.meta.dirname, '..');
const lees = pad => readFileSync(join(wortel, pad), 'utf8');
const modules = globSync('js/**/*.js', { cwd: wortel }).map(p => p.replaceAll('\\', '/'));

test('sw.js kent precies de bestanden van de app', () => {
  const lijst = new Function(lees('sw.js').match(/const BESTANDEN = \[.*?\];/s)[0] + 'return BESTANDEN')();
  for (const pad of lijst) assert.ok(existsSync(join(wortel, pad)), pad);
  assert.deepEqual(lijst.filter(p => p.startsWith('js/')).sort(), modules.sort());
  assert.equal(lees('sw.js').match(/VERSIE = (\d+)/)[1], lees('js/versie.js').match(/VERSIE = (\d+)/)[1]);
});

test('elke import wijst naar een bestaand bestand', () => {
  for (const pad of modules) {
    for (const [, doel] of lees(pad).matchAll(/from '(\.[^']+)'|import '(\.[^']+)'/g)) {
      if (doel) assert.ok(existsSync(join(wortel, dirname(pad), doel)), `${pad}: ${doel}`);
    }
  }
});

test('elk element dat de code gebruikt staat in index.html, en elk id is uniek', () => {
  const ids = [...lees('index.html').matchAll(/\bid="([\w-]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const pad of modules) {
    for (const [, id] of lees(pad).matchAll(/\$\('#([\w-]+)[ ']\)?/g)) {
      if (!id.endsWith('-')) assert.ok(ids.includes(id), `${pad}: #${id}`);
    }
  }
});
