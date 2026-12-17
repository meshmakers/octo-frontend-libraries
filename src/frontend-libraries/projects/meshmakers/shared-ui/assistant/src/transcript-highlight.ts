/**
 * A small, dependency-free syntax highlighter for the fenced code blocks of transcripts (AB#11206).
 *
 * It only ever wraps escaped text in `<span class="tk-…">` - no other element, no other attribute - so it keeps the
 * guarantees of the strict transcript markdown (I8): nothing the code contains can become markup. A language it does
 * not know, or no language, gives the escaped code without spans.
 *
 * Token classes: `tk-kw` (keyword), `tk-str` (string), `tk-com` (comment), `tk-num` (number or literal such as
 * `true`/`null`), `tk-key` (object key, YAML key, attribute or CSS property), `tk-tag` (HTML tag, CSS selector at-rule),
 * `tk-var` (shell or SCSS variable).
 */

/** The token classes the highlighter emits. */
export type HighlightToken = 'kw' | 'str' | 'com' | 'num' | 'key' | 'tag' | 'var';

interface Rule {
  /** Sticky pattern matched at the current position. */
  pattern: RegExp;
  token: HighlightToken;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function words(list: string): RegExp {
  return new RegExp(`\\b(?:${list.trim().split(/\s+/).join('|')})\\b`, 'y');
}

const NUMBER = /\b(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/y;
const DOUBLE_QUOTED = /"(?:[^"\\\n]|\\.)*"/y;
const SINGLE_QUOTED = /'(?:[^'\\\n]|\\.)*'/y;
const BLOCK_COMMENT = /\/\*[\s\S]*?(?:\*\/|$)/y;
const LINE_COMMENT = /\/\/[^\n]*/y;
const HASH_COMMENT = /#[^\n]*/y;

const TS_KEYWORDS =
  'abstract as async await break case catch class const constructor continue debugger declare default delete do else ' +
  'enum export extends finally for from function get if implements import in instanceof interface keyof let module ' +
  'namespace new of private protected public readonly return set static super switch this throw try type typeof var ' +
  'void while with yield';

const CSHARP_KEYWORDS =
  'abstract as async await base bool break byte case catch char checked class const continue decimal default delegate ' +
  'do double else enum event explicit extern finally fixed float for foreach get goto if implicit in init int interface ' +
  'internal is lock long namespace new object operator out override params partial private protected public readonly ' +
  'record ref required return sbyte sealed set short sizeof stackalloc static string struct switch this throw try ' +
  'typeof uint ulong unchecked unsafe ushort using var virtual void volatile when where while yield';

const BASH_KEYWORDS =
  'if then else elif fi for while until do done case esac in function return local export readonly select time';

