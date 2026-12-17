# System CK label map generator (AB#6168)

Generates the `MM.OCTO_UI.CK_ATTR.*` / `MM.OCTO_UI.CK_ENUM.*` block of `projects/meshmakers/octo-ui/i18n/en.json` +
`de.json` and `projects/meshmakers/octo-ui/entity-forms/src/ck-labels/ck-labels.generated.ts`.

1. `node extract.mjs <monorepo root> > ck-extract.json` reads the System CK YAML (System, System.UI,
   System.Communication, System.Identity, System.Reporting, System.Bot) read-only from the service repositories.
2. Add German labels for new names to `de-attributes.mjs` (glossary terms first, `docs/i18n-glossary.md` of the Studio).
3. `node generate.mjs ../../projects/meshmakers/octo-ui` rewrites the block (sorted keys, deterministic) and the
   generated index. English values are the `humanize()` of the identifier, so English labels never change -
   except the few names in `EN_ATTRIBUTE_OVERRIDES` (`de-attributes.mjs`) whose humanized form is not English
   (the `rt` prefix of the System blueprint attributes: "Blueprint source", AB#6082 M8).

Run it again when a System CK model gains attributes or enum values; `npm run i18n:check` then checks en/de parity.

**The generator is the only source of these texts.** Never edit the `CK_ATTR` / `CK_ENUM` block of `en.json` /
`de.json` or `ck-labels.generated.ts` by hand: change `de-attributes.mjs` (or `EN_ATTRIBUTE_OVERRIDES`) and run
`generate.mjs` again, otherwise the next run reverts the edit. `npm run check:ck-labels` (part of `npm run lint`) guards
this: it runs `node scripts/ck-labels/generate.mjs projects/meshmakers/octo-ui --check`, which writes nothing and fails
with `CK label drift: <files>` when a committed file differs from the generator output, and the tests of that check
(`node --test scripts/ck-labels/generate.test.mjs`). `en.json` / `de.json` may have LF or CRLF line endings (Windows
checkout); the generator keeps the ending it finds.
