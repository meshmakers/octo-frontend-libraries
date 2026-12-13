// Tests of the built @meshmakers/octo-theme package (AB#8539). Run after the build:
//   node projects/meshmakers/octo-theme/build.mjs && node --test projects/meshmakers/octo-theme/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileThemeEntry } from './compile.mjs';
import { FONT_LICENSES, isThemeFont } from '../fonts.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDir = resolve(projectDir, '../../..');
const distDir = join(workspaceDir, 'dist/meshmakers/octo-theme');
const sourceDir = join(workspaceDir, 'projects/meshmakers/octo-ui/src/lib/runtime-browser/styles');
const nodeModulesDir = join(workspaceDir, 'node_modules');

// Sass comments are not loads: the usage examples in the header of _theme.scss quote `@use "styles/…"`.
// Block comments go first, then line comments (`//` not preceded by `:`, so `url(http://…)` stays).
const stripScssComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

// The module loads of a Sass file, comments left out.
const sassLoads = (text) =>
  [...stripScssComments(text).matchAll(/@(?:use|forward|import)\s+["']([^"']+)["']/g)].map((match) => match[1]);

test('sassLoads ignores loads quoted in comments and keeps real ones', () => {
  const text = [
    '// @use "styles/_with-kendo.scss" as octo;',
    '/* @forward "@meshmakers/octo-ui/x"; */',
    '@use "sass:map";',
    '@use "@progress/kendo-angular-grid/x" as grid; // trailing comment',
    '$u: url(http://example.invalid/a.woff2);',
  ].join('\n');
  assert.deepEqual(sassLoads(text), ['sass:map', '@progress/kendo-angular-grid/x']);
});

test('the package is built', () => {
  assert.ok(existsSync(join(distDir, 'package.json')), `run build.mjs first: ${distDir} is missing`);
});

test('the package publishes exactly the octo-ui theme files, unchanged (single source)', () => {
  const source = readdirSync(sourceDir).filter((name) => name.endsWith('.scss')).sort();
  const published = readdirSync(join(distDir, 'scss')).sort();
  assert.deepEqual(published, source);
  for (const name of source) {
    assert.equal(
      readFileSync(join(distDir, 'scss', name), 'utf8'),
      readFileSync(join(sourceDir, name), 'utf8'),
      `${name} differs from its octo-ui source`,
    );
  }
});

test('the package has no runtime dependency and only the Kendo Material theme as optional peer', () => {
  const pkg = JSON.parse(readFileSync(join(distDir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@meshmakers/octo-theme');
  assert.equal(pkg.dependencies, undefined);
  assert.deepEqual(Object.keys(pkg.peerDependencies ?? {}), ['@progress/kendo-theme-material']);
  assert.equal(pkg.exports['.'].sass, './_index.scss');
  assert.equal(pkg.exports['./with-kendo'].sass, './_with-kendo.scss');
});

test('no theme file reaches outside the theme folder or into another @meshmakers package', () => {
  for (const name of readdirSync(join(distDir, 'scss'))) {
    const text = readFileSync(join(distDir, 'scss', name), 'utf8');
    for (const target of sassLoads(text)) {
      const allowed = target.startsWith('sass:') || target.startsWith('@progress/kendo-theme-material/') || !/[/@]/.test(target.replace(/^_/, ''));
      assert.ok(allowed, `${name} loads ${target}`);
    }
  }
});

for (const entry of ['index', 'with-kendo']) {
  test(`the ${entry} entry compiles standalone with dark default and light tokens`, async () => {
    const css = await compileThemeEntry(distDir, entry, nodeModulesDir);
    assert.match(css, /:root\s*\{[^}]*--theme-bg-app:/, 'dark tokens on :root');
    assert.match(css, /@media \(prefers-color-scheme: light\)\s*\{\s*:root:not\(\[data-theme="?dark"?\]\)/, 'light tokens by OS preference');
    assert.match(css, /:root\[data-theme="?light"?\]\s*\{[^}]*--theme-bg-app:/, 'light tokens by data-theme');
    assert.match(css, /--theme-accent:/, 'accent token');
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, 'reduced motion');
    if (entry === 'with-kendo') {
      assert.match(css, /\.k-button\b/, 'Kendo Material component styles');
    }
  });
}

test('the package ships the theme fonts from shared-ui with their licences (AB#8541)', () => {
  const fontsSource = join(workspaceDir, 'projects/meshmakers/shared-ui/fonts');
  const expected = readdirSync(fontsSource).filter(isThemeFont).sort();
  assert.equal(expected.length, 18);
  const shipped = readdirSync(join(distDir, 'fonts')).filter((name) => name.endsWith('.woff2')).sort();
  assert.deepEqual(shipped, expected);
  for (const name of shipped) {
    assert.ok(readFileSync(join(distDir, 'fonts', name)).equals(readFileSync(join(fontsSource, name))), `${name} differs`);
  }
  assert.deepEqual(readdirSync(join(distDir, 'fonts/licenses')).sort(), [...FONT_LICENSES].sort());
  const css = readFileSync(join(distDir, 'fonts/fonts.css'), 'utf8');
  const urls = [...css.matchAll(/url\("\.\/([^"]+)"\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(urls, expected, 'every @font-face points at a shipped file, every file has one');
  assert.ok(!/googleapis|gstatic/.test(css));
  assert.ok(!/font-weight: 300/.test(css), 'weight 300 is not used by the theme');
});
