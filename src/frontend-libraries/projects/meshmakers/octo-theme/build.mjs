// Builds @meshmakers/octo-theme into dist/meshmakers/octo-theme (AB#8539).
//
// The theme SCSS has one source: projects/meshmakers/octo-ui/src/lib/runtime-browser/styles.
// This script copies those files (no spec, no README) into the package's scss/ folder, adds the
// two entry points of src/, package.json and README.md, and then compiles both entry points
// standalone - with nothing but sass and @progress/kendo-theme-material - so a broken import or a
// file that reaches outside the theme folder fails the build. Run from src/frontend-libraries:
//   node projects/meshmakers/octo-theme/build.mjs
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileThemeEntry } from './test/compile.mjs';

const projectDir = dirname(fileURLToPath(import.meta.url));
const workspaceDir = resolve(projectDir, '../../..');
const sourceDir = join(workspaceDir, 'projects/meshmakers/octo-ui/src/lib/runtime-browser/styles');
const distDir = join(workspaceDir, 'dist/meshmakers/octo-theme');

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
console.log(`octo-theme: ${themeFiles.length} SCSS files from octo-ui runtime-browser/styles -> ${distDir}`);
