# demo-app

The demo application of this workspace. It runs in one of two modes, chosen by the runtime
configuration `assets/config.json` (container: `config.template.json`, filled from the environment):

| Mode | Configuration | What it offers |
|---|---|---|
| **Data app** | `defaultTenant` set (container env `DEFAULT_TENANT`) | One tenant's data: the Runtime Browser at `/<tenant>/data` (models, types, entities; entity detail at `/<tenant>/data/entity/<id>`). `/` opens it. No demo page is routed: every other URL below the tenant lands on `/<tenant>/data`, and `/<tenant>/demos/runtime-browser` redirects to it. |
| **Demo app** | `defaultTenant` empty, blank or unsubstituted | The developer showcase of the libraries: every demo page under the rail area "Demos", the tenant switcher, the Runtime Browser at `/<tenant>/demos/runtime-browser`. |

In data-app mode the app reads the discovery document of its tenant (`<platformUri><tenant>/_configuration`),
signs in to that tenant and shows the tenant name read-only in the top bar. The data routes require no admin
role: every signed-in user of the tenant may open them; what they see is decided by the platform's data
permissions. The demo Runtime Browser keeps the library's `AdminPanelManagement` role.

## Shell and theme

The page frame is the shell of the Meshmakers App and the Refinery Studio, from `@meshmakers/shared-ui/shell`:
`mm-shell-top-bar` (brand "OctoMesh Data" or the tenant's branding name, the tenant, the avatar menu with
language, theme, version and Sign out), `mm-shell-rail` and `mm-space-shell` (area title and breadcrumb). The
rail is built from `MyCommandSettingsService` (`src/app/services/shell-nav-items.ts`): one area "Data" in
data-app mode, one area "Demos" with the demo pages as tabs otherwise. The search trigger of the top bar is
hidden: the app has no command palette.

The theme is Deep Sea, the same as in the Meshmakers App: Kendo Material, then `octo.theme()`,
`octo.styles()` and `octo.theme-overrides()` of `@meshmakers/octo-ui` (`src/styles.scss`), fonts from
`@meshmakers/shared-ui/fonts` (`angular.json`). Light and dark follow the system preference unless the user
picks one in the avatar menu (`ThemeModeService`). The app's SCSS uses only theme tokens
(`var(--theme-*)`), never a colour literal.

States without data: a type without entities shows `mm-empty-state` (from the Runtime Browser); a tenant the
user may not open, or a session of another tenant (`/<tenant>/tenant-mismatch`), shows the "No access"
status panel; a platform that cannot be reached at start-up shows the connection-error panel with
"Try again" instead of the shell (`src/app/status/`).

## Languages

English and German, wired the library way (as the Refinery Studio): ngx-translate with English as fallback,
`MM_TRANSLATE` / `MM_LANGUAGE` for the libraries and a Kendo `MessageService` bridge (`src/app/i18n/`).

- `src/assets/i18n/en.json`, `de.json`: the app texts (`NAV`, `STATUS`), the shell texts (`SHELL.MESSAGES`,
  German from the Meshmakers App) and, in German, the Kendo component texts (`kendo`).
- `src/app/i18n/runtime-browser-messages.i18n.ts`: the German Runtime Browser texts
  (`RUNTIME_BROWSER_MESSAGES` of the data route), typed against the full `RuntimeBrowserMessages`.

The language follows the browser on the first visit, can be switched in the avatar menu (stored in
`localStorage` key `octo-data-app-language`; the app reloads so every page follows) and sets `<html lang>`.

## Run locally

From `src/frontend-libraries`: build the libraries (`npm run build`), point `assets/config.json` at a platform
(`platformUri`, `clientId`, `redirectUri`, optionally `defaultTenant`) and run `npx ng serve demo-app`.
