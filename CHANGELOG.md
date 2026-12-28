# Changelog

Notable changes of the `@meshmakers/*` libraries in this repository (shared-services, shared-ui,
octo-ui, octo-process-diagrams, ...). Newest first. Entries reference the Azure DevOps work item.
Visual or API changes that apps must react to are marked **BREAKING**.

Process: changes are added under "Unreleased" with the commit that makes them. When a release is
tagged (`r*` tag), the person who sets the tag renames "Unreleased" to that version (and date) and
starts a new empty "Unreleased" section.

## Unreleased

- **octo-meshboard: an edited entity selector keeps its pick, runtime-query cells keep their selector, date variables
  keep the picked day (AB#11239, AB#11197, AB#11186).**
  - Saving the MeshBoard settings after an edit of a selector's label, filters, attribute mappings or child scope keeps
    its pick in the toolbar and the widgets filtered by it, without a page reload; before, the toolbar field was empty
    while the widgets stayed filtered. A change of the CK type or of the followed selector (also when following starts
    or stops) clears the pick and its filter, and the selector starts as on a fresh load of the board. A changed
    default entity replaces the pick only when the old default was the pick. A dependent keeps its pick only when it is
    inside its new picker scope. A variable name changed in an attribute mapping now reaches the widgets at once
    (before they kept the old variable until a page reload), and Cancel in the selector editor keeps the old name.
  - A stats-grid stat or summary-card tile with a runtime persistent query keeps its entity selector when it is saved
    and when another query of either family is picked; before, the selector was dropped and the cell counted every
    entity. The time filter setting stays limited to stream-data queries.
  - A MeshBoard variable of type Date stores the calendar day picked or typed in the browser's time zone and shows the
    stored day; before, it stored the UTC day (the day before east of UTC after the field was cleared) and showed the
    day before west of UTC. A new Date variable gets today's local date, also shortly after midnight. DateTime
    variables still store the exact instant. Values stored one day early before this fix stay as they are.
- **octo-meshboard: in a low tile the table's header and data cells use a compact vertical padding (AB#11810).** Below
  the same 14rem tile height that hides the toolbar, header and data cells drop from 0.75rem to 0.25rem vertical
  padding, so a single row is fully visible under the column header in a three-row tile (166 px) at 'extra large'.
  Taller tiles look as before; a table with more than one page in such a tile still needs the pager and shows no row.
  A table in the banner zone (also legacy chromeless widgets without a zone) is no size container any more: it grows
  with its rows again instead of collapsing to 0 px.
- **octo-meshboard: a table widget in a small tile shows its rows at every Studio density (AB#11810).** The tile height
  is fixed in px (rowSpan x rowHeight), while the grid toolbar, column header and pager are sized in rem and grow with
  the density; at 'extra large' they took the whole tile and the row area was 0 px. The table now hides the pager when
  the fetched first page holds every row (`TableWidgetDataSourceDirective.fitsOnOnePage`), and the widget is a CSS size
  container whose toolbar (export and refresh commands) gives way below a tile height of 14rem, a threshold that
  scales with the density. Taller tiles and tables with more than one page look as before.
- **octo-meshboard: a table column `timestamp` shows the time of stream-data rows (AB#11807).** Stream-data rows carry
  their time stamp and source entity as row properties, not as cells, so a table widget column `{ "field": "timestamp" }`
  (or `rtId`) stayed empty. The table data source now adds `timestamp` (as ISO-8601, rendered in the board's time zone
  by the existing date-time formatter) and `rtId` to every stream-data record, unless a query column of that name
  exists. Saving the table dialog on the same stream-data query keeps an explicit `timestamp` / `rtId` column instead of
  dropping it (`mergePersistentQueryColumns` gains an optional `rowFields` argument).
- **octo-ai-console: the AI Console shows the open proposals of a session (AB#11298).** New component
  `mm-ai-session-proposals` (`AiSessionProposalsComponent`): the open proposals of one AI Console session
  (`GET agent-sessions/{sessionId}/proposals`) on the existing `mm-assistant-proposal-card` with Confirm and Reject,
  loading, empty, "no access" (403/404) and load-error states, reload on the host's `refreshKey` and when the tab
  becomes visible again. `AgentConversationApi` gains `listProposals(sessionId)` (HTTP and fake); an own implementation
  of the interface must add it. The card and refusal mapping of the transport moved to `agent-proposal.mapping.ts`
  (`assistantProposalOf`, `proposalOutcomeOf`, `proposalCardOf`, also `proposalParameterText`), exported as before
  from the package. New texts `MM.AI_CONSOLE.SESSION_PROPOSALS.*` (en, de).
- **CK label generator: works on a Windows checkout (AB#11169).** `scripts/ck-labels/generate.mjs` and its check
  (`npm run check:ck-labels`, part of `npm run lint`) crashed when `en.json` / `de.json` of octo-ui had CRLF line
  endings. Both now accept LF and CRLF, and the generator keeps the line ending it finds.
- **octo-meshboard, octo-ui theme: bounded query pickers, empty selector list saved, settings window fits small screens
  (AB#11163, AB#11112, AB#11144).**
  - The persistent-query pickers (stats grid / summary card cell editor, process widget bindings) and the process
    diagram picker pass `first` (100) inside Apollo `variables`; before, the variables sat beside them behind a cast
    and none were sent, so the asset repository read every query unbounded (refused by the runtime query guard in
    Enforce). Typed text searches the names on the server, so a query or
    diagram beyond the first page is found; before, the diagram search left the list unfiltered.
    A failed query load shows "Could not load the queries." instead of an endless spinner, a failed diagram load
    "Could not load the diagrams." instead of "No diagrams found".
    A configured query or diagram beyond the first page is read by its rtId, so its settings stay when the
    widget is edited or the same query is picked again; a failed lookup keeps them too.
  - Deleting the last entity selector in the MeshBoard settings is saved: the dialog returns an empty list and
    `MeshBoardStateService.updateSettings` treats `entitySelectors: []` as "remove all" (`undefined` still keeps them).
  - Deleting an entity selector that has a pick takes its filter off the widgets when the settings are saved, without a
    page reload, and removes its `es_<id>` parameter from the URL. Its followers use their own default or no pick.
  - The MeshBoard settings window keeps its minimum size within the viewport, so Save
    stays reachable on a 768 px wide screen. A size that was only clamped by a small screen is not remembered; a
    dragged size is.
  - Each settings tab has one vertical scrollbar and one padding that lines up with the footer. octo-ui theme: the block
    `.meshboard-settings-dialog .settings-form` no longer sets `flex`, `min-height`, `overflow-y`, `padding` and
    `max-height`, only colours and fonts. With only octo-ui updated the second scrollbar is gone and a wider indent
    stays; with only octo-meshboard updated the old theme keeps the second scrollbar. Update both together.
  - MeshBoard settings on a narrow window: "Specific time zone" stays on one line, and the rows of the variables editor
    fit (type, value and default take a row each). The type dropdown shows every type name in full. Without entity selectors, the
    hint and "Add Entity Selector" form one centered group.
  - Variables editor: value and default value share the free width, and both keep a visible label (column headings, or a
    label above each field on a narrow window). New text key `VARIABLES_EDITOR.columnType`.

- **octo-meshboard: 100% stacked bar and column charts draw as 100% stacks (AB#11216).** `stackedColumn100` and
  `stackedBar100` pass Kendo's `stack: { type: '100%' }` instead of the string `'100%'` (a stack group name, drawn as
  an absolute stack): every category fills 100% and the value axis shows percent (`P0`, in the board format locale
  with `MM_FORMAT_LOCALE`). Data labels and tooltips keep the raw value. On a 100% stack every "as line" series is
  drawn on the second value axis, whether or not its "secondary axis" box is ticked (`onSecondaryAxis`): on the
  0-1 percent axis a line of absolute values would stretch the axis to its maximum. The second value axis keeps
  numbers (`secondaryValueAxisLabels`). Ordinary stacked types are unchanged.

- **octo-meshboard: settings dialog time-range picker in the host's language (AB#11211).** The default-selection
  picker of the MeshBoard settings dialog passes the translated `MeshBoardMessages.timeRangeLabels` (Studio:
  Zeitraumtyp, Jahr, Quartal, Monat, Tag, Relativ) like the board's own picker and relabels on a language switch.
  The MeshBoard view hands its own labels signal (route data `timeRangeLabels` first) to the dialog, so both pickers
  always agree (`MeshBoardSettingsDialogComponent.timeRangeLabels`).

- **octo-ui: record detail dialog counts in the host's language (AB#11208).**
  - The property count in the header of each record ("2 properties") comes from the new `PROPERTY_GRID` texts
    `recordPropertiesOne` / `recordPropertiesMany` (en: `{count} property` / `{count} properties`, de:
    `{count} Eigenschaft` / `{count} Eigenschaften`), overridable through the host translation and following a
    language switch.
  - The window title of an open record detail dialog ("Sorting (2 records)" / "Sorting (2 Records)") uses
    `recordCountOne` / `recordCountMany` instead of a hard-coded "record(s)" and follows a language or format-locale
    switch while the window is open: Kendo takes the title once at open, so `PropertyValueDisplayComponent` keeps
    `RecordDetailDialogComponent.dialogTitle` on the open window (`setInput('title')`) until it closes.
  - The counts of the dialog and of the property value display summaries and window title are formatted in the
    format locale (`MM_FORMAT_LOCALE`, else `LOCALE_ID`): `1,234` / `1.234`.
  - The library raw-string ratchet (`scripts/i18n-check.mjs`) now counts template text glued to an interpolation
    (`propert{{ n === 1 ? 'y' : 'ies' }}`), which it read as an identifier before; fixtures `selfTestTemplateStrings`.

- **shared-ui/assistant: highlighted, copyable code in transcripts (AB#11206).**
  - `renderTranscriptMarkdown` / `TranscriptMarkdownPipe` highlight fenced code blocks of ts/js, json, yaml, bash,
    csharp, html/xml and scss/css: tokens come out as `<span class="tk-kw|tk-str|tk-com|tk-num|tk-key|tk-tag|tk-var">`
    inside the `<code>`, the text stays escaped and equal to the raw code. The strict subset is unchanged otherwise:
    links, images and raw HTML stay text (I8).
  - New `TranscriptMarkdownComponent` (`<mm-transcript-markdown [markdown] [copyLabel] [copiedLabel]>`): the same
    rendering plus a copy button on every code block (icon, tooltip, accessible name, "Copied" feedback and a polite
    live region); token colours from theme tokens only, sizes in `em` so the host's font size scales everything.
  - New exports `highlightCode`, `highlightLanguage`, `HighlightToken`, `HIGHLIGHT_MAX_LENGTH` (longer code stays
    unhighlighted), `TRANSCRIPT_COPY_FEEDBACK_MS`; a `c#` fence is highlighted as C#.

- **Dates and numbers follow the host's format locale (AB#11195).**
  - New optional shared-ui token `MM_FORMAT_LOCALE` (`Signal<string | null | undefined>`) with the helpers
    `injectMmFormatLocale()`, `injectMmHostFormatLocale()`, `resolveMmFormatLocale()`, `canonicalMmLocale()` and
    `hasMmAngularLocaleData()` (`shared-ui/docs/i18n.md`, "Format locale"). A host value counts only when `Intl`
    accepts it and Angular has locale data for it.
  - Components that format dates and numbers read it and follow a language switch without a reload: shared-ui
    `mm-list-view` (date, `iso8601`, `numeric` cells, Excel/CSV export), cron builder next runs, time-range picker
    month names, operation progress, assistant panel; octo-ui property value display, record detail dialog (also
    while open), entity form fields, record rows, reference field, entity list; octo-meshboard widgets, recent
    items, time-shift caption and cockpit number locale; octo-process-diagrams property inspector, styles and
    simulation panels; octo-ai-console session lists, chat stream, quota indicator and tool calls.
  - A host without the token keeps the previous behaviour (`LOCALE_ID`; octo-meshboard its `MESHBOARD_LANGUAGE`
    chain, but the stats grid and recent items the browser's locale and the summary card `de-AT`, as before;
    octo-ui reference field the browser's locale; octo-ai-console the `MM_LANGUAGE` language, else `en`; the
    simulation panel its raw range bounds); table in `shared-ui/docs/i18n.md`. A tag `Intl` rejects (also a
    malformed cron builder `config.locale` or reference display locale) counts as no locale instead of throwing.
  - The simulation panel keeps the configured precision of its range bounds in the format locale (`0.0005` no
    longer shows as `0`).
  - The octo-ui entity list formats its date columns through `mm-list-view` (`iso8601` cells in the format locale).
  - Cron builder: with a valid host format locale the next runs use it, and `CronBuilderConfig.locale` selects only
    the language of the description (an en-GB browser no longer gets en-US dates from `locale: 'en'`).
  - octo-meshboard summary card, pie chart labels and heatmap cell labels re-format on a live locale switch: the
    summary card keeps the loaded raw values and formats them in a computed (it formatted once at load before),
    the pie label options and the heatmap cell label callback are new per format locale, so Kendo redraws them.
  - octo-meshboard chart labels with a host format locale: bar data labels, bar and line value axes (now grouped;
    a stack Kendo draws as 100% gets a percent like Kendo's `P0`, the string stack `'100%'` of the `*100` bar types
    is a Kendo stack group and keeps the number)
    and the heatmap day axis format through per-locale `content` callbacks instead of Kendo formats, which follow
    Kendo's `IntlService` and not the format locale (Kendo category axes reset it to `LOCALE_ID`). The heatmap day
    axis and its cell tooltip share one day text in the board's date format (`16.12.2026` de-AT, `12/16/2026` en-US;
    a sub-hour bucket keeps its bucket part) instead of ISO. Without `MM_FORMAT_LOCALE` the earlier Kendo output and
    the ISO day texts stay.
  - `hasMmAngularLocaleData` caches only positive answers (locale data registered later is found); the property
    value display also re-renders when only the host locale changes.
  - Decided exception: integer attribute values in the property grid, entity card and record detail dialog stay
    ungrouped (ids, counters, years, codes); decimals follow the format locale's separator.

- **octo-ai-console: English and German texts (AB#10963).**
  - New package assets `i18n/en.json` and `i18n/de.json` (`MM.AI_CONSOLE.*`); hosts copy them like the other
    library translation files (README "Translations").
  - The chat stream, tool-call card, approval modal, quota indicator, job status badge, session list, conversation
    list and new-app dialog read their texts through `MM_TRANSLATE` and relabel on a `MM_LANGUAGE` switch without a
    reload; numbers, dates and durations use the host language.
  - New exports `DEFAULT_AI_CONSOLE_MESSAGES`, `AI_CONSOLE_MESSAGES` (host overrides, they win over the translation),
    `resolveAiConsoleMessages`, `AiConsoleMessages`, `AiConsoleMessageOverrides`.
  - The composer shows the slash-command descriptions in the host language; `DEFAULT_ASSISTANT_SLASH_COMMANDS` is
    unchanged. Agent and tool names, ids, tool arguments, LLM output and server error texts stay as they are.
  - i18n ratchet: baseline 0, the `deferred` map is empty.
  - demo app: German "Suchen…", "Mehr laden…" and "Hochladen…" instead of English or three dots.

- **shared-ui, i18n check: German cron lists, stricter ratchet (AB#6082 M8b-2).**
  - shared-ui `CronHumanizerService`: German descriptions put no comma before "und" ("Montag, Mittwoch und
    Samstag" instead of "Montag, Mittwoch, und Samstag"); English keeps the serial comma.
  - i18n ratchet: a deferred area with no raw string left fails as stale even while its baseline is above 0
    (`npm run i18n:baseline` drops the entry); every ratchet error carries its rule and the self-test fixtures assert
    the rules per case, not only the error count.
  - i18n ratchet: comments are stripped by a tokenizer, so `/*` or `//` inside a string, template literal or regular
    expression no longer hides the raw strings after it (count unchanged at 56).
  - demo app: German Kendo upload text "Datei(en) auswählen…" with the ellipsis character.

- **shared-ui, octo-*: German typography, raw strings translated, deferred ratchet (AB#6082 M8b-1).**
  - German texts follow the glossary: the ellipsis character … instead of three dots and German quotes „…“ in
    octo-meshboard, octo-process-diagrams and octo-ui. Keys and placeholders unchanged.
  - shared-ui cron builder: the English public lists (`CRON_PRESETS`, `SECOND_INTERVALS`, `MINUTE_INTERVALS`,
    `HOUR_INTERVALS`, `WEEKDAYS`, `WEEKDAY_ABBREVIATIONS`, `RELATIVE_WEEKS`) are built from
    `DEFAULT_CRON_BUILDER_MESSAGES`; new `CRON_PRESET_DEFINITIONS`, `*_INTERVAL_VALUES` and `localizeCronPreset`.
  - shared-ui `mm-copyable-text`: texts from `MM.SHARED_UI.COPYABLE_TEXT.*` (new exports
    `DEFAULT_COPYABLE_TEXT_MESSAGES`, `COPYABLE_TEXT_I18N_PREFIX`, `CopyableTextMessages`).
  - shared-ui `mm-list-view`: the `numericRange` row filter placeholders come from the new
    `ListViewMessages.rangeFrom` / `rangeTo` (defaults "From" / "To"). The Refinery Studio passes them in the same
    milestone; this release goes out before that Studio change.
  - i18n ratchet: comments are not scanned; baseline 137 -> 56. Only areas in the baseline's new `deferred` map
    (area -> reason with `AB#<id>`) may keep raw strings: `octo-ai-console/agent-assistant`,
    `octo-ai-console/components`, `shared-ui/assistant-core` (AB#10963). Every other area is held at 0, a deferred
    area may not grow, `--update-baseline` only lowers; fixtures run with every check (`selfTestDeferred`).
  - CI: the lint step runs `npm run check:ck-labels`.
  - shared-ui `readAllPages` rejects an incomplete read with the new `PagedReadIncompleteError` (`rows` = rows read);
    its message stays an English developer diagnostic. octo-meshboard no longer shows that message: the summary card
    and the bar/line chart source hints show their translated "Failed to load data", the process widget binding badge
    the new translated `listIncomplete` text ("The data could not be read completely" / "Die Daten konnten nicht
    vollständig gelesen werden").

- **octo-ui: reviewed CK labels kept in the generator, drift guard (AB#6082 M8a follow-up).**
  - `scripts/ck-labels/de-attributes.mjs` now holds the reviewed German texts of the `MM.OCTO_UI.CK_ATTR` /
    `CK_ENUM` block, so `generate.mjs` reproduces the committed `de.json` byte for byte (a run no longer reverts
    them). German text change: `poolMemberCpuRequest` "CPU-Request pro Pool-Mitglied".
  - New `npm run check:ck-labels` (part of `npm run lint`): `generate.mjs --check` fails with `CK label drift` when
    `en.json`, `de.json` or `ck-labels.generated.ts` differ from the generator output; tests in
    `scripts/ck-labels/generate.test.mjs`.
  - octo-ui/entity-forms: the default attribute-origin loader maps a rejecting `TENANT_ID_PROVIDER` to no tenant
    (`''`), as the navigation refresh does, instead of failing every origin load.

- **octo-ui, octo-meshboard: German review follow-ups (AB#6082 M8a).**
  - German texts only (no English change): line-by-line review of the `de.json` files of octo-meshboard, octo-ui,
    octo-process-diagrams, octo-services and shared-ui - grammar, Sie form, one term per concept (Entitätsselektor,
    Reihe, Warnung, Access-Token, API-Key, Identitätsdienst, Wertüberschreibung), German quotes, "Strg"/"Umschalt" in
    the process designer shortcut tooltips, lowercase ordinals in the cron builder. Keys and placeholders unchanged.
  - octo-ui/entity-forms: the runtime meta fields `rtCreationDateTime`, `rtChangedDateTime`, `rtWellKnownName`,
    `rtCreatedBy` and `rtVersion` get labels in every type (`MM.OCTO_UI.CK_META.*`; new exports
    `CK_RUNTIME_META_FIELDS`, `CK_RUNTIME_META_LABELS_I18N_PREFIX`, `ckRuntimeMetaLabelKey`). DE "Erstellt am",
    "Geändert am", "Well-known Name", "Erstellt von", "Version".
  - octo-ui/entity-forms: the attribute-origin cache stores a load under the tenant the load really read
    (`CkAttributeOriginLoadResult`, a loader may return `{ tenant, entries }`; `tenant: undefined` discards the
    result). The default source reads `TENANT_ID_PROVIDER` before and after `getCkType`, discards a load during
    which the tenant changed, and follows the provider when its navigation refresh lags behind.
  - octo-meshboard: the table configuration dialog lists column and sorting labels in its summaries instead of raw
    attribute paths (the same `columnTitle` labels as the widget headers).
  - shared-ui/list-view: every column header shows its title as tooltip (`kendoGridHeaderTemplate`, same
    `k-column-title` span), so a header cut with an ellipsis - long German titles in narrow columns - can be read.
  - German texts: MeshBoard AI insights use "API-Key" (glossary); the octo-ui pool environment help says
    "Bereitstellungsorte" instead of "Cloud-/Edge-Pools".
  - Intended English changes:
    - CK labels of the System blueprint attributes: "Blueprint source", "Blueprint locked", "Blueprint applied at"
      (were "Rt blueprint …"); `scripts/ck-labels` has `EN_ATTRIBUTE_OVERRIDES` for them.
    - MeshBoard table headers whose stored title is the generated default now show the CK label in English too,
      in sentence case like the query builder ("Communication state", was "Communication State"). A title the
      user changed, or a `titles` translation, is shown as before.
    - Runtime meta field headers: "Created at", "Changed at", "Well-known name", "Created by", "Version" (were the
      humanized "Rt creation date time" …).

- **shared-ui, shared-ui-legacy, octo-ui, octo-ui-legacy, octo-meshboard, octo-process-diagrams, octo-services:
  follow-up texts in the host language (AB#6082 M7).**
  - octo-ui/entity-forms: an attribute a customer type inherits from a System type gets the System CK label (new
    `CK_ATTRIBUTE_ORIGIN_SOURCE`, `createCkAttributeOriginSource`, `defaultCkAttributeOriginSource`, `toRtCkTypeId`,
    types `CkAttributeOriginSource`, `CkAttributeOriginEntry`, `CkAttributeOriginSourceOptions`; the origins are cached per
    tenant and type and a failed load is retried; optional third parameter of `createCkLabels`; optional
    members `CkLabels.enumIdOfAttribute`, `CkAttributeInfo.ckAttributeId`, `EntityFormLabelRequest.ckRecordId`).
    Record fields (records grid, record row dialog) use the CK labels of the record's model; a switch keeps unsaved
    input.
  - shared-ui: keys and key maps for the toast "Show details" tooltip, the details window and the import strategy
    dialog (`NOTIFICATION_DISPLAY_MESSAGE_KEYS`, `MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS`,
    `IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS`); `NotificationDisplayService.messages` is a getter/setter pair that reads
    the host texts when a toast shows (it copied them once before).
  - octo-ui-legacy table (`messages` input, `MM_OCTO_TABLE_MESSAGES`, `MmOctoTableMessages`,
    `DEFAULT_MM_OCTO_TABLE_MESSAGES`, `resolveMmOctoTableMessages`) and shared-ui-legacy progress window (optional
    `messages`, `PROGRESS_WINDOW_MESSAGES`, `ProgressWindowMessages`, `DEFAULT_PROGRESS_WINDOW_MESSAGES`,
    `resolveProgressWindowMessages`) take host texts; raw-string baseline 142 -> 137.
  - octo-process-diagrams: the image placeholder inside groups, the dockview "Component not found" panel, the SVG
    repeat/rotate values and transform type names of the animation editor follow the language; only panels with a
    known id are retitled (new `DesignerLayoutService.hasPanelTitle`).
  - octo-meshboard table widget resolves a cell label once for text and tooltip. octo-services `TusUploadError` sets
    its prototype (`instanceof` after transpiling).
  - Public member types changed in M6 L2 without a line here (AB#6082): `injectProcessDiagramTexts` areas and the
    type-label helpers `primitiveTypeLabel`, `processElementTypeLabel`, `transformPropertyTypeLabel` are additive.
  - Intended English changes: query result preview headers in sentence case from the CK labels ("Created at"), enum
    cells as labels, dates as locale `medium` instead of ISO; record enum options and cells as labels instead of the
    raw constant; the circular-dependency message without a path adds "Details: {detail}" with the raw message.

- **octo-process-diagrams: process diagram designer and symbol library texts in the host language (AB#6082: AB#6169
  part 2).** The package ships `i18n/en.json` + `de.json` (keys `MM.OCTO_PROCESS_DIAGRAMS.<AREA>.<member>`, new
  `ng-package.json` asset) and reads every UI text of the designer (toolbar, panels, property inspector, binding,
  transform-property and animation editors, context menu, keyboard help), the symbol library pages and the symbol
  admin through the shared-ui hook `MM_TRANSLATE` / `MM_LANGUAGE`; a language switch relabels open views without a
  reload. New exports `injectProcessDiagramTexts`, `formatProcessDiagramText`, `processDiagramCountText`,
  `processDiagramTextKey`, `translateProcessDiagramTexts`, `PROCESS_DIAGRAMS_I18N_PREFIX`. Hosts without the hook
  keep the English texts unchanged; names users typed stay as stored. Raw-string baseline of the library 514 -> 0.
  Hosts that translate add the package to their translation loader (Refinery Studio: `LIB_TRANSLATION_PACKAGES`).
  Intended English changes: German leftovers in the English UI get English defaults (binding anchors "Oben Links" …,
  "Scale (inkl. Border)", "Animation wählen...", particle labels, "Tipp", embedded image placeholder
  "(Embedded image)"); counts use the singular for 1 ("1 segment", "1 point"); the library detail SVG stats lose a stray
  space; the circular-dependency alert always names the path with "(directly or indirectly)"; the type badges of the
  property inspector and the transform-property list show the type label ("Rectangle", "Number") instead of the raw
  type id ("rectangle", "number"; an unknown type stays as it is). Binding hints with code
  render as text parts (new export `processDiagramTextParts`) instead of `innerHTML`.

- **octo-meshboard, octo-ui, octo-services: table headers and HTTP errors in the host language (AB#6082 F1/F2).**
  A MeshBoard table column whose stored title is still the generated English default of its field shows the CK
  label of the current language (new `MeshBoardLabelKind` `columnTitle`, answered by `injectCkValueLabelResolver`;
  follows a live switch; titles the user changed and `titles` translations stay as stored; no data migration). A GraphQL
  request that fails without GraphQL errors (e.g. HTTP 500) now toasts the frame `requestFailed` of
  `OCTO_SERVICES_MESSAGES` ("The request to the server failed." / "Die Anfrage an den Server ist fehlgeschlagen.")
  with Apollo's text as details, instead of the raw "Response not successful: …" (`OctoErrorLink`).

- **octo-ui/entity-forms: System CK attribute and enum labels in English and German (AB#6082: AB#6168).** A resolver
  chain `CK_DISPLAY_NAME_SOURCE` (empty extension point for a later CK `displayName`) → translation map
  `MM.OCTO_UI.CK_ATTR.<Model>.<attribute>` / `MM.OCTO_UI.CK_ENUM.<Model>.<Enum>.<VALUE>` (System, System.UI,
  System.Communication, System.Identity, System.Reporting, System.Bot; generated by `scripts/ck-labels`) → the
  humanized identifier, so customer and unknown CKs show humanized English and never a raw constant. New exports
  `injectCkLabels()` and `injectCkValueLabelResolver` (for `MESHBOARD_LABEL_RESOLVER`). Entity forms use it by
  default: field labels carry the attribute name as tooltip, enum options keep the CK value (`value`, used by
  `visibleWhen` and list chips) and show the label. English attribute labels are unchanged; enum options show
  humanized names ("Not paid") instead of raw constants. CK descriptions stay English. MeshBoard pie tooltips name
  the raw category; MeshBoard table enum cells show the raw identifier as tooltip under the translated label through
  the new optional shared-ui `TableColumn.cellTitle` (a per-row cell `title`, evaluated on every render, ignored by
  the CSV, Excel and PDF exports).

- **octo-services, shared-services, shared-auth: user-visible error and status texts follow the host language
  (AB#6082: AB#6169).** Each package ships `i18n/en.json` + `de.json` and an optional token (`OCTO_SERVICES_MESSAGES`,
  `SHARED_SERVICES_MESSAGES`, `TENANT_MISMATCH_MESSAGES`, `LOGIN_APP_BAR_MESSAGES`) with an exported key map
  (`*_MESSAGE_KEYS`) a host fills with `liveMessages` / `messagesFromTranslate`; these packages cannot use
  `MM_TRANSLATE` (octo-services must not import shared-ui at runtime, AB#9650; shared-services and shared-auth build
  before shared-ui). Server messages are shown as sent inside a translated frame. Without the tokens the texts stay
  English. A failed tus upload (`TusUploadService`, `BotService`) now rejects with `TusUploadError` (code
  `TUS_UPLOAD_FAILED`, original tus text in `tusMessage`); hosts match the code, not the translated message. octo-ui: tenant switcher, branding, entity id info, runtime entity variable dialog (column headers follow a
  live switch) and tree navigation settings (`messages` is now a partial table) translate through `MM_TRANSLATE`.
  `npm run i18n:check` gains a locale check: hard-coded `'en-US'`, `toLocale*String()` and `Intl.*Format` without a
  locale are counted per area with a ratchet baseline (0 in the libraries above).

- **octo-meshboard: M5 follow-ups in the host language (AB#6082).** Formula syntax and evaluation errors show the
  translated frame with the parser message as detail ("Ungültige Formel (…)"); split hint sentences are single
  messages with placeholders (new helper `meshBoardTextParts`); board manager delete and export texts use the
  translated board name; the formula field fallback error follows the language; every built-in widget type has its
  own add-widget description; German labels for the summary card aggregations; the entity search hint
  "Type at least N character(s)" is plural-correct; the AI insights default prompt is built at request time in the
  UI language (the English default now asks for an English answer), and its configuration dialog has a prompt field
  and keeps a user prompt instead of dropping it on save.

- **octo-meshboard: the whole MeshBoard UI follows the host language (AB#6082: AB#6166, AB#7096).** Viewer, widgets, cockpit
  widgets, edit mode, board dialogs, widget configuration dialogs, editor components (formula field, variables, query
  and entity selectors, series and value label editors) and widget type names read their texts from
  `i18n/<lang>.json` (`MM.OCTO_MESHBOARD.<AREA>.*`, English and German) through `MM_TRANSLATE`; MeshBoard also
  passes translated texts to the shared-ui entity search input and its search dialog (search box, buttons, pager),
  which have no translations of their own. Hints that name an example are whole sentences with a placeholder
  (`{variable}`), so each language places it where its grammar needs it; a host
  without the hook keeps English, host tokens and `messages` inputs still win. Texts relabel on a language switch
  without reading data again (the line and bar charts keep their earlier reload on a `MESHBOARD_LANGUAGE` change),
  and open dialogs keep their unsaved configuration. Gauge, heatmap and entity-association numbers and dates follow
  `MESHBOARD_LANGUAGE`. API additions only, all optional: `CockpitWidgetMessages` members for the built-in attention
  checks, `WidgetRegistration.getDialogTexts`, `WidgetRegistryService.getWidgetLabel(type)`, a `message` input of
  `mm-widget-not-configured`; several former English text inputs of editor components are optional now (unset =
  translated default). Pure helpers (validation, scope, formula messages) take an optional texts table. The new
  widget title proposal names the widget type label ("New KPI Widget") instead of the type id. Areas: package README,
  "Translations".

- **octo-meshboard: `MESHBOARD_TEXT_RESOLVER` for stored texts a host knows (AB#11046).** A host can show stored board
  names and descriptions and widget titles and descriptions it knows (for example boards seeded into every tenant)
  in its language: `(request: { kind, rtId, text }) => string | null`. MeshBoard asks it only when no per-language
  entry (`names`, `titles`, ...) matched, in the board view and the board manager list; editing always starts from
  the stored text. Not provided = stored texts, as before.

- **shared-ui: `mm-cron-builder` and the cron humanizer follow the host language (AB#6082).** All builder texts
  (labels, tabs, presets, interval and day options, validation messages) come from `MM.SHARED_UI.CRON_BUILDER.*`
  (`shared-ui/i18n`, English and German) through `MM_TRANSLATE`; a new optional `messages` input wins. Without
  `config.locale` the description and next executions use `MM_LANGUAGE`. `CronHumanizerService.toHumanReadable` and
  `toDetailedDescription` take optional `messages` and answer "No schedule configured" / "Invalid cron expression" in
  the host language; `CronParserService.validate` takes optional messages for its own errors. The exported English
  constants (`CRON_PRESETS`, `SECOND_INTERVALS`, ...) are unchanged.

- **octo-meshboard: translation keys of the package (AB#6082: AB#6166).** octo-meshboard ships `i18n/en.json` + `de.json`
  (`MM.OCTO_MESHBOARD.*`, copied into the package like octo-ui's). `injectMeshBoardTexts(area, defaults)` /
  `translateMeshBoardTexts` / `meshBoardCountText` (`src/lib/texts/meshboard-texts.ts`) look an area's texts up through
  the shared-ui hook `MM_TRANSLATE`, English defaults otherwise. `MESHBOARD_MESSAGES` texts are translated under
  `MM.OCTO_MESHBOARD.MESSAGES.*`; a host's own `MESHBOARD_MESSAGES` still win, a host without `MM_TRANSLATE`
  keeps the English texts. No API change for existing hosts.

- **shared-ui, octo-meshboard: table cells follow a language switch without a refetch (AB#6082: AB#6156).** `mm-list-view`
  re-renders its visible cells on every change of the host's `MM_LANGUAGE` (before: only when `MM_LIST_VIEW_MESSAGES`
  was a function) and when its `messages` input changes, so cell texts a column `formatter`, a badge or status mapping
  or the Yes / No messages derive in the current language relabel at once. The MeshBoard table widget's enum cells
  ask `MESHBOARD_LABEL_RESOLVER` at render time and follow too. No API change.

- **shared-ui, octo-ui, shared-services: three texts follow the host language (AB#6082).**
  - `mm-list-view` names its pager from the new optional `ListViewMessages.pagerLabel` (default "Page navigation,
    page {currentPage} of {totalPages}") and writes it again after every render: Kendo sets the pager's `aria-label`
    only when the pager is created or the page changes, so a language switch kept the old name.
  - `mm-field-filter-editor`: the value placeholders ("Enter value", the list-operator hint) are the new members
    `valuePlaceholder` / `valueListPlaceholder` of `FieldFilterEditorMessages`, translated in `octo-ui/i18n` (de/en).
  - `BreadCrumbService.updateBreadcrumbLabels` shows an ellipsis for a placeholder the data does not fill, as the
    first build of the breadcrumbs does, instead of the raw `{{param}}` template.

- **shared-ui: the cron builder description follows a new `config` at once (AB#6082).** `mm-cron-builder`'s
  `config` was a plain `@Input()` read inside a `computed()`, so a host that bound a new config (another `locale`
  after a language switch) kept the old description ("Every minute" in a German UI). `config` is now a signal
  input; the description, the offered tabs and the next executions follow every newly bound object. Templates
  keep `[config]="..."`; code that assigned `component.config = ...` directly sets the input with
  `componentRef.setInput('config', ...)` instead, and reads it as `config()`.

- **shared-ui/assistant: `transcriptMarkdown` renders headings, lists and tables (AB#11004).** Headings render shifted
  below the page's own (`#` as `h4`, `##` as `h5`, deeper as `h6`), ordered and unordered lists (nested, a numeric
  `start`; a task box stays the text `[ ]`/`[x]`, never an `input`) and tables (header and body cells, no `align`).
  Links, images, raw HTML, quotes, rules and strike-through stay source text as before, also inside a heading, a list
  item or a table cell; the only attributes are a code block's `language-*` class and a list's numeric `start`. Apps
  that bind the pipe should style `h4`-`h6`, `ol`/`ul` and `table` inside the bound element.

- **shared-ui: upload and import strategy dialogs take translatable texts (AB#6165).** The buttons and the
  "file type not supported" notification of `mm-upload-file-dialog` and the prompt, options, descriptions and
  buttons of `mm-import-strategy-dialog` were hard-coded English. New `UploadFileDialogMessages` /
  `ImportStrategyDialogMessages` with English defaults (`DEFAULT_UPLOAD_FILE_DIALOG_MESSAGES`,
  `DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES`), a `messages` input on both components, an optional last `messages`
  argument of `FileUploadService.showUploadDialog()` and `ImportStrategyDialogService.showImportStrategyDialog()`
  and a `defaultMessages` property on both services. Without messages the dialogs look as before.
  `showImportStrategyDialog()`'s `message` is now optional (default: `messages.selectStrategy`).

- **octo-ui: runtime browser validation, drop zone and file preview texts follow the host language (AB#7095).**
  The nested text groups `dragDrop`, `binaryReference`, `referencePreview` and `attributeField` of
  `RuntimeBrowserMessages` now have English defaults in `DEFAULT_RUNTIME_BROWSER_MESSAGES` and keys
  `MM.OCTO_UI.RUNTIME_BROWSER.<group>.<member>` in `i18n/en.json` / `de.json`, so the attribute validation message,
  the file drop zone with its upload errors and the binary preview labels appear in German. A host override of one
  member of a group keeps the translation of the others. New exports: `RUNTIME_BROWSER_TEXT_GROUPS`,
  `RuntimeBrowserTextGroup`, `runtimeBrowserGroupMessageKey`.
- **shared-ui: command palette clipboard notifications follow a language switch.** `PaletteNavigationService`
  resolves `COMMAND_PALETTE_MESSAGES` when it copies instead of once at construction, so a host whose messages
  follow its active language (getters over its translations) shows "copied" / "copy failed" in the language of the
  moment. No API change.

- **octo-ui: German terminology follows the Studio glossary (AB#6164).** `i18n/de.json` writes "Dienstkonto" /
  "Dienstkonten" instead of "Servicekonto" (seeded service account form, MCP server form hints) and "Tenant-Kontext"
  instead of "Mandantenkontext"; the SAP `client` field keeps "Mandant" (SAP's own term). Texts only, no key changes.

- **octo-ui: translated list heading of `entityFormRoutes` (AB#6164).** New option `titleKey` (route data
  `entityListTitleKey`): a translation key of the list (and singleton) heading and the list breadcrumb label, resolved
  through the host's `MM_TRANSLATE` in the active language and again after a language switch; `title` stays the
  fallback while the key has no translation, then the resolved form title.

- **octo-ui: runtime browser mapping views ship English and German texts; the tree follows a language switch (AB#7095, part 4).**
  The mapping coverage tree, the mapping edit and bulk mapping dialogs and the data point mapping overview resolve
  their texts under `MM.OCTO_UI.MAPPING_COVERAGE_TREE.*`, `MM.OCTO_UI.MAPPING_DIALOGS.*` and
  `MM.OCTO_UI.DATA_MAPPING_OVERVIEW.*` (new exports: their `DEFAULT_*_MESSAGES` and `*_I18N_AREA` constants);
  `RuntimeBrowserMessages` gains optional `spatialPerspective`, `undoChange`, `navigateToEntity`,
  `deleteMappingConfirmTitle`, `deleteMappingConsequence`, `deleteMappingConfirm` and `selectMappingTargetTitle`.
  The runtime browser tree (models root, paging entries) and the built-in perspective name now relabel after a
  language switch (the tree fetches its roots again). Hints keep technical names as `{placeholders}` rendered as
  code. Ratchet: `octo-ui/runtime-browser` 140 → 0 (baseline 1769 → 1629).
  The entity selector dialog (`mm-entity-selector-dialog`) has its own tree data source: it now writes the same
  tree texts, the perspective label and the built-in perspective name in the host's language and follows a
  language switch too (it showed "CK Models" in German before).

- **octo-ui: selector dialogs, field filter editor and property grid ship English and German texts (AB#7095, part 3).**
  The attribute (sort) selector, CK type selector dialog and input, entity selector, data point picker, field filter
  editor and property grid (incl. value display, record detail dialog and the system property names of
  `PropertyConverterService`) resolve their texts through `MM_TRANSLATE` / `MM_LANGUAGE` under
  `MM.OCTO_UI.<AREA>.*` and follow a language switch. Existing `messages` inputs still win. New exports:
  `DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES`, `DEFAULT_ENTITY_SELECTOR_MESSAGES`, `DEFAULT_FIELD_FILTER_EDITOR_MESSAGES`
  (with their `*_I18N_AREA` constants and interfaces), `CK_TYPE_SELECTOR_DIALOG_I18N_AREA`,
  `CK_TYPE_SELECTOR_INPUT_I18N_AREA`, `PROPERTY_GRID_I18N_AREA`; `PropertyGridMessages` gains optional members and
  `CkTypeSelectorDialogMessages` an optional `search`. The CK type selector service now always passes titlebar
  tooltips (translated defaults) to the Kendo window. Ratchet: these seven areas are at 0 (baseline 1896 → 1769).

- **octo-ui: the seeded entity forms speak the host language (AB#7095, part 2).** `ENTITY_FORM_LABEL_RESOLVER`
  now has a language-aware default (`injectDefaultEntityFormLabelResolver()`): the texts of the 26 forms
  platform-services seeds (title, description, sections, field labels, help texts, placeholders, list columns) are
  translated by form key under `MM.OCTO_UI.ENTITY_FORM_LABELS.*` (`i18n/en.json` + `de.json`), but only while the text
  shown is still the seeded English one — tenant-edited and tenant-owned forms keep their wording. A host resolver
  still replaces the default and can fall back to it. `BUILT_IN_DEFAULT_FORM` takes its texts from the new
  `DEFAULT_ENTITY_FORM_SEED_LABELS`. The default labels of the system properties, the derived `name` column and the
  generated section come from `EntityFormsMessages` (`column*`, `furtherAttributes`); `localizeEntityForm` and
  `localizeEntityListColumns` take the component's messages as an optional third argument. New exports:
  `createDefaultEntityFormLabelResolver`, `injectDefaultEntityFormLabelResolver`, `entityFormSeedLabelId`,
  `ENTITY_FORM_LABELS_I18N_PREFIX`, `DEFAULT_ENTITY_FORM_SEED_LABELS`. The entity-forms raw-string ratchet is at 0.
- **octo-ui: entity forms and the runtime browser ship English and German texts hosts can override (AB#7095, part 1).**
  The package now contains `i18n/en.json` and `i18n/de.json` (namespace `MM.OCTO_UI.*`). Every member of
  `EntityFormsMessages` (`MM.OCTO_UI.ENTITY_FORMS.<member>`) and every text member of `RuntimeBrowserMessages`
  (`MM.OCTO_UI.RUNTIME_BROWSER.<member>`) is resolved through the shared-ui hook `MM_TRANSLATE` / `MM_LANGUAGE`:
  the `messages` input, route data and `RUNTIME_BROWSER_MESSAGES` still win, then the host's translation (a host key
  wins over the package key), then the English default. Open forms relabel on a language switch without rebuilding
  their controls. A host without `MM_TRANSLATE` sees exactly the English texts as before. New exports:
  `injectEntityFormsMessages`, `translateEntityFormsMessages`, `entityFormsMessageKey`,
  `injectRuntimeBrowserMessages`, `translateRuntimeBrowserMessages`, `runtimeBrowserMessageKey`.
  `mm-runtime-browser-page` passes only the route's `RUNTIME_BROWSER_MESSAGES` to the browser (no longer the full
  English defaults). Hosts register the package file in their translation loader (Refinery Studio: `octo-ui` in
  `LIB_TRANSLATION_PACKAGES`).
- **Libraries: raw-string ratchet in `npm run i18n:check` (AB#7095).** Hard-coded UI strings are counted per library
  area with the Studio ratchet's heuristic against `scripts/i18n-raw-strings.baseline.json` (`npm run i18n:baseline`
  lowers it); `MM.<LIB>.*` key literals must exist in the library's `en.json`; `i18n-raw-ok` marks deliberate raw
  text. Details: `shared-ui/docs/i18n.md`.

- **shared-ui/assistant: strict markdown for untrusted content (AB#10975).** New `renderTranscriptMarkdown` and pipe
  `transcriptMarkdown` (`TranscriptMarkdownPipe`): only bold, italic, inline code, code blocks and line breaks render;
  links (inline, reference, autolinks, bare URLs), images, raw HTML, headings, lists, quotes, tables, rules and
  strike-through are shown as their source text. The output has no element with `href`, `src` or `style` and no event
  handler. `assistantMarkdown` is unchanged.
- **New package `@meshmakers/octo-theme`: the Deep Sea theme as SCSS only (AB#8539).** Apps that should not install
  `@meshmakers/octo-ui` with its Angular, Apollo and Kendo component peers (first: the identity sign-in app) use
  `@use "@meshmakers/octo-theme/with-kendo" as octo; @include octo.theme();` (or `@meshmakers/octo-theme` when they
  import Kendo themselves). No runtime dependency; optional peer `@progress/kendo-theme-material` 14.x. The files are
  copied at build time from `octo-ui/src/lib/runtime-browser/styles` (one source, published twice); octo-ui's own
  styles and SCSS API are unchanged. The build and a node:test in CI compile both entry points standalone.
  It also ships the self-hosted fonts (AB#8541): `@meshmakers/octo-theme/fonts/fonts.css` with Montserrat
  400/500/600/700, Roboto 400/500/700 and Roboto Mono 400/500 (latin, latin-ext) and their OFL licences, copied at build
  time from `shared-ui/fonts`, so a host app needs neither Google Fonts nor `@meshmakers/shared-ui`.
- **octo-services: a refused identity method names its reason (AB#10949).** `METHOD_FORBIDDEN` of an identity method
  (`identityMethodErrorOf`, `methodFailureOf`) no longer carries the gateway's bare `The CK method call failed:
  METHOD_FORBIDDEN`: its message is the role change guard's sentence for `parameters.reason` (the REST problem title),
  else a general sentence, followed by code and reason, e.g. `You cannot grant additional roles to yourself.
  (METHOD_FORBIDDEN: self-grant)`. New export `methodForbiddenMessage`, `METHOD_FORBIDDEN_CODE`.
- **octo-services: client, identity provider, e-mail domain group rule and data permission writes run their CK methods,
  with a REST fallback (AB#10949).** `IdentityService.createClient`, `updateClient`, `deleteClient`, `updateClientRoles`,
  `addClientToRole`, `removeRoleFromClient`, `provisionClientInExistingTenants`, `provisionClientInTenant`,
  `unprovisionClientFromTenant`, `setClientAutoProvisionInChildTenants`, `cleanOverlayEntries` (for another tenant still
  REST, AB#10955), `createIdentityProvider`, `updateIdentityProvider`, `deleteIdentityProvider`,
  `createEmailDomainGroupRule`, `updateEmailDomainGroupRule`, `deleteEmailDomainGroupRule`, `createDataPermission`,
  `deleteDataPermission`, `createDataPolicy`, `deleteDataPolicy`, `setDataPolicyEnforcementMode`,
  `grantDataPermissionToRole` and `revokeDataPermissionFromRole` call the `System.Identity` methods (`Client.*`,
  `<Type>IdentityProvider.*`, `EmailDomainGroupRule.*`, `DataPermission.*`, `DataPolicy.*`) by the same fallback rule.
  Signatures and result shapes unchanged; refusals reject with `IdentityMethodError` with the REST texts. `ClientDto`
  gains the optional single-logout fields the server already returns.
- **octo-services: role writes run their CK methods, with a REST fallback (AB#10949).** `IdentityService.createRole`,
  `updateRole` and `deleteRole` call `System.Identity/Role.CreateRole/UpdateRole/DeleteRole`; update and delete read the
  role's rtId once with `GET roles/names/{roleName}` (unknown role: `IdentityMethodError` `METHOD_TARGET_NOT_FOUND`,
  `Role 'x' not found.`). Signatures unchanged.
- **octo-services: admin provisioning and cross-tenant grant writes run their CK methods, with a REST fallback
  (AB#10949).** `IdentityService.provisionCurrentUser`, `createAdminProvisioning`, `createAdminProvisioningWithGroups`,
  `deleteAdminProvisioning`, `createExternalTenantUserMapping` and `deleteExternalTenantUserMapping` call
  `System.Identity/ExternalTenantUserMapping.ProvisionCurrentUser/ProvisionAdmin/ProvisionAdminWithGroups/
  RemoveAdminProvisioning/CreateMapping/DeleteMapping`; results keep the `ExternalTenantUserMappingDto` shape. The
  cross-tenant grant writes reject with the same `CrossTenantGrantError` kinds on both paths.
- **octo-services: the identity group writes run their CK methods, with a REST fallback (AB#10949).** `IdentityService`
  `createGroup`, `updateGroup`, `deleteGroup`, `updateGroupRoles`, `addUserToGroup`, `removeUserFromGroup`,
  `addClientToGroup`, `removeClientFromGroup`, `addGroupToGroup` and `removeGroupFromGroup` call `System.Identity/Group.*`
  (`CreateGroup`, `UpdateGroup`, `DeleteGroup`, `SetRoles`, `AddMember`, `RemoveMember`, `AddChildGroup`,
  `RemoveChildGroup`) instead of the deprecated REST routes, by the same fallback rule as the communication writes. Role
  ids are resolved to names (`identityRoleNamesByIds`); `createGroup` / `updateGroup` still return the `GroupDto` (read
  with `GET groups/{rtId}`). Refusals reject with `IdentityMethodError` with the REST texts; a member added twice or a
  non-member removed stays a success, as on REST. `IdentityMethodError` now extends `CkMethodError`, which moved to
  `shared/ck-method-error.ts` (still exported); new export `identityMethodErrorOf`, `IdentityMethodMessages`,
  `IdentityAdminMethodOperation`.
- **octo-services: the communication writes run their CK methods, with a REST fallback (AB#10949).** `CommunicationService`
  `deployPool`, `undeployPool`, `deployWorkload`, `undeployWorkload`, `wakeWorkload`, `deployDataFlow`, `undeployDataFlow`,
  `deployTrigger`, `deployAdapterConfigurationUpdate`, `rotateAdapterServiceAccountSecret`, `executePipeline` and
  `deployPipelineDefinition` call the `System.Communication` methods (`DeploymentSite.Deploy/Undeploy`,
  `DeployableWorkload.Deploy/Undeploy/Wake` on the concrete type, `DataFlow.Deploy/Undeploy`, `PipelineTrigger.DeployAll`,
  `Adapter.DeployUpdate`, `Adapter.RotateServiceAccountSecret`, `Pipeline.Execute/Deploy`) instead of the deprecated REST
  routes. A schema without the method or `METHOD_HANDLER_NOT_AVAILABLE` completes the request through REST and keeps the
  operation on REST for the tenant for the session (one `console.info`); a host without Apollo, or a call for another
  tenant than the current one, uses REST; every other method error rejects with the new `CkMethodError` (`code`,
  `parameters`, `message` = the controller's failure text) and is not toasted. New exports: `CkMethodFallback`,
  `CkMethodError`, `ckMethodErrorOf`, `ckMethodOrRestErrorMessageOf`, `ckMethodOrRestStatusOf`, `workloadKindOf`,
  `WorkloadDeployOutcome`. `deployWorkload` now returns `{ warning }` (source-compatible with callers that ignored
  `void`); `deployWorkload`, `undeployWorkload` and `wakeWorkload` take an optional `workloadCkTypeId`. Pages that read
  `HttpErrorResponse` only should use `ckMethodOrRestErrorMessageOf` / `ckMethodOrRestStatusOf` (Studio: same item).
  `schema.graphql`: the `SystemCommunication` and `SystemIdentity` domains refreshed with `merge-schema-domain.mjs` from a
  local tenant on System.Communication 4.28.0 / System.Identity 3.11.0 (adds the method mutations; no type removed).
- **octo-meshboard: MeshBoard widgets read runtime queries in bounded pages (AB#10754).** `QueryExecutorService.executeRuntime`
  sends a `first` between 1 and 1000 (`QUERY_PAGE_LIMIT`) on every `executeRuntimeQuery` request, so widgets keep
  working when the asset repository's runtime query guard refuses queries without `first` (ASSET1007 under Enforce).
  A call without `first` (gauge, KPI, line, pie, bar and heatmap charts, stats grid, summary card, the line-chart
  config dialog) reads every page of at most 1000 rows with `readAllPages` (cursor `after` from the previous
  `endCursor`) and gets all rows with `hasNextPage: false` and the server's `totalCount`, as before. A call with
  `first` (table, repeater, process widget, config-dialog probes) reads one page of `clampPageSize(first)` rows with
  its `after`: a value above 1000 becomes 1000, and 0, a negative value or NaN become 1000. A later page that fails,
  disappears, comes without its rows or says there is more without a new cursor rejects the call, so the widget shows its error state instead
  of a shortened chart. Stream-data queries are unchanged. Apps pick this up with a rebuild against the released library.
- **octo-services: the group calls of `IdentityService` take an optional `HttpContext` (AB#10518).** `createGroup`,
  `updateGroup`, `updateGroupRoles`, `addUserToGroup`, `removeUserFromGroup`, `addGroupToGroup` and
  `removeGroupFromGroup` pass it to the request, so a caller can set `MM_CALLER_HANDLED_STATUSES` (e.g. `[403]`) and
  show its own message for a refusal without the global error interceptor toasting the server's English problem
  title next to it. Without a context nothing changes.
- **octo-meshboard: a board saved with overlapping tiles opens with its other tiles where they were stored (AB#10204).**
  Of two tiles stored on the same cell, the later one moves to the first free cell, as before; but it now takes only a
  cell no other tile holds. Before, it could take the stored cell of a tile further on in the list, which was then
  pushed on too, so tiles that overlapped nothing moved (e.g. a tile in column 2 next to a pair in column 1 showed in
  column 3). A board without overlaps opens exactly as stored. Two tiles with the same id on one cell no longer both
  stay, and a board stored with impossible sizes is brought into the grid first: the column count to 1..12
  (`MAX_GRID_COLUMNS`, the limit of the board settings), a tile's column span to 1..columns, its row span to 1..100
  (`MAX_GRID_ROWS`, the rows the free-cell search already looked at), its row to 1..1,000,000 (`MAX_WIDGET_ROW`) and its column to 1..the
  last column the span fits, so opening such a board cannot hang.
  A tile this changes in column, column span or row (also a board opened with fewer columns than it was saved
  with) moves like the later tile of a pair: it keeps its new cell only when that cell is free, so it never pushes
  away a tile that overlapped nothing, and it is listed among the moved tiles. A tile whose row span is only
  shortened keeps its place. A tile dropped in edit mode is brought into the grid the same way before the tiles it
  overlaps move, so it stays on its drop cell.
- **BREAKING octo-ai-console: the credential-ticket issuer is removed (AB#10676).** `AiCredentialTicketIssueComponent`
  (`mm-ai-credential-ticket-issue`), the models `AiCredentialTicketScope`, `IssueAiCredentialTicketRequestDto`,
  `IssueAiCredentialTicketResponseDto` and `AiAdapterClientService.issueCredentialTicket` are gone, together with the ticket
  endpoints of the AI service. A developer registers the Claude subscription of a tenant with
  `octo-cli -c RegisterAiCredentials` after `octo-cli -c LogIn -i`. Apps that embedded the issuer remove it (Refinery
  Studio does so in the same Feature).
- **octo-ui/runtime-browser: the create form sets the required relations of the new entity (AB#10617).** The server
  refuses an entity whose type has an outbound association with multiplicity `One` unless the create also creates it,
  and the form could not, so such entities could not be created at all. Once a type is chosen, the form now shows one
  required field per such role with the entities of its target type (derived types included), Save stays disabled until
  each has a target (with a message per field and a line above Save), a failing role read blocks Save, and the chosen
  targets go into the same create statement. A selected entity that is no Basic tree entry presets every relation whose
  target type accepts it. The entity detail page has the new action "Add related entity": it opens Create for the shown
  entity (query parameter `createRelatedTo`) with the types that can be related to it. New: `RequiredAssociationService`,
  `entityDisplayName` (the tree's label rule, now shared), `CreateInput.contextEntity` / `relatedTypesOnly`, 13 optional
  message keys (see `RUNTIME_BROWSER_USAGE.md`, "Required relations").
- **octo-ui/runtime-browser: Create offers every entity type, not only the Basic tree (AB#10575).** Without a selected
  Basic tree entry (nothing selected, a CK model or type node, or an entity of another type) the Create picker and its
  Advanced Search offer all non-abstract types derived from `System/Entity`, except the types of the `System` model and
  every model below it (`System.Ui`, `System.Ai`, `System.Communication`, ...), and the new entity is created at root
  level without a parent; before, they offered only `Basic/Tree`, so a data model that derives its types from `System/Entity`
  (e.g. the types a builder creates) could not be entered. Under a selected Basic tree entity it stays as before:
  `Basic/TreeNode` types, linked to that entity as `parent`. A Basic tree entity is one of type `Basic/Tree`,
  `Basic/TreeNode` or a type derived from them (e.g. `Basic/City` or a model's own node type); Create reads that list
  from the tenant (`getDerivedCkTypes`) when a runtime entity is selected, and Create is disabled while it loads. After
  a root-level create of an entity that is no tree root (anything but `Basic/Tree` and the types derived from it), the
  browser opens its detail view, because the spatial tree does not show it; `CreateOutput.data.createdCkTypeId` and
  `EntitySavedEvent.createdEntity` carry the new entity for that. The `System` exclusion is a UI filter, not an
  authorization boundary: whether a user may create an entity of a type is decided by the server.
- **octo-ui/ck-type-selector-input, ck-type-selector-dialog: new input `excludedCkModels` (AB#10575).** Leaves out the
  types of the named CK models, each with every model below it (`System` also leaves out `System.Ui`), in the list and
  in the Advanced Search (dialog data `excludedCkModels`). Helpers `ckModelNameOf`, `isInExcludedCkModel` and
  `withoutExcludedCkModels` are exported. `CreateInput.excludedCkModels` passes it through the create form.
- **octo-ui/ck-type-selector-input, ck-type-selector-dialog: a failing type query shows an error (AB#10575).** The
  picker shows "The types could not be loaded: …" instead of an empty list, the Advanced Search dialog above its grid.
  New message key `loadError` (`{0}` = error message) in `CkTypeSelectorInputMessages` and
  `CkTypeSelectorDialogMessages`, also reachable through `RuntimeBrowserMessages.ckTypeSelectorInput`. The dialog now
  pages a derived-types list itself (that query returns the whole list), 50 types per page, and only its latest load
  fills the grid. The error detail is shown on one line, cut to 200 characters (the full error goes to the console).
  The picker queries again for the same filter (no `distinctUntilChanged` any more), so a failed query can be retried.
  `excludedCkModels` is meant for use with `derivedFromRtCkTypeId` (see the input's doc).
- **octo-meshboard: a board load that finishes late no longer switches the shared board.** `loadInitialMeshBoard`,
  `switchToMeshBoard` and `switchToMeshBoardByWellKnownName` take `MeshBoardLoadOptions` (`{ signal?: AbortSignal }`);
  an aborted load writes no state. Of overlapping `switchToMeshBoard` calls only the latest applies its board, of
  overlapping `loadInitialMeshBoard` calls only the latest writes the board list, and an initial load in a tenant
  without boards does not clear a switch that started meanwhile.
  `MeshBoardViewComponent` aborts its loads when it is destroyed, so a host that recreates the view per board (a
  fast switch while a board still loads) keeps the board the user picked last.
- **octo-services/notifications: the GraphQL recipient source is documented as unusable under an enforced identity
  data policy.** `GraphQlNotificationRecipientCandidatesService` reads `runtime.systemIdentityUser`, which returns no
  users to callers without `UserManagement` once the identity administration policy runs in Enforce; apps use the
  default source (identity user directory) instead.
- **shared-ui/assistant-core: the state line says "Waiting for your confirmation" while the typed-confirm dialog of a
  high-risk Run is open (AB#10424).** `AssistantService.activity()` is `awaiting-confirmation` while the host's
  `ASSISTANT_PROPOSAL_CONFIRMATION` waits for the person (nothing runs then); it turns `working` only once the Run is
  sent. A cancelled dialog leaves the card waiting.
- **octo-ai-console, shared-ui/assistant-core: a builder turn survives an AI service restart (AB#10472).** When the
  stream of a running turn drops or the service answers 503, the agent transport reads the turn
  (`GET /agent-sessions/{id}`) and follows it again from the last seen event (pauses 1, 2, 4, 8, 15 s,
  `STREAM_RECOVERY_DELAYS_MS`); while another replica runs it, it reads its state every 5 s. A turn that ended where the
  page could not follow it emits the new stream event `{ type: 'resync' }`, and `AssistantService` reloads the active
  session when the turn ends (additive member of `AssistantStreamEvent`; a custom transport need not emit it). Only
  after about half a minute without the service does the turn end with the retryable "connection lost" error. A start
  or message refused before any turn started (503 from the proxy or `RunnerUnavailable`, `isRefusedBeforeAnyTurn`) is
  sent again with the same `clientRequestId` (1, 3, 6 s, `TRANSIENT_SEND_DELAYS_MS`); a lost answer, 502 or 504 is not
  (the request may have started a turn on another replica) and shows Retry; refusals (4xx) are not repeated.
  An automatic reconnect of the hub counts too: SignalR re-joins a new process of the service silently, so
  `AgentConversationApi.subscribe` takes an optional third argument `onReconnected` (called after the re-join), and the
  transport then reads the turn and keeps reading it every 5 s until it ended (before, a turn cut by a hard kill stayed
  on "Working…"). A reopened turn that failed with an error code as its outcome (e.g. `RunnerUnavailable` after a
  restart) shows the code's message instead of the bare code, with Retry when it was the last turn the person typed.
  A second loss of the same turn gets the whole recovery budget again.

- **shared-ui, octo-ui: a failed list read shows an error state with the server reason and retry instead of the empty
  state (AB#8806).** When the fetch of a `mm-list-view` with `MmListViewDataBinding` fails (GraphQL or network error),
  the rows of the previous query go, the pager is hidden and the list shows `mm-empty-state` in its error variant:
  title, text, the server reason in one line (`CODE: message`, e.g. `MONGO_WAIT_QUEUE_FULL: …`; no stack trace, no
  raw JSON; the full error stays in the console) and "Try again", which runs exactly one new fetch with the current
  filter, sort, page and search. A `fetchData()` that throws before it returns counts as a failed read too, and the
  Excel, PDF and CSV exports are disabled while the error state shows (`ListViewCommand.disabled`, optional). The
  empty state shows only after a successful empty result. The page-out-of-range
  recovery (AB#8804) and data sources that handle a later page themselves (AB#9826) are unchanged. New, all
  backward-compatible: `DataSourceBase.fetchFailure` / `setFetchFailure()` / `describeFetchFailure()` and the type
  `ListLoadError` with `readableErrorMessage()`; `OctoGraphQlDataSource.describeFetchFailure()` reads the codes
  (`extensions.code` and `codes`) and message of the first GraphQL error, or the HTTP status of a network failure;
  `MmListViewDataBindingDirective.loadError` and `retryLoad()`; optional list-view messages `loadErrorTitle`,
  `loadErrorText`, `loadErrorRetry`, and the injection token `MM_LIST_VIEW_MESSAGES` (object or function; a function is read per list and again when `MM_LANGUAGE` changes) for app-wide
  translations of every list-view message. `mm-empty-state`: the error variant shows a small `exclamationCircleIcon` above
  the title, a new `detail` input adds one line (repeated as tooltip of the title), and inside a size container named
  `mm-state` (`EMPTY_STATE_CONTAINER_NAME`, set by the list view) below 280px width the error switches to a compact
  row with an icon retry and keeps the server reason as a smaller line below.
- **octo-meshboard, octo-ui, octo-process-diagrams, shared-ui, demo-app: nested associations in bounded pages
  (AB#9825, Feature AB#8793).** The page-size guard also refuses a nested to-many navigation (`associations {
  targets / definitions }`, typed `children`) that selects items without `first` or with `first` above 1000. Every
  such connection in the library `*.graphql` files now asks for at most 1000 per request and reads the rest page by
  page (`$after`, `pageInfo`): `getDashboardEntity` reads the association definitions of a dashboard entity in pages
  (one request up to 1000, as before; follow-up pages without attributes) and selects them only with
  `$withAssociations: true` - the summary card and the entity detail dialog no longer load them;
  `fetchAssociationTargets` reads up to the requested number of targets in pages; the cockpit completes a data flow
  with more than 1000 pipelines (new query `cockpitDataFlowPipelines`); a symbol library loads all its symbols; the
  mapping coverage tree reads all children, edges and node mappings; the runtime browser discovers role groups over
  all edges (was `first: 2000`) and pages the targets of each role below an entity with a "Load more" entry. A failed
  page, a later page without a connection or without a new cursor fails the read (dashboard error, retry entry in the
  trees) instead of a silently partial list. New in
  `@meshmakers/shared-ui`: `readAllPages()` (moved from entity-forms), `QueryConnectionPage`, `MAX_QUERY_PAGES`, and
  paging entries on child levels of `mm-tree-view` (was root level only). The unused octo-ui query `getTreeNodes` is
  deleted. Notification recipients: the grid page size is cut to 1000.
- **octo-ui entity-forms, demo-app: references of any size and no unbounded demo queries (AB#8913, Feature
  AB#8793).** An association field read its targets with one nested `first: 1000` request, so a field with more
  targets was cut without notice; the targets (and the definitions fallback) are now read page by page (≤ 1000,
  `$after`, `pageInfo`) until all are shown, in the connection's order. The `rtId IN` name lookups of the reference
  picker (`EntityReferenceDataSource.lookup`) and of the definitions fallback send blocks of at most 1000 ids (one
  request up to 1000 ids, as before); when a label block of the picker fails, every selected target stays listed with
  its plain name and the field shows a notice (new optional message `referenceLabelsFailed` in `EntityFormsMessages`).
  demo-app: the tree demo pages its roots (`getTrees` with `$first`/`$after`) with a "Load more" entry, the
  entity-select dialog demo requests one page (`first: take`, offset cursor) instead of `skip + take` rows, and the
  unused `getTenantConfigurationByWellKnownName` query is deleted.
- **octo-ui, shared-ui: the runtime browser loads its tree roots page by page with "Load more" (AB#8909, Feature
  AB#8793).** The spatial roots (`getTrees`, all `Basic/Tree` entities) were read without `first`, the roots of a
  `Type` perspective with `first: 2000`; the page-size guard refuses both once it enforces, and a type with more
  than 2000 entities was cut without notice. Both now read pages of `RUNTIME_BROWSER_ROOT_PAGE_SIZE` (100, at most
  `QUERY_PAGE_LIMIT`) with a cursor; a level with more roots ends with a "Load more (loaded of total)" entry that
  loads the next page on click, Enter or Space, and a failed page shows a retry entry instead of an empty tree.
  `getTrees` takes `$first`/`$after` and selects `totalCount` and `pageInfo`. New in `@meshmakers/shared-ui`:
  `TreePagingItem` (with `isTreePagingItem()`, `formatTreeLoadMoreText()`), `HierarchyDataSource.fetchMore()`
  (default: no entries) and the handling of paging entries in `mm-tree-view` (root level; never selected, clicked or
  dragged as a node). New messages `treeLoadMore`, `treeLoading`, `treeLoadError` in `RuntimeBrowserMessages`.
- **octo-meshboard: group-aggregation and widget-group queries page with at most 1000 rows (AB#8907, Feature
  AB#8793).** `QueryExecutorService.fetchEntityGroups` read the source entities of a group-aggregation line chart in
  one request with `first: 5000`, which the page-size guard refuses once it enforces. The read now pages with
  `first` ≤ 1000 (cursor, sorted by rtId) up to the unchanged cap of 5000 entities, and an entity-selector scope of
  more than 1000 rtIds is sent as `rtId IN` blocks of at most 1000. New `fetchEntityGroupsWithInfo()` returns the
  groups with `read`, `total` and `truncated`; a capped read shows the board author a warning hint on the chart (new
  message `groupSourceIncomplete` in `MeshBoardMessages`), besides the console warning - also for the merged series of
  a chart with excluded series values, and the config dialog says when its list of series values may be incomplete. The widget-group repeater
  (persisted query and entities by CK type) cuts a persisted `maxItems` above 1000 to 1000; the config dialog keeps
  its 1–100 range.
- **shared-ui: list-view export pages with at most 1000 rows (AB#8905, Feature AB#8793).** The asset repository's
  page-size guard refuses runtime queries with `first` above 1000 once it enforces (AB#8903). The export now requests
  pages of `DEFAULT_EXPORT_PAGE_SIZE` = 1000 (was 2000); `exportPageSize` defaults to it and a larger value is cut to
  it. The file still holds every row once, in the list's sort order. New public `QUERY_PAGE_LIMIT` (1000),
  `clampPageSize()` and `chunkForQuery()` in `@meshmakers/shared-ui` for every caller that pages runtime entities or
  sends `rtId` blocks. `exportRowLimit` and `pdfExportRowLimit` are unchanged.
- **Builder chat follows the agent after a confirm, shows its state and survives a reload (AB#10414, AB#10409,
  AB#10408).** shared-ui/assistant-core: `AssistantProposalOutcome.followUp` (a turn the agent continues with on its
  own) and the optional transport capability `runningTurn()` are streamed into the thread like a reply, without a user
  message, after a running turn; Stop and a thread switch drop them. New signal `AssistantService.activity`
  (`working` with the running tool as `step`, `awaiting-confirmation` with `openProposals`, `done`, `idle`), shown
  by the panel as one state line above the composer (new messages `activityLabel`, `activityWorking`,
  `activityWorkingStep`, `activityAwaiting`, `activityDone`, `sessionAwaiting`; `assistantStepText`);
  `AssistantSessionSummary.state` gives a saved chat a badge. A streamed card that the thread already shows is not
  added twice. Opening another chat while a turn streams detaches it (optional transport capability `detach()`: the
  turn goes on on the server) instead of cancelling it; only Stop cancels. A Run that waits for the transport counts as
  working. octo-ai-console: the agent transport follows the continuation run of a confirm
  (`continuationStatus`/`continuationRunId`, chained up to the server's cap), each turn with its own sequence tracker;
  a message answered `TurnInProgress` waits for the running turn and is posted again instead of showing an error;
  `sessions`/`refreshSessions`/`conversations` (`GET /agent-sessions`), `loadSession` (`GET /agent-sessions/{id}`:
  messages, answers, cards with their outcome, open cards decidable), `runningTurn`, and
  `AgentAssistantConfig.storageKey` with `rememberedSessionId()` to reopen the conversation after a reload. New
  `mm-agent-conversation-list` (own conversations with state, icon action to continue). Contract: new DTOs
  `AgentSessionViewDto`, `AgentConversationSummaryDto`, error codes `TurnTimeLimitReached`, `TurnLimitReached`; the
  fake API continues after confirms (`continueAfterConfirm`, scenario `continuation`) and answers both GETs.
  `AgentConversationApi` has two new members (`listSessions`, `getSession`): an own implementation must add them.

- **octo-services: types of the System.StreamData archive methods (AB#10125).** `globalTypes.ts` regenerated from a
  schema with System.StreamData 1.30.0 (prefixes `SystemStreamDataArchive`, `…RawArchive`, `…RollupArchive`,
  `…TimeRangeArchive` merged into `schema.graphql`): the method inputs and results of `Archive.*`, `RollupArchive.*` and
  `TimeRangeArchive.*` (e.g. `SystemStreamDataRollupArchiveCreateInputInputDto`, `SystemStreamDataArchiveColumnSpecInputDto`,
  `SystemStreamDataCkComputedColumnResultTypeDto`). Additions only; no export removed. Refinery Studio uses them to call
  the archive methods instead of the deprecated `streamData` mutations.
- **octo-services pipeline debug reads can be optional (AB#10271).** `getPipelineExecutions`,
  `getLatestPipelineExecution`, `getPipelineExecutionDebugPointNodes` and `getDebugPoint` of `CommunicationService` take
  `options?: PipelineDebugRequestOptions`; `{ optional: true }` sets `MM_OPTIONAL_REQUEST`, so a failed debug read
  does not raise the host's "backend not reachable" handling. Additive, no change without the option.
- **demo-app: the data app looks and works like the other OctoMesh apps (AB#10332).** The app frame is the
  `@meshmakers/shared-ui/shell` of the Meshmakers App and the Refinery Studio (top bar, rail, space header) with the
  Deep Sea theme of `@meshmakers/octo-ui` (Kendo Material instead of `kendo-theme-default`, Montserrat/Roboto); the
  demo app's SCSS uses theme tokens only. Data-app mode: one rail area "Data" at `/<tenant>/data` (entity detail
  `/<tenant>/data/entity/<id>`), open to every signed-in user of the tenant (no `AdminPanelManagement`), the tenant
  shown read-only, every demo URL lands on Data and `/<tenant>/demos/runtime-browser` redirects there. Demo mode: the
  demo pages unchanged under the rail area "Demos". English and German (ngx-translate, `MM_TRANSLATE`, Kendo message
  bridge), chosen from the browser and switchable in the avatar menu; no-access and connection-error panels. See
  `projects/demo-app/README.md`.
- **octo-ui Runtime Browser (AB#10332).** A type without entities shows `mm-empty-state` ("No entities of this type
  yet", new optional messages `noEntitiesOfType` / `noEntitiesOfTypeText`) instead of an empty grid; the entity list
  takes `RuntimeBrowserMessages.listView`; the models root node takes the new optional message `ckModelsRoot`
  (default "CK Models"); `EntityDetailComponent` reads `RUNTIME_BROWSER_MESSAGES` of its route, and
  `createRuntimeBrowserRoutes` gives its `providers` to the entity detail route too.
- **shared-ui `mm-tree` keyboard (AB#10332).** Enter or Space on the focused node emits `nodeClick`, as a click
  does, so hosts that open a node on click (`mm-base-tree-detail`, the Runtime Browser) work without a mouse.
- **demo-app: data-app mode (AB#10273).** A new runtime config key `defaultTenant` (container env `DEFAULT_TENANT`,
  octo-helm-core chart value `defaultTenant`, else the operator's `tenantId`) runs the demo app as a tenant's generic
  data app: the start route opens `/<tenant>/demos/runtime-browser`, the tenant root opens the Runtime Browser instead
  of the cockpit MeshBoard, and the menu shows only the Runtime Browser (the demo entries are hidden). An empty,
  blank or unsubstituted value keeps the demo app unchanged. In data-app mode the app reads the tenant's own discovery
  document (`<tenant>/_configuration`) and signs in to that tenant (`acr_values tenant:<tenant>`), where its OIDC client
  is seeded. No library change.

### octo-ai-console + shared-ui assistant: agent conversations in the assistant panel (AB#9720, AB#9725, AB#9726)

- `@meshmakers/octo-ai-console`: `AgentAssistantTransport` maps the agent conversation contract v1 of
  the AI service onto the assistant panel (`provideAgentAssistant({ api: 'http' | 'fake' })`), with
  `HttpAgentConversationApi` (REST + AiHub) and `FakeAgentConversationApi` (same contract in memory).
  Error codes become user words with a stable `code`; a lost hub ends the turn with a retryable error.
  New peer dependency `@meshmakers/shared-ui`. `AiHubConnectionLike` gains the optional `onclose`
  and `off` (AB#9720).
- `@meshmakers/shared-ui/assistant-core`: `newSession(options?)` takes `{ agentId, initialPrompt }`
  and `AssistantService.startSession(options)` opens the panel on a new conversation and sends the
  first message; existing callers without options are unchanged (AB#9726). The `error` stream event
  gains optional `code` and `retryable`; a retryable error row offers Retry (AB#9720).
- Proposals: an optional `AssistantTransport.decideProposal` executes Run / Discard; the card shows
  running, done (with an audit link) or not done (reason; "Ask again" for stale or expired
  proposals). A double click sends one decision; a `High` risk proposal asks the host's
  `ASSISTANT_PROPOSAL_CONFIRMATION` first; Edit prefills the composer and sends nothing (AB#9725).
- Optional `AssistantTransport.agentName` (`AssistantService.agentName`): the panel title shows the
  conversation agent's display name ("System Builder") instead of "Assistant";
  `AgentAssistantTransport` fills it from the agent list and the session response (AB#9576).
- Focus: after Run or Discard the proposal card moves a focus that dropped with the buttons to
  "Ask again", the audit link or the decision text; a focus elsewhere (a confirmation dialog) is left
  alone (AB#9576).
- `FakeAgentConversationApi`: message and tool-call ids are unique per turn (a second answer no
  longer merges into the first bubble); named scenarios for manual testing
  (`FAKE_AGENT_SCENARIOS`, `parseFakeAgentScenario`, `fakeAgentScenarioOptions`, e.g. `spend-cap`,
  `agent-disabled`, `high-risk`, `stale`) (AB#9576).
- Contract v1 as merged in the AI service (AB#9576): confirm refusal `ExecutionFailed` (additive;
  "could not be applied", offers Ask again); a confirm answered `503 RunnerUnavailable` says the
  change may still have run (`confirmUnavailable`); refused tool calls show words per
  `refusalCode` (`toolRefusals`, incl. `RiskAboveCeiling`) instead of the raw code;
  `ChatAgentDto.version` is `string | number`, `AgentToolCallDto.result` a string, `usage.model`
  optional. New `AGENT_PROPOSAL_REFUSAL_CODES`, `AGENT_TOOL_REFUSAL_CODES`, `AgentToolRefusalCode`.
  A copy of the AI service's JSON schema and `agent-contract.schema.spec.ts` catch drift of codes
  and user words. Fake scenarios `spend-cap-turn`, `execution-failed`, `confirm-timeout`
  (`failConfirmWith`).
- Found against the live AI service (AB#9576): a proposal parameter whose value is an object or
  array (e.g. the `files` of `import_ck_model`) showed `[object Object]`; the card now shows compact
  JSON, cut at 300 characters (`proposalParameterText`; `AgentProposalDto.parameters[].value` is
  `unknown`). New optional `AgentConversationOptions.httpContext()`: the HTTP context of every REST
  call, so a host can tell its error interceptor that the panel explains contract errors itself.
- Stream replay (AB#9576): a live event that overtook the hub's replay (after a reconnect or on a
  new turn) no longer drops the replayed events below it. `HttpAgentConversationApi.subscribe`
  holds events while a join runs and emits them in sequence order; both it and the transport take
  every sequence exactly once (`SequenceTracker`) and re-subscribe from the last complete sequence.
- `AgentAssistantTransport.lastError` (signal): the code of the last failed turn, so a host that
  started a conversation can tell whether the backend accepted it (`activeSessionId`) or refused it
  (e.g. `AiSpendCapReached`). `AGENT_ASSISTANT_MESSAGES` is read at every use, so its members may be
  getters that follow the current language (AB#9576).
- Proposal cards (AB#9576): a transient failure of Run or Discard (network, `SessionLimitReached`,
  `TurnInProgress`) offers Ask again instead of ending the card; Discard of a proposal already
  rejected elsewhere says "Discarded"; Edit puts the full value of a parameter the card shows cut into
  the composer (new optional `AssistantProposal.parameters[].fullValue`). The client request id is a
  version 4 UUID also where `crypto.randomUUID` is missing.
- `FakeAgentConversationApi`: new option `failStartWith` (only `POST /agent-sessions` fails); the
  `spend-cap` scenario now uses it, as the AI service checks the budget only on the start (AB#9576).

### octo-services: Admin Provisioning from a non-system parent tenant (AB#10087)

- The eight Admin Provisioning methods of `IdentityService` (`getAdminProvisionedUsers`, `provisionCurrentUser`,
  `createAdminProvisioning`, `createAdminProvisioningWithGroups`, `deleteAdminProvisioning`,
  `getProvisioningSourceUsers`, `getProvisioningRoles`, `getProvisioningGroups`) call
  `{issuer}{currentTenant}/v1/adminProvisioning/...` with the tenant of `TENANT_ID_PROVIDER` instead of a hard-coded
  `octosystem`. Before, an admin signed in to any other parent tenant got `403` ("Access to tenant 'octosystem' is
  denied") on the child-tenant Provisioning page, because the tenant gate refuses a user token on a route tenant it was
  not issued for. Admins signed in to `octosystem`, and hosts without a tenant provider, still call `octosystem`.
- Which child tenants a caller may provision is unchanged: the identity service allows the caller's own tenant and its
  descendants (every tenant for a system-tenant caller), decided from the token, not from the route.

### shared-ui: the cron builder opens a stored schedule as it is (AB#6963)

- Fix: a stored Quartz-style expression opened on the wrong tab with a default schedule. `0 * * * * ?` showed
  "At 00:00, only on Monday" on the Weekly tab, and the first click saved that schedule. Now the builder reads `?` as
  `*`, `0/N` as `*/N` and day names as numbers: `0 * * * * ?` opens on Minutes ("Every minute"), `0 0/5 * * * ?` on
  Minutes ("Every 5 minutes"), `0 0 12 ? * MON-FRI` on Daily (weekdays at 12:00).
- A tab is chosen only when its generated expression is the same schedule as the stored one; anything else opens on
  Custom with the stored fields (also `0 0 12 * 6 *`, whose month the Daily tab used to drop). That includes a value
  the builder cannot read at all, such as the five-field `*/5 * * * *`, which used to show the Daily default
  `0 0 9 * * *`; it now opens on Custom with the stored text.
- The stored text is shown and kept until the user changes the schedule; no value is written on load, also not when
  a new value is written into a builder the user already changed (a data flow editor that reuses one builder for every
  trigger rewrote `0 0 12 ? * MON-FRI` to `0 0 12 * * 1-5` when a second trigger was opened). New public
  method `CronParserService.isEquivalent(a, b)`. Affects the data flow trigger properties of Refinery Studio after its
  library bump; no host change needed.

### octo-meshboard: markdown widgets readable in the dark theme (AB#10153)

- The Markdown Widget and its config dialog take their prose colours (`--mm-prose-*`) from the semantic `--theme-*`
  tokens of octo-ui, so text, headings, links, code, tables and quotes follow the dark and the light theme. Before,
  the widget declared light colours (`#333`, `#111`) on `:host`, which showed black and grey text on the dark widget
  background.
- octo-ui: the dark `--mm-prose-*` override on the type selectors `mm-markdown-widget` and
  `mm-markdown-config-dialog` is removed. It never reached the widget (a type selector loses against the emulated
  `:host` attribute selector) and set dark-only colours on the dialog, also in the light theme. A host that set its
  own `--mm-prose-*` values the same way should set the `--theme-*` tokens instead.

### octo-meshboard: dragging tiles in edit mode moves the tile that was grabbed (AB#9950)

- From the second drag of an edit session on, a drag moved the tile that had stood at the grabbed tile's old place in
  the list instead of the grabbed one. Every drag now moves exactly the tile that was grabbed.
- A tile dropped on a cell that another tile occupies (also in row 1) keeps that cell, and the other tile moves to the
  first free cell; before, both tiles lay on top of each other and were saved that way. Tiles the dropped one does not
  cover stay where they are. Of two tiles that already lay on top of each other (a board saved with this bug) the
  first drop moves one to a free cell; no other tile moves. Resizing a tile is unchanged.
- A tile dropped below the last row lands in the next whole row. Before, it was stored with a fractional row (Kendo
  reports one there): the board showed the tile at its old row, did not move the tiles it covered and placed it
  elsewhere after a reload.

### octo-meshboard: keyboard focus on the tiles of a board (AB#9938, AB#9939)

- The tile that has keyboard focus shows a visible focus ring (2 px outline in `--kendo-color-primary`, light and
  dark theme); a mouse click shows none. Before, Kendo's focus shadow was hidden by the card shadow (AB#9938).
- In view mode Tab moves through the tiles by row, then by column, as they appear on screen, instead of the order
  in which the widgets were added or stored. Stored boards load unchanged, no data migration; edit mode keeps the
  stored order, and moving a tile there still moves the right widget (AB#9939).

### octo-meshboard: styled tooltips for the hover texts of a board (AB#9831)

- The widget info icon, the time-shift caption and the table value markers show their text in a Kendo tooltip in
  the host's Kendo theme instead of the browser's native `title` tooltip: on hover and, for the info icon and the
  time-shift caption, on keyboard focus; it closes on mouse leave, blur and Escape (also when opened by hover while the
  focus is elsewhere) and follows a language switch while open. Texts and accessible names (`aria-label`) are
  unchanged; the elements no longer carry a `title` attribute.
- The time-shift caption shows that it has a tooltip with a dotted underline in its own text colour and the help
  cursor (the "definition tooltip" pattern), is in the tab order, and opens its tooltip below the caption so it no
  longer covers the widget title.
- **BREAKING** (install): new peer dependency `@progress/kendo-angular-tooltip` `^24.1.0`. Hosts install it in
  exactly the version of their other Kendo packages (24.1.0 or later), e.g.
  `npm install @progress/kendo-angular-tooltip@24.2.2 --save-exact`; another patch version ends in a peer conflict
  (`ERESOLVE`), because the tooltip package requires the other Kendo packages in its own exact version.

### octo-meshboard: every author text of a widget per language (AB#9739)

- Besides the title, every text an author writes into a widget can be given per UI language: a map with the plural
  name next to the single text (`prefixes`, `suffixes`, `comparisonTexts`, `dataLabelSuffixes`, `valueAxisTitles`,
  `trueLabels`, `falseLabels`, `emptyMessages`, `contents`, and `labels` / `names` / `tooltips` / `titleTemplates` on
  stats, tiles, series, reference lines, statuses, table markers and the row action). Chart category and series
  names may be a per-language map instead of a string (`LocalizedChartValueLabels`). Same resolver and fallback as
  widget `titles`; without a host language or an entry the single text is shown as before.
- Widget-level maps are stored in the widget `Config` JSON for every widget type; item maps stay with their item.
  Config dialogs keep them on save. Boards without them store and load unchanged. The line chart now also stores its
  single `valueAxisTitle`, the fallback of `valueAxisTitles` (written only when set).
- Bar and line charts load their data again on a language switch; other widgets relabel without a query.
- `categoryLabels` / `seriesLabels` are typed `LocalizedChartValueLabels` (string or per-language map per value); code
  that reads them as plain strings must handle the map.

### octo-meshboard, shared-ui: board names, widget titles and widget explanations per language (AB#7890, AB#9740)

- `WidgetConfig.titles`, `MeshBoardConfig.names` and `MeshBoardConfig.descriptions` (`Record<string, string>` per
  culture code) give the widget headers, the board header and the breadcrumb a text per UI language, resolved like
  table column `titles` from `MESHBOARD_LANGUAGE` and switched live; without a host language or an entry the single
  `title` / `name` / `description` is shown as before. Ignored entries log one warning per board or widget.
- `WidgetConfig.description` / `descriptions`: an optional explanation per widget; the widget header shows an info
  icon whose tooltip is the explanation in the viewer's language, no icon without one.
- Widget texts are stored in the widget `Config` JSON, board texts in the encoded board description; old boards store
  and load unchanged. Duplicating a widget adds " (Copy)" to the single title only.
- `MeshBoardMessages.timeRangeLabels`: picker labels from the host messages (route data `timeRangeLabels` still wins).
- `resolveLocalizedText` is exported; the table widget uses the same per-language map cleaning.
- shared-ui: `mm-time-range-picker` relabels when the host binds new `labels`; before, the first labels stayed.

### octo-meshboard, shared-ui: board texts, numbers and dates in the host language (AB#9743)

- `MeshBoardMessages` has thirteen new optional members, all with the former English text as default: `loading` (widget
  spinner), `loadingMeshBoard`, `noDataAvailable` (widget group without `emptyMessage`), `refreshAllWidgets`,
  `resetTimeFilter` (board toolbar tooltips), the time-shift names `timeShiftPreviousPeriod`,
  `timeShiftSamePeriodLastYear`, `timeShiftPeriodsBack`, `timeShiftYearsBack` (`{count}`) of the shifted widget's
  tooltip, the line chart's data badge `dataBadge` (`{rows}`, `{points}`), its tooltip `dataBadgeLegend` (`{total}`) and
  `dataBadgeClickForDetails`, and `noDataForSource` (`{source}`, line and bar chart source hints). The resolution
  flags of the line chart data badge, their tooltips and the click-through explanation are members too
  (`resolutionFlag*`, `resolutionTitle*`, `resolutionInfo*`, English defaults as before).
- A malformed `MESHBOARD_LANGUAGE` (e.g. `de AT`) counts as no host language, so formats keep `de-AT` instead of
  `Intl` throwing.
- With `MESHBOARD_LANGUAGE` set, the KPI, pie, bar, line and table widgets format numbers and dates in that locale, and
  the time-shift caption names its month in it ("Oktober 2026", "10/01/2026" for `en`). Without a host language
  everything stays in the former `de-AT` format. `formatWidgetNumber`, `formatInstant`, `formatBoardDate`,
  `formatBoardDateTime` and `formatTableCellValue` take an optional `locale`.
- shared-ui: `ShellMessages.controlKey` and `CommandPaletteMessages.controlKey` (default "Ctrl") name the Control key in
  the shortcut hints of the top bar and the palette, e.g. "Strg K" on German keyboards. Apple platforms keep "⌘".

### octo-meshboard: the viewer's time range carries over to other MeshBoards (AB#9737)

- A time range the viewer chooses on one MeshBoard (time picker, reset to default, or a link with `tf_*` parameters)
  is preselected on every MeshBoard opened afterwards in the same app, also over that board's own stored or default
  selection; a change on any board updates it. A `tf_*` link and a host period still win; a board whose picker does
  not offer the range's type keeps its own. Kept in memory only (`MeshBoardStateService.viewerTimeSelection`), gone
  after a page reload; a board saved in edit mode stores the active range as its last-used selection, as after a pick. No host change needed. A host that fills missing `tf_*` parameters itself
  (a route guard) reads `viewerTimeSelection()` first and writes it with the now exported `timeFilterQueryParams`.

### shared-ui: Excel export shows the list's display values, with real numbers and dates (AB#9857)

- Fix: the Excel export of list views wrote the raw field values. Like the CSV export (AB#8836), a column with a
  `formatter` (e.g. a MeshBoard table column in `labelFields`) is now written as the text the list shows.
- `numeric` columns with a display `format` (e.g. `1.2-2`) and no formatter stay numbers (still calculable) and get
  the matching Excel number format (`#,##0.00`) instead of showing full precision (`-1.87E-11`).
- Raw `date` / `iso8601` values (ISO 8601 strings) become real Excel date cells with a date format: the column's
  Angular date format when Excel can show it, otherwise the `LOCALE_ID` format of the list (`dd.mm.yyyy hh:mm:ss`;
  the day only for date-only values, named date-only formats such as `mediumDate` and `iso8601` columns without
  `format`, as the list shows them). Before they were text. Other columns are unchanged. The CSV export is unchanged.
  Affects every list view (Refinery Studio, MeshBoard tables, apps); no host change needed.

### shared-ui: CSV export writes formatted dates as shown and numbers in the column format (AB#8836)

- Fix: a column with a `formatter` (e.g. a MeshBoard table column in `labelFields`) was still marked as a date
  column, and its formatted text was parsed again with `new Date()`: `01.11.2026` came out as `11.01.2026 00:00:00`
  (days 1-12 swapped). Formatter text is now written exactly as the list shows it; only raw ISO 8601 strings of
  `date` / `iso8601` columns without a formatter are parsed and written in the CSV locale.
- `numeric` columns with a display `format` (Angular digits info, e.g. `1.2-2`) and no formatter are exported with
  those digits and the locale decimal sign, without grouping, and a value that rounds to zero has no minus
  (`-1.87e-11` is `0,00`). Columns without `format` keep the raw value. Affects the CSV export of every list view
  (Refinery Studio, MeshBoard tables, apps). The Excel export is unchanged (raw field values).

### shared-ui: command palette text readable in light and dark mode (AB#7627)

- Fix: the group headers, footer key hints, type hints, the empty text and the input placeholder of
  `mm-command-palette` used `--theme-text-muted`, 3.75:1 on the dark dialog surface (`--theme-bg-overlay`), below WCAG
  AA (4.5:1). They now use `--theme-text-secondary`: 5.75:1 dark, 7.03:1 light (light was 4.91:1, so these texts are a
  little darker there).
- Fix: on the selected row (tinted with `--theme-accent-subtle`) the path, type hint and Tab key use
  `--theme-text-primary` (dark path 4.46:1, type hint 2.91:1, now 9.13:1) and the matched characters
  `--theme-accent-hover` (light 4.32:1, now 5.75:1).
- The row icons and the search icon keep `--theme-text-muted` (decoration, `aria-hidden`). No theme token changed.
  Measured in headless Chrome with Kendo Material + `octo.theme()`; a spec resolves every palette text colour against
  the theme tokens and requires 4.5:1 in both modes.
- Known limitation: the label of the AI row (`--theme-ai`) reads 3.49:1 in dark mode; the AI text token is AB#7366.

### octo-meshboard: loading spinner on every widget; shared-ui: month names in the UI language (AB#9735, AB#9742)

- Every MeshBoard widget shows the table widget's loading spinner (the Kendo Grid loading mask) while its data loads,
  hides it once data, an empty result or an error is shown, and shows it again while the data reloads (time filter or
  variable change). The `...` placeholders and the widgets' own spinners and dots are replaced by it; status texts
  such as "Checking..." stay.
- `mm-time-range-picker`: the month dropdown shows the month names of the Kendo locale (e.g. "Januar" with the Kendo
  `de` data loaded and `LOCALE_ID` `de-AT`), the same source as the picker's date pickers, and follows a runtime
  change of the Kendo locale. Without locale data the names stay English.

### octo-ui: form hints and other hint text readable in light and dark mode (AB#7365)

- Fix: `kendo-formhint` / `.k-form-hint` (page forms and the MeshBoard settings dialog) and the other hint-type text of
  `octo.styles()` (panel footer, category count, empty-state and selection hints, file-type and exposed-property hints,
  property description, expression hint, config field hint, health "last checked", variables-editor hint) used
  `--ash-blue-70`, the secondary text colour at 70% alpha: 3.3-3.4:1 in light mode and 3.6-4.3:1 in dark mode, below
  WCAG AA (4.5:1). They now use `var(--theme-text-secondary, var(--ash-blue))` without alpha: 6.5-7.0:1 light,
  5.8-7.5:1 dark (measured in headless Chrome with Kendo Material + `octo.theme()` on bg-app, bg-surface, bg-elevated
  and a dialog). No text rule of `octo.styles()` uses `--ash-blue-70` any more; the token itself stays.
- The two form-hint rules no longer carry `!important` (their specificity already wins over Kendo, which sets no hint
  colour), so a host can restyle hints without `!important`. Form errors (`kendo-formerror`) are unchanged.
- energy-community: drop the hint workaround (`kendo-formhint.k-form-hint ... !important`) in `styles.scss` after
  updating to this release.

### octo-ui: toggle button groups show the selected option filled (AB#7364)

- Fix: a `kendo-buttongroup` of `fillMode="outline" themeColor="primary"` toggles rendered inverted in list, grid and
  page toolbars: the unselected buttons were solid accent (the `octo-button` primary branch), the selected one a faint
  tint, and hovering an unselected button showed accent text on accent (1.1:1 dark, 1.3:1 light). Such a group is now a
  segmented control everywhere: unselected quiet (`--theme-text-secondary`, `--theme-border-default`, transparent),
  selected filled with `--theme-accent` and `--theme-text-on-accent` (4.9:1 light, 9.5:1 dark), with hover, focus ring
  and disabled states. New mixin `octo-segmented-toggle` in `_button.scss`, documented in the styles README.
- The rule covers toggles only (`aria-pressed`, set by Kendo) that are direct children of a button group. Unchanged: a
  single outline-primary button, an action group without toggles, `kendo-splitbutton`, flat toggles (quick-view
  segments) and base toggles. In dialog and window action rows the flat outline look (`!important`) now skips such
  toggles, so a group there shows its selection too.
- The dead `.k-button-outline-primary` and `.k-button-outline-base` rules are removed (Kendo Angular 24 emits fill and
  theme colour as separate classes, `k-button-outline k-button-primary`, so they never matched). This also keeps the
  compiled `styles()` about as large as before.
- Hosts can drop their own workaround rules for this (energy-community `styles.scss`, rule
  `.k-button-group .k-button.k-button-outline.k-button-primary`) once they take this release.

### octo-services: old notification exports removed, shared-ui lint guard widened (AB#9654, Bug AB#9650)

- **BREAKING:** the notification API is available only from `@meshmakers/octo-services/notifications`. The deprecated
  names on `@meshmakers/octo-services` (`NotificationSubscriptionService`, `notificationScheduleIssue`,
  `renderNotificationPreview`, ... — every symbol of the notification API) are removed. Switch with a
  search-and-replace of the import path; generated DTOs stay on `@meshmakers/octo-services`. Refinery Studio and
  energy-community already import from the new entry point; no other consumer used the old path (checked on the
  default branches of all `@meshmakers/octo-services` consumers).
- Lint: the octo-services guard against runtime imports of `@meshmakers/shared-ui` now also covers its secondary entry
  points (`@meshmakers/shared-ui/*`); `import type` stays allowed.
- Dev dependencies: `graphql` pinned to `16.15.0` and `graphql-ws` raised to `6.4.3` in the lock file, the versions
  Refinery Studio uses, so the Studio specs that compile the library sources resolve the same `graphql` copy.

### octo-services: notification API on its own entry point, shared-ui out of the initial bundle (AB#9652, Bug AB#9650)

- Fix: `@meshmakers/octo-services` no longer imports `@meshmakers/shared-ui` at runtime. Since beta 0.1.261020007
  (AB#2585) the notification service imported `CronParserService`, and because every app loads octo-services at start,
  shared-ui and Kendo moved into the initial bundle of every app (maco-app 2.37 MB -> 5.56 MB). The schedule check now
  uses `cron-parser` directly (`nextCronExecutions`, same results as `CronParserService.getNextExecutions`) through the
  new token `NOTIFICATION_NEXT_EXECUTIONS`. maco-app is back at 2.37 MB with the local build.
- New: entry point `@meshmakers/octo-services/notifications` with the whole notification API (service, recipient
  candidates, status, schedule, placeholder and preview helpers).
- Deprecated: the same names on `@meshmakers/octo-services`. They keep working for now and will be removed from the
  primary entry point once Refinery Studio and energy-community import from the new entry point (AB#9650 step 3).
  Switch with a search-and-replace of the import path; generated DTOs stay on `@meshmakers/octo-services`.
- Peer dependency: `cron-parser` `^5.10.0` (already installed by every consumer app).

### GraphQL code generated with graphql-codegen 8 (AB#9634)

- **BREAKING (types only, no runtime change):** `@graphql-codegen/cli` 8, `typescript-operations` 7, `typescript` 7,
  `near-operation-file-preset` 6, `typescript-apollo-angular` 6, `fragment-matcher` 8. The generated operation types
  of `@meshmakers/octo-services`, octo-ui, octo-meshboard and octo-process-diagrams change shape: result types have no
  `__typename?`, nullable fields are required `T | null` (no longer optional), `unknown`/`any` for scalars, variables use
  native types, a narrow query result is not assignable to the full schema `*Dto` type, and `globalTypes` no longer
  exports `Exact`, `MakeOptional`, `MakeMaybe`, `MakeEmpty`, `Incremental`. Consumers regenerate their own code with
  codegen 8 and adapt type guards and test fixtures.
- Chore: `codegen.yml` uses `importSchemaTypesFrom` instead of `baseTypesPath`, maps all 17 scalars and strips the per-file
  `Incremental` type with `scripts/codegen-strip-incremental.mjs`. npm audit: 18 -> 4 findings.

### Dependencies: newest versions within the Angular 22 line (AB#9617)

- Chore: Angular and Angular CDK/Material 22.1.5 -> 22.3.0 (CLI/build 22.3.0, ng-packagr 22.3.0), angular-eslint 22.8.0,
  typescript-eslint 8.73.0, `@apollo/client` 4.3.8, vitest/coverage 5.1.1, jsdom 31, `@stylistic/eslint-plugin` 6, plus the
  in-range updates of all other dependencies. Kendo UI for Angular stays on the 24 line (24.1.0 -> 24.2.2). No API
  change of the libraries.
- Held back on purpose: Kendo UI 26, `@graphql-codegen/*` 8 (changes the shape of the generated GraphQL files),
  dockview 8, `@progress/kendo-svg-icons` 5, `@dash0/sdk-web` 0.35, katex 0.19, TypeScript 7 (Angular 22 needs 6.0).

### octo-meshboard: a shifted KPI shows the change to the current period (AB#9245)

- New (additive): `KpiWidgetConfig.showChange?: true`. A KPI on a stream-data query with a time shift can show
  one line under the shifted value with the change to the current (unshifted) board period, e.g.
  `▲ +2 316,17 kWh (+5,7 %)` or `▼ −206,27 kWh (−5,6 %)`, coloured with `--kendo-color-success` / `--kendo-color-error`
  (zero neutral), `–` when either period has no data. The KPI then sends a second query for the current window
  (stream data only, without an error toast); the shifted value does not wait for it, and both windows come from one
  clock reading (new `MeshBoardStateService.resolveStreamDataComparisonTimeArgs`).
- Fix: a KPI whose runtime-entity or runtime-count load ends after the widget switched to another data source no
  longer overwrites the new value or shows that load's error.
- New: *Show change* under *Compare with* in the KPI dialog (`mm-sd-time-shift-editor` input `offerShowChange`, model
  `showChange`); only with *Previous period* / *Same period last year*, disabled while the time filter is ignored.
  Boards without the option store, query and render exactly as before.
- New: *An increase is good / bad* under *Show change* (`KpiWidgetConfig.increaseIsGood?: false`, stored only for
  *bad*; editor model `increaseIsGood`). The arrow follows the direction, the colour whether the change is good
  (success) or bad (error), like Power BI's "Low is good" and Grafana's "Inverted". A small word under the numbers, in the
  same colour, says it without relying on colour: *Favourable* / *Unfavourable* (none for zero), translatable with the new
  `MeshBoardMessages.kpiChangeFavourable` / `kpiChangeUnfavourable`.

### octo-meshboard: stream-data widgets show the previous period or the same period last year (AB#9094, AB#9095)

- New: optional `timeShift: { by: 'period' | 'year'; count: <negative integer> }` on a stream-data
  `PersistentQueryDataSource`, on a stats-grid / summary-card `persistentQuerySource` and on a process widget
  binding. `period` moves a year, quarter, month or day filter by whole calendar periods in the board's
  time-zone mode (October 2026 → September 2026); a custom range of whole days moves back by its number of
  calendar days in the board's zone, also across a DST change (30.03-06.04.2026 → 22.03-29.03.2026); relative
  ranges, custom ranges with a time of day and host-set ranges move back by their exact length (Grafana's time
  shift). `year` moves by calendar years (Q1 2026 → Q1 2025, a 29 February start lands on
  28 February, a 29 February end on 1 March, so 28.02.2024 → 28.02.2023 stays one day; a window inside 29 February moves to
  28 February). Ignored with `ignoreTimeFilter` and for runtime queries; a resolution-aware line chart resolves
  its archive on the shifted window.
- API (additive): `MeshBoardTimeShift`, `MeshBoardStateService.resolveShiftedTimeRange(timeShift?)` and a second
  optional parameter `resolveStreamDataTimeArgs(ignoreTimeFilter?, timeShift?)`. Boards without `timeShift`
  query and encode exactly as before.
- New (AB#9095): the KPI, line chart, bar chart, pie chart and table dialogs edit the shift ("Compare with": None,
  Previous period, Same period last year; "Periods back" 1-10), shown for stream-data queries only and disabled while
  "Ignore MeshBoard time filter" is checked (the shift is kept, not applied). A shifted widget shows the shifted period
  under its title ("September 2026", "Q4 2025", "2025", a date or "03.11.2026 - 09.11.2026") with a tooltip naming the
  shift, the exact range and the zone; a bound that is not a local midnight shows its time
  ("Previous period: 14.11.2026 09:17 - 15.11.2026 09:17 (Europe/Vienna)"). One shift per chart: the primary
  query's shift applies to every query series of a line or bar chart that uses the MeshBoard time filter
  (Grafana's panel time shift); a series' own `timeShift` is ignored.
- Gauge, heatmap, stats grid, summary card and process dialogs have no shift control and still drop a seeded
  `timeShift` when their dialog is saved.
- API (additive): `MeshBoardStateService.resolveShiftedPeriod(timeShift?)`.

### shared-ui: Back and Cancel stay inside the app on a directly opened page

- New (additive): `InAppHistoryService` (`services/in-app-history.service.ts`) with `canGoBack()` and
  `back(fallback, extras?)`. It writes a depth counter into the state of every history entry the router creates
  (`mmInAppHistoryDepth`: 0 for the first entry of the app, +1 per pushed entry, unchanged for a replaced one; restored
  by browser Back/Forward and a reload). `back()` calls `location.back()` only when the previous entry is a page of the
  app; otherwise it navigates to the fallback route with `replaceUrl`. Use it instead of `location.back()` for "Back"
  and "Cancel" buttons: on a page opened directly (link, new tab, bookmark, login return) `location.back()` left the app,
  and a dirty `mm-base-form` raised the browser's "Leave site?" prompt; with the fallback the route's
  `UnsavedChangesGuard` asks in the app instead.
- `provideMmSharedUi()` starts the service with the app (`provideInAppHistory()`, also exported for apps without
  `provideMmSharedUi()`), so it sees the first navigation.


### octo-services / shared-ui: operations of a child tenant (AB#8985)

- New (additive): `CkMethodOperationService.getOperation(operationId, { tenantId? })`, `listOperations({ tenantId?, … })`
  and `follow(operationId, { retryAfterSeconds?, tenantId? })` read `runtime.operations` of another tenant than the route
  tenant — a parent tenant administrator follows the backup of a child tenant (the platform allows the repository
  methods and their operations on a child, AB#8986). The request keeps the app's Apollo client and only overrides its
  URI (Apollo context `uri`). Without `tenantId` nothing changes: same endpoint, same context.
- New (additive): `tenantGraphQlUri(assetServices, tenantId)` and `tenantGraphQlContext(configurationService, tenantId)`
  (`shared/tenant-graphql-target.ts`) for hosts that send their own operation (e.g. the dump mutation) to a child tenant.
  The context also marks a 403 caller-handled (`MM_CALLER_HANDLED_STATUSES`, no global "Access denied" toast per row)
  and turns Apollo's query deduplication off: Apollo merges in-flight queries by document and variables only, so reads
  of two tenants with the same variables returned the first tenant's answer for both (found on the local stack, pinned
  by a real-Apollo spec).
- Fix (shared-ui `mm-list-view`): the row menu (`contextMenuCommandItems`, `contextMenuType: 'actionMenu'`) honours
  `CommandItem.isVisible` per row (a synchronous `false` hides the item; leading, repeated and trailing separators are
  dropped; a row whose items are all hidden opens no menu). Right-click mode (`contextMenuType: 'contextMenu'`) is
  unchanged. Before, only `isDisabled` was evaluated per row and every item was always shown — hosts that set `isVisible`
  on row menu items (Studio My operations "Download", archives list) now get what they declared.
- New (additive, shared-ui `TableColumn.alwaysShowInCards`): in card mode (`cardModeBelow`) such a column always gets its
  body line, also when the row has no value in its `field` — for `component` cells that render data from elsewhere
  (Studio "Last backup"). Other columns are unchanged.
- New (additive): `OperationProgressView.subject` (`OperationProgressSubject { label, value, note? }`), shown by
  `mm-operation-progress` as the first fact ("Child tenant plant-b (of octosystem)"). Not set = unchanged output.

### octo-services: user roles and merge run the User methods, with a REST fallback (AB#8863)

- Change: `IdentityService.updateUserRoles`, `addUserToRole`, `removeRoleFromUser` and `mergeUsers` run the CK methods
  `System.Identity/User.SetRoles-1`, `AddRole-1`, `RemoveRole-1` and `Merge-1` through GraphQL
  (`runtime.systemIdentityUsers.setRoles` / `addRole` / `removeRole` / `merge`) instead of the REST endpoints deprecated
  in AB#8415. Same rule as AB#8864: a schema without the mutations or `METHOD_HANDLER_NOT_AVAILABLE` completes the
  request through the REST endpoint and keeps that operation on REST for the tenant for the session (one
  `console.info`, no toast); a host without Apollo uses REST; every other method error is an `IdentityMethodError`.
- Signatures stay source-compatible: each method takes a new optional trailing `userRtId` (`targetUserRtId` for
  `mergeUsers`). Without it the method path reads the rtId once with `GET users/{userName}`; role names come from
  `RoleDto.name`.
- Behaviour on the method path: refusals (`ROLE_NOT_FOUND`, `ROLE_ALREADY_ASSIGNED`, `ROLE_NOT_ASSIGNED`,
  `SOURCE_USER_NOT_FOUND`, `CANNOT_MERGE_INTO_ITSELF`, `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN`, ...) are thrown as
  `IdentityMethodError` with the REST endpoint's text and are **not toasted** (silent GraphQL context); pages that relied
  on the HTTP interceptor toast should show `error.message` (Studio: AB#8865/AB#8866). `addUserToRole` adds a role the
  user holds only through a group (REST refused it); `removeRoleFromUser` refuses a group-only role with
  `ROLE_NOT_ASSIGNED` (REST accepted it and changed nothing).
- New (additive) in `identity-method-error.ts`: the code constants above, `IdentityMethodNames`, an optional `names`
  argument of `methodFailureOf`.
- Fix: the REST URLs of `updateUserRoles`, `addUserToRole` and `removeRoleFromUser` encode the user and role names
  (`encodeURIComponent`), as `mergeUsers` already did; names with `/`, `#`, `?` or `&` reached the wrong route before.
- `schema.graphql`: the four mutations and their eight input/result types added surgically; codegen output committed.
- Verified against the local stack (2026-11-16, scratch tenant): the four mutations succeed and refuse with the codes
  above; the recorded error answers are pinned in `identity-service.role-merge-methods.spec.ts`.

### octo-services: createUser and resetPassword run the User methods, with a REST fallback (AB#8864)

- Change: `IdentityService.createUser` runs the static CK method `System.Identity/User.CreateUser-1` and
  `IdentityService.resetPassword` runs `System.Identity/User.ResetPassword-1` through GraphQL
  (`runtime.systemIdentityUsers.createUser` / `resetPassword`) when the host provides Apollo. Signatures are unchanged.
  `resetPassword` reads the user's rtId once with `GET users/{userName}`.
- REST fallback: a GraphQL schema without the mutations, or the answer `METHOD_HANDLER_NOT_AVAILABLE` (password
  methods switched off), completes the same request through `POST users` / `POST users/ResetPassword` and keeps that
  operation on REST for the tenant for the rest of the session (one `console.info`, no toast). A host without Apollo
  and `createUser` with `resetPasswordOnLogin: true` always use REST.
- Behaviour difference: the method reset sends the user **no** password-reset e-mail yet (AB#7775); the REST reset does.
- New (additive): `identity-method-error.ts` — `IdentityMethodError` (thrown for a refused method call: `code`,
  `parameters`, `details`, readable `message`), `identityUserFailureOf(error, userName?)` (one `{ code, message,
  parameters, details }` for both paths, same text for `PASSWORD_POLICY_VIOLATION`, `USER_ALREADY_EXISTS`,
  `METHOD_TARGET_NOT_FOUND`), `isGraphQlSchemaMismatch`, `isMethodHandlerNotAvailable`, the code constants.
  REST refusals stay `HttpErrorResponse`, so the global error toast and existing callers are unchanged.
- The password travels only in the GraphQL variables (mutation with `fetchPolicy: 'no-cache'`, `OCTO_SILENT_ERRORS`;
  `errorPolicy: 'none'` is pinned, so a host default error policy cannot turn a refusal into a success)
  or the JSON body; never in a URL, a log line or an error.
- `schema.graphql`: `createUser` / `resetPassword` and their input and result types added surgically from a local
  System.Identity 3.x introspection; codegen output committed.

### octo-meshboard: resolution-aware line charts load without starving the other widgets (AB#8994)

- Fix: at most 3 transient downsampling requests of one line chart widget run at the same time
  (`MAX_CONCURRENT_DOWNSAMPLING`); the rest are queued. Before, a chart sent one request per series group or
  source entity at once (about ten on a large tenant), which exhausted the archive database's connection pool
  and made the other widgets of the board fail. A reload drops the queued requests of the previous load, and
  results of a superseded load are no longer drawn.
- Change: the point count a resolution-aware chart asks the series resolver for is capped at 500
  (`MAX_DOWNSAMPLE_POINTS`, was 4000), so a 7-day window over a 15-min archive uses the hourly rollup on every
  screen width. Plain (not resolution-aware) downsampling keeps its 4000 limit; fixed bucket sizes keep their count.
- Fix: a failed or timed-out series shows a per-series hint (`Could not load <series>: timeout`, error message
  as tooltip) and the other series are drawn; the widget error state appears only when every series fails.
  `LineChartSourceHint` has a new optional `title`.

### octo-services, octo-ui, octo-meshboard: no error toast for a page-out-of-range answer the list recovers from (AB#8805)

- New (octo-services, additive): operation-context flag `OCTO_HANDLES_PAGE_OUT_OF_RANGE` next to
  `OCTO_HANDLES_CK_UPGRADE_BLOCKED`, plus `INCOMPLETE_SLICE_CODE` and `isIncompleteSliceGraphQlError`. With the flag
  set, `OctoErrorLink` neither logs (console error) nor toasts GraphQL errors that carry `INCOMPLETE_SLICE` in
  `extensions.code` or `extensions.codes` (also inside the JSON body of an Apollo 4 `ServerError` that holds only such
  errors); it writes one `console.warn` instead. Every other error of the operation is
  still logged and toasted. `ASSET1002` alone is not skipped. Without the flag, and for `OCTO_SILENT_ERRORS` and
  `OCTO_HANDLES_CK_UPGRADE_BLOCKED`, nothing changes.
- New (octo-ui, additive): `OctoGraphQlDataSource.pageOutOfRangeContext` (protected getter) returns that context.
  **Subclasses must pass it to the fetch of their `fetchData`** (`context: this.pageOutOfRangeContext`) to opt in:
  the base class does not send the query, so data sources in consuming apps (Refinery Studio, voest app, ...) get
  nothing automatically and keep the toast until they add it. Done here for the runtime browser's entity and
  association lists, the entity-forms list and the demo-app lists. `isPageOutOfRangeError` now uses the shared
  `isIncompleteSliceGraphQlError` (behaviour unchanged).
- Fix (octo-meshboard): both fetch paths of the table widget opt out, so the page-1 recovery of AB#8801 shows no error
  toast any more. New option `QueryExecutionOptions.handlesPageOutOfRange` (runtime and stream-data queries). The
  widget's own Apollo 4 `isPageOutOfRangeError` override is removed; the octo-ui base class reads both shapes since
  AB#8804.

### octo-ui: list views return to page 1 on page-out-of-range errors again (AB#8804)

- Fix: `OctoGraphQlDataSource.isPageOutOfRangeError` reads Apollo 4 errors. A `mm-list-view` on page 2 or later whose
  next query is refused with ASSET1002 / INCOMPLETE_SLICE (the result shrank below the page offset) loads page 1 once
  and shows its rows instead of staying on the empty page. Before, the check read only the Apollo 3 `graphQLErrors`
  and never matched the `CombinedGraphQLErrors` of Apollo Client 4, so the recovery did not run in any app.
- The check is structural and accepts `CombinedGraphQLErrors.errors`, `graphQLErrors`, `networkError.result.errors`,
  a `ServerError` whose JSON body carries the errors, a raw error array or a single error. Only `INCOMPLETE_SLICE`
  (`extensions.code` or `extensions.codes`) counts. No API change.

### octo-meshboard: table widget returns to page 1 when its inputs change (AB#8801)

- Fix: a table widget on page 2 or later returns to page 1 when a MeshBoard variable used by its filters, the time
  filter (or the board's time zone while a time filter selection is active), the entity-selector scope or its data
  source changes, before the new query is sent. Before, it kept the old
  page offset; when the new result had fewer rows the asset repository refused the page (ASSET1002 /
  INCOMPLETE_SLICE) and the widget showed "No records available". A plain or automatic refresh keeps the page.
- Fix: if an out-of-range page still arrives (the data shrank between two loads), the widget loads page 1 instead of
  showing an empty list. Detection reads Apollo 4 `CombinedGraphQLErrors` as well.
- Fix: a refresh of a persistent-query table (board refresh, changed inputs, page-1 recovery) bypasses the Apollo
  cache like runtime-entity tables already did, so a cached page with a stale total count is not shown again.
- New (additive): `TableWidgetDataSourceDirective.refetch()`.

### octo-ui entity-forms: number fields use the platform's locale parsing again (AB#8734)

- Revert: the own number parsing of #337 (shipped in r3.5.71) is removed. The `number` editor of `mm-entity-form` is the
  Kendo numeric text box with the locale's parsing again, like every other form of the platform; in a German locale
  "77.5" reads as 775, which is the platform standard. The "Value: …" hint below the field is gone.
- **BREAKING** for code that used the r3.5.71 additions (no known consumer): the exports
  `EntityFormNumberEditorComponent`, `NUMBER_FORMAT_ERROR`, `parseLocaleNumber`, `formatLocaleNumber`,
  `formatLocaleNumberInput`, `LocaleNumberParse`, `LocaleNumberSymbols` and `ENTITY_FORMS_NUMBER_MESSAGES`, the
  optional messages `validationNumberGrouping`, `validationNumberAmbiguous`, `validationInteger`, `numberParsedValue`,
  `numberParsedValueAmbiguous` and the validation error key `numberFormat` are gone.
- Visual change: number fields have the spinner buttons again; doubles are cut to six decimals again (`decimals` 6).

### octo-ui entity-forms: configurable data adapter (AB#8591)

- New (non-breaking, additive): `EntityFormDataAdapter` — `load(context)` returns the form values,
  `save(context, changeSet, values)` returns `EntityFormSaveResult` `{ applied, fieldErrors?, message?, failure?, rtId? }`.
  Configured with the new `dataAdapter` input of `mm-entity-form` / `mm-entity-page` or the `ENTITY_FORM_DATA_ADAPTER`
  token. Types `EntityFormDataContext`, `EntityFormSaveResult`, `EntityFormSaveFailure`.
- The runtime-entity GraphQL path is the default adapter `RtEntityFormDataAdapter` (`EntityFormDataService.load` /
  `create` / `update`). Without a configured adapter `mm-entity-page` behaves as before.
- New on `EntityFormComponent`: `save(context)` (validate, before-save hook, adapter, field errors; a second call while
  one runs resolves `failure: 'busy'`), `getValues()`
  (every field in form shape) and `showSaveFieldErrors(errors)`. Save field errors are shown also on fields the user
  changed, until the user edits the field again; the existing `fieldErrors` input is unchanged (pristine fields only).
- `mm-entity-page`: an adapter result with `applied: false` keeps the form open, shows the field errors and the
  message. README: "Data adapter" with the contract and an example.

### octo-ui entity-forms: archive correction forms (AB#8591)

- New (non-breaking, additive): the reserved form category `ArchiveCorrection` for a `System.UI/EntityForm` that
  describes the editable data columns of one stream-data archive (well-known name `archive-correction-{archiveKey}`).
  `ARCHIVE_CORRECTION_FORM_CATEGORY`, `isArchiveCorrectionForm`, `archiveCorrectionFormName`,
  `matchesArchiveCorrectionFormName`, `pickArchiveCorrectionForm(type, archiveKey, forms)` (tenant before seeded, then
  priority) and `resolveEntityFormDefinition(type, form, source, opts)` (resolves a given form without picking; same
  field rules as `resolveEntityForm`).
- Behaviour: `pickEntityForm` / `resolveEntityForm` / `EntityFormService.resolve`, `entityFormCatalog`,
  `entityFormTypeTitles` and `resolveByFormKey` ignore forms of that category, so a seeded correction form never
  becomes the page form, settings entry or display name of its target type. No form with that category existed before.
  README: "Archive correction forms" (how a blueprint ships one as seed data).

### shared-ui: list view PDF export prints dates in one line, umlauts, and has a measured row limit (AB#8630)

- Fix (non-breaking): the PDF export of `mm-list-view` printed `date` columns as the raw `Date.toString()`
  ("Wed Jan 01 2025 01:00:00 GMT+0100 (…)", wrapped over four lines, about 4 rows per page) and dropped umlauts and
  ß (the standard PDF fonts have no glyphs for them). Date and date-time columns (`date`, `iso8601`) now print in one
  line, locale-aware (`LOCALE_ID`, `31.12.2025 23:45:00` in `de-AT`; a column `format` is applied as an Angular date
  format; a `formatter` wins), and the PDF embeds DejaVu Sans (regular and bold, Latin subset). The font is a lazy
  chunk of about 91 KB (37 KB compressed) loaded on the first PDF export only. License text:
  `fonts/licenses/dejavu-LICENSE.txt`.
- Fix (visible change): the black-and-white PDF styles of the list view (10px text, 1px black borders, compact
  cells) never reached the PDF: Kendo draws from a clone of the table appended to `<body>`
  (`.k-grid-pdf-export-element`), which the encapsulated `:host-context(.k-pdf-export)` rules did not match. They
  are now global rules on `.k-grid-pdf-export-element`, so the PDF has about 15 instead of 4 to 8 rows per A4 page.
- Fix (visible change): grid cells of `dataType: 'date'` columns showed the raw `Date.toString()` as well; they now
  use the same one-line formatting (also in the cell tooltip and in card mode).
- Changed default: `pdfExportRowLimit` (and `DEFAULT_PDF_EXPORT_ROW_LIMIT`) is 1,000 instead of 5,000. Kendo lays out
  and draws the PDF in one synchronous run on the main thread; 5,000 rows froze the tab for minutes. The value is
  measured on the demo page (AB#8630, 35,040 rows, four columns, Chrome): longest main-thread block 1.4 s for 500 rows,
  4.6 s for 1,000, 14.7 s for 2,000, 73 s for 5,000 (before: 286 s for 5,000); a larger PDF is cut with the existing warning "PDF export limited to N of M
  rows. Use the Excel export for all rows." Apps that set `pdfExportRowLimit` themselves are unaffected.

### shared-ui: list view exports CSV (AB#8123)

- New (non-breaking): "Export to CSV" in the `mm-list-view` toolbar next to Excel and PDF, with the same all-rows
  fetch, row limit and messages as the Excel export (AB#8122). UTF-8 with BOM, header row with the column titles,
  RFC 4180 quoting, CRLF line ends. Formula-like text (`=`, `+`, `-`, `@`, tab, CR) gets a leading `'` (CSV
  injection) in every cell and header title, including text in date columns that is no date; numbers written as
  text stay unchanged.
- New inputs: `csvExportFileName` (`Export.csv`), `csvSeparator` (`;`) and `csvLocale` (default: the app's
  `LOCALE_ID`, so German Excel reads `1234,5` and `31.12.2025 23:45:00`; `null` = locale-neutral numbers and ISO dates).
- New optional `ListViewMessages.exportToCsv`; `ListViewCommand.id` gains `'csv'`. New exports: `buildCsv`,
  `downloadCsv`, `quoteCsvField`, `neutralizeCsvFormula`, `CsvValueFormatter`, `CsvColumn`, `CsvFormatOptions`.

### shared-ui: list view exports all rows, not only the page on screen (AB#8122)

- Fix (non-breaking): with server-side paging the Excel and PDF export of `mm-list-view` contained only the current
  page, without a message. They now contain all rows of the current filter, search and sort, fetched through the
  list's data source in sequential requests of `exportPageSize` rows (default 2,000). The list stays usable while
  the toolbar shows the progress; a failed request shows an error notification and writes no file. Lists whose grid
  already holds every row (client-side data, a single page) export as before. The grid's page, sort, filter and the
  persisted list state do not change.
- New inputs: `exportPageSize` (2,000), `exportRowLimit` (50,000) and `pdfExportRowLimit` (5,000). A result above
  the limit is cut to the first N rows with the warning "Export limited to N of M rows." (PDF: names the PDF limit).
- New optional `ListViewMessages`: `exportPreparing`, `exportProgress`, `exportLimited`, `pdfExportLimited`,
  `exportFailed`. New exports: `fetchAllRowsForExport`, `formatExportMessage`, `DEFAULT_EXPORT_PAGE_SIZE`,
  `DEFAULT_EXPORT_ROW_LIMIT`, `DEFAULT_PDF_EXPORT_ROW_LIMIT`.

### octo-services: allow-list edits detect concurrent changes (AB#8520)

- New (non-breaking, additive): `getCrossTenantGrantPermissions()` and `setCrossTenantGrantPermissions()` return
  `CrossTenantGrantPermissionsResult` — the list plus `etag` (the server's `ETag` header, `null` when none; identity
  AB#8432, contract §6.1). `setCrossTenantGrantPermissions(targetTenantIds, ifMatch?)` sends `ifMatch` unchanged as
  `If-Match`; without it the request is the same as before.
- `CrossTenantGrantPermissionsError`: `Conflict` (412) is now sent by the server and carries `currentEtag`; new `kind`
  `PreconditionRequired` (428, `Identity:CrossTenantGrantPermissions:RequireIfMatch` on and no `If-Match`). 428 is
  caller-handled like the other typed statuses. Apps should keep the `etag` of the loaded list and pass it back before a
  cluster switches `RequireIfMatch` on.

### shared-ui: list view forgets the checkbox selection when its data reloads (AB#8428)

- Fix (non-breaking): Kendo drops its row selection whenever the grid gets new data (refresh, delete, sort, filter,
  search) without emitting `selectionChange`, but `mm-list-view` kept its own copy. Selection-dependent toolbar actions
  (`isDisabled`/`onClick` receive the selection) then stayed enabled for rows that were no longer ticked or no longer
  existed. `MmListViewDataBindingDirective` now calls the new `ListViewComponent.clearSelection()` with every data load.

### octo-services: allow-list of the source tenant (AB#8430)

- New (non-breaking, additive): `IdentityService.getCrossTenantGrantPermissions()` and
  `setCrossTenantGrantPermissions(targetTenantIds)` call `{issuer}{currentTenant}/v1/crossTenantGrantPermissions`
  (AB#8345, contract `CONCEPT-SIBLING-TENANT-GRANTS.md` §6): the target tenants whose administrators may look up this
  tenant's users by exact user name or e-mail and grant them access. The PUT replaces the whole list; `[]` permits nobody.
- New DTO `CrossTenantGrantPermissionsDto` and typed error `CrossTenantGrantPermissionsError` with `kind` `Forbidden` (403),
  `Invalid` (400 validation problem, `validationErrors` with the server's reasons), `NotAvailable` (404, identity without
  AB#8345) and `Conflict` (412, prepared for If-Match of AB#8432; the server does not send it yet). These statuses are
  caller-handled (no global toast); other errors are rethrown unchanged.
- If-Match (AB#8432) will be an optional second parameter of `setCrossTenantGrantPermissions`; existing callers stay unchanged.

### octo-services: cross-tenant grants in the current tenant (AB#8427)

- New (non-breaking, additive): `IdentityService.lookupSourceUser`, `createExternalTenantUserMapping`,
  `getExternalTenantUserMappings` and `deleteExternalTenantUserMapping` call the tenant-scoped routes
  `{issuer}{currentTenant}/v1/externalTenantUserMappings` (contract `octo-identity-services/docs/CONCEPT-SIBLING-TENANT-GRANTS.md`),
  so the target tenant's Users page can look up a user of a parent or permitted sibling tenant, grant with groups, list
  and remove grants (Feature AB#8314).
- New DTOs `SourceUserLookupRequestDto`, `SourceUserLookupResultDto` (no e-mail) and optional `groupIds` on
  `CreateExternalTenantUserMappingDto` (left out of the body when `null`/`undefined`).
- New `CrossTenantGrantError` with `kind` mapped from the problem `code`: `SourceUserNotFound` makes the lookup return
  `null`; `NotAvailable` (404 without code, identity without AB#8341), `SourceUserLookupRateLimited` (+ `retryAfterSeconds`
  from the body), `SourceTenantNotPermitted`, `UnknownGroup` (+ `unknownGroupIds`), `ExternalTenantUserMappingAlreadyExists`
  (+ `existingMappingId`), `RoleChangeRefused` and `Forbidden` (title passed through). Other errors are rethrown unchanged.
- Every `403` of these routes is typed and marked caller-handled (`MM_CALLER_HANDLED_STATUSES`), so the global error
  interceptor shows no toast for it; the page shows its own message per `kind`. Untyped errors keep the interceptor's
  default reporting (`MmHttpErrorInterceptor.reportsToUser`).
- The `adminProvisioning` methods (system-tenant route, parent view) are unchanged.

### shared-ui fonts (web fonts shipped with the library, AB#7682)

- New (non-breaking, additive): `@meshmakers/shared-ui` ships the web fonts of the shared theme (Roboto, Montserrat,
  Roboto Mono; 20 `woff2` files, `fonts/fonts.css`, SIL OFL licence texts), so an app no longer needs a Google Fonts
  `<link>`: one entry `node_modules/@meshmakers/shared-ui/fonts/fonts.css` in the `styles` of the app build
  (`src/frontend-libraries/projects/meshmakers/shared-ui/docs/fonts.md`). Apps that load the fonts from Google today (Refinery Studio, meshmakers-app) switch to it and
  drop the link; Energy Community, which loads no fonts, adds the entry.

### shared-ui list view (actions in the empty state, AB#7628)

- New (non-breaking, additive): `ListViewEmptyActionsDirective` (`<ng-template mmListViewEmptyActions>` inside
  `mm-list-view`). With `[emptyState]` set, its content (e.g. the page's "New ..." button) is rendered inside
  `mm-empty-state`, below the text, in `.mm-list-view-empty-actions`. Only in the `empty` variant: not while the list
  loads and not in the "no results" variant (search, row filter or `hasExternalFilters`). A list without the template
  renders exactly as before.

### octo-meshboard: board authors give chart categories and series readable names in the widget config (AB#7235)

- New: the pie chart takes `categoryLabels`, the bar chart `categoryLabels` and `seriesLabels`, the line chart
  `seriesLabels` in its widget `Config` - a plain map from the raw value to the text to show, e.g.
  `"categoryLabels": { "1-1:2.9.0 G.03": "Feed-in" }`. Slices, axis labels, legend and tooltip show the name. Display
  only: queries, filters, series grouping, `excludedSeriesGroupValues` and `categoryColors` keep matching the raw value.
- A value without an entry, a missing key and an empty map show what the chart showed before. The pie chart's
  precedence is the widget entry, then the host `MESHBOARD_LABEL_RESOLVER`, then today's text; bar and line charts
  never asked the resolver and still do not. When two raw series values get the same name, the series whose
  raw value differs from the name is shown as `Name (raw value)`.
- The pie, bar and line config dialogs have a *Category Names* / *Series Names* section (`mm-value-labels-editor`,
  exported as `ValueLabelsEditorComponent`). Both keys are written to the board JSON only when set; boards without
  them load and save unchanged.

### octo-meshboard: bar chart main value axis scales to the data again (AB#8234)

- Fix (regression of AB#8046): every bar chart series was bound with `[axis]="... : ''"`. The main value axis is
  unnamed, so the empty axis name detached all main-axis series from it: the axis stayed at 0-1.2 and bars were drawn
  far outside the plot. The main axis is now named (`primary`) and its series bind to it; the secondary axis is
  unchanged. Specs assert the binding with and without a secondary-axis series.

### octo-meshboard: one malformed process-diagram element no longer crashes the MeshBoard or empties the widget dialog (AB#8151)

- Fix: a diagram element without `config` (e.g. a tank written through the API/MCP), with an unknown `type` or without
  `position`/`size` threw while the widget template rendered and took the whole board down; the config dialog then
  opened with empty tabs. The widget now validates the loaded diagram (`sanitizeProcessDiagram`): invalid elements and
  connections are skipped, each invalid element is drawn as a dashed red placeholder naming it, a hint at the bottom of
  the widget lists them, and one console warning per problem is written. The stored diagram is never modified.
- The widget config dialog loads such a diagram, keeps the Mappings/Connections tabs populated from the valid parts and
  shows the same validation hint under the diagram picker. A `null` entry in `primitives` no longer breaks the
  connection list.

### octo-meshboard / octo-ui: process widget dialog layout fixes — readable Field column, dark-theme delete confirmation, scrolling filter grid (AB#8025)

- Fix: at the dialog's ~600 px width the Mappings tab squeezed the Field input into the 55 px type column
  ("ca…"); the narrow layout now uses two equal columns and the Field input carries its value as tooltip.
- Fix: the delete confirmation of a binding card was light text on a light pink fill in the dark theme (~1.1:1); it
  now uses the theme surface and text colours with an error-coloured edge.
- Fix (octo-ui `mm-field-filter-editor`, shared by all widget dialogs): the filter grid is 680 px minimum and scrolls
  horizontally inside its frame in narrow hosts; the Value column and the row actions are no longer cut off.
- The empty "Connections" hint now says that only line / polyline / path shapes with a direction binding are listed
  (plain connections between elements have no direction to pick).

### octo-meshboard: board authors leave chosen series out of a grouped line chart (AB#8128)

- New (non-breaking) `LineChartWidgetConfig.excludedSeriesGroupValues: string[]`: raw `seriesGroupField` values
  whose series the chart leaves out — not queried, not drawn, not in the legend. Exact match on the stored value.
  Works on the raw archive and on rollups, in every mode of the primary query (entity groups, per-source
  fan-out, plain grouping). Example: `["1-1:2.9.0 G.03R"]` hides the series of that OBIS code.
- All values excluded, or none left: the chart's normal no-data state, never one merged series over the whole
  scope. A value that does not occur changes nothing. The entity-selector scope still applies to the remaining
  series.
- Line chart dialog: *Field Mapping → Excluded series* (pick a value or type one); choosing another series group
  field or query clears the list.
- The key is written only when not empty; existing boards encode byte-identically.

### octo-meshboard: a new stream-data line chart can be completed in the dialog — Field Mapping offers `timestamp` and `rtId` (AB#8069)

- Fix: stream-data rows carry their time stamp and source entity as row properties, not as columns, so the line
  chart's Field Mapping offered neither a category (time) field nor a grouping field for a new stream-data chart.
  The dialog now adds `timestamp` (DATE_TIME) and `rtId` (STRING) in front of the query's columns
  (`withStreamDataRowFields`, only when the query has no column of that name; runtime queries unchanged).
- The line chart reads `timestamp` / `rtId` from the row when no cell of that name exists
  (`streamDataRowFieldValue`; single-query raw and downsampled rows, multi-source primary), so
  `categoryField: timestamp`, `seriesGroupField: rtId` gives one line per source entity.

### octo-meshboard: per-series options in line and bar charts — missing values as 0 or last value, colour, line style, a fixed bucket size, bar series as line (AB#8046)

- New (non-breaking) series options on `LineChartSeriesDisplayOptions` (additional series of line and bar charts, and
  `primarySeries`): `missingValues` (`'gap'` default, `'zero'`, `'carryForward'`; query and primary series),
  `carryForwardLookbackMinutes` (line chart, default 1440), `color` (CSS colour, custom property or status name;
  not for the primary series), `dashType` (`'solid' | 'dash' | 'dot'`), bar chart only `asLine` and `secondaryAxis`.
  All are omitted when default, so existing charts encode byte-identically.
- Missing values: `zero` turns an empty selector scope (a site without battery) into a series of zeros and fills
  single empty buckets; `carryForward` takes the last value of the series (on-change signals), and the line chart
  fetches the value at the window start with one extra downsampling request over the look-back. Filled values are
  the formula operands too. Buckets after "now" are never filled; a failed source is never shown as zeros.
- `LineChartWidgetConfig.bucketMinutes` (1, 5, 10, 15, 30, 60; `LINE_CHART_BUCKET_MINUTES`): the window is snapped to
  whole buckets in the board's time zone, every source is downsampled with `(to - from) / bucket` buckets and the
  chart shows every bucket of the window (`alignOnFixedGrid`; 96 quarter hours per day, 100 on 2026-10-25). Without
  it the bucket count follows the chart width as before. Note: a raw archive with fewer distinct timestamps than
  buckets is still clamped by the backend; such a source fills only the buckets its points start in.
- Bar chart: a series can be drawn as a line over the columns (column types), optionally on a second value axis
  on the right, with colour and line style.
- Hidden series (also a hidden primary) never produce chart-level hints ("No data", error, grid); their failure shows
  only on the dependent formula series ("depends on <source>, which failed").
- Series editor: a "Display" line per row (Missing values + look-back, Colour, Line style, bar: Draw as line /
  Second axis) and Missing values / Line style on the primary row; line chart dialog: Bucket size. Wireframe
  section 6 of the AB#7951 series-editor wireframe.
- New exports: `SeriesMissingValues`, `SeriesDashType`, `LINE_CHART_BUCKET_MINUTES`,
  `DEFAULT_CARRY_FORWARD_LOOKBACK_MINUTES`. A library version before AB#8046 ignores the new keys; when it saves the
  board it drops `bucketMinutes` and the new primary options (series entries are stored as they are).

### octo-meshboard: process widget dialog edits several data bindings, the aggregate of each mapped value and the direction of each connection (AB#8025)

- New (non-breaking): the Data Binding tab of the process widget dialog is a list of binding cards — add, rename,
  duplicate and delete bindings; per card the name (required, unique, inline error), the source (runtime entity /
  persistent query), the entity selector it follows (all selectors of the board plus "None") and filters. Duplicate
  and delete are icon actions on the card header; deleting a binding that mappings use asks first, lists the affected
  properties and clears their mappings. A card that follows a selector not on the board shows a warning tag and blocks
  Save with a message naming binding and selector. Keyboard: every card header is a tab stop (Enter toggles, Delete
  starts the confirmation); the dialog wraps at 600 px.
- Mappings tab: Binding and Aggregate columns (First row, Sum, Average, Minimum, Maximum; fixed to First row for
  non-number properties and runtime-entity bindings). The source type of a mapping follows its binding (entity →
  attribute, query → column); the former Source column is gone. Renaming a binding moves its mappings along.
- Connections (wireframe approval condition on AB#7954): the Mappings tab lists the diagram's connection lines
  (line / polyline / path primitives with a direction effect: `animation.enabled`, `visible`, `style.stroke.*`,
  `style.opacity`) and lets the author pick per line which mapped value drives its direction. Stored as the new
  optional `ProcessWidgetConfig.connectionDirections` (`ProcessConnectionDirection`: `connectionId`, `propertyId`);
  the widget re-points the line's direction effects at that property at load time (`applyConnectionDirections`), the
  stored diagram stays unchanged. Unknown connections / properties are reported once and ignored.
- Compatibility: an existing widget opens with one card "Default" and saves byte-identically; exactly one card named
  `default` is still written in the legacy single-binding fields, anything else as `bindings`. `connectionDirections`
  is written only when set. A library version before AB#8025 ignores `connectionDirections` (the lines follow the
  diagram's own bindings).

### octo-process-diagrams / octo-meshboard: text element bound to a live value with unit, decimals and the board language (AB#8022)

- New (non-breaking): binding effect `text.value` (`BindingEffectType`) with the optional
  `PropertyBinding.textFormat` (`TextValueFormat`: `unit`, `decimals` 0–6, `noValueText`). It replaces the content of
  a text primitive with the formatted value: expression first (e.g. `abs(value)`), then the number in the board
  language with fixed decimals and the unit (`14,4 kW` de-AT, `14.4 kW` en-GB; grouping per locale, CLDR de-AT
  groups with a non-breaking space like the KPI widgets). A string result is shown as it is plus unit. No value
  (no data yet, null/empty cell, missing attribute, non-numeric input of a number property, failed expression) shows
  `noValueText` (default "–") — never 0 and never the static design-time text.
- New exports of `@meshmakers/octo-process-diagrams`: `evaluateTextValue`, `formatTextValue`,
  `applyTextValueToPrimitive`, `textValueInput`, `textValueDecimals`, `textValueNoValueText`,
  `TEXT_VALUE_DEFAULT_LOCALE` (de-AT), `TEXT_VALUE_DEFAULT_NO_VALUE`, `TEXT_VALUE_MAX_DECIMALS`;
  `SymbolRenderContext.locale`. The formatter has no MeshBoard dependency; the process widget hands in the host
  language (`MESHBOARD_LANGUAGE`, fallback `WIDGET_NUMBER_LOCALE`).
- Binding editor: group "Text" › "Text value", offered only for text primitives (text inside a symbol is bound in
  the symbol editor), with Unit (default = the property's unit), Decimals, "No value shows" and a preview in de-AT,
  en-GB and without value. Designer simulation, designer symbol preview and symbol editor simulation show the
  formatted text live.
- Text on a connection: bind it with `abs(value)`; the line's direction effects carry the sign.
- Behaviour change (simulation only): an emptied number field in the simulation panel now means "no value"
  (`null`) instead of 0; other effects then use the property default.
- Compatibility: diagrams without a `text.value` binding render exactly as before (same primitives, no format
  fields written); legacy Label/Display/Gauge elements keep `toFixed` and "--". A library version before AB#8022
  ignores `text.value` bindings (the static text stays).

### octo-meshboard: bar charts combine series from several queries and formula series, matched per category (AB#7953)

- New (non-breaking): `BarChartWidgetConfig.additionalSeries` (`BarChartSeriesDefinition` = the line chart series model)
  and `primarySeries` (`{ visible: false }` only). Query series carry their own `categoryField`
  (`LineChartQuerySeries.categoryField`, new, optional, ignored by the line chart), stream-data query, entity selector
  and time-filter opt-out. Bars of all sources are matched by category value (date-times by instant), the categories
  are the union of all sources (chronological when all are date-times, else first appearance, primary first), and a
  category a source lacks has no bar for its series — never a 0 bar. Daily date-time categories are labelled as dates.
- Formula series are evaluated per category with the line chart's util and composition (`composeChartSeries`):
  missing operand or non-finite result = no bar and "–" in the (shared) tooltip; cycles and unknown keys are rejected in
  the dialog; hidden operands work in formulas; "depends on <source>, which failed" hints and per-source error hints.
- `valueScale` is applied to every source value (primary static and dynamic, query series) before formulas see it — in
  the multi-source path only; a single-query static chart is unchanged (AB#7923 stays open for that).
- Config dialog: Series section (stream-data primary query) with `mm-line-chart-series-editor` in the new
  `alignment="category"` mode (category field per query row, preset from the primary category field or `timestamp`;
  no Resolution-aware, no Stacked). The line chart dialog is unchanged.
- Existing bar charts (static and dynamic) render and encode byte-identically: both keys are written only when set.
- **Note for downgrades:** a library version before this one ignores `additionalSeries` on bar charts and drops it when
  the board is saved there. Roll out this library to every app that edits the board before authors add series.


### octo-meshboard: process values summed, averaged or reduced to min/max over a binding's scope (AB#8024)

- New (non-breaking): `DiagramPropertyMapping.aggregate` — `'first' | 'sum' | 'avg' | 'min' | 'max'`
  (type `ProcessValueAggregate`), default `first`. A column mapping of a persistent-query binding reduces the
  numeric cells of all rows of the binding's selector scope (e.g. the sum of `activePower` over all appliances of
  the picked site); null, undefined and non-numeric cells are skipped. Zero rows or no numeric cell give the
  property no value (its effects are skipped), not 0. The mapping `expression` runs on the aggregate
  (`sum`, then `value / 1000`). When the query's `totalCount` exceeds the loaded rows, the aggregate is still
  computed and one console warning names the binding and the counts.
- Aggregation works on **query bindings only**: a runtime-entity binding loads one entity. An aggregate other than
  `first` on a runtime-entity binding, an attribute mapping or a non-number property is reported by
  `validateProcessWidgetBindings` (new optional `propertyTypes` argument) and falls back to the first row.
  To aggregate over all entities of a scope, bind a runtime persistent query with the entity selector.
- Compatibility: mappings without `aggregate` read the first row as before; `aggregate` is persisted verbatim with
  the mapping. The editor control follows in AB#8025.

### octo-services: admin password reset sends the password in the request body (AB#8008, Security)

- `IdentityService.resetPassword(userName, password)` now posts `{ userName, password }` as the JSON body of
  `POST {tenant}/v1/users/ResetPassword` instead of URL query parameters (URLs end up in request logs, traces and proxy
  access logs). New exported interface `ResetUserPasswordRequestDto`. The method signature is unchanged.
- **Compatibility:** identity services with AB#8008 refuse the query form with 400, older identity services do not
  accept the body form — ship this library (and the Refinery Studio build that uses it) in the same release train as
  the identity service.

### octo-meshboard: formula series in line / stacked area charts (AB#7952)

- New (non-breaking): `LineChartFormulaSeries` (`kind: 'formula'`, `key`, `label`, `formula`) in
  `additionalSeries` — a series computed per time bucket from other series of the chart, e.g.
  `consumption = ${pv} + ${gridImport} - ${gridExport} - ${batteryCharge} + ${batteryDischarge}` and
  `pvDirect = min(${pv} - ${gridExport} - ${batteryCharge}, ${consumption})`. Operands are the keys of the other
  additional series (query or formula); the primary query's series are not operands. Same syntax and evaluator as the
  KPI / gauge formulas (expr-eval via `ExpressionEvaluatorService`), no new expression engine. New pure util
  `utils/meshboard-series-formula.ts` (`evaluateSeriesFormulas`, `orderSeriesFormulas`, `validateSeriesFormulas`),
  exported for the bar chart (AB#7953).
- Gap rule: a bucket with a `null` operand or a non-finite result (division by zero) is a gap, never 0; the tooltip
  shows "–". A formula series whose operand source failed shows "<series>: depends on <source>, which failed"; a
  formula series without any valid bucket keeps its legend entry with " (no data)".
- New per-series display options `visible` / `stacked` (query and formula series) and `primarySeries` for the
  primary query's series: a hidden series stays usable as operand but is absent from chart and legend; in a stacked
  area chart a series with `stacked: false` is drawn as a line over the stack. All keys are written only when not
  default, so existing boards encode byte-identically.
- Config dialog: "Add formula series" rows with the shared formula field (series keys as insertable names, no
  preview), Visible / Stacked checkboxes per row and on the primary row; circular references are rejected with the
  names involved. `FormulaFieldComponent` got the optional inputs `showPreview`, `variablesLabel`, `namesNoun`,
  `syntaxHint` and `emptyVariablesText` (defaults unchanged).
- **Note for downgrades:** a library version before this one drops formula series when it loads a board, and ignores
  `visible` / `stacked` / `primarySeries` (hidden operands would be drawn). Saving the board with such an older
  library removes the formula series for good. Roll out this library to every app that edits the board before
  authors add formula series.

### octo-meshboard: "Browse Queries" lists stream-data queries in a stream-data-only picker (AB#7951)

- Fix: `PersistentQueryDialogDataSource` (the query picker's "Browse Queries" dialog) now keeps the query entity's
  `ckTypeId`, so its family filter can classify the queries. Before, every query counted as unknown, and a
  stream-data-only picker (a series row of the line chart) listed nothing although the pager counted the queries.
  Latent since AB#4187; the autocomplete was not affected.
- Note: empty value-field pickers for stream-data queries whose stored column paths are not camelCase (EnergyIQ seed:
  `ActivePower`) come from the backend typing those columns STRING. That is fixed in the asset repository (AB#8030);
  the dialogs offer the column types as the backend reports them.

### octo-meshboard: several data bindings per process widget, each with its own entity selector (AB#8023)

- New (non-breaking): `ProcessWidgetConfig.bindings` — named `ProcessWidgetBinding`s (`name`, `mode`
  `runtimeEntity` | `persistentQuery`, `ckTypeId`/`rtId` or `queryRtId`/`queryFamily`, `entitySelectorId`,
  `ignoreTimeFilter`, `filters`) and `DiagramPropertyMapping.bindingName`. One flow picture can show values of
  several CK types of the picked site; all bindings load in parallel and re-query in the refresh that follows a
  leader-selector change. A pending binding gets no value without blanking the others (the widget stays loading
  only while every binding is pending); an empty scope gives no value; a failing binding is named in a small error
  badge on the widget. A runtime-entity binding without `rtId` loads the current entity of its selector.
  Config problems (e.g. a runtime-entity binding with neither `rtId` nor selector, a mapping with an unknown
  `bindingName`) are reported once in the console (`validateProcessWidgetBindings`).
  Connection effects (flow direction via forward / reverse `animation.enabled`, `visible`, stroke colour) follow
  whichever binding their property is mapped to, so flow lines show the direction from the sign of their value;
  0 or no value gives no flow (pattern in octo-meshboard `CLAUDE.md`).
- Compatibility: a config without `bindings` is read as one binding named `default` from the legacy fields and
  loads, refreshes and saves byte-identically; mappings without `bindingName` use `default`; a widget with exactly
  one binding named `default` is saved in the legacy shape. The legacy config dialog keeps the bindings and
  mappings of a widget that has named bindings (it edits only diagram and display options there; the binding
  editor follows in AB#8025).

### octo-meshboard: line / stacked area chart with series from several stream-data queries (AB#7951)

- New (non-breaking): `LineChartWidgetConfig.additionalSeries` — query series (`kind: 'query'`, `key`, `label`,
  own `PersistentQueryDataSource` with entity selector, time-filter opt-out and resolution-aware routing,
  `valueField`) plotted after the primary query's series on one time grid. `LineChartSeriesDefinition` is a union
  discriminated by `kind`, ready for formula series (AB#7952). New `stacked` for area charts (series stack in their order).
  Config dialog: new "Series" section (`mm-line-chart-series-editor`: add, remove, reorder by keyboard) and a
  "Stacked" option for area charts.
- Alignment: all sources are downsampled over the same window with one bucket count (the smallest of the pixel
  target and every resolved rollup `points`), then aligned by `utils/time-grid-alignment.ts` (`alignOnTimeGrid`):
  a missing bucket is `null` (gap, never 0); a source whose buckets do not sit on the grid is left out with a hint.
- Widget states: per-source hints for a failed source (name + message), a source without data ("No data for …")
  and a misaligned source; loading until every source answered. A stacked or multi-source chart sets Kendo
  `missingValues: 'gap'` explicitly; single-query charts bind Kendo's defaults and render unchanged. Both new keys
  are persisted only when set, so existing boards encode byte-identically.

### octo-meshboard: gauges, tables and charts bind to Integral (kWh) columns (AB#7975)

- New (non-breaking): the config dialogs of gauge, table, bar chart, pie chart, line chart, heatmap and widget group
  list the `<attr>_integral` column of a stream-data Integral query, like the KPI since AB#7921. They load the
  columns through `QueryExecutorService.fetchStreamDataColumns` with `columnProbeWindow(boardWindow)` (new util:
  the board's time window, else the last 24 hours). `fetchStreamDataColumns` takes an optional
  `{ forceRefresh }` (table dialog). New `QueryExecutorService.executeWithProbeWindow(family, rtId, options, window)`
  runs a picker query with the same silent-first, windowed-retry rule; the gauge and KPI dialogs use it for the
  category values of a grouped Integral query.
- Changed: a `null` query cell (e.g. an Integral over an empty window) is "no data" in the widgets, not `0`:
  the gauge shows its empty state `-`, a bar chart draws no bar, a pie chart leaves the slice out, a line chart
  draws no point (not 0) and the heatmap skips the row (sum/avg; a count ignores the value). A real `0` stays `0`, and a
  missing cell or missing category/series combination keeps its old `0`.

### octo-meshboard: no error toast for the Integral column probe (AB#7985)

- Fixed: selecting a query with an `Integral` column in a widget config dialog no longer shows the error toast
  "TimeWeightedAverage, StateDuration and Integral over a raw archive require From and To" when the column list
  then loads. The window-less first attempt of `fetchStreamDataColumns` runs with the `OCTO_SILENT_ERRORS`
  context (logged to the console only); the error of the windowed retry is still shown.
- New (non-breaking): `QueryExecutionOptions.silentErrors` for stream-data calls whose caller handles the failure.

### shared-ui EntitySelectInput: the input follows the host pick (AB#7916)

- Fixed: `mm-entity-select-input` `initialDisplayValue` now follows every change of the host's pick. An empty
  value clears the text and the selection; a new name replaces the text. Before, both were ignored once a value
  had been shown or picked, so the MeshBoard toolbar kept showing a dependent pick (e.g. a room) that a leader
  change had cleared or replaced. Host changes emit no `entitySelected` / `entityCleared`.
- Fixed: the clear button also clears a pick that was only shown by name (restored from the URL), emitting
  `entityCleared`.

### octo-meshboard KPI: energy (kWh) from a stream-data Integral query (AB#7921)

- New (non-breaking): a KPI in aggregation mode bound to a persisted stream-data aggregation query with an
  `Integral` column shows the energy over the board's time window, correct for every sampling rate (5 s, 10 s,
  on change). `queryValueField` is the `_integral` column (e.g. `importpower_integral`); `valueMultiplier` is
  only the unit factor (1 for kW → kWh, 0.001 for W → kWh).
- New: `QueryExecutorService.fetchStreamDataColumns(rtId, window)` lists the columns of a stream-data query and
  retries with a window when the query cannot run without from/to (Integral). The KPI config dialog uses it with
  the board's time window (last 24 h without a time filter), so the `_integral` column appears as value field.
- Changed: `matchesAttributePath` treats `_integral` as an aggregation suffix, so an Integral column never
  cross-matches the plain attribute, the `_sum` column or another attribute whose name ends in "Integral".
- Changed: a KPI query cell that is `null` (e.g. an Integral over an empty window) shows the empty state `-`
  instead of `0`; `applyValueMultiplier` passes `null` through.
- Schema: `INTEGRAL` added to `AggregationType`, `AggregationTypes` and `SystemAggregationTypes`
  (`schema.graphql`, `globalTypes.ts` via codegen).

### shared-services: 403 problem+json refusals show their title, no generic "Access denied" (AB#7969)

- Changed: `MmHttpErrorInterceptor` shows the readable text of a 403 `application/problem+json` body (`title`
  when the body carries the `code` extension, else `detail`) instead of the generic
  "Access denied. You do not have permission to access this tenant or resource." — e.g. identity's role-change
  refusals `self-grant` / `role-not-held`. `reportsToUser(error)` stays `true` for these, so pages that skip their
  own toast on `true` show the server's sentence exactly once.
- Fixed: `reportsToUser(error)` answers `false` for an error whose status the request marked as caller-handled
  (`MM_CALLER_HANDLED_STATUSES`) — the interceptor stays silent there, so the caller must show the message.
- Unchanged: a 409 problem (identity's `last-administrator` / `built-in-role`, `CK_UPGRADE_BLOCKED`) stays the
  caller's job; a 403 without a body, with the tenant middleware's `{message}` body or with a default ASP.NET
  problem (title "Forbidden", no `code`/`detail`) keeps its current text.

### octo-meshboard heatmap: weighted mean, bucket-end timestamps, own time window (AB#7956)

- New (non-breaking): aggregation `weightedAvg` with `valueField` (sum column) and `weightField` (count column):
  cell = Σ sum / Σ count, the exact mean of the raw rows behind a rollup. A cell without rows stays empty (no
  colour, no label, tooltip "No data") instead of 0; a real mean of 0 is coloured. Rows without a usable value or
  weight are skipped.
- New: `timestampIsBucketEnd` + `bucketWidthMinutes` move each row back to its bucket start before hour/day
  bucketing (rollup rows carry the bucket end, so the bucket ending at 09:00 counts for 08:00). Ignored when
  `dateEndField` is set.
- Changed: hour and day follow the board time zone incl. DST for every aggregation; a fall-back day keeps its
  repeated hour as its own row `02:00 (2)` (2026-10-25 in Europe/Vienna shows 25 hours) instead of merging two
  real hours into one cell.
- New: `timeWindow` (`{ value, unit }`, e.g. last 30 days) — a rolling window for the widget's stream-data query
  that overrides the board time filter (`from` floored to the full hour); the widget shows it as a badge
  ("Last 30 days"). Heatmaps without it follow the board filter as before.
- Config dialog: "Weighted mean" aggregation with a Weight Field, "Date marks the end of a bucket" with the bucket
  width, "Own time window" (stream-data queries only); invalid combinations block saving with a message. All new
  keys are omitted from the persisted config when unset, so existing heatmaps encode byte-identically.

### octo-meshboard gauge formula and shared formula field (AB#7950)

- New (non-breaking): the gauge config dialog has the data source **Formula**, like the KPI. The gauge value is a
  formula over MeshBoard variables (same engine, operators and validation as the KPI formula), e.g.
  `max(0, min(100, (1 - ${import} / ${consumption}) * 100))`. Stored as `GaugeWidgetConfig.valueMode: 'formula'` +
  `formula` with a static data source; switching to another data source clears both. Gauges without a formula load
  and encode byte-identically (no migration).
- New shared component `mm-meshboard-formula-field` (`FormulaFieldComponent`, exported): formula input, syntax hint,
  validation message, live preview and insertable variables, used by the KPI and the gauge dialog. Validation is one
  function, `validateFormulaField` in `utils/meshboard-formula.ts`, which the dialogs also use to enable Save.
- Changed: a non-finite formula result (division by zero, `0 / 0`) is no longer an error. `evaluateFormula` returns
  the new status `nonFinite` with a reason; KPI and gauge show `-` with the reason as tooltip and the KPI publishes no
  output value. A gauge formula with a non-numeric result shows the error *Result is not a number*.
- Gauge pointer: the pointer is clamped to the scale (it stops at min/max) while the label shows the real value.

### octo-meshboard heatmap on stream-data queries (AB#7938)

- Fix: the heatmap reads the date of a stream-data row (`StreamDataQueryRow`) from its top-level `timestamp` when
  `dateField` is `timestamp` and no cell carries it. Stream-data cells hold only the value columns, so before the
  fix every row was dropped and the widget showed "No data available". Runtime-query rows still take the date
  only from their cells; a cell matching `dateField` still wins.

### octo-meshboard selector editor: dependent selectors (AB#7917)

- New (non-breaking): the selector editor has a section "List only entities inside" (after *Picker filter*, before
  *Attribute Mappings*; wireframe agreed by the Studio PO). "Inside the pick of" lists other selectors that are
  neither followers nor dependent; the path uses `mm-entity-selector-scope-path-editor` from the leader's CK type,
  1–5 hops, with the last hop's target fixed to the selector's CK type. Validation follows
  `utils/entity-selector-scope-source.ts` (unknown, self, follower or dependent leader; missing or incomplete hops;
  path ending elsewhere) and blocks saving. A selector with dependents can neither pick a leader nor follow one.
- Fix: saving in the editor keeps `scopeSource` (since AB#7915 the save rebuilt the selector without it and dropped
  the setting). "(none)" removes it; a follower's `scopeSource` is removed on save with a notice.
- The collapsed list shows `Inside: <leader> (<n> hops)`; removing a leader names its dependents. A debounced check
  warns when the selector's default entity is not inside the leader's default pick ("Could not check the default
  entity." on an error), never blocking save.
- `mm-entity-selector-scope-path-editor` gets the inputs `lockedTargetCkTypeId` (last hop's target fixed: shown
  read-only, new hops inserted before it, it never moves), `description`, `sourceDescription` and `emptyText`.
  Without them it behaves as before.
### octo-meshboard dependent pick stays inside the leader's pick (AB#7916)

- Behaviour change (no API break): a dependent selector (`scopeSource`, AB#7915) never keeps a pick outside its
  leader's pick. On a leader change the dependent (and its followers) is pending at once; once its picker scope is
  resolved the pick is kept if it is in scope, else its `defaultRtId` if that is in scope, else cleared. Widgets
  refresh once for the whole change; an overtaken change (two quick leader picks) applies nothing. Clearing the
  leader keeps the dependent's pick.
- **Narrowed AB#7721 rule (dependents only):** a dependent without pick while its leader has one shows no data and
  sends no query (`StreamDataScope` `empty` / `noPick`), with the board notice "Pick a <label> to see this data."
  (`MeshBoardMessages.scopePickRequired`). With the leader without pick the persisted scope applies as before. A
  failed picker scope clears the pick and shows the scope-failed notice instead.
- Board load: leaders resolve first; a dependent URL (`es_<id>`) or route-data pick outside the picker scope is
  dropped (default if in scope, else no pick), logged once with `console.info`, and the URL is rewritten with
  `replaceUrl`. Valid pairs restore both picks.
- Host API: `setEntitySelector(dependentId, rtId)` with an rtId outside the picker scope is rejected with a console
  warning and nothing re-queries; `setEntitySelector` / `clearEntitySelector` on a leader run the rules above.
- New API: `EntitySelectorScopeState` status `needsPick`, `MeshBoardStateService.setEntitySelectorScopeNeedsPick`
  and `needsPickEntitySelectorIds`, `StreamDataScope` reason `noPick`, `MeshBoardMessages.scopePickRequired`.
  Boards without `scopeSource` behave and encode exactly as before.

### octo-meshboard dependent entity selectors (AB#7915)

- New (non-breaking, additive): `EntitySelectorConfig.scopeSource = { selectorId, path }` makes a visible selector
  *dependent* on a leader selector (neither a follower nor itself dependent; one level). `path` has 1–5 hops of the
  AB#7723 hop shape from the leader's CK type to the selector's CK type and is always stored as a path. While the
  leader has a pick, the toolbar dropdown and its search dialog list only the distinct entities at the end of the
  path: the view resolves the *picker scope* with `resolveScopePath` + `fetchAssociationTargetRtIds` (one batched
  request per hop, late resolutions of an earlier leader pick discarded) and the picker sends it as field filter
  `rtId IN (…)`, AND-combined with the AB#7724 filter rows and the text search (server side, paging keeps working).
- Picker states: leader without pick → lists unscoped as before; pending → loading, no listing query; resolved
  empty → "No <label> in <leader>." (+ the filter sentence when a filter is set); a failed hop or an invalid
  configuration (unknown/self/chained leader, follower with `scopeSource`, 0 or more than 5 hops, hop without role
  or target type) → lists nothing, "Could not load the <label> of <leader>.", one console error/warning — never the
  unscoped list. Followers ignore `scopeSource`.
- New API: type `EntitySelectorScopeSource`, `MeshBoardStateService.pickerScopes` and `setPickerScopePending` /
  `setPickerScopeRtIds` / `setPickerScopeFailed` / `clearPickerScope` / `getPickerScopeState`, toolbar input
  `[pickerScopes]`. The helpers in `utils/entity-selector-scope-source.ts` stay internal.
- Persistence: `scopeSource` is in the selector whitelist, written only when set; save/reload and the "Manage
  MeshBoards" export/import round-trip it; boards without it re-encode byte-identically.
- Not yet: clearing an out-of-scope dependent pick on a leader change and URL validation (AB#7916); the editor
  setting (AB#7917). Until AB#7917 the selector editor's save drops `scopeSource` of the edited selector.

### octo-meshboard table column titles per language and value labels (AB#7655)

- New (non-breaking, additive): table columns take `titles` (header per culture code; lookup exact culture or
  language, then for a culture its language part, for a bare language such as `de` the first authored key of that
  language (`de-AT`), then `title` - `de-DE` never picks `de-AT`) and `valueLabels` (raw value as string →
  `{ label, color? }`, `label` one text or a text per culture code). A value-label cell is plain text with the optional
  text colour; an unlabelled value keeps the column's `dataType` / `format` rendering (`numeric`, `iso8601`), `null` an
  empty cell; when no label applies for the current language the column renders as without `valueLabels`. Labels win
  over `MESHBOARD_LABEL_RESOLVER`; `valueLabels` with `statusMapping` (status icons) is not supported (labels shown,
  console warning). Unknown culture keys and malformed `titles` / `valueLabels` entries are ignored with one console
  warning per widget, column and set of problems.
- New host language source: `provideMeshBoard({ language })`, `provideMeshBoardLanguage(language)` or the token
  `MESHBOARD_LANGUAGE` (culture code or `Signal<string | null>`; headers and labels follow a signal without a refetch).
  Not provided = `title` / raw values as before; no fallback to `LOCALE_ID`. Also exported: `pickLocalizedText`,
  type `MeshBoardLanguageSource`, `TableColumnValueLabel`.
- **Behaviour change for `MESHBOARD_LABEL_RESOLVER` implementers:** numeric cells of persistent-query columns whose
  value type is an enum now reach the resolver too, as `value: String(value)` (`2` → `'2'`) with `valueType`; string
  cells behave as before. A resolver written for enum names that returns a generic fallback text for unknown values
  now replaces such numbers with that text - return `null` / `undefined` / `''` for values it does not know to keep
  the number.
- Fix: a table widget picks up a new `config` on the same instance (headers, labels, columns); before, the column
  definitions changed only when the language or the time-zone mode changed.
- Fix: the table config dialog no longer erases hand-authored columns. Saving a persistent-query table on the same
  query keeps its explicit `columns` the query still returns (was `[]`), drops the ones it no longer returns and adds
  its other columns as derived columns; runtime-entity columns that stay selected on the same CK type keep
  their properties (`titles`, `valueLabels`, `width`, `format`, `statusMapping`). Existing boards render unchanged;
  Refinery Studio needs no change.

### octo-services base types for the method handler diagnostics (AB#7877)

- Additive: `schema.graphql` and `globalTypes.ts` now contain the system-admin query `methodHandlers` of the
  asset repository (AB#7837): `MethodHandlersQueryDto`, `MethodHandlersAnsweredByDto`, `MethodHandlerMethodDto`,
  `MethodHandlerInstanceDto` and the enums `MethodHandlerMethodStateDto`, `MethodHandlerTransportDto`,
  `MethodHandlerInstanceStateDto`, `MethodHandlerSourceDto`, so the Studio view (AB#7841) imports them from
  `@meshmakers/octo-services`. Nothing was removed or changed. The schema additions come from the SDL export of an
  asset-repo build at 4b393d50 (`SchemaExportTests`, `OCTO_SCHEMA_EXPORT_PATH`), merged additively (sorted like the
  introspected file) instead of a full re-introspection.

### octo-meshboard entity selectors (runtime and grouping queries follow the scope, AB#7725)

- Behaviour change: a widget whose **runtime** persistent query (SimpleRtQuery, AggregationRtQuery,
  GroupingAggregationRtQuery) is bound to an entity selector (`entitySelectorId`) is now restricted to the rtIds the
  selector resolved to. Until now the binding was ignored for runtime queries, so tables, bar and pie charts, KPIs,
  gauges, stats grids, summary cards, heatmaps, line charts and process bindings of a site board showed every entity.
  The restriction runs on the server: the executor adds the field filter `rtId IN (resolved rtIds)`, AND-combined with
  the widget's filters and the saved query's own filters, so a grouping or aggregation query aggregates over the
  scoped entities only (no client-side filtering after a full load). Stream-data queries — including grouping and
  aggregation queries — keep passing the rtIds as `streamDataArgs.rtIds`.
- The empty-scope contract of AB#7721 now applies to runtime queries too: pending → loading, no query; empty or
  failed → no data, no query; no binding or no pick → the query runs as saved. Stats grid and summary card cells no
  longer query the saved scope while their scope is pending (they show `-` until the refresh after the resolution).
- New (additive): `QueryExecutionOptions.scopeRtIds` (family-agnostic scope; runtime → `rtId IN`, stream data →
  `arg.rtIds` unless `streamDataArgs.rtIds` is set), the static helper `QueryExecutorService.withRtIdScope`, and
  `MeshBoardStateService.resolveEntitySelectorScope(entitySelectorId?)` (the selector part only).
  `resolveStreamDataScope(id, family?, ignoreTimeFilter?)` stays the widget entry point: the host-period gate of
  AB#7582 (stream data only) first, then `resolveEntitySelectorScope`; the `family` argument no longer changes the
  selector part.
- Config dialogs: the "Scope to entity selector" field (`mm-entity-selector-scope-picker`, also inside
  `mm-persistent-query-cell-editor`) is now offered for runtime queries as well, not only for stream-data queries.
- Persistence is unchanged: the binding was already saved for both families, so existing boards load, save and
  export/import byte-identically. Boards that had a runtime widget bound to a selector start to follow it.

### octo-meshboard entity selectors (picker filter, AB#7724)

- New (non-breaking, additive): optional `EntitySelectorConfig.filters` of the widget filter type
  `WidgetFilterConfig` (attribute, operator, value; rows AND-combined; every operator of the widget filter editor).
  The toolbar dropdown, its search dialog and the editor's default-entity picker list only matching entities. The
  rows are converted like widget filters (`MeshBoardVariableService.convertToFieldFilterDto`, board variables
  substituted) and sent as GraphQL `fieldFilter` (server side, new helper `utils/entity-selector-filter.ts`,
  `withPickerFilters`); the picker's text search stays on top as one more AND row. Without filter the picker sends
  exactly the query it sent before.
- A filtered picker explains an empty list ("No <label> found. This board only lists <label> that match its
  filter.", naming a filter variable without value) and titles its dialog "Select <label> (filtered)".
- `EntitySelectorToolbarComponent` has a new input `variables` (the view passes the board variables);
  `EntitySelectorEditorComponent` has a new input `variables` (the settings dialog passes the static variables).
- Followers have no picker and ignore filters; the editor hides the section for them and drops hand-edited rows.
  A `defaultRtId` or URL pick that does not match the filter is still applied (the filter affects the listing
  only); the editor warns about a non-matching default without blocking save (debounced server check).
- Selector editor: new "Picker filter" section under CK Type (shared `mm-field-filter-editor`, wireframe approved
  in AB#7724) and a "N filters" chip in the selector list.
- Persistence: `filters` is in the selector whitelist of the board description and omitted when empty, so boards
  without filters encode byte-identically and export / import round-trips the filter.

### octo-meshboard host-set period (`timeRange` / `timeFilterControl`, AB#7582)

- New (non-breaking, additive) inputs on `mm-meshboard-view`: `timeRange` (`{ from, to }` as `Date` or RFC 3339
  strings with an offset - `Z` or `±HH:MM`, seconds required, uppercase `T`/`Z`; compact offsets and dates or times
  that do not exist are rejected; half-open `[from, to)`) lets a host page set the board's period as exact instants;
  `timeFilterControl` (`'board'` default | `'host'`) hides the board's time-range picker and its reset button only.
  While `timeRange` is set, `$timeRangeFrom` / `$timeRangeTo` and every stream-data window use exactly those instants
  (no day snapping, independent of `showTime` and `timeZoneMode`), `tf_*` parameters and the stored/default selection
  are ignored (also after `timeRange` goes back to `undefined`), no `tf_*` parameters are written, there are no unsaved
  changes, and the picker is hidden. With `'host'` and no `timeRange` the board selection applies, but no `tf_*` is
  written. A change reloads the widgets once; `undefined` returns to the board's own selection. An invalid range sends
  no stream-data query bound to the time filter (widgets, process element bindings, widget-group repeater; widgets with
  `ignoreTimeFilter` keep querying) and logs one console error (runtime-query widgets with `$timeRangeFrom` filters are
  not gated - see README). Day buckets and labels still follow `timeZoneMode`: embedders set it to their business zone.
  Default behaviour (no `timeRange`, `'board'`) is unchanged; Refinery Studio needs no change.
- New on `MeshBoardStateService`: `setHostTimeRange(state, owner?)`, `clearHostTimeRange(owner)` (owner-aware, the
  service is shared by views), `hostTimeRange`, `isStreamDataBlockedByHostTimeRange(ignoreTimeFilter?)` (all transient,
  never persisted); `resolveCurrentTimeRange()` returns the host period while the time filter is enabled;
  `resolveStreamDataScope` takes the widget's `ignoreTimeFilter` as optional third argument; `StreamDataScope` `empty`
  has the new reason `invalidTimeRange`. Exports `MeshBoardHostTimeRange`, `MeshBoardTimeFilterControl`,
  `HostTimeRangeState`, `parseHostTimeRange`.
### octo-meshboard entity selectors (multi-hop child scope, AB#7723)

- New (non-breaking, additive): optional `EntitySelectorChildScope.path`, an ordered list of 2 to 5 association
  hops `{ roleId, direction?, targetCkTypeId }` (new type `EntitySelectorScopeHop`, constant `MAX_SCOPE_HOPS` = 5).
  A selector can now scope through several associations (e.g. site → system → device): the source type of hop n is
  the target type of hop n-1, and the scope is the distinct rtIds reached by the last hop. A non-empty `path` wins
  over the top-level `targetCkTypeId` / `roleId` / `direction`, which stay valid as the one-hop form and now are
  optional in the type. Followers (AB#7722) resolve their own path from the leader's pick.
- Query cost: each hop is resolved with one batched request over all entities the previous hop reached
  (`MeshBoardDataService.fetchAssociationTargetRtIds`, new document `getAssociationTargetRtIds`: rtIds only, 100
  sources per request, batches of one hop in parallel, up to 1000 targets per source with a console warning on
  truncation) — never one request per entity. One-hop scopes keep the original request.
- Scope contract (AB#7721) at every hop: an empty hop ends the resolution with an empty scope (no further request);
  a failed hop, or an invalid path (more than 5 hops, a hop without role or target type), is a failed scope with the
  board notice; a slower resolution of an older pick stops after its current hop and never overwrites a newer one.
- Selector editor (MeshBoard Settings → Entity Selectors → Child Scope): the single target/role/direction block is
  replaced by a hop list (new `EntitySelectorScopePathEditorComponent`, `mm-entity-selector-scope-path-editor`;
  wireframe agreed in AB#7723): add (at most 5), remove, move up/down; per hop an association from the source type's
  CK metadata (role, direction and base target in one entry, or "Other role…" for free text) and a target type
  restricted to types derived from the association's target; a warning when a hop's role is not defined on its
  source type, a hint when the metadata cannot be loaded, validation that blocks saving an incomplete hop, and the
  path line. One hop saves in the original top-level form (older library versions keep reading it), two or more
  hops save as `path` only.
- Persistence: `childScope` is carried verbatim in the board description, so `path` survives save, reload and
  export / import from "Manage MeshBoards". Boards with one-hop scopes encode byte-identically and resolve exactly
  as before. An older library version reading a `path`-only scope finds no top-level hop and scopes by the picked
  entity itself.

### octo-meshboard entity selectors (hidden selector follows a visible one, AB#7722)

- New (non-breaking, additive): optional `EntitySelectorConfig.followsSelectorId`. A follower selector has no picker
  of its own: it takes its leader's current pick as its picked entity (CK type = the leader's) and resolves its own
  `childScope` and `attributeMappings` from it, so one visible pick (e.g. a site) rescopes widgets of different
  target types bound to several hidden followers. Changing or clearing the leader's pick re-resolves all followers
  and refreshes their widgets. Followers follow the AB#7721 scope contract: pending while the leader is pending,
  resolved empty when the pick has nothing on the follower's path, and the follower's own `defaultRtId` (else no
  scope) only while the leader has no pick. One level only; an unknown or chained leader counts as "leader has no
  pick" plus a console warning.
- Followers never render a toolbar picker, are not written to the URL and ignore `es_<followerId>` params and route
  data; a URL with only the leader's `es_` param restores every follower. `MeshBoardViewComponent.setEntitySelector` /
  `clearEntitySelector` on a follower warn and do nothing.
- Selector editor (MeshBoard Settings → Entity Selectors): new "Follows" field (only non-follower selectors are
  offered; choosing a leader fixes the CK type and makes attribute mappings and the default entity optional; a
  followed selector cannot follow; validation messages say why), list badge `Follows: <leader>` / `Follows: missing`,
  and a confirmation naming the followers before their leader is removed.
- Persistence: `followsSelectorId` is saved in the board description (selector whitelist) and survives export /
  import from "Manage MeshBoards". Boards without followers encode byte-identically, so boards exported before this
  change import and behave unchanged.

### octo-meshboard entity-selector scope (empty scope shows no data, AB#7721)

- Fix (behaviour): a stream-data widget bound to an entity selector (`entitySelectorId`) whose pick resolves to
  zero rtIds, or whose scope resolution fails, now shows its no-data state and sends **no query**. Before, it fell
  back to the query's persisted scope (usually the whole archive) and showed rows of other entities. While the
  pick resolves the widget shows its loading state and sends no query; the view marks every initial pick (route
  data, `es_<id>` URL param, `defaultRtId`) pending right after a board loads and refreshes the widgets once the
  picks resolved. A failed resolution is logged once and shown as a board notice ("Could not resolve the scope of
  "<label>" ..."; host-translatable via `MeshBoardMessages.scopeResolutionFailed`), so "nothing in scope" and
  "lookup failed" are distinguishable. A pick whose entity no longer exists counts as failed. An unbound widget, a
  bound selector without pick and without `defaultRtId`, and runtime queries are unchanged.
- New (non-breaking, additive) on `MeshBoardStateService`: `resolveStreamDataScope(entitySelectorId?, family?)`
  returning `StreamDataScope` (`unscoped` | `pending` | `scoped` | `empty`), `setEntitySelectorScopePending`,
  `setEntitySelectorScopeFailed`, `getEntitySelectorScopeState`, `failedEntitySelectorScopeIds`; helper
  `emptyQueryExecutionResult` and the types `EntitySelectorScopeState` / `StreamDataScope`. Scope state is cleared on
  board switch. `setEntitySelectorRtIds(id, [])` now means a resolved EMPTY scope.
- Note for custom widgets: `resolveStreamDataRtIds` still returns `undefined` for a pending or empty scope; check
  `resolveStreamDataScope` first and skip the query for `pending` / `empty`. All built-in callers (line, bar, pie,
  KPI, gauge, heatmap, table, stats grid, summary card, process binding) do.
- Also fixed: a slower resolution of an earlier pick no longer overwrites the scope of a newer pick, and
  `MeshBoardViewComponent.clearEntitySelector` now clears the scope as the toolbar clear did.

### octo-meshboard KPI widget (decimal places, AB#7686)

- New (non-breaking, additive): optional `decimalPlaces` on `KpiWidgetConfig` (persisted in the widget `Config` JSON).
  When set, a numeric value is shown with exactly that many fraction digits, also for whole numbers
  (`decimalPlaces: 1`: 38.9 -> `38,9`, 46 -> `46,0`); unset keeps the previous behaviour (two digits for a
  fractional value, none for a whole number). Valid values are the integer numbers 0-3; anything else (strings
  included) falls back to automatic. A negative value that rounds to zero shows no sign. Widget-group
  KPI children receive the setting from `childTemplate.staticConfig`. The KPI configuration dialog has a *Decimal
  Places* field (0-3, empty = automatic).
- Fix: KPI children of a widget group showed `-` instead of their value: the KPI static branch read only
  `staticValue` and ignored the entity data the group passes in `dataSource.data`. It now uses that data with
  `valueAttribute` when present (as the gauge does); a plain static KPI is unchanged. The widget-group
  configuration dialog offers *Decimal Places* for KPI children and keeps the value on save.
- With `decimalPlaces` set, the KPI parses a text value strictly and shows a non-numeric text (`"12 kWh"`, an ISO
  date) unchanged; without it, parsing is unchanged. KPI and heatmap format through the shared, cached
  `formatWidgetNumber` (KPI: exact digit count; heatmap: maximum, unchanged output). The KPI display fields are
  copied through one helper per path (dialog result, persisted config, dialog save).

### octo-meshboard table widget (row action and value markers, AB#7728)

- New (non-breaking, additive): `TableWidgetConfig.rowAction: { label }` — a row action the host app handles. Offered only
  when the host provides `MESHBOARD_TABLE_ROW_ACTION_HANDLER` (`MeshBoardTableRowActionHandler`, receives
  `MeshBoardTableRowActionEvent { widgetId, widgetTitle, meshBoardRtId, actionLabel, row }`); without a handler nothing changes.
- New (non-breaking, additive): `TableWidgetConfig.valueMarkers: [{ field, tooltip, icon?, color?, showValue? }]` — the column's
  cell shows the icon with tooltip when its value is above zero (`isPositiveMarkerValue`), with `showValue: true` also the value,
  else stays empty; works for query-derived columns.
- Both are set in the table configuration dialog and stored in the widget `Config` JSON only when configured.
- New (non-breaking, additive): `TableWidgetConfig.labelFields: string[]` — offers the named columns to
  `MESHBOARD_LABEL_RESOLVER` whatever their type: string and number cells, `value` as text. Boards without the key are unchanged.

### shared-ui shell user menu (avatar, AB#7679)

- Fix (non-breaking): the large avatar in the user menu panel no longer shrinks into an ellipse beside a long account name
  (`.avatar { flex: none }` in `user-menu.component.scss`; before, the flex row `.user-identity` squeezed it horizontally).
  The small avatar in the top bar is unchanged.

### octo-ui entity-forms (field hints, AB#7423)

- New (non-breaking, additive): input `fieldHints` on `mm-entity-form` (`EntityFormFieldHintsProvider`, `EntityFormFieldHint
  { text, actionLabel?, actionId? }`): host hints with an optional action link under fields, re-evaluated on every value change;
  output `fieldHintAction`; `focusField(name)` (also used by `focusFirstInvalid`). Informational, never blocks saving.

### octo-ui entity-forms (generic cross-field validation, AB#7422)

- New (non-breaking, additive): host-registered form-level validators for `mm-entity-form`:
  `provideEntityFormCrossFieldValidators(...)` / `ENTITY_FORM_CROSS_FIELD_VALIDATORS` / input `crossFieldValidators`,
  `EntityFormCrossFieldValidator { ckTypeIds, validate({ values, form, mode }) }`. A validator names the fields that break a
  rule over several fields; they are marked invalid with the host's message (shown at once) and block saving. No
  domain names in the library. `ResolvedEntityForm.ckTypeAncestors` (new) lets a validator target a base type.
- New input `fieldErrors` on `mm-entity-form`: informational host marks on fields (never block saving, vanish on edit).
- Accessibility: error / help text linked by `aria-describedby`, `aria-invalid` on invalid inputs, and
  `markAllAsTouched()` focuses the first invalid field (`focusFirstInvalid()`).

### shared-auth (session identity for browser monitoring, AB#7327)

- New (non-breaking, additive, opt-in): `AuthorizeService` drives an optional `SESSION_IDENTITY_SINK`
  (`SessionIdentitySink { set(identity), clear() }`, `SessionIdentity { userId, name, email, tenantId }`) from one
  `effect()` over the user and token-tenant signals: `set` after sign-in and after every tenant switch (token exchange
  and redirect fallback; not repeated on an unchanged token refresh), `clear` on every session end. A throwing sink only
  produces one fixed-text `console.warn` (no name, no e-mail). No sink provided = no change.
- New secondary entry point `@meshmakers/shared-auth/dash0`: `provideDash0SessionIdentity()` maps the identity to
  `identify(sub, { name, email })` + signal attribute `octo.tenant.id` (same key as the backend services) and clears
  them on session end. `@dash0/sdk-web` ^0.24.0 is an **optional** peer dependency, needed only by apps that import
  this entry point. Name and e-mail are personal data sent to Dash0 (EU) — see the shared-auth README.

### shared-auth (tenant topology client, AB#7053)

- New (non-breaking, additive): `TenantTopologyService.load(scope, { refresh? })` asks identity
  (`GET {issuer}/api/tenant-topology?scope=`, AB#7044) which of the signed-in user's tenants lie below the app root.
  Never throws; returns `topologyKnown: false` with a reason (`identity-too-old`, `hierarchy-unreadable`,
  `unauthorized`, `rate-limited`, `network`, `invalid-response`, `not-configured`) instead. One request, no
  cross-tenant fallback, per-session cache keyed by scope + token tenant + `allowed_tenants`, single flight, cleared on
  sign-out. Helpers `topologyLeaves`, `topologyDirectChildren`, `topologyTenantIds`; test helpers `knownTopology`,
  `unknownTopology`. No new peer dependency.

### shared-auth (tenant topology: older identity answers 200 text/html, AB#7054)

- Fix: an identity older than AB#7044 does not answer 404 for `/api/tenant-topology` but 200 `text/html` (SPA fallback).
  `TenantTopologyService.load()` now maps a 2xx response with a non-JSON content type to `identity-too-old` (cached for
  the session like the 404, so a not-yet-upgraded cluster gets one request, not one per call). A 2xx JSON body of the
  wrong shape or unparsable JSON stays `invalid-response` (not cached).

### octo-ui styles / shared-ui (destructive dialog confirm really red, AB#6464)

- Fix: the error fill of a destructive confirm (`themeColor="error"`) never painted in apps. Kendo Angular adds
  theme colour and fill mode as separate classes, so a default-fill error button carries only `k-button-error`
  (never `k-button-solid-error`); the `octo-button` mixin now matches it (excluding flat / outline / link / clear),
  and outline / flat error buttons in dialog action rows keep the error border and text. Delete confirms, the
  danger confirmation window and Replace-style actions now differ from Cancel without reading the label.

### shared-auth (tenant mismatch blocking state, AB#6731)

- **BREAKING for hosts using `authorizeGuard` with a `:tenantId` route**: when the token still belongs to another
  tenant than the route after the switch attempt, the guard no longer continues (the old
  `Proceeding with current token` console.warn path). It redirects to `/:tenantId/tenant-mismatch`; register
  `TenantMismatchComponent` there (`TENANT_MISMATCH_PATH`). Hosts without that route fall to their wildcard route.
- The guard now tries `AuthorizeService.switchTenantByExchange` (in place) before the redirect flow.
- New: `TenantMismatchComponent`, `TENANT_MISMATCH_PATH`, `AuthorizeService.retryTenantSignIn` /
  `isTenantSignInRetried` (user-initiated sign-in once per tenant, then "not a member").

### octo-services (CK library upgrade guard)

- New: tenant upgrade guard members in the CK library REST DTOs, all optional so an older asset repository still
  works: `CkUpgradeBlockerDto`, `isBlocked` / `blockers` / `isRangeRetaining` on `CkModelLibraryStatusItemDto`,
  `isBlocked` / `blockers` on `UpgradeCheckResponseDto`, `DependencyResolutionResponseDto` and
  `BatchDependencyResolutionResponseDto`, and `CkUpgradeBlockedProblemDto` / `CK_UPGRADE_BLOCKED_CODE` for the
  `409` problem details of a refused import. Null-safe helpers `isCkBlocked`, `ckBlockersOf`,
  `ckFirstBlockerReason`, `parseCkUpgradeBlockedError`. No force member: forcing is an octo-cli / API operation
  (AB#6872).

### shared-ui (move icon)

- New: `MM_ACTION_ICONS.move` (`arrowRightIcon`) for "move to another folder / container"; replaces ad hoc
  `arrowsMoveIcon`, which reads as "add" (AB#6462).

### shared-ui / octo-ui / octo-meshboard / octo-process-diagrams (dialog actions)

- **Visual change, apps must react to nothing:** every dialog footer in the libraries now shows the
  one action layout - right-aligned, buttons at the 34 px control height (new token
  `--theme-control-height-md`), gap `--theme-space-2`, wrapping instead of clipping at 390 px - and a
  destructive confirm (`themeColor="error"`) is an error fill instead of looking like Cancel. Defined
  once: new `MmDialogActionsDirective` (`@meshmakers/shared-ui`, matches `kendo-dialog-actions`, fixes
  the layout to `end`, adds `mm-dialog-actions`) plus the `dialog-actions` styles mixin in octo-ui
  (`octo.styles()`) and an error branch in the `octo-button` mixin. Hosts that include
  `octo.styles()` / `octo.theme()` get it automatically; Studio dialogs follow in AB#6462 / AB#6465.
- Migrated: the shared-ui dialogs (confirmation, danger confirmation, input, save as, progress, import
  strategy, upload, entity select, message details), the MeshBoard dialogs and ~30 widget config
  dialogs (the copy-pasted `.action-bar` / `.dialog-actions` CSS with hard-coded `#dee2e6` / 8 px is
  gone), the process-diagram dialogs and the octo-ui selector / mapping / variable / entity-form
  dialogs. Button order is now Cancel first, confirming action last in input, upload, import strategy
  and message details dialogs; the process-diagram "Delete" is "Delete symbol". (AB#6464)
- Guard: `dialog-actions.guard.spec.ts` fails the shared-ui tests when a dialog footer uses another
  layout or re-declares footer CSS. (AB#6464)

### octo-services / shared-auth / octo-ui (platform files)

- New `FilesClientService` (`@meshmakers/octo-services`): the typed client of the asset-repo file API
  (`{tenant}/v1/files`) — capability detection (`available`, `reason`, limits; re-checked for tenants
  that are not available), upload with per-file progress and conflict mode (`fail|replace|keepBoth`),
  download and inline preview by rtId with the user's bearer and the real file name, linked counts per
  entry, folder statistics, streamed zip and error mapping by the stable server `code`. Metadata
  (roots, folders, files) stays on the tenant GraphQL endpoint (System.Files). (AB#6178, AB#6230)
- New `FileDownloadService` (`@meshmakers/octo-services`): downloads a binary with the user's bearer
  instead of opening the raw `downloadUri`. `mm-property-grid` and `mm-entity-detail-view` use it for
  binary values when the host does not listen on `binaryDownload`; the owner-specific
  `getBinaryInfo` query is gone. (AB#6179)
- New roles `Roles.FileViewer` (read) and `Roles.FileManagement` (write) in `@meshmakers/shared-auth`;
  holders of `ReportingViewer` / `ReportingManagement` receive them by an identity migration. (AB#6179)

### shared-ui / shared-services

- New i18n hook for host-translated library texts (no framework dependency): optional tokens
  `MM_TRANSLATE` (`(key, params?) => string | undefined`), `MM_LANGUAGE` (`Signal<string>`),
  `MM_TRANSLATE_DEFAULTS` (+ `provideMmTranslateDefaults`), the `mmT` pipe, `injectMmT()`,
  `injectMmLanguage()`, and the `liveMessages()` / `messagesFromTranslate()` bridges for the
  existing `*_MESSAGES` tokens (moved from the meshmakers-app). Apps that provide nothing keep the
  English defaults. `shared-ui` now ships `i18n/en.json` + `de.json` (skeletons, namespace
  `MM.SHARED_UI`) as a package asset; `npm run i18n:check` checks the library translations.
  (AB#6163)

- **BREAKING (visual)**: `mm-list-view` toolbar commands (`leftToolbarActions` /
  `rightToolbarActions`) are flat and neutral by default. The rule: a page has exactly one solid
  primary button — its main action (usually "New …"), placed in the page header; every other
  action (import, export, refresh, filters, per-row or per-card actions) is flat or outline. So
  either move the main action into the page header via `[mmPageActions]`
  (`<mm-action-button context="page" display="icon-text" primary>`), or, for a list that is the
  whole page without a header, set `CommandItem.primary: true` on that one toolbar command.
  `fillMode` defaults to `solid` only for primary items. Background: Studio action guideline §9
  (`octo-frontend-refinery-studio/docs/concepts/studio-action-guideline.md`). (AB#6211)
- `CommandItem.disabledReason` now works in the list toolbar: with `isDisabled` the control (plain,
  split or dropdown button) stays focusable (`aria-disabled`), announces the reason
  (`aria-describedby`), shows it in the tooltip and, on keyboard focus, in a hint popup (Kendo
  PopupService under the application root, so the grid cannot clip it; new peer dependency
  `@progress/kendo-angular-popup`, already required by the Kendo buttons); clicks and the menu are
  blocked. A callback receives the current selection. (AB#6211)
- Toast "Show details" icon button: accessible name and sentence-case label `Show details`. (AB#6222)

### octo-ui / entity-forms

- `mm-entity-page` shows the list's create action as the page's one primary in its header,
  labelled "New {form title}" (e.g. "New Discord configuration"); `mm-entity-list` no longer shows
  it in its toolbar there (`showCreateAction`, default `true` for a standalone list). New message
  key **`newEntity`** (`'New {title}'`): apps that translate `EntityFormsMessages` (e.g. via an
  app-side key list such as `ENTITY_FORMS_MESSAGE_KEYS`) must add it, otherwise the English default
  shows. The form title is expected in the singular. (AB#6211)
- `mm-entity-list` input `openAction: 'auto' | 'edit'` (route data `entityListOpenAction`,
  `entityFormRoutes({ openAction })`): `'edit'` labels the row action "Edit" for rows that open a
  host-written editor although the generic form is read-only. (AB#6222)
- Tree navigation settings: Reload is an icon-only button named "Reload tree navigation rules";
  heading "Tree navigation". (AB#6216, AB#6221)

### octo-process-diagrams

- Process diagram and symbol library lists flag their create action `primary` (the list is the
  page) and use sentence-case labels ("New diagram", "New library", "View symbols"). (AB#6211)
