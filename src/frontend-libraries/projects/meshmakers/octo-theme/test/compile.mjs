// Compiles an entry point of a built @meshmakers/octo-theme package standalone (AB#8539).
// The only load path is a node_modules folder that must provide @progress/kendo-theme-material
// for the with-kendo entry; nothing of the libraries workspace or of octo-ui is reachable, so a
// theme file that imports anything else fails here.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

/**
 * @param {string} packageDir built package (dist/meshmakers/octo-theme)
 * @param {'index' | 'with-kendo'} entry entry point to compile
 * @param {string} nodeModulesDir folder holding @progress/kendo-theme-material
 * @returns {Promise<string>} the compiled CSS
 */
export async function compileThemeEntry(packageDir, entry, nodeModulesDir) {
  const sass = await import('sass');
  const entryUrl = pathToFileURL(join(packageDir, entry === 'index' ? '_index.scss' : '_with-kendo.scss')).href;
  const source = `@use "${entryUrl}" as octo;\n@include octo.theme();\n@include octo.theme-overrides();\n.octo-theme-check { @include octo.styles(); }\n`;
  const result = sass.compileString(source, {
    loadPaths: [nodeModulesDir],
    url: pathToFileURL(join(packageDir, '__octo-theme-check.scss')),
    quietDeps: true,
  });
  return result.css;
}
