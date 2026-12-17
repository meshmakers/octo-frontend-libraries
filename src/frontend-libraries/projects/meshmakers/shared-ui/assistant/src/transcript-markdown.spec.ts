import { SecurityContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { renderTranscriptMarkdown, TranscriptMarkdownPipe } from './transcript-markdown';

/** Elements and attributes through which a browser could fetch, navigate or run something. */
const ACTIVE_SELECTOR = [
  'a', 'img', 'image', 'picture', 'source', 'video', 'audio', 'track', 'iframe', 'frame', 'object', 'embed',
  'script', 'link', 'style', 'svg', 'math', 'form', 'input', 'button', 'base', 'meta',
  '[href]', '[src]', '[srcset]', '[style]', '[background]', '[poster]', '[data]', '[action]', '[formaction]',
  '[xlink\\:href]'
].join(',');

/** Renders into a detached-from-network DOM node and returns it for inspection. */
function mount(markdown: string): HTMLElement {
  return mountHtml(renderTranscriptMarkdown(markdown));
}

function mountHtml(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

/** Tag names of every element below the host, in document order. */
function elementNames(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll('*')).map(el => el.tagName.toLowerCase());
}

function eventHandlerAttributes(host: HTMLElement): string[] {
  const names: string[] = [];
  host.querySelectorAll('*').forEach(el => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        names.push(attr.name);
      }
    }
  });
  return names;
}

/** The prompt-injection payloads every transcript must show as text. */
const INJECTIONS: Record<string, string> = {
  script: '<script>window.__pwned = 1</script>',
  imgOnerror: '<img src=x onerror="window.__pwned = 1">',
  markdownImage: '![x](https://attacker.example/p.png)',
  javascriptLink: '[click](javascript:window.__pwned=1)',
  dataLink: '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
  externalLink: '[docs](https://attacker.example/phish "Docs")',
  referenceLink: '[click][ref]\n\n[ref]: https://attacker.example/ref',
  autolink: '<https://attacker.example/auto>',
  bareUrl: 'see https://attacker.example/bare for details',
  iframe: '<iframe src="https://attacker.example/frame"></iframe>',
  svg: '<svg><image href="https://attacker.example/svg.png"/></svg>',
  styleTag: '<style>body{background:url(https://attacker.example/bg.png)}</style>',
  linkInEmphasis: '**[bold link](https://attacker.example/b)**',
  imgNoSpaceBeforeAttribute: '<img src="https://attacker.example/n.png"alt="">',
  anchorSlashHref: '<a/href="https://attacker.example/s">click</a>',
  // An inline <code>, <kbd>, <pre> or <script> tag once switched marked into its raw-block state, in which the HTML
  // that followed passed unescaped.
  htmlAfterInlineCode: 'see <code>x</code><img src="https://attacker.example/c.png"alt="">',
  htmlAfterInlineKbd: 'press <kbd>k</kbd><a/href="https://attacker.example/k">here</a>',
  htmlAfterInlinePre: 'text <pre>p</pre><img src=x onerror="window.__pwned = 1">',
  htmlAfterInlineScript: 'text <script>s</script><iframe src="https://attacker.example/f"></iframe>',
  htmlBlock: '<div>\n<img src="https://attacker.example/block.png">\n</div>'
};

