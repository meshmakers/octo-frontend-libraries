import { Pipe, PipeTransform } from '@angular/core';
import { Marked, Tokens } from 'marked';
import { highlightCode } from './transcript-highlight';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes the body of a text token. An `&` that already starts a character reference stays (marked decodes numeric
 * references before rendering, so only named ones such as `&amp;` can remain); `<`, `>` and quotes are always escaped,
 * so no markup can come out of a text token.
 */
function escapeText(value: string): string {
  return value
    .replace(/&(?!#?\w+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A block the strict subset does not render: its source, escaped, as a plain paragraph. */
function blockAsText(raw: string): string {
  const text = raw.replace(/\n+$/, '');
  return text ? `<p>${escapeHtml(text)}</p>\n` : '';
}

/**
 * Strict markdown for transcripts and other content an outside party may have written (a tool result, a web page an
 * agent read, a prompt someone pasted). What renders: bold, italic, inline code and code blocks, paragraphs and line
 * breaks, headings (shifted down to `h4`-`h6`, so a transcript never outranks the page's own headings), ordered and
 * unordered lists (a task item's box as the text `[ ]` / `[x]`, never an input) and tables (no `align` attribute).
 * Everything else is shown as its own source text:
 *
 * - links of every kind (inline, reference, autolinks, bare URLs) and images stay text, so nothing is clickable and
 *   the browser fetches nothing - also inside a heading, a list item or a table cell;
 * - raw HTML (`<script>`, `<img onerror>`, `<iframe>` …) is escaped, also the text after an inline `<code>`, `<kbd>`,
 *   `<pre>` or `<script>` tag: HTML is never tokenized, and the renderer escapes every text token;
 * - block quotes, rules and strike-through stay text.
 *
 * The output contains no element with `href`, `src`, `style` or an event handler, no `input`, and no attribute other
 * than the `language-*` class marked sets on a code block, the `tk-*` class of a highlighted token span inside a code
 * block ({@link highlightCode}, AB#11206) and the numeric `start` of an ordered list. Bind it with `[innerHTML]` or use
 * {@link TranscriptMarkdownComponent} (adds a copy button to every code block); Angular's sanitizer runs as a second
 * layer.
 */
const transcriptMarked = new Marked({
  async: false,
  gfm: true,
  breaks: true,
  tokenizer: {
    // Raw HTML is never a token: block HTML becomes a paragraph and an inline tag stays text. Without this an inline
    // `<code>`, `<kbd>`, `<pre>` or `<script>` tag puts the lexer into its raw-block state, in which marked passes the
    // text that follows through unescaped.
    html() {
      return undefined;
    },
    tag() {
      return undefined;
    },
    // Link reference definitions would otherwise vanish from the text; keep them as plain paragraphs.
    def() {
      return undefined;
    },
    // GFM bare URLs and <https://…> autolinks stay text.
    url() {
      return undefined;
    },
    autolink() {
      return undefined;
    }
  },
  renderer: {
    // Every text token is escaped here, also one the lexer flagged as already escaped: the strict subset trusts none.
    text(token: Tokens.Text | Tokens.Escape): string {
      if ('tokens' in token && token.tokens) {
        return this.parser.parseInline(token.tokens);
      }
      return escapeText(token.text);
    },
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return escapeHtml(text);
    },
    link({ raw }: Tokens.Link): string {
      return escapeHtml(raw);
    },
    image({ raw }: Tokens.Image): string {
      return escapeHtml(raw);
    },
    del({ raw }: Tokens.Del): string {
      return escapeHtml(raw);
    },
    // A heading of the transcript sits below the page's and the section's own headings: # becomes h4, ### and deeper h6.
    heading({ tokens, depth }: Tokens.Heading): string {
      const level = Math.min(6, Math.max(4, depth + 3));
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    list(token: Tokens.List): string {
      const tag = token.ordered ? 'ol' : 'ul';
      const first = Number(token.start);
      const start = token.ordered && Number.isInteger(first) && first >= 0 && first !== 1 ? ` start="${first}"` : '';
      const items = token.items.map((item) => this.listitem(item)).join('');
      return `<${tag}${start}>\n${items}</${tag}>\n`;
    },
    listitem(item: Tokens.ListItem): string {
      return `<li>${this.parser.parse(item.tokens)}</li>\n`;
    },
    // A task item's box stays text: no input element comes out of a transcript.
    checkbox({ checked }: Tokens.Checkbox): string {
      return checked ? '[x] ' : '[ ] ';
    },
    // Cells render their inline content through the same strict inline rules; alignment is dropped (no attributes).
    table(token: Tokens.Table): string {
      const cell = (c: Tokens.TableCell, tag: 'th' | 'td'): string => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
      const head = `<tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr>`;
      const rows = token.rows.map((row) => `<tr>${row.map((c) => cell(c, 'td')).join('')}</tr>`).join('\n');
      return `<table>\n<thead>\n${head}\n</thead>\n${rows ? `<tbody>\n${rows}\n</tbody>\n` : ''}</table>\n`;
    },
    blockquote({ raw }: Tokens.Blockquote): string {
      return blockAsText(raw);
    },
    hr({ raw }: Tokens.Hr): string {
      return blockAsText(raw);
    },
    code({ text, lang }: Tokens.Code): string {
      // `#` for `c#`; the class value stays within these characters, none of them is markup
      const language = (lang ?? '').match(/^[A-Za-z0-9_+#-]{1,32}/)?.[0];
      const cls = language ? ` class="language-${language}"` : '';
      // AB#11206: tokens of a known language in <span class="tk-…">; the text stays escaped, nothing else is added
      return `<pre><code${cls}>${highlightCode(text, language)}</code></pre>\n`;
    }
  }
});

/** Renders untrusted transcript markdown with the strict subset above. */
export function renderTranscriptMarkdown(markdown: string | null | undefined): string {
  return transcriptMarked.parse(markdown ?? '', { async: false });
}

/** `<div [innerHTML]="text | transcriptMarkdown"></div>`: the strict subset of {@link renderTranscriptMarkdown}. */
@Pipe({ name: 'transcriptMarkdown' })
export class TranscriptMarkdownPipe implements PipeTransform {
  transform(markdown: string | null | undefined): string {
    return renderTranscriptMarkdown(markdown);
  }
}
