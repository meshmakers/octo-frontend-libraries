import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TRANSCRIPT_COPY_FEEDBACK_MS, TranscriptMarkdownComponent } from './transcript-markdown.component';

const MARKDOWN = [
  '## Plan',
  '',
  'See [the docs](https://attacker.example/) and ![x](https://attacker.example/x.png) <img src=x onerror=alert(1)>',
  '',
  '```ts',
  'const a = "<script>alert(1)</script>"; // done',
  '```',
  '',
  '```',
  'plain & <b>text</b>',
  '```'
].join('\n');

describe('TranscriptMarkdownComponent (AB#11206)', () => {
  let fixture: ComponentFixture<TranscriptMarkdownComponent>;
  let element: HTMLElement;
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await TestBed.configureTestingModule({ imports: [TranscriptMarkdownComponent] }).compileComponents();
    fixture = TestBed.createComponent(TranscriptMarkdownComponent);
    fixture.componentRef.setInput('markdown', MARKDOWN);
    fixture.componentRef.setInput('copyLabel', 'Code kopieren');
    fixture.componentRef.setInput('copiedLabel', 'Kopiert');
    fixture.detectChanges();
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => vi.useRealTimers());

  function buttons(): HTMLButtonElement[] {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('button.mm-code-copy'));
  }

  it('renders the strict subset with highlighted code', () => {
    expect(element.querySelector('h5')?.textContent).toBe('Plan');
    expect(element.querySelector('pre code .tk-kw')?.textContent).toBe('const');
    expect(element.querySelector('pre code .tk-str')?.textContent).toBe('"<script>alert(1)</script>"');
  });

  it('keeps links, images and HTML of the content as text (I8)', () => {
    const content = element.querySelector('.mm-transcript-markdown')!;
    expect(content.querySelectorAll('a, img, script, iframe, [href], [src], [onerror]').length).toBe(0);
    expect(content.textContent).toContain('[the docs](https://attacker.example/)');
    expect(content.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('adds one keyboard-reachable copy button with tooltip and accessible name per code block', () => {
    const all = buttons();
    expect(all.length).toBe(2);
    for (const button of all) {
      expect(button.type).toBe('button');
      expect(button.getAttribute('title')).toBe('Code kopieren');
      expect(button.getAttribute('aria-label')).toBe('Code kopieren');
      expect(button.tabIndex).toBe(0);
      expect(button.querySelector('svg')).not.toBeNull();
      expect(button.parentElement?.classList.contains('mm-code-block')).toBe(true);
    }
  });

  it('copies the raw code of its block and says "Copied" for a while', async () => {
    vi.useFakeTimers();
    buttons()[1].click();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('plain & <b>text</b>');
    const button = buttons()[1];
    expect(button.classList.contains('mm-code-copy--copied')).toBe(true);
    expect(button.textContent).toContain('Kopiert');
    expect(button.getAttribute('aria-label')).toBe('Kopiert');
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toBe('Kopiert');

    vi.advanceTimersByTime(TRANSCRIPT_COPY_FEEDBACK_MS);
    fixture.detectChanges();
    expect(button.classList.contains('mm-code-copy--copied')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Code kopieren');
    expect(element.querySelector('[role="status"]')?.textContent).toBe('');
  });

  it('copies the highlighted block unchanged', async () => {
    buttons()[0].click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith('const a = "<script>alert(1)</script>"; // done');
  });

  it('decorates the code blocks of new content again', async () => {
    fixture.componentRef.setInput('markdown', '```json\n{"a": 1}\n```');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(buttons().length).toBe(1);
    expect(element.querySelector('pre code .tk-key')?.textContent).toBe('"a"');
  });

  it('shows no feedback when the clipboard refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    buttons()[0].click();
    await fixture.whenStable();
    expect(buttons()[0].classList.contains('mm-code-copy--copied')).toBe(false);
  });
});
