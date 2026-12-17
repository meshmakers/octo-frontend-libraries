import { HIGHLIGHT_MAX_LENGTH, highlightCode, highlightLanguage } from './transcript-highlight';

/** The text content and the token spans of highlighted code, read back through the DOM. */
function parse(html: string): { text: string; tokens: [string, string][] } {
  const host = document.createElement('code');
  host.innerHTML = html;
  const tokens = Array.from(host.querySelectorAll('span')).map(
    (s) => [s.className.replace(/^tk-/, ''), s.textContent ?? ''] as [string, string]
  );
  return { text: host.textContent ?? '', tokens };
}

function tokensOf(code: string, lang: string): [string, string][] {
  const { text, tokens } = parse(highlightCode(code, lang));
  expect(text).toBe(code);
  return tokens;
}

describe('highlightCode (AB#11206)', () => {
  it('knows the fence names of the required languages and their aliases', () => {
    for (const [lang, expected] of [
      ['ts', 'ts'],
      ['TypeScript', 'ts'],
      ['js', 'ts'],
      ['javascript', 'ts'],
      ['json', 'json'],
      ['yaml', 'yaml'],
      ['yml', 'yaml'],
      ['bash', 'bash'],
      ['sh', 'bash'],
      ['csharp', 'csharp'],
      ['cs', 'csharp'],
      ['html', 'html'],
      ['xml', 'html'],
      ['scss', 'scss'],
      ['css', 'scss']
    ]) {
      expect(highlightLanguage(lang), lang).toBe(expected);
    }
    expect(highlightLanguage('cobol')).toBeNull();
    expect(highlightLanguage(undefined)).toBeNull();
  });

  it('highlights TypeScript keywords, strings, comments and numbers, not keywords inside words', () => {
    const tokens = tokensOf("const classic = 'a'; // note\nreturn newValue + 42;", 'ts');
    expect(tokens).toEqual([
      ['kw', 'const'],
      ['str', "'a'"],
      ['com', '// note'],
      ['kw', 'return'],
      ['num', '42']
    ]);
  });

  it('tells JSON keys from string values', () => {
    expect(tokensOf('{"name": "x", "n": 1.5, "ok": true, "v": null}', 'json')).toEqual([
      ['key', '"name"'],
      ['str', '"x"'],
      ['key', '"n"'],
      ['num', '1.5'],
      ['key', '"ok"'],
      ['num', 'true'],
      ['key', '"v"'],
      ['num', 'null']
    ]);
  });

  it('highlights YAML keys, comments and scalars', () => {
    expect(tokensOf('# c\nname: "x"\nreplicas: 3\nenabled: true', 'yaml')).toEqual([
      ['com', '# c'],
      ['key', 'name'],
      ['str', '"x"'],
      ['key', 'replicas'],
      ['num', '3'],
      ['key', 'enabled'],
      ['num', 'true']
    ]);
  });

  it('highlights bash variables, strings, keywords, options and comments', () => {
    expect(tokensOf('if [ -n "$A" ]; then echo $HOME --flag; fi # done', 'bash')).toEqual([
      ['kw', 'if'],
      ['key', '-n'],
      ['str', '"$A"'],
      ['kw', 'then'],
      ['var', '$HOME'],
      ['key', '--flag'],
      ['kw', 'fi'],
      ['com', '# done']
    ]);
  });

  it('highlights C# keywords, verbatim strings and numbers', () => {
    expect(tokensOf('public int X => @"a\\b".Length + 2m;', 'csharp')).toEqual([
      ['kw', 'public'],
      ['kw', 'int'],
      ['str', '@"a\\b"'],
      ['num', '2m']
    ]);
  });

  it('highlights HTML tags, attributes and comments', () => {
    expect(tokensOf('<!-- c --><div class="a">x</div>', 'html')).toEqual([
      ['com', '<!-- c -->'],
      ['tag', '<div'],
      ['key', 'class'],
      ['str', '"a"'],
      ['tag', '>'],
      ['tag', '</div'],
      ['tag', '>']
    ]);
  });

  it('highlights SCSS variables, properties, at-rules and values', () => {
    expect(tokensOf('@use "x";\n$gap: 4px;\n.a { color: #fff; }', 'scss')).toEqual([
      ['tag', '@use'],
      ['str', '"x"'],
      ['var', '$gap'],
      ['num', '4px'],
      ['key', 'color'],
      ['num', '#fff']
    ]);
  });

  it('leaves very long code unhighlighted, escaped and unchanged', () => {
    const code = 'a.'.repeat(HIGHLIGHT_MAX_LENGTH / 2) + '<b>';
    const html = highlightCode(code, 'yaml');
    expect(html).not.toContain('<span');
    expect(parse(html).text).toBe(code);
  });

  it('escapes the code of an unknown language and adds no span', () => {
    const html = highlightCode('<b onclick="x">&</b>', 'cobol');
    expect(html).toBe('&lt;b onclick=&quot;x&quot;&gt;&amp;&lt;/b&gt;');
  });

  it('never lets markup out of the code, whatever the language', () => {
    const payload = '"<img src=x onerror=alert(1)>" <script>alert(1)</script> `${"<iframe>"}` <!-- --> */';
    for (const lang of ['ts', 'json', 'yaml', 'bash', 'csharp', 'html', 'scss', 'none']) {
      const host = document.createElement('code');
      host.innerHTML = highlightCode(payload, lang);
      expect(host.textContent, lang).toBe(payload);
      const names = Array.from(host.querySelectorAll('*')).map((e) => e.tagName.toLowerCase());
      expect(names.every((n) => n === 'span'), lang).toBe(true);
      const attrs = Array.from(host.querySelectorAll('*')).flatMap((e) => Array.from(e.attributes).map((a) => a.name));
      expect(attrs.every((a) => a === 'class'), lang).toBe(true);
    }
  });
});
