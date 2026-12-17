// Generates the System CK label map of @meshmakers/octo-ui (AB#6168) from ck-extract.json + de-attributes.mjs.
// Output is deterministic (sorted keys):
//   - the CK_ATTR / CK_ENUM block inserted into (or replaced in) octo-ui/i18n/en.json + de.json, as one contiguous block
//     at the end of MM.OCTO_UI, without reformatting the rest of the file;
//   - entity-forms/src/ck-labels/ck-labels.generated.ts (models + enum attribute index).
// Usage: node generate.mjs <octo-ui project dir> [--check]
//   --check writes nothing and exits 1 when a committed file differs from the generator output (drift guard, part of
//   `npm run lint` as `check:ck-labels`): a hand edit of the generated block would be reverted by the next run.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DE_ATTRIBUTES, DE_ATTRIBUTE_OVERRIDES, DE_ENUMS, EN_ATTRIBUTE_OVERRIDES } from './de-attributes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const check = args.includes('--check');
const lib = args.find((a) => !a.startsWith('--'));
if (!lib) {
  console.error('usage: node generate.mjs <octo-ui project dir> [--check]');
  process.exit(2);
}
const data = JSON.parse(readFileSync(path.join(here, 'ck-extract.json'), 'utf8'));

// Same as octo-ui entity-forms `humanize()` (entity-form-resolver.ts) — the English default must stay identical.
function humanize(name) {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const modelKey = (m) => m.replace(/\./g, '_');
const byKey = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const en = { CK_ATTR: {}, CK_ENUM: {} };
const de = { CK_ATTR: {}, CK_ENUM: {} };
const missing = [];
for (const [model, info] of Object.entries(data.models)) {
  const e = {};
  const d = {};
  for (const name of info.attributes) {
    e[name] = EN_ATTRIBUTE_OVERRIDES[name] ?? humanize(name);
    const text = DE_ATTRIBUTE_OVERRIDES[model]?.[name] ?? DE_ATTRIBUTES[name];
    if (!text) missing.push(`${model}.${name}`);
    d[name] = text ?? humanize(name);
  }
  if (info.attributes.length) {
    en.CK_ATTR[modelKey(model)] = byKey(e);
    de.CK_ATTR[modelKey(model)] = byKey(d);
  }
}
for (const [enumId, values] of Object.entries(data.enums)) {
  const [model, name] = enumId.split('/');
  const mk = modelKey(model);
  en.CK_ENUM[mk] ??= {};
  de.CK_ENUM[mk] ??= {};
  const e = {};
  const d = {};
  for (const v of values) {
    e[v] = humanize(v);
    const text = DE_ENUMS[enumId]?.[v];
    if (!text) missing.push(`${enumId}.${v}`);
    d[v] = text ?? e[v];
  }
  en.CK_ENUM[mk][name] = byKey(e);
  de.CK_ENUM[mk][name] = byKey(d);
}
for (const t of [en, de]) {
  t.CK_ATTR = byKey(t.CK_ATTR);
  t.CK_ENUM = byKey(Object.fromEntries(Object.entries(t.CK_ENUM).map(([k, v]) => [k, byKey(v)])));
}
if (missing.length) {
  console.error(`missing German texts (${missing.length}): ${missing.join(', ')}`);
  process.exit(1);
}

/** Returns the file text with `"CK_ATTR": {...}, "CK_ENUM": {...}` inserted / replaced at the end of MM.OCTO_UI (6-space indent). Keeps the file's line ending (CRLF on a Windows checkout). */
function withBlock(file, block) {
  const text = readFileSync(file, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const body = ['CK_ATTR', 'CK_ENUM']
    .map((k) => `      ${JSON.stringify(k)}: ${JSON.stringify(block[k], null, 2).replace(/\n/g, '\n      ')}`)
    .join(',\n');
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === '      "CK_ATTR": {');
  let out;
  if (start >= 0) {
    const enumStart = lines.findIndex((l, i) => i > start && l === '      "CK_ENUM": {');
    const end = lines.findIndex((l, i) => i > enumStart && /^      \}/.test(l));
    const trailing = lines[end].endsWith(',') ? ',' : '';
    out = [...lines.slice(0, start), body + trailing, ...lines.slice(end + 1)].join('\n');
  } else {
    // Closing of OCTO_UI: the line `    }` before `  }` / `}` at the end of the file.
    let close = lines.length - 1;
    while (close >= 0 && lines[close] !== '    }') close--;
    let prev = close - 1;
    while (lines[prev].trim() === '') prev--;
    lines[prev] = `${lines[prev]},`;
    out = [...lines.slice(0, close), body, ...lines.slice(close)].join('\n');
  }
  JSON.parse(out); // must stay valid JSON
  return out.replaceAll('\n', eol);
}

const drift = [];
/** Writes `text` to `file`; with --check only records that the committed file differs from it. */
function emit(file, text) {
  if (!check) {
    writeFileSync(file, text);
    return;
  }
  let current;
  try {
    current = readFileSync(file, 'utf8');
  } catch {
    current = undefined;
  }
  if (current !== text) drift.push(path.relative(process.cwd(), file));
}

for (const [lang, block] of [
  ['en', en],
  ['de', de],
]) {
  const file = path.join(lib, `i18n/${lang}.json`);
  emit(file, withBlock(file, block));
}

// TS index: System models with labels + enum attribute -> enum id per model.
const models = Object.keys(data.models).sort();
const enumIdx = models
  .filter((m) => Object.keys(data.models[m].enumAttributes).length)
  .map((m) => `  '${m}': {\n${Object.entries(data.models[m].enumAttributes).map(([a, e]) => `    ${a}: '${e}',`).join('\n')}\n  },`)
  .join('\n');
const ts = `// GENERATED by the AB#6168 CK label generator from the System CK model YAML — do not edit by hand.
// Regenerate together with the MM.OCTO_UI.CK_ATTR / CK_ENUM block of octo-ui/i18n/en.json + de.json
// (see entity-forms/README.md, "System CK labels").

/** CK models whose attribute and enum labels ship in \`octo-ui/i18n\` (\`MM.OCTO_UI.CK_ATTR\` / \`CK_ENUM\`). */
export const CK_LABEL_MODELS: readonly string[] = [
${models.map((m) => `  '${m}',`).join('\n')}
];

/** Per CK model: ENUM attribute name (camelCase, as on the model's types and records) -> enum id \`<model>/<EnumName>\`. */
export const CK_LABEL_ENUM_ATTRIBUTES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
${enumIdx}
};
`;
emit(path.join(lib, 'entity-forms/src/ck-labels/ck-labels.generated.ts'), ts);

if (drift.length) {
  console.error(
    `CK label drift: ${drift.join(', ')} differ(s) from the generator output. Change the texts in ` +
      'scripts/ck-labels/de-attributes.mjs, not in the generated files, and run generate.mjs (scripts/ck-labels/README.md).',
  );
  process.exit(1);
}
const count = (o) => Object.values(o).reduce((n, v) => n + (typeof v === 'string' ? 1 : count(v)), 0);
console.log(
  `CK_ATTR ${count(en.CK_ATTR)} entries, CK_ENUM ${count(en.CK_ENUM)} entries${check ? ' - committed files match' : ''}`,
);
