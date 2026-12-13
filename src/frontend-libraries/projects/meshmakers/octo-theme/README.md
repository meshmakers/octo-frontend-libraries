# @meshmakers/octo-theme

The OctoMesh **Deep Sea** theme as plain SCSS (AB#8539): the semantic `--theme-*` tokens for dark (default) and light,
the foundation tokens (fonts, spacing, radius, motion), the Kendo Material colour bridge and the shared component
styles. It is meant for Angular apps that are not Studio-like and should not install `@meshmakers/octo-ui` with its
Angular, Apollo and Kendo component peers - the first consumer is the identity service's sign-in app.

The package has **no runtime dependency**. Its only (optional) peer is `@progress/kendo-theme-material` 14.x, needed
for the `with-kendo` entry point.

## Single source

The SCSS is not maintained here. The build (`npm run build:octo-theme`, `projects/meshmakers/octo-theme/build.mjs`)
copies `projects/meshmakers/octo-ui/src/lib/runtime-browser/styles/*.scss` into the package's `scss/` folder, so
`@meshmakers/octo-ui` and `@meshmakers/octo-theme` publish the same files ("one source, published twice", Odin's
decision of 2026-12-13 on AB#8539). Change the theme in octo-ui's `runtime-browser/styles`; never edit `scss/` of the
built package. The build then compiles both entry points standalone, with only `sass` and
`@progress/kendo-theme-material` on the load path, and fails when a theme file imports anything else.

## Install

```bash
npm install @meshmakers/octo-theme @progress/kendo-theme-material
```

## Use

### The app does not import a Kendo theme (typical for a small app)

```scss
// styles.scss
@use "@meshmakers/octo-theme/with-kendo" as octo;

@include octo.theme();            // :root tokens: dark default, light by OS preference or data-theme
@include octo.theme-overrides();  // optional: the light-theme overrides of Kendo selectors (after Kendo)
```

`with-kendo` loads the Kendo Material component styles the theme was tuned for (buttons, inputs, popups, grid, ...)
with the Deep Sea colour configuration.

### The app imports a Kendo theme itself

```scss
@use "@progress/kendo-theme-material/scss/index.scss" as *;
@use "@meshmakers/octo-theme" as octo;

@include octo.theme();
@include octo.styles();           // optional: the shared component styles of Studio (dockview, panels, Kendo overrides)
@include octo.theme-overrides();
```

### Mixins

| Mixin | Output |
|-------|--------|
| `theme()` | `:root` tokens for both themes: dark default, light under `@media (prefers-color-scheme: light)` unless `[data-theme="dark"]`, and on `:root[data-theme="light"]`; motion tokens collapse to 0 under `prefers-reduced-motion: reduce` |
| `foundation-tokens()`, `dark-theme-tokens()`, `light-theme-tokens()`, `kendo-bridge()`, `ink-overlays()` | The single token groups, for hosts that scope tokens themselves |
| `variables()` | The brand palette as CSS custom properties (`--octo-mint`, `--deep-sea`, ...) |
| `styles()` | Shared component styles of Studio-like apps |
| `theme-overrides()` | Light-theme overrides of Kendo selectors that must come after the Kendo theme |

### Dark and light mode

Dark is the default. Light applies when the OS prefers light and the root element does not carry
`data-theme="dark"`, or when the root element carries `data-theme="light"`. A theme toggle sets `data-theme` on
`<html>` and persists the choice; set it before the first paint (inline script in `index.html`) to avoid a flash of
the wrong theme.

### Fonts

The tokens name Montserrat (display), Roboto (UI) and Roboto Mono (mono). The package ships them self-hosted
(AB#8541), so a sign-in page sends no request to Google: `fonts/fonts.css` with the `@font-face` rules (latin and
latin-ext, `font-display: swap`) of exactly the weights the theme uses — Montserrat 400/500/600/700, Roboto 400/500/700,
Roboto Mono 400/500 — the `.woff2` files next to it and the OFL licences in `fonts/licenses/`. The files are copied at
build time from `@meshmakers/shared-ui` `fonts/` (one source, see `shared-ui/docs/fonts.md`); the build fails when a
file or an `@font-face` block is missing. Angular host app (`angular.json`):

```json
"styles": ["node_modules/@meshmakers/octo-theme/fonts/fonts.css", "src/styles/styles.scss"],
"assets": [{ "glob": "*.txt", "input": "node_modules/@meshmakers/octo-theme/fonts/licenses", "output": "/licenses" }]
```

The Angular build rewrites the relative `url()`s and emits the fonts with content-hashed names under `media/`.

## Accent tokens for OEM branding

An app that applies a customer colour at runtime writes `--theme-accent` and its companions on `:root`
(`--theme-accent-hover`, `--theme-accent-subtle`,
`--theme-text-on-accent`, `--theme-text-accent`, `--theme-focus-ring`); see `scss/_theme.scss` for the full list and
their default values.
