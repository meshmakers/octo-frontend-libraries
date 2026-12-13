// Builds @meshmakers/octo-theme into dist/meshmakers/octo-theme (AB#8539).
//
// The theme SCSS has one source: projects/meshmakers/octo-ui/src/lib/runtime-browser/styles.
// This script copies those files (no spec, no README) into the package's scss/ folder, adds the
// two entry points of src/, package.json and README.md, and then compiles both entry points
// standalone - with nothing but sass and @progress/kendo-theme-material - so a broken import or a
// file that reaches outside the theme folder fails the build. Run from src/frontend-libraries:
//   node projects/meshmakers/octo-theme/build.mjs
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileThemeEntry } from './test/compile.mjs';
import { FONT_LICENSES, isThemeFont } from './fonts.mjs';

const projectDir = dirname(fileURLToPath(import.meta.url));
const workspaceDir = resolve(projectDir, '../../..');
const sourceDir = join(workspaceDir, 'projects/meshmakers/octo-ui/src/lib/runtime-browser/styles');
const distDir = join(workspaceDir, 'dist/meshmakers/octo-theme');
const fontsSourceDir = join(workspaceDir, 'projects/meshmakers/shared-ui/fonts');

rmSync(distDir, { recursive: true, force: true });
mkdirSync(join(distDir, 'scss'), { recursive: true });

const themeFiles = readdirSync(sourceDir).filter((name) => name.endsWith('.scss'));
if (!themeFiles.includes('_index.scss') || !themeFiles.includes('_theme.scss')) {
  throw new Error(`octo-theme: ${sourceDir} misses _index.scss or _theme.scss`);
}
for (const name of themeFiles) {
  cpSync(join(sourceDir, name), join(distDir, 'scss', name));
}
for (const name of ['_index.scss', '_with-kendo.scss']) {
  cpSync(join(projectDir, 'src', name), join(distDir, name));
}
// Self-hosted fonts (AB#8541): one source, shared-ui/fonts (its docs/fonts.md), copied at build.
mkdirSync(join(distDir, 'fonts/licenses'), { recursive: true });
const fontFiles = readdirSync(fontsSourceDir).filter(isThemeFont);
if (fontFiles.length !== 18) {
  throw new Error(`octo-theme: expected 18 theme font files in ${fontsSourceDir}, found ${fontFiles.length}`);
}
for (const name of fontFiles) {
  cpSync(join(fontsSourceDir, name), join(distDir, 'fonts', name));
}
for (const name of FONT_LICENSES) {
  cpSync(join(fontsSourceDir, 'licenses', name), join(distDir, 'fonts/licenses', name));
}
// fonts.css: shared-ui's @font-face blocks of the copied files only (their relative URLs stay valid).
const fontFaces = readFileSync(join(fontsSourceDir, 'fonts.css'), 'utf8')
  .split(/(?=@font-face)/)
  .filter((block) => fontFiles.includes(/url\("\.\/([^"]+)"\)/.exec(block)?.[1]));
if (fontFaces.length !== fontFiles.length) {
  throw new Error(`octo-theme: ${fontFiles.length} font files but ${fontFaces.length} @font-face blocks`);
}
writeFileSync(
  join(distDir, 'fonts/fonts.css'),
  '/* Self-hosted Deep Sea fonts (@meshmakers/octo-theme, AB#8541), generated from shared-ui/fonts/fonts.css. */\n' +
    fontFaces.map((block) => block.trim()).join('\n\n') +
    '\n',
);

for (const name of ['package.json', 'README.md']) {
  cpSync(join(projectDir, name), join(distDir, name));
}

const kendoDir = join(workspaceDir, 'node_modules/@progress/kendo-theme-material');
if (!existsSync(kendoDir)) {
  throw new Error('octo-theme: @progress/kendo-theme-material is not installed (npm ci first)');
}
for (const entry of ['index', 'with-kendo']) {
  const css = await compileThemeEntry(distDir, entry, join(workspaceDir, 'node_modules'));
  console.log(`octo-theme: ${entry} compiles standalone (${Math.round(css.length / 1024)} KB CSS)`);
}
console.log(`octo-theme: ${fontFiles.length} font files and ${FONT_LICENSES.length} licences from shared-ui/fonts`);
console.log(`octo-theme: ${themeFiles.length} SCSS files from octo-ui runtime-browser/styles -> ${distDir}`);
