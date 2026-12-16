#!/usr/bin/env node
// i18n check of the libraries (Studio i18n concept §9). Part of `npm run lint` and CI.
//
// Every library that ships translations has `projects/meshmakers/<lib>/i18n/en.json` + `de.json`
// (packaged as an asset, merged by the host app's translation loader). Errors (exit 1):
//   1. parity      — a key exists in one language but not in the other,
//   2. placeholder — a key's placeholders (`{{ name }}` of ngx-translate, `{name}` of the *_MESSAGES
//                    defaults) differ between the languages,
//   3. format      — a value is not a string / an object (arrays, numbers, null),
//   4. namespace   — a key lies outside the library's namespace `MM.<LIB>.` (e.g. `MM.SHARED_UI.`),
//   5. missing     — a `MM.<LIB>.…` key literal in a library's code is not in that library's en.json,
//   6. ratchet     — more hard-coded UI strings in a library area than recorded in
//                    scripts/i18n-raw-strings.baseline.json (same heuristic as the Studio ratchet).
//                    After externalising strings, lower the baseline with
//                    `--update-baseline` (it only lowers, never raises). Only areas listed in the
//                    baseline's `deferred` map (area -> reason with the AB# that translates them) may
//                    keep raw strings, up to their `areas` value; every other area is held at 0.
//                    The deferred rule runs a self-test on fixtures on every check.
//   7. locale      — more locale-less formatting calls in a library area than recorded under `locale`
//                    in the same baseline file: a hard-coded 'en-US' literal, toLocaleString() /
//                    toLocaleDateString() / toLocaleTimeString() without a locale argument, and
//                    `Intl.*Format` / `Intl.Collator` / `Intl.PluralRules` without a locale (`()` or
//                    `(undefined`). Format with the host language (MM_LANGUAGE) instead. The time
//                    zone lookup `Intl.DateTimeFormat().resolvedOptions()` is not counted; a
//                    deliberate exception carries `i18n-raw-ok` (same rule as the ratchet).
// Usage: node scripts/i18n-check.mjs [--update-baseline] [--verbose]
// `--verbose` lists the strings / locale hits of an area over its baseline.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libsDir = path.join(root, 'projects', 'meshmakers');
const LANGUAGES = ['en', 'de'];
const baselineFile = path.join(root, 'scripts', 'i18n-raw-strings.baseline.json');
const updateBaseline = process.argv.includes('--update-baseline');
const verbose = process.argv.includes('--verbose');
const warnings = [];
/** English key sets per library namespace (`MM.OCTO_UI` -> keys of octo-ui/i18n/en.json). */
const enKeysByNamespace = new Map();

function flatten(node, prefix, out, errors, file) {
  for (const [key, value] of Object.entries(node)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out.set(full, value);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      flatten(value, full, out, errors, file);
    } else {
      errors.push(`${file}: ${full} must be a string or an object`);
    }
  }
  return out;
}

function placeholders(text) {
  const names = new Set();
  for (const m of text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) names.add(`{{${m[1]}}}`);
  for (const m of text.replace(/\{\{[^}]*\}\}/g, '').matchAll(/\{(\w+)\}/g)) names.add(`{${m[1]}}`);
  return [...names].sort().join(',');
}

