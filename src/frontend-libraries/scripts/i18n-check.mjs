#!/usr/bin/env node
// i18n check of the libraries (Studio i18n concept §9). Part of `npm run lint` and CI.
//
// Every library that ships translations has `projects/meshmakers/<lib>/i18n/en.json` + `de.json`
// (packaged as an asset, merged by the host app's translation loader). Errors (exit 1):
//   1. parity      — a key exists in one language but not in the other,
//   2. placeholder — a key's placeholders (`{{ name }}` of ngx-translate, `{name}` of the *_MESSAGES
//                    defaults) differ between the languages,
//   3. format      — a value is not a string / an object (arrays, numbers, null),
//   4. namespace   — a key lies outside the library's namespace `MM.<LIB>.` (e.g. `MM.SHARED_UI.`;
//                    a library in NAMESPACE_OVERRIDES uses its own, e.g. octo-ai-console -> `MM.AI_CONSOLE.`),
//   5. missing     — a `MM.<LIB>.…` key literal in a library's code is not in that library's en.json,
//   6. ratchet     — more hard-coded UI strings in a library area than recorded in
//                    scripts/i18n-raw-strings.baseline.json (same heuristic as the Studio ratchet).
//                    After externalising strings, lower the baseline with
//                    `--update-baseline` (it only lowers, never raises). Only areas listed in the
//                    baseline's `deferred` map (area -> reason with the AB# that translates them) may
//                    keep raw strings, up to their `areas` value; every other area is held at 0.
//                    Template text glued to an interpolation (`propert{{ n === 1 ? 'y' : 'ies' }}`)
//                    counts as raw (AB#11208).
//                    The deferred rule, the interpolation rule and the comment stripping (a tokenizer: comment openers in
//                    strings, templates and regex literals are text) run self-tests on every check.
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

