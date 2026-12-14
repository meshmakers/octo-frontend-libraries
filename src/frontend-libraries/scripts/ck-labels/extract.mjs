// Extracts the attribute names and enum values of the System CK models (AB#6168).
// Read-only over the base checkout; writes a deterministic JSON (sorted keys) to stdout.
// Usage: node extract.mjs <base checkout root> > ck-extract.json
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// js-yaml from the workspace's node_modules (src/frontend-libraries).
const require = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json'));
const yaml = require('js-yaml');

const root = process.argv[2];
const MODELS = {
  System: 'octo-construction-kit-engine/src/SystemCkModel/ConstructionKit',
  'System.UI': 'octo-platform-services/src/SystemUiCkModel/ConstructionKit',
  'System.Communication': 'octo-communication-controller-services/src/SystemCommunicationCkModel/ConstructionKit',
  'System.Identity': 'octo-identity-services/src/Persistence.IdentityCkModel/ConstructionKit',
  'System.Reporting': 'octo-report-services/src/ReportingCkModel/ConstructionKit',
  'System.Bot': 'octo-bot-services/src/SystemBotCkModel/ConstructionKit',
};

function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.ya?ml$/.test(n) ? [p] : [];
  }).sort();
}

function resolveRef(ref, model) {
  // `${this}/X`, `${System}/X`, `System/X`, `X` (same model); strips element versions (`Named-1`).
  let m = model;
  let id = String(ref).trim();
  const match = /^\$\{([^}]+)\}\/(.+)$/.exec(id) ?? /^([A-Za-z][\w.]*)\/(.+)$/.exec(id);
  if (match) {
    m = match[1] === 'this' ? model : match[1];
    id = match[2];
  }
  m = m.replace(/-\d+(\.\d+)*$/, '').replace(/-\[.*$/, '').replace(/@\d+$/, '');
  id = id.replace(/-\d+(\.\d+)*$/, '');
  return `${m}/${id}`;
}

const camel = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const upperSnake = (s) => (/^[A-Z0-9_]+$/.test(s) ? s : s
  .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
  .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
  .replace(/[\s-]+/g, '_')
  .toUpperCase());

const attrDefs = {}; // 'M/Id' -> { valueType, enumId }
const types = {}; // 'M/TypeId' -> { model, base, attrs: [{ name, ref }], interfaces }
const enums = {}; // 'M/EnumId' -> [VALUE]

for (const [model, rel] of Object.entries(MODELS)) {
  for (const file of files(path.join(root, rel))) {
    if (/migrations|ckModel\.yaml$/.test(file)) continue;
    const doc = yaml.load(readFileSync(file, 'utf8')) ?? {};
    for (const a of doc.attributes ?? []) {
      attrDefs[`${model}/${a.id}`] = {
        valueType: a.valueType,
        enumId: a.valueCkEnumId ? resolveRef(a.valueCkEnumId, model) : undefined,
      };
    }
    for (const e of doc.enums ?? []) {
      enums[`${model}/${String(e.enumId).replace(/-\d+$/, '')}`] = (e.values ?? []).map((v) => upperSnake(String(v.name).trim()));
    }
    for (const kind of ['types', 'records', 'interfaces']) {
      for (const t of doc[kind] ?? []) {
        const tid = t.typeId ?? t.recordId ?? t.interfaceId;
        if (!tid) continue;
        types[`${model}/${String(tid).replace(/-\d+$/, '')}`] = {
          model,
          base: t.derivedFromCkTypeId ? resolveRef(t.derivedFromCkTypeId, model) : t.derivedFromCkRecordId ? resolveRef(t.derivedFromCkRecordId, model) : null,
          interfaces: (t.implements ?? []).map((i) => resolveRef(typeof i === 'string' ? i : i.id ?? i.interfaceId, model)),
          attrs: (t.attributes ?? []).map((a) => ({ name: camel(String(a.name ?? String(a.id).split('/').pop())), ref: resolveRef(a.id, model) })),
        };
      }
    }
  }
}

function allAttrs(typeKey, seen = new Set()) {
  const t = types[typeKey];
  if (!t || seen.has(typeKey)) return [];
  seen.add(typeKey);
  return [...t.attrs, ...(t.base ? allAttrs(t.base, seen) : []), ...t.interfaces.flatMap((i) => allAttrs(i, seen))];
}

const out = { models: {}, enums: {} };
for (const model of Object.keys(MODELS).sort()) {
  const attrs = new Set();
  const enumAttrs = {};
  for (const [key, t] of Object.entries(types)) {
    if (t.model !== model) continue;
    for (const a of allAttrs(key)) {
      attrs.add(a.name);
      const def = attrDefs[a.ref];
      if (def?.enumId) {
        if (enumAttrs[a.name] && enumAttrs[a.name] !== def.enumId) {
          console.error(`conflict ${model}.${a.name}: ${enumAttrs[a.name]} vs ${def.enumId}`);
        }
        enumAttrs[a.name] = def.enumId;
      }
    }
  }
  out.models[model] = {
    attributes: [...attrs].sort(),
    enumAttributes: Object.fromEntries(Object.entries(enumAttrs).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}
for (const k of Object.keys(enums).sort()) out.enums[k] = enums[k];
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