const errors = [];
let checked = 0;
for (const lib of readdirSync(libsDir)) {
  const dir = path.join(libsDir, lib, 'i18n');
  if (!existsSync(dir)) continue;
  const namespace = `MM.${lib.replace(/-/g, '_').toUpperCase()}.`;
  const tables = {};
  for (const lang of LANGUAGES) {
    const file = path.join(dir, `${lang}.json`);
    const rel = path.relative(root, file);
    if (!existsSync(file)) {
      errors.push(`${rel}: missing`);
      continue;
    }
    try {
      tables[lang] = flatten(JSON.parse(readFileSync(file, 'utf8')), '', new Map(), errors, rel);
    } catch (e) {
      errors.push(`${rel}: invalid JSON (${e.message})`);
    }
  }
  if (!tables.en || !tables.de) continue;
  checked++;
  enKeysByNamespace.set(namespace.slice(0, -1), tables.en);
  for (const [a, b] of [['en', 'de'], ['de', 'en']]) {
    for (const key of tables[a].keys()) {
      if (!tables[b].has(key)) errors.push(`${lib}: "${key}" is in ${a}.json but not in ${b}.json`);
    }
  }
  for (const [key, en] of tables.en) {
    if (!key.startsWith(namespace)) errors.push(`${lib}: "${key}" is outside the namespace ${namespace}*`);
    const de = tables.de.get(key);
    if (de !== undefined && placeholders(en) !== placeholders(de)) {
      errors.push(`${lib}: "${key}" placeholders differ (en: ${placeholders(en) || '-'}, de: ${placeholders(de) || '-'})`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Source files of the libraries (key check + raw-string ratchet)

/** Library code: .ts and .html, without specs, test fixtures, generated GraphQL and docs. */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (['graphQL', 'node_modules', 'testing', 'i18n', 'assets', 'styles', 'fonts'].includes(name)) continue;
      walk(full, out);
    } else if (/\.(ts|html)$/.test(name) && !/\.(spec|snapshot|d|stories)\.ts$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const KEY_PATTERN = /^[A-Z][A-Z0-9_]*(\.[A-Za-z0-9_-]+)+$/;

// 5. MM.<LIB>.… key literals must exist in that library's en.json
const libFiles = [];
for (const lib of readdirSync(libsDir)) {
  const libDir = path.join(libsDir, lib);
  if (!statSync(libDir).isDirectory()) continue;
  for (const file of walk(libDir)) {
    libFiles.push({ lib, rel: path.relative(libDir, file), text: readFileSync(file, 'utf8') });
  }
}
for (const { lib, rel, text } of libFiles) {
  for (const m of text.matchAll(/['"`](MM\.[A-Z][A-Z0-9_]*(?:\.[A-Za-z0-9_-]+)+)['"`]/g)) {
    const key = m[1];
    const ns = key.split('.').slice(0, 2).join('.');
    const table = enKeysByNamespace.get(ns);
    if (!table) continue; // namespace of a library without translations (e.g. docs examples)
    if (!table.has(key) && ![...table.keys()].some((k) => k.startsWith(`${key}.`))) {
      errors.push(`${lib}: "${key}" (used in ${rel}) is not in ${ns.replace('MM.', '').toLowerCase().replace(/_/g, '-')}/i18n/en.json`);
    }
  }
}

// 6. raw string ratchet — the heuristic of the Studio's scripts/i18n-check.mjs (concept §1.1)
const LETTERS = /[A-Za-z]{2,}/;
const TEXT_ATTRS = 'title|placeholder|aria-label|label|text|tooltip|hint|description|message|header|emptyText|confirmText';

function isRaw(s) {
  const t = s.trim();
  if (!LETTERS.test(t) || KEY_PATTERN.test(t)) return false;
  if (/^[\w$.-]+$/.test(t) && !/\s/.test(t) && !/^[A-Z][a-z]/.test(t)) return false; // identifiers, paths
  if (/^(https?:|\/|#|\.|\{|<)/.test(t)) return false;
  return true;
}

function templateStrings(html) {
  const found = [];
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/\{\{[\s\S]*?\}\}/g, ' ')
    .replace(/@(if|else if|for|switch|case|defer|let)\b[^{]*\{/g, ' ')
    .replace(/@else\s*\{|@default\s*\{|@empty\s*\{|@placeholder\s*\{|@loading\s*\{/g, ' ');
  for (const m of cleaned.matchAll(/>([^<>]+)</g)) {
    const t = m[1].replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim();
    if (isRaw(t)) found.push(t);
  }
  for (const m of cleaned.matchAll(new RegExp(`\\s(?:${TEXT_ATTRS})="([^"]*)"`, 'g'))) {
    if (isRaw(m[1])) found.push(m[1].trim());
  }
  for (const m of cleaned.matchAll(new RegExp(`\\[(?:${TEXT_ATTRS})\\]="'([^']*)'"`, 'g'))) {
    if (isRaw(m[1])) found.push(m[1].trim());
  }
  return found;
}

function tsStrings(ts) {
  const found = [];
  const str = `'((?:[^'\\\\\\n]|\\\\.)*)'|"((?:[^"\\\\\\n]|\\\\.)*)"|\`((?:[^\`\\\\]|\\\\.)*?)\``;
  const msg = new RegExp(`\\b(?:show(?:Error|Success|Warning|Info)\\w*|notify|confirm\\w*|show\\w*Dialog|new Error)\\(\\s*(?:${str})`, 'g');
  const prop = new RegExp(`\\b(?:text|label|title|tooltip|placeholder|description|header|message|displayName|hint|confirmText|emptyText):\\s*(?:${str})`, 'g');
  for (const re of [msg, prop]) {
    for (const m of ts.matchAll(re)) {
      const value = (m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ' ');
      if (isRaw(value)) found.push(value.trim());
    }
  }
  for (const m of ts.matchAll(/template:\s*`([\s\S]*?)`/g)) found.push(...templateStrings(m[1]));
  return found;
}

/**
 * Area of a library file: `<lib>/<secondary entry point>` (e.g. `octo-ui/entity-forms`) or
 * `<lib>/<folder under src/lib>` (e.g. `octo-ui/property-grid`), else `<lib>/(root)`.
 */
function areaOf(lib, rel) {
  const parts = rel.split(path.sep);
  if (parts[0] === 'src') {
    return parts[1] === 'lib' && parts.length > 3 ? `${lib}/${parts[2]}` : `${lib}/(root)`;
  }
  return parts.length > 1 ? `${lib}/${parts[0]}` : `${lib}/(root)`;
}

/**
 * A library's English defaults by design (the `DEFAULT_*_MESSAGES` / `DEFAULT_*_LABELS` objects of
 * the `*_MESSAGES` tokens, D5) are not raw strings: they are the fallback of the translation and
 * mirrored in i18n/en.json. Their object literals are cut out before the scan (up to the first
 * `};` at the start of a line).
 */
function withoutDefaults(text) {
  return text.replace(/export const DEFAULT_\w+_(?:MESSAGES|LABELS)\b[^=]*=\s*\{[\s\S]*?\n\};/g, ' ');
}

/**
 * Text that is deliberately not translated — a developer-facing exception (`new Error('…')` of a
 * misconfigured host), a product name ("MongoDB"), a technical token — carries `i18n-raw-ok` on the
 * same line or on the line before (the same rule as `i18n-format-ok` in the Studio check). Such lines
 * are blanked before the scan.
 */
function withoutMarkedLines(text) {
  const lines = text.split('\n');
  return lines
    .map((line, i) => (line.includes('i18n-raw-ok') || (lines[i - 1] ?? '').includes('i18n-raw-ok') ? '' : line))
    .join('\n');
}

const perArea = {};
for (const { lib, rel, text } of libFiles) {
  const source = withoutMarkedLines(text);
  // Comments are no UI: a JSDoc example such as `title: 'Delete adapter X?'` is not counted (AB#6082 M8b).
  const strings = rel.endsWith('.html') ? templateStrings(source) : tsStrings(withoutDefaults(withoutComments(source)));
  if (!strings.length) continue;
  const area = areaOf(lib, rel);
  perArea[area] ??= new Set();
  strings.forEach((s) => perArea[area].add(s));
}
const counts = Object.fromEntries(Object.keys(perArea).sort().map((a) => [a, perArea[a].size]));

// 7. locale check — formatting follows the host language, not the browser default or a fixed 'en-US'
const LOCALE_PATTERNS = [
  /['"`]en-US['"`]/g,
  /\.toLocale(?:Date|Time)?String\(\s*(?:\)|undefined\b)/g,
  /\bIntl\.(?:\w+Format|Collator|PluralRules)\(\s*(?:\)(?!\s*\.resolvedOptions\(\))|undefined\b)/g,
];

/** Blanks comments: block comments, and `//` comments at the start of a line or after whitespace. */
function withoutComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, '$1');
}

const localeHits = {};
for (const { lib, rel, text } of libFiles) {
  const lines = withoutComments(withoutMarkedLines(text)).split('\n');
  lines.forEach((line, i) => {
    for (const re of LOCALE_PATTERNS) {
      for (const m of line.matchAll(re)) {
        (localeHits[areaOf(lib, rel)] ??= []).push(`${rel}:${i + 1}: ${m[0]}`);
      }
    }
  });
}
const localeCounts = Object.fromEntries(Object.keys(localeHits).sort().map((a) => [a, localeHits[a].length]));
const localeTotal = Object.values(localeCounts).reduce((n, c) => n + c, 0);
const total = Object.values(counts).reduce((n, c) => n + c, 0);

/**
 * Deferred areas (AB#6082 M8b): an area may keep raw strings only while the baseline's `deferred` map names it
 * with a reason that references the work item that translates it (`"<area>": "AB#<id> …"`). Every other area is
 * held at 0, whatever its `areas` value says, so a new raw string outside a deferred area always fails; a deferred
 * area may not grow beyond its `areas` value. A deferred entry whose area is clean again is stale and must go.
 * Pure function so that the self-test below runs it on fixtures.
 */
function ratchetFindings(current, baselineJson, msg = (area, count, allowed) => `${area} has ${count}, baseline ${allowed}`) {
  const found = { errors: [], warnings: [] };
  const areas = baselineJson.areas ?? {};
  const deferred = baselineJson.deferred ?? {};
  for (const [area, reason] of Object.entries(deferred)) {
    if (typeof reason !== 'string' || !/AB#\d+/.test(reason)) found.errors.push(`ratchet: deferred area ${area} needs a reason with the work item that translates it (AB#<id>)`);
    if (!(areas[area] > 0)) found.errors.push(`ratchet: deferred area ${area} has baseline ${areas[area] ?? 0} — remove the stale deferred entry`);
  }
  for (const [area, allowed] of Object.entries(areas)) {
    if (allowed > 0 && !(area in deferred)) found.errors.push(`ratchet: ${area} has baseline ${allowed} but is not deferred — only areas in the "deferred" map may keep raw strings`);
  }
  for (const [area, count] of Object.entries(current)) {
    const allowed = area in deferred ? (areas[area] ?? 0) : 0;
    if (count > allowed) found.errors.push(`ratchet: ${msg(area, count, allowed)}`);
    else if (count < allowed) found.warnings.push(`ratchet: ${area} dropped to ${count} (baseline ${allowed}) — lower it with --update-baseline`);
  }
  return found;
}

/** `--update-baseline` only lowers: an area never rises above its previous value, a new area is written as 0. */
function loweredAreas(current, previous) {
  const areas = {};
  for (const area of new Set([...Object.keys(previous), ...Object.keys(current)])) {
    areas[area] = Math.min(current[area] ?? 0, previous[area] ?? 0);
  }
  return Object.fromEntries(Object.keys(areas).sort().map((a) => [a, areas[a]]));
}

/** Fixtures of the deferred rule, run on every check. */
function selfTestDeferred() {
  const failures = [];
  const base = { areas: { 'lib/ai': 3, 'lib/clean': 0 }, deferred: { 'lib/ai': 'AB#10963 later' } };
  const cases = [
    ['deferred area at its baseline passes', { 'lib/ai': 3 }, base, 0],
    ['deferred area may not grow', { 'lib/ai': 4 }, base, 1],
    ['new raw string in a clean area fails', { 'lib/clean': 1 }, base, 1],
    ['new raw string in an unknown area fails', { 'lib/new': 1 }, base, 1],
    ['baseline > 0 without a deferred entry fails', {}, { areas: { 'lib/x': 2 } }, 1],
    ['non-deferred area with a raised baseline still fails', { 'lib/x': 2 }, { areas: { 'lib/x': 2 } }, 2],
    ['deferred reason without AB# fails', { 'lib/ai': 3 }, { areas: { 'lib/ai': 3 }, deferred: { 'lib/ai': 'later' } }, 1],
    ['stale deferred entry fails', {}, { areas: { 'lib/ai': 0 }, deferred: { 'lib/ai': 'AB#10963 later' } }, 1],
  ];
  for (const [name, current, baselineJson, expected] of cases) {
    const got = ratchetFindings(current, baselineJson).errors.length;
    if (got !== expected) failures.push(`self-test "${name}": expected ${expected} error(s), got ${got}`);
  }
  const lowered = loweredAreas({ a: 5, b: 1, c: 2 }, { a: 3, b: 4 });
  if (JSON.stringify(lowered) !== JSON.stringify({ a: 3, b: 1, c: 0 })) failures.push(`self-test "update only lowers": got ${JSON.stringify(lowered)}`);
  return failures;
}
errors.push(...selfTestDeferred());

if (updateBaseline) {
  // Only lowers (loweredAreas); the deferred map is kept, minus entries whose area is clean now.
  const previousJson = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {};
  const sorted = loweredAreas(counts, previousJson.areas ?? {});
  const deferred = Object.fromEntries(Object.entries(previousJson.deferred ?? {}).filter(([a]) => sorted[a] > 0));
  const loweredTotal = Object.values(sorted).reduce((n, c) => n + c, 0);
  const previousLocale = previousJson.locale?.areas ?? {};
  const localeAreas = { ...Object.fromEntries(Object.keys(previousLocale).map((a) => [a, 0])), ...localeCounts };
  const localeSorted = Object.fromEntries(Object.keys(localeAreas).sort().map((a) => [a, localeAreas[a]]));
  const locale = { total: localeTotal, areas: localeSorted };
  writeFileSync(baselineFile, JSON.stringify({ total: loweredTotal, areas: sorted, deferred, locale }, null, 2) + '\n');
  console.log(`i18n-check: baseline written (${loweredTotal} raw strings in deferred areas, ${localeTotal} locale-less formatting calls)`);
} else if (!existsSync(baselineFile)) {
  errors.push(`ratchet: ${path.relative(root, baselineFile)} is missing (run with --update-baseline)`);
} else {
  const baselineJson = JSON.parse(readFileSync(baselineFile, 'utf8'));
  const found = ratchetFindings(counts, baselineJson, (area, count, allowed) => {
    if (verbose) [...perArea[area]].forEach((s) => console.error(`      ${s}`));
    return `${area} has ${count} hard-coded UI strings, baseline ${allowed} — externalise new texts (i18n/en.json + de.json, mmT)`;
  });
  errors.push(...found.errors);
  warnings.push(...found.warnings);
  const localeBaseline = JSON.parse(readFileSync(baselineFile, 'utf8')).locale?.areas ?? {};
  for (const [area, count] of Object.entries(localeCounts)) {
    const allowed = localeBaseline[area] ?? 0;
    if (count > allowed) {
      errors.push(`locale: ${area} has ${count} locale-less formatting call(s), baseline ${allowed} — format with the host language (MM_LANGUAGE), not 'en-US' or no locale`);
      if (verbose) localeHits[area].forEach((hit) => console.error(`      ${hit}`));
    } else if (count < allowed) {
      warnings.push(`locale: ${area} dropped to ${count} (baseline ${allowed}) — lower it with --update-baseline`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
if (verbose || warnings.length <= 10) warnings.forEach((w) => console.warn(`  warning: ${w}`));
else console.warn(`  ${warnings.length} warning(s) (lowered ratchet), --verbose lists them`);
if (errors.length) {
  console.error(`i18n-check: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`i18n-check: OK (${checked} librar${checked === 1 ? 'y' : 'ies'} with translations, en = de; ${total} raw UI strings in the ratchet; ${localeTotal} locale-less formatting calls)`);
