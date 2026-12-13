import { Pipe, PipeTransform } from '@angular/core';
import { Marked, Tokens } from 'marked';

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
 * agent read, a prompt someone pasted). Only four things render: bold, italic, inline code and code blocks, plus
 * paragraphs and line breaks. Everything else is shown as its own source text:
 *
 * - links of every kind (inline, reference, autolinks, bare URLs) and images stay text, so nothing is clickable and
 *   the browser fetches nothing;
 * - raw HTML (`<script>`, `<img onerror>`, `<iframe>` …) is escaped, also the text after an inline `<code>`, `<kbd>`,
 *   `<pre>` or `<script>` tag: HTML is never tokenized, and the renderer escapes every text token;
 * - headings, lists, block quotes, tables, rules and strike-through stay text too, so a transcript cannot dress
 *   itself up as page chrome.
 *
 * The output contains no element with `href`, `src`, `style` or an event handler, and no `class` other than the
 * `language-*` marked sets on a code block. Bind it with `[innerHTML]`; Angular's sanitizer runs as a second layer.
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
    heading({ raw }: Tokens.Heading): string {
      return blockAsText(raw);
    },
    list({ raw }: Tokens.List): string {
      return blockAsText(raw);
    },
    blockquote({ raw }: Tokens.Blockquote): string {
      return blockAsText(raw);
    },
    table({ raw }: Tokens.Table): string {
      return blockAsText(raw);
    },
    hr({ raw }: Tokens.Hr): string {
      return blockAsText(raw);
    },
    code({ text, lang }: Tokens.Code): string {
      const language = (lang ?? '').match(/^[A-Za-z0-9_+-]{1,32}/)?.[0];
      const cls = language ? ` class="language-${language}"` : '';
      return `<pre><code${cls}>${escapeHtml(text)}</code></pre>\n`;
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