const RULES: Readonly<Record<string, readonly Rule[]>> = {
  ts: [
    { pattern: BLOCK_COMMENT, token: 'com' },
    { pattern: LINE_COMMENT, token: 'com' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: SINGLE_QUOTED, token: 'str' },
    { pattern: /`(?:[^`\\]|\\[\s\S])*`/y, token: 'str' },
    { pattern: words('true false null undefined NaN Infinity'), token: 'num' },
    { pattern: words(TS_KEYWORDS), token: 'kw' },
    { pattern: NUMBER, token: 'num' }
  ],
  json: [
    { pattern: /"(?:[^"\\\n]|\\.)*"(?=\s*:)/y, token: 'key' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: words('true false null'), token: 'num' },
    { pattern: /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y, token: 'num' }
  ],
  yaml: [
    { pattern: HASH_COMMENT, token: 'com' },
    { pattern: /[A-Za-z_][\w.-]*(?=\s*:(?:\s|$))/y, token: 'key' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: SINGLE_QUOTED, token: 'str' },
    { pattern: words('true false null yes no on off'), token: 'num' },
    { pattern: NUMBER, token: 'num' }
  ],
  bash: [
    { pattern: /(?<![\w$])#[^\n]*/y, token: 'com' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: /'[^']*'/y, token: 'str' },
    { pattern: /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9#?@*$!-])/y, token: 'var' },
    { pattern: words(BASH_KEYWORDS), token: 'kw' },
    { pattern: /(?<=\s)--?[A-Za-z][\w-]*/y, token: 'key' }
  ],
  csharp: [
    { pattern: BLOCK_COMMENT, token: 'com' },
    { pattern: LINE_COMMENT, token: 'com' },
    { pattern: /@"(?:[^"]|"")*"/y, token: 'str' },
    { pattern: /\$?"(?:[^"\\\n]|\\.)*"/y, token: 'str' },
    { pattern: /'(?:[^'\\\n]|\\.)'/y, token: 'str' },
    { pattern: words('true false null'), token: 'num' },
    { pattern: words(CSHARP_KEYWORDS), token: 'kw' },
    { pattern: /\b\d+(?:\.\d+)?[fFdDmMlLuU]?\b/y, token: 'num' }
  ],
  html: [
    { pattern: /<!--[\s\S]*?(?:-->|$)/y, token: 'com' },
    { pattern: /<\/?[A-Za-z][\w:-]*/y, token: 'tag' },
    { pattern: /\/?>/y, token: 'tag' },
    { pattern: /[A-Za-z_:@[(*#][\w:.\-[\]()]*(?==)/y, token: 'key' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: SINGLE_QUOTED, token: 'str' }
  ],
  scss: [
    { pattern: BLOCK_COMMENT, token: 'com' },
    { pattern: LINE_COMMENT, token: 'com' },
    { pattern: DOUBLE_QUOTED, token: 'str' },
    { pattern: SINGLE_QUOTED, token: 'str' },
    { pattern: /@[A-Za-z-]+/y, token: 'tag' },
    { pattern: /\$[A-Za-z_][\w-]*/y, token: 'var' },
    { pattern: /--?[A-Za-z_][\w-]*(?=\s*:)|[A-Za-z][\w-]*(?=\s*:[^:])/y, token: 'key' },
    { pattern: /#[0-9a-fA-F]{3,8}\b/y, token: 'num' },
    { pattern: /-?\b\d+(?:\.\d+)?(?:%|[a-z]+)?\b/y, token: 'num' }
  ]
};

const ALIASES: Readonly<Record<string, string>> = {
  ts: 'ts',
  typescript: 'ts',
  tsx: 'ts',
  js: 'ts',
  javascript: 'ts',
  jsx: 'ts',
  mjs: 'ts',
  json: 'json',
  jsonc: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  csharp: 'csharp',
  cs: 'csharp',
  'c#': 'csharp',
  html: 'html',
  xml: 'html',
  svg: 'html',
  angular: 'html',
  scss: 'scss',
  css: 'scss',
  sass: 'scss',
  less: 'scss'
};

/** The highlighter's language for a fence info string (`ts`, `TypeScript`, `yml` …), or null when it has none. */
export function highlightLanguage(lang: string | null | undefined): string | null {
  const key = (lang ?? '').trim().toLowerCase();
  return ALIASES[key] ?? null;
}

/**
 * Code longer than this (characters) is shown escaped without highlighting: a few patterns restart inside long runs of
 * word characters, so a large minified or encoded block would cost quadratic time on every render.
 */
export const HIGHLIGHT_MAX_LENGTH = 50_000;

/**
 * The code as escaped HTML with its tokens in `<span class="tk-…">`; a language the highlighter does not know, or code
 * longer than {@link HIGHLIGHT_MAX_LENGTH}, gives the escaped code only. The text content of the result is always
 * exactly `code`.
 */
export function highlightCode(code: string, lang: string | null | undefined): string {
  const language = highlightLanguage(lang);
  const rules = language ? RULES[language] : undefined;
  if (!rules || code.length > HIGHLIGHT_MAX_LENGTH) {
    return escapeHtml(code);
  }
  let out = '';
  let plain = '';
  let pos = 0;
  while (pos < code.length) {
    let matched: { text: string; token: HighlightToken } | null = null;
    for (const rule of rules) {
      rule.pattern.lastIndex = pos;
      const m = rule.pattern.exec(code);
      if (m && m[0].length > 0) {
        matched = { text: m[0], token: rule.token };
        break;
      }
    }
    if (matched) {
      out += escapeHtml(plain) + `<span class="tk-${matched.token}">${escapeHtml(matched.text)}</span>`;
      plain = '';
      pos += matched.text.length;
    } else {
      // An identifier is taken whole, so a keyword inside a longer word (`classic`, `newValue`) never matches.
      const word = /[\w$]+/y;
      word.lastIndex = pos;
      const w = word.exec(code);
      const step = w ? w[0] : code[pos];
      plain += step;
      pos += step.length;
    }
  }
  return out + escapeHtml(plain);
}
