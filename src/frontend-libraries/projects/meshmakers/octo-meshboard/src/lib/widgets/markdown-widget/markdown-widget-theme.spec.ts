/**
 * Theme guard for the Markdown Widget and its config dialog (AB#10153).
 *
 * The prose colours must follow the active theme through the semantic `--theme-*` tokens of
 * @meshmakers/octo-ui (dark default, light override). Light hex defaults on `:host` made the text
 * unreadable in the dark theme, and a host override with the type selector `mm-markdown-widget`
 * cannot fix that: it loses against the emulated `:host` attribute selector.
 *
 * The unit-test build does not keep component styles, so the guard reads the sources.
 */

interface NodeFs {
  readFileSync(path: string, encoding: 'utf8'): string;
}
declare const process: { cwd(): string };

async function loadFs(): Promise<NodeFs> {
  const moduleName = 'node:fs';
  return (await import(/* @vite-ignore */ moduleName)) as NodeFs;
}

const WIDGET_DIR = 'projects/meshmakers/octo-meshboard/src/lib/widgets/markdown-widget';
const OCTO_UI_STYLES = 'projects/meshmakers/octo-ui/src/lib/runtime-browser/styles/_styles.scss';

/** Removes `//` and `/* *\/` comments so a work item reference such as AB#10153 is no colour. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** The body of the first `:host { ... }` block (no nested blocks inside it). */
function hostBlock(text: string): string {
  const match = /:host\s*\{([^{}]*)\}/.exec(text);
  return match ? match[1] : '';
}

function proseDeclarations(block: string): [string, string][] {
  return [...block.matchAll(/(--mm-prose-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
}

const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/;

describe('Markdown widget theme (AB#10153)', () => {
  let widgetScss = '';
  let dialogTs = '';
  let octoUiStyles = '';

  beforeAll(async () => {
    const fs = await loadFs();
    const root = process.cwd();
    widgetScss = stripComments(fs.readFileSync(`${root}/${WIDGET_DIR}/markdown-widget.component.scss`, 'utf8'));
    dialogTs = stripComments(fs.readFileSync(`${root}/${WIDGET_DIR}/markdown-config-dialog.component.ts`, 'utf8'));
    octoUiStyles = stripComments(fs.readFileSync(`${root}/${OCTO_UI_STYLES}`, 'utf8'));
  });

  describe('rules', () => {
    it('finds a colour literal the guard must reject', () => {
      expect(COLOUR_LITERAL.test('--mm-prose-text: #333333;')).toBe(true);
      expect(COLOUR_LITERAL.test('background: rgba(0, 0, 0, 0.03);')).toBe(true);
      expect(COLOUR_LITERAL.test('--mm-prose-text: var(--theme-text-primary);')).toBe(false);
    });

    it('ignores a work item reference in a comment', () => {
      expect(COLOUR_LITERAL.test(stripComments('// fixed in AB#10153\n/* AB#10153 */'))).toBe(false);
    });
  });

  describe('markdown widget', () => {
    it('declares the prose variables on :host', () => {
      expect(proseDeclarations(hostBlock(widgetScss)).length).toBeGreaterThanOrEqual(20);
    });

    it('maps every prose variable to a --theme-* token', () => {
      for (const [name, value] of proseDeclarations(hostBlock(widgetScss))) {
        expect(value, name).toMatch(/^var\(--theme-[a-z0-9-]+\)$/);
      }
    });

    it('maps the body text to --theme-text-primary', () => {
      expect(new Map(proseDeclarations(hostBlock(widgetScss))).get('--mm-prose-text')).toBe('var(--theme-text-primary)');
    });

    it('contains no hard-coded colour', () => {
      expect(widgetScss).not.toMatch(COLOUR_LITERAL);
    });
  });

  describe('config dialog', () => {
    it('declares the editor and prose variables on :host', () => {
      expect(proseDeclarations(hostBlock(dialogTs)).length).toBeGreaterThanOrEqual(15);
    });

    it('maps every prose variable to a --theme-* token', () => {
      for (const [name, value] of proseDeclarations(hostBlock(dialogTs))) {
        expect(value, name).toMatch(/^var\(--theme-[a-z0-9-]+\)$/);
      }
    });

    it('uses the prose variables without a hard-coded colour fallback', () => {
      const styles = dialogTs.slice(dialogTs.indexOf('styles:'));
      expect(styles).not.toMatch(COLOUR_LITERAL);
    });
  });

  describe('octo-ui global styles', () => {
    it('no longer sets --mm-prose-* on the type selectors, which lose against :host', () => {
      expect(octoUiStyles).not.toMatch(/--mm-prose-/);
    });
  });
});
