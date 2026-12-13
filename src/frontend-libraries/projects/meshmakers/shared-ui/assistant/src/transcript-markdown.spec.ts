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
  const host = document.createElement('div');
  host.innerHTML = renderTranscriptMarkdown(markdown);
  document.body.appendChild(host);
  return host;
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
  linkInEmphasis: '**[bold link](https://attacker.example/b)**'
};

describe('renderTranscriptMarkdown (strict subset)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete (window as unknown as Record<string, unknown>)['__pwned'];
  });

  it('renders bold, italic, inline code and code blocks', () => {
    const html = renderTranscriptMarkdown('**bold**, *italic*, _also_ and `code`\n\n```ts\nconst a = 1 < 2;\n```');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('<em>also</em>');
    expect(html).toContain('<code>code</code>');
    expect(html).toContain('<pre><code class="language-ts">const a = 1 &lt; 2;</code></pre>');
  });

  it('keeps line breaks of a paragraph', () => {
    expect(renderTranscriptMarkdown('one\ntwo')).toContain('one<br>two');
  });

  for (const [name, payload] of Object.entries(INJECTIONS)) {
    it(`shows the ${name} payload as text: nothing clickable, nothing fetchable, nothing runs`, () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const host = mount(payload);

      expect(host.querySelectorAll(ACTIVE_SELECTOR).length).toBe(0);
      expect(eventHandlerAttributes(host)).toEqual([]);
      expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  }

  it('shows the payload source so the reader sees what was there', () => {
    expect(mount(INJECTIONS['script']).textContent).toContain('<script>window.__pwned = 1</script>');
    expect(mount(INJECTIONS['markdownImage']).textContent).toContain('![x](https://attacker.example/p.png)');
    expect(mount(INJECTIONS['javascriptLink']).textContent).toContain('[click](javascript:window.__pwned=1)');
    expect(mount(INJECTIONS['referenceLink']).textContent).toContain('[ref]: https://attacker.example/ref');
    expect(mount(INJECTIONS['bareUrl']).textContent).toContain('https://attacker.example/bare');
    expect(mount(INJECTIONS['linkInEmphasis']).querySelector('strong')?.textContent)
      .toBe('[bold link](https://attacker.example/b)');
  });

  it('shows headings, lists, quotes, tables, rules and strike-through as text', () => {
    const html = renderTranscriptMarkdown('# Title\n\n- a\n- b\n\n> quote\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n---\n\n~~gone~~');
    for (const tag of ['<h1', '<ul', '<li', '<blockquote', '<table', '<hr', '<del']) {
      expect(html).not.toContain(tag);
    }
    expect(html).toContain('# Title');
    expect(html).toContain('- a');
    expect(html).toContain('&gt; quote');
    expect(html).toContain('~~gone~~');
  });

  it('allows only a plain language name as the class of a code block', () => {
    const html = renderTranscriptMarkdown('```js" onclick="x\nbody\n```');
    expect(html).toContain('<pre><code class="language-js">');
    expect(html).not.toContain('onclick');
  });

  it('treats null and undefined as empty text', () => {
    expect(renderTranscriptMarkdown(null)).toBe('');
    expect(renderTranscriptMarkdown(undefined)).toBe('');
  });

  it('is available as the transcriptMarkdown pipe', () => {
    expect(new TranscriptMarkdownPipe().transform('**x**')).toContain('<strong>x</strong>');
  });
});