/** Libraries whose namespace is not `MM.<LIB>` (concept D4: the AI console keys are `MM.AI_CONSOLE.*`, AB#10963). */
const NAMESPACE_OVERRIDES = { 'octo-ai-console': 'MM.AI_CONSOLE' };
/** Library folder of a namespace, for the "missing key" message. */
const libOfNamespace = new Map();
for (const lib of readdirSync(libsDir)) {
  const dir = path.join(libsDir, lib, 'i18n');
  if (!existsSync(dir)) continue;
  const namespace = `${NAMESPACE_OVERRIDES[lib] ?? `MM.${lib.replace(/-/g, '_').toUpperCase()}`}.`;
  libOfNamespace.set(namespace.slice(0, -1), lib);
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

/** Library code: .ts and .html, without specs, test fixtures (`*.fixture.ts`), generated GraphQL and docs. */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (['graphQL', 'node_modules', 'testing', 'i18n', 'assets', 'styles', 'fonts'].includes(name)) continue;
      walk(full, out);
    } else if (/\.(ts|html)$/.test(name) && !/\.(spec|snapshot|d|stories|fixture)\.ts$/.test(name)) {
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
      errors.push(`${lib}: "${key}" (used in ${rel}) is not in ${libOfNamespace.get(ns) ?? ns}/i18n/en.json`);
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

/**
 * Text glued to an interpolation (`propert{{ n === 1 ? 'y' : 'ies' }}`, `{{ n }}items`): blanking the
 * interpolation leaves a word fragment that looks like an identifier ("propert") and passed the scan
 * (AB#11208). Such a text node counts as raw, with `…` for each interpolation.
 */
function gluedInterpolationStrings(html) {
  const found = [];
  for (const m of html.matchAll(/>([^<>]*)</g)) {
    const text = m[1];
    if (/[A-Za-z]{2}\{\{|\}\}[A-Za-z]{2}/.test(text)) found.push(text.replace(/\{\{[\s\S]*?\}\}/g, '…').replace(/\s+/g, ' ').trim());
  }
  return found;
}

function templateStrings(html) {
  const found = [];
  const withoutCode = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ');
  found.push(...gluedInterpolationStrings(withoutCode));
  const cleaned = withoutCode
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

/**
 * Blanks comments (block and line comments) and keeps everything else in place: line breaks stay, so line numbers
 * of the locale check do not move. It reads the source as a small tokenizer, so a comment opener inside a string,
 * template literal or regular expression literal is text, not a comment (`'/*'`, `"http://x"`, `` `a // b` ``,
 * `/\/*x/`): before AB#6082 M8b-2 a regex blanked from a `/*` inside a string to the next `*\/` and hid the raw
 * strings in between. Code inside `${…}` of a template literal is read as code again (its comments are blanked,
 * nested strings and templates are skipped). A `/` starts a regular expression literal where an expression can
 * start (after an operator, an opening bracket, `,`, `;`, `:`, `?`, `return` and the like or at the start).
 */
function withoutComments(text) {
  const out = text.split('');
  const blank = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  const n = text.length;
  // Each frame: 'code' (top level or inside `${`, with its brace depth) or 'template'.
  const stack = [{ kind: 'code', depth: 0 }];
  let lastSignificant = '';
  let lastWord = '';
  let i = 0;
  const regexCanStart = () =>
    lastSignificant === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(lastSignificant) ||
    /^(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(lastWord);
  const skipQuoted = (quote) => {
    i++;
    while (i < n && text[i] !== quote && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
    i++;
  };
  while (i < n) {
    const frame = stack[stack.length - 1];
    const c = text[i];
    if (frame.kind === 'template') {
      if (c === '\\') i += 2;
      else if (c === '`') { stack.pop(); i++; lastSignificant = '`'; lastWord = ''; }
      else if (c === '$' && text[i + 1] === '{') { stack.push({ kind: 'code', depth: 0 }); i += 2; lastSignificant = '{'; lastWord = ''; }
      else i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '/' && text[i + 1] === '/') {
      let stop = text.indexOf('\n', i);
      if (stop < 0) stop = n;
      blank(i, stop);
      i = stop;
    } else if (c === '\'' || c === '"') {
      skipQuoted(c);
      lastSignificant = c; lastWord = '';
    } else if (c === '`') {
      stack.push({ kind: 'template' });
      i++;
    } else if (c === '/' && regexCanStart()) {
      let inClass = false;
      i++;
      while (i < n && text[i] !== '\n' && (inClass || text[i] !== '/')) {
        if (text[i] === '\\') i++;
        else if (text[i] === '[') inClass = true;
        else if (text[i] === ']') inClass = false;
        i++;
      }
      i++;
      while (i < n && /[a-z]/i.test(text[i])) i++;
      lastSignificant = ')'; lastWord = ''; // a regex literal is a value: a following `/` divides
    } else if (c === '{') {
      frame.depth++; i++; lastSignificant = c; lastWord = '';
    } else if (c === '}') {
      if (frame.depth === 0 && stack.length > 1) { stack.pop(); i++; lastSignificant = '}'; lastWord = ''; continue; }
      frame.depth--; i++; lastSignificant = c; lastWord = '';
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(text[j])) j++;
      lastWord = text.slice(i, j);
      lastSignificant = 'a';
      i = j;
    } else {
      if (!/\s/.test(c)) { lastSignificant = c; lastWord = ''; }
      i++;
    }
  }
  return out.join('');
}

/** Fixtures of {@link withoutComments}, run on every check: [name, source, raw strings the scan must find]. */
function selfTestWithoutComments() {
  const cases = [
    ['a block comment hides its example', "/** e.g. title: 'Delete adapter X?' */\nconst a = 1;", []],
    ['a line comment hides its example', "// title: 'Delete adapter X?'\nconst a = 1;", []],
    ["'/*' in a string does not open a comment", "const open = '/*';\nconst x = { title: 'Raw after open' };\nconst close = '*/';", ['Raw after open']],
    ['"//" in a string does not open a comment', 'const url = "http://example.com"; const x = { title: \'Raw after url\' };', ['Raw after url']],
    ['a comment opener in a template literal is text', "const t = `a /* b ${1} c`;\nconst x = { title: 'Raw after template' };\nconst u = `*/`;", ['Raw after template']],
    ['a comment inside ${} of a template is blanked', "const t = `${/* title: 'Hidden one' */ 1}`;\nconst x = { title: 'Raw after code' };", ['Raw after code']],
    ['a regex literal with /* is no comment', "const re = /a\\/*b/g;\nconst x = { title: 'Raw after regex' };\nconst y = 2; // */", ['Raw after regex']],
    ['division is not a regex', "const r = a / 2; /* title: 'Hidden two' */ const x = { title: 'Raw after division' };", ['Raw after division']],
  ];
  const failures = [];
  for (const [name, source, expected] of cases) {
    const got = tsStrings(withoutComments(source));
    if (JSON.stringify(got) !== JSON.stringify(expected)) failures.push(`self-test "${name}": expected ${JSON.stringify(expected)}, got ${JSON.stringify(got)}`);
  }
  if (withoutComments('a /* x\ny */ b').split('\n').length !== 2) failures.push('self-test "line breaks stay": a blanked comment removed a line break');
  return failures;
}
errors.push(...selfTestWithoutComments());

/** Fixtures of the interpolation rule of {@link templateStrings} (AB#11208), run on every check. */
function selfTestTemplateStrings() {
  const cases = [
    ['a plural suffix glued to an interpolation is raw', "<span>{{ n }} propert{{ n === 1 ? 'y' : 'ies' }}</span>", ['… propert…']],
    ['a word glued after an interpolation is raw', '<b>{{ n }}items</b>', ['…items']],
    ['interpolations alone are no text', '<span>{{ count }} {{ unit }}</span>', []],
    ['a translated count is no text', '<span>{{ propertyCount(n) }}</span>', []],
    ['an interpolation inside a comment is ignored', '<!-- <i>a{{ x }}</i> --><span>{{ x }}</span>', []],
  ];
  const failures = [];
  for (const [name, source, expected] of cases) {
    const got = templateStrings(source);
    if (JSON.stringify(got) !== JSON.stringify(expected)) failures.push(`self-test "${name}": expected ${JSON.stringify(expected)}, got ${JSON.stringify(got)}`);
  }
  return failures;
}
errors.push(...selfTestTemplateStrings());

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
 * area may not grow beyond its `areas` value. A deferred entry whose area is clean again — baseline 0, or no raw
 * string left today whatever the baseline says — is stale and must go (`--update-baseline` drops it).
 * Pure function so that the self-test below runs it on fixtures. Every error carries the rule it broke (`rule`),
 * so the self-test asserts the rule per fixture, not only the count: `deferred-reason`, `stale-deferred`,
 * `not-deferred`, `over-baseline`.
 */
function ratchetFindings(current, baselineJson, msg = (area, count, allowed) => `${area} has ${count}, baseline ${allowed}`) {
  const found = { errors: [], warnings: [] };
  const fail = (rule, text) => found.errors.push({ rule, text: `ratchet: ${text}` });
  const areas = baselineJson.areas ?? {};
  const deferred = baselineJson.deferred ?? {};
  for (const [area, reason] of Object.entries(deferred)) {
    if (typeof reason !== 'string' || !/AB#\d+/.test(reason)) fail('deferred-reason', `deferred area ${area} needs a reason with the work item that translates it (AB#<id>)`);
    if (!(areas[area] > 0)) fail('stale-deferred', `deferred area ${area} has baseline ${areas[area] ?? 0} — remove the stale deferred entry`);
    else if (!((current[area] ?? 0) > 0)) fail('stale-deferred', `deferred area ${area} has no raw strings left (baseline ${areas[area]}) — remove the stale deferred entry (--update-baseline)`);
  }
  for (const [area, allowed] of Object.entries(areas)) {
    if (allowed > 0 && !(area in deferred)) fail('not-deferred', `${area} has baseline ${allowed} but is not deferred — only areas in the "deferred" map may keep raw strings`);
  }
  for (const [area, count] of Object.entries(current)) {
    const allowed = area in deferred ? (areas[area] ?? 0) : 0;
    if (count > allowed) fail('over-baseline', msg(area, count, allowed));
    else if (count < allowed && count > 0) found.warnings.push(`ratchet: ${area} dropped to ${count} (baseline ${allowed}) — lower it with --update-baseline`);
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

/** Fixtures of the deferred rule, run on every check: each case names the rules its errors must break, in order. */
function selfTestDeferred() {
  const failures = [];
  const base = { areas: { 'lib/ai': 3, 'lib/clean': 0 }, deferred: { 'lib/ai': 'AB#10963 later' } };
  const cases = [
    ['deferred area at its baseline passes', { 'lib/ai': 3 }, base, []],
    ['deferred area below its baseline passes', { 'lib/ai': 1 }, base, []],
    ['deferred area may not grow', { 'lib/ai': 4 }, base, ['over-baseline']],
    ['new raw string in a clean area fails', { 'lib/ai': 3, 'lib/clean': 1 }, base, ['over-baseline']],
    ['new raw string in an unknown area fails', { 'lib/ai': 3, 'lib/new': 1 }, base, ['over-baseline']],
    ['baseline > 0 without a deferred entry fails', {}, { areas: { 'lib/x': 2 } }, ['not-deferred']],
    ['non-deferred area with a raised baseline still fails', { 'lib/x': 2 }, { areas: { 'lib/x': 2 } }, ['not-deferred', 'over-baseline']],
    ['deferred reason without AB# fails', { 'lib/ai': 3 }, { areas: { 'lib/ai': 3 }, deferred: { 'lib/ai': 'later' } }, ['deferred-reason']],
    ['stale deferred entry (baseline 0) fails', {}, { areas: { 'lib/ai': 0 }, deferred: { 'lib/ai': 'AB#10963 later' } }, ['stale-deferred']],
    ['stale deferred entry (no strings left, baseline > 0) fails', {}, { areas: { 'lib/ai': 3 }, deferred: { 'lib/ai': 'AB#10963 later' } }, ['stale-deferred']],
    ['stale deferred entry (area counted at 0) fails', { 'lib/ai': 0 }, base, ['stale-deferred']],
  ];
  for (const [name, current, baselineJson, expected] of cases) {
    const got = ratchetFindings(current, baselineJson).errors.map((e) => e.rule);
    if (JSON.stringify(got) !== JSON.stringify(expected)) failures.push(`self-test "${name}": expected ${JSON.stringify(expected)}, got ${JSON.stringify(got)}`);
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
  errors.push(...found.errors.map((e) => e.text));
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
