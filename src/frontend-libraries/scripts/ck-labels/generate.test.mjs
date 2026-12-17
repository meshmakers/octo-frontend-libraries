// Tests of the CK label drift guard (`generate.mjs --check`, AB#6082). Run: node --test scripts/ck-labels/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const octoUi = path.resolve(here, '../../projects/meshmakers/octo-ui');
const generated = 'entity-forms/src/ck-labels/ck-labels.generated.ts';
const work = mkdtempSync(path.join(tmpdir(), 'ck-labels-test-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** Copies the committed generator outputs of octo-ui into the temp project. */
beforeEach(() => {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(path.join(work, 'i18n'), { recursive: true });
  mkdirSync(path.join(work, path.dirname(generated)), { recursive: true });
  for (const f of ['i18n/en.json', 'i18n/de.json', generated]) cpSync(path.join(octoUi, f), path.join(work, f));
});

/** Gives the i18n files of the temp project the line ending `eol`, whatever the checkout has. */
function setEol(eol) {
  for (const f of ['i18n/en.json', 'i18n/de.json']) {
    const full = path.join(work, f);
    writeFileSync(full, readFileSync(full, 'utf8').replace(/\r?\n/g, eol));
  }
}

const run = (...args) => spawnSync(process.execPath, [path.join(here, 'generate.mjs'), work, ...args], { encoding: 'utf8' });

/** Replaces the first occurrence of `from` in a file of the temp project. */
function tamper(file, from, to) {
  const full = path.join(work, file);
  const text = readFileSync(full, 'utf8');
  assert.ok(text.includes(from), `${file} contains ${from}`);
  writeFileSync(full, text.replace(from, to));
}

test('the committed CK label block equals the generator output', () => {
  const r = run('--check');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /committed files match/);
});

test('--check fails on a hand-edited German label and writes nothing', () => {
  tamper('i18n/de.json', '"rtBlueprintLocked": "Durch Blueprint gesperrt"', '"rtBlueprintLocked": "Hand edited"');
  const before = readFileSync(path.join(work, 'i18n/de.json'), 'utf8');
  const r = run('--check');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /CK label drift: .*de\.json/);
  assert.doesNotMatch(r.stderr, /en\.json/);
  assert.equal(readFileSync(path.join(work, 'i18n/de.json'), 'utf8'), before);
});

test('--check fails on a hand-edited English label and on the generated index', () => {
  tamper('i18n/en.json', '"rtBlueprintLocked": "Blueprint locked"', '"rtBlueprintLocked": "Locked"');
  tamper(generated, "  'System',", "  'System.Hand',");
  const r = run('--check');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /en\.json/);
  assert.match(r.stderr, /ck-labels\.generated\.ts/);
});

test('a generator run reverts a hand edit to the de-attributes.mjs text', () => {
  tamper('i18n/de.json', '"rtBlueprintLocked": "Durch Blueprint gesperrt"', '"rtBlueprintLocked": "Hand edited"');
  assert.equal(run().status, 0);
  assert.equal(
    readFileSync(path.join(work, 'i18n/de.json'), 'utf8'),
    readFileSync(path.join(octoUi, 'i18n/de.json'), 'utf8'),
  );
  assert.equal(run('--check').status, 0);
});

for (const [name, eol] of [
  ['LF', '\n'],
  ['CRLF', '\r\n'],
]) {
  test(`i18n files with ${name} line endings: --check passes, a hand edit is found and reverted, the line ending stays`, () => {
    setEol(eol);
    const committed = readFileSync(path.join(work, 'i18n/de.json'), 'utf8');
    const clean = run('--check');
    assert.equal(clean.status, 0, clean.stderr);

    tamper('i18n/de.json', '"rtBlueprintLocked": "Durch Blueprint gesperrt"', '"rtBlueprintLocked": "Hand edited"');
    const drifted = run('--check');
    assert.equal(drifted.status, 1);
    assert.match(drifted.stderr, /CK label drift: .*de\.json/);

    assert.equal(run().status, 0);
    assert.equal(readFileSync(path.join(work, 'i18n/de.json'), 'utf8'), committed);
  });
}