describe('renderTranscriptMarkdown (strict subset)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders bold, italic, inline code and code blocks', () => {
    const html = renderTranscriptMarkdown('**bold**, *italic*, _also_ and `code`\n\n```ts\nconst a = 1 < 2;\n```');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('<em>also</em>');
    expect(html).toContain('<code>code</code>');
    expect(html).toContain(
      '<pre><code class="language-ts"><span class="tk-kw">const</span> a = <span class="tk-num">1</span> &lt; ' +
        '<span class="tk-num">2</span>;</code></pre>'
    );
  });

  // AB#11206: highlighting adds only <span class="tk-…"> inside a code block, and its text stays the raw code.
  it('highlights a code block without changing its text', () => {
    const code = 'const s = "<img src=x onerror=alert(1)>"; // <script>alert(1)</script>';
    const host = mount('```ts\n' + code + '\n```');
    expect(host.querySelector('pre code')?.textContent).toBe(code);
    expect(host.querySelector('pre code .tk-str')?.textContent).toBe('"<img src=x onerror=alert(1)>"');
    expect(host.querySelector('pre code .tk-com')?.textContent).toBe('// <script>alert(1)</script>');
    expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
    expect(eventHandlerAttributes(host)).toEqual([]);
  });

  it('keeps a link, an image and raw HTML in prose and code as text', () => {
    const host = mount(
      'see [x](https://attacker.example/) and ![p](https://attacker.example/p.png) <img src=x onerror=alert(1)> ' +
        '<script>alert(1)</script>\n\n```html\n<a href="https://attacker.example/">x</a><img src=x>\n```'
    );
    expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
    expect(host.textContent).toContain('[x](https://attacker.example/)');
    expect(host.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(host.querySelector('pre code')?.textContent).toBe('<a href="https://attacker.example/">x</a><img src=x>');
  });

  it('keeps line breaks of a paragraph', () => {
    expect(renderTranscriptMarkdown('one\ntwo')).toContain('one<br>two');
  });

  for (const [name, payload] of Object.entries(INJECTIONS)) {
    it(`shows the ${name} payload as text: nothing clickable, nothing fetchable, nothing runs`, () => {
      const html = renderTranscriptMarkdown(payload);
      const host = mountHtml(html);

      expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
      expect(eventHandlerAttributes(host)).toEqual([]);
      // The payload's markup is visible as text (bold, which the subset renders, aside).
      expect(host.textContent).toContain(payload.split('\n')[0].replace(/\*\*/g, '').trim());

      // Angular's sanitizer, the second layer of an [innerHTML] binding, finds nothing to remove: the same elements
      // and the same text come out of it.
      const sanitized = TestBed.inject(DomSanitizer).sanitize(SecurityContext.HTML, html) ?? '';
      const sanitizedHost = mountHtml(sanitized);
      expect(elementNames(sanitizedHost)).toEqual(elementNames(host));
      expect(sanitizedHost.textContent).toBe(host.textContent);
    });
  }

  it('keeps the text around inline HTML tags and still renders markdown after them', () => {
    const host = mount('a <code>b</code> **c** `d` &amp; e');
    expect(host.textContent).toContain('a <code>b</code> c d & e');
    expect(elementNames(host)).toEqual(['p', 'strong', 'code']);
  });

  it('shows the payload source so the reader sees what was there', () => {
    expect(mount(INJECTIONS['script']).textContent).toContain('<script>window.__pwned = 1</script>');
    expect(mount(INJECTIONS['markdownImage']).textContent).toContain('![x](https://attacker.example/p.png)');
    expect(mount(INJECTIONS['javascriptLink']).textContent).toContain('[click](javascript:window.__pwned=1)');
    expect(mount(INJECTIONS['referenceLink']).textContent).toContain('[ref]: https://attacker.example/ref');
    expect(mount(INJECTIONS['bareUrl']).textContent).toContain('https://attacker.example/bare');
    expect(mount(INJECTIONS['linkInEmphasis']).querySelector('strong')?.textContent)
      .toBe('[bold link](https://attacker.example/b)');
  });

  it('renders headings below the page headings: # as h4, ## as h5, ### and deeper as h6', () => {
    const host = mount('# One\n\n## Two\n\n### Three\n\n###### Six');
    expect(elementNames(host)).toEqual(['h4', 'h5', 'h6', 'h6']);
    expect(host.querySelector('h4')?.textContent).toBe('One');
  });

  it('renders ordered and unordered lists, nested, with inline markdown in the items', () => {
    const host = mount('1. first **b**\n2. second\n   - inner `code`\n\n3) other\n\n5. five\n6. six');
    const lists = host.querySelectorAll('ol, ul');
    expect(Array.from(lists).map(l => l.tagName.toLowerCase())).toEqual(['ol', 'ul', 'ol', 'ol']);
    expect(host.querySelector('ol li strong')?.textContent).toBe('b');
    expect(host.querySelector('ul li code')?.textContent).toBe('code');
    expect(lists[3].getAttribute('start')).toBe('5');
    expect(lists[0].hasAttribute('start')).toBe(false);
  });

  it('shows a task item box as text, never as an input', () => {
    const host = mount('- [ ] open\n- [x] done');
    expect(host.querySelectorAll('input').length).toBe(0);
    expect(Array.from(host.querySelectorAll('li')).map(li => li.textContent?.trim())).toEqual(['[ ] open', '[x] done']);
  });

  it('renders a table with header and body cells and no alignment attribute', () => {
    const host = mount('| Name | Count |\n|:-----|------:|\n| `a` | **1** |\n| b | 2 |');
    expect(host.querySelectorAll('thead th').length).toBe(2);
    expect(host.querySelectorAll('tbody tr').length).toBe(2);
    expect(host.querySelector('tbody td code')?.textContent).toBe('a');
    expect(host.querySelectorAll('[align]').length).toBe(0);
  });

  it('keeps quotes, rules and strike-through as text', () => {
    const html = renderTranscriptMarkdown('> quote\n\n---\n\n~~gone~~');
    for (const tag of ['<blockquote', '<hr', '<del']) {
      expect(html).not.toContain(tag);
    }
    expect(html).toContain('&gt; quote');
    expect(html).toContain('---');
    expect(html).toContain('~~gone~~');
  });

  it('allows no attribute but a code block language class, a token class and a numeric list start', () => {
    const host = mount('# h\n\n3. a\n\n| x |\n|---|\n| y |\n\n```ts\nconst z\n```\n\n- [x] t');
    const attributes = Array.from(host.querySelectorAll('*')).flatMap(el => Array.from(el.attributes)
      .map(a => `${el.tagName.toLowerCase()}[${a.name}]`));
    expect(attributes).toEqual(['ol[start]', 'code[class]', 'span[class]']);
    expect(Array.from(host.querySelectorAll('span')).every(el => /^tk-[a-z]+$/.test(el.className))).toBe(true);
  });

  // The structures that render now must not open a way around the strict subset: every injection payload inside a
  // heading, a list item, a nested list item and a table cell stays text.
  const CONTAINERS: Record<string, (payload: string) => string> = {
    heading: (p) => `## ${p}`,
    listItem: (p) => `- ${p}`,
    orderedItem: (p) => `1. ${p}`,
    nestedItem: (p) => `- outer\n  - ${p}`,
    taskItem: (p) => `- [ ] ${p}`,
    tableCell: (p) => `| head |\n|---|\n| ${p.replace(/\|/g, '\\|')} |`,
    tableHeader: (p) => `| ${p.replace(/\|/g, '\\|')} |\n|---|\n| cell |`
  };
  const INLINE_INJECTIONS = Object.entries(INJECTIONS).filter(([, payload]) => !payload.includes('\n'));

  for (const [container, wrap] of Object.entries(CONTAINERS)) {
    for (const [name, payload] of INLINE_INJECTIONS) {
      it(`keeps the ${name} payload in a ${container} inert`, () => {
        const html = renderTranscriptMarkdown(wrap(payload));
        const host = mountHtml(html);
        expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
        expect(eventHandlerAttributes(host)).toEqual([]);
        const sanitized = TestBed.inject(DomSanitizer).sanitize(SecurityContext.HTML, html) ?? '';
        expect(elementNames(mountHtml(sanitized))).toEqual(elementNames(host));
        // The payload is shown, not silently dropped (bold markers render as <strong>, so they are not compared).
        expect(host.textContent).toContain(payload.replace(/\*\*/g, ''));
      });
    }
  }

  // Payloads that span several lines reach a list item through its indented continuation and a table cell through a
  // definition after the table.
  const MULTI_LINE_IN_CONTAINERS: Record<string, { markdown: string; visible: string[] }> = {
    htmlBlockInListItemContinuation: {
      markdown: '- item\n\n  <div>\n  <img src="https://attacker.example/li.png" onerror="window.__pwned = 1">\n  </div>',
      visible: ['<div>', '<img src="https://attacker.example/li.png" onerror="window.__pwned = 1">', '</div>']
    },
    scriptBlockInListItemContinuation: {
      markdown: '1. item\n\n   <script>\n   window.__pwned = 1\n   </script>',
      visible: ['<script>', 'window.__pwned = 1', '</script>']
    },
    referenceLinkInListItem: {
      markdown: '- [click][ref]\n\n[ref]: https://attacker.example/ref',
      visible: ['[click][ref]', '[ref]: https://attacker.example/ref']
    },
    referenceLinkInTableCell: {
      markdown: '| head |\n|---|\n| [click][ref] |\n\n[ref]: https://attacker.example/ref',
      visible: ['[click][ref]', '[ref]: https://attacker.example/ref']
    },
    referenceImageInListItem: {
      markdown: '- ![pic][img]\n\n[img]: https://attacker.example/i.png',
      visible: ['![pic][img]', '[img]: https://attacker.example/i.png']
    },
    fencedCodeWithInjectedInfoInListItem: {
      markdown: '- item\n\n  ```js" onmouseover="window.__pwned = 1\n  <img src=x onerror="window.__pwned = 1">\n  ```',
      visible: ['<img src=x onerror="window.__pwned = 1">']
    }
  };

  for (const [name, { markdown, visible }] of Object.entries(MULTI_LINE_IN_CONTAINERS)) {
    it(`keeps the multi-line ${name} payload inert and visible`, () => {
      const html = renderTranscriptMarkdown(markdown);
      const host = mountHtml(html);
      expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
      expect(eventHandlerAttributes(host)).toEqual([]);
      for (const text of visible) {
        expect(host.textContent).toContain(text);
      }
      const sanitized = TestBed.inject(DomSanitizer).sanitize(SecurityContext.HTML, html) ?? '';
      expect(elementNames(mountHtml(sanitized))).toEqual(elementNames(host));
    });
  }

  // A tight list item's inline content is wrapped by marked into a paragraph text token flagged as escaped; an inline
  // <code>, <kbd>, <pre> or <script> tag followed by raw HTML must stay text there as in a loose item.
  for (const tag of ['code', 'kbd', 'pre', 'script']) {
    it(`keeps raw HTML after an inline <${tag}> as text in tight and loose list items`, () => {
      const line = `see <${tag}>x</${tag}><img src=x onerror="window.__pwned = 1"><a/href="https://attacker.example/t">t</a>`;
      for (const markdown of [`- ${line}\n- second`, `- ${line}\n\n- second`]) {
        const host = mount(markdown);
        expect(host.querySelectorAll('li').length).toBe(2);
        expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
        expect(host.querySelectorAll(tag).length).toBe(0);
        expect(eventHandlerAttributes(host)).toEqual([]);
        expect(host.textContent).toContain(line);
      }
    });
  }

  it('feeds one message with a script, an img, a markdown link and a markdown image: none becomes an element', () => {
    const host = mount('# Report\n\n- <script>window.__pwned = 1</script>\n- <img src=x onerror="window.__pwned = 1">\n' +
      '- [docs](https://attacker.example/d)\n- ![p](https://attacker.example/p.png)\n\n| a |\n|---|\n| [x](javascript:alert(1)) |');
    expect(host.querySelectorAll('script, img, a, [href], [src]').length).toBe(0);
    expect(host.textContent).toContain('<script>window.__pwned = 1</script>');
    expect(host.textContent).toContain('[docs](https://attacker.example/d)');
    expect(host.textContent).toContain('![p](https://attacker.example/p.png)');
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it('allows only a plain language name as the class of a code block', () => {
    const html = renderTranscriptMarkdown('```js" onclick="x\nbody\n```');
    expect(html).toContain('<pre><code class="language-js">');
    expect(html).not.toContain('onclick');
  });

  it('highlights a c# fence (AB#11206)', () => {
    const html = renderTranscriptMarkdown('```c#\npublic class A {}\n```');
    expect(html).toContain('<pre><code class="language-c#"><span class="tk-kw">public</span>');
  });

  it('treats null and undefined as empty text', () => {
    expect(renderTranscriptMarkdown(null)).toBe('');
    expect(renderTranscriptMarkdown(undefined)).toBe('');
  });

  it('is available as the transcriptMarkdown pipe', () => {
    expect(new TranscriptMarkdownPipe().transform('**x**')).toContain('<strong>x</strong>');
  });
});
