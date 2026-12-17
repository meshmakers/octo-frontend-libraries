import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  Renderer2,
  signal,
  viewChild,
  ViewEncapsulation
} from '@angular/core';
import { checkIcon, copyIcon, SVGIcon } from '@progress/kendo-svg-icons';
import { renderTranscriptMarkdown } from './transcript-markdown';

/** How long a copy button says "Copied" before it returns to its label (ms). */
export const TRANSCRIPT_COPY_FEEDBACK_MS = 2000;

/**
 * Untrusted transcript markdown, rendered with the strict subset of {@link renderTranscriptMarkdown} (links, images
 * and HTML stay text, I8), with highlighted fenced code blocks and a copy button on each of them (AB#11206):
 *
 * ```html
 * <mm-transcript-markdown [markdown]="entry.content" [copyLabel]="'Copy code'" [copiedLabel]="'Copied'" />
 * ```
 *
 * The button is a real `<button>` the component adds next to each code block after rendering - never part of the
 * rendered markdown, which still contains no interactive element. It copies the block's raw code (the text content of
 * its `<code>`, which highlighting does not change), says `copiedLabel` for {@link TRANSCRIPT_COPY_FEEDBACK_MS} and
 * announces it in a polite live region. Colours come from the theme tokens only; text sizes are relative (`em`), so
 * the host's font size scales prose, code and the button together.
 */
@Component({
  selector: 'mm-transcript-markdown',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `<div #content class="mm-transcript-markdown" [innerHTML]="html()" (click)="onClick($event)"></div>
    <span class="mm-transcript-markdown__status" role="status" aria-live="polite">{{ announcement() }}</span>`,
  styleUrl: './transcript-markdown.component.scss'
})
export class TranscriptMarkdownComponent {
  private readonly renderer = inject(Renderer2);
  private readonly destroyRef = inject(DestroyRef);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  /** The markdown to render (null and undefined render nothing). */
  readonly markdown = input<string | null | undefined>('');
  /** Tooltip and accessible name of the copy button. */
  readonly copyLabel = input('Copy code');
  /** What the copy button says, and the live region announces, after a successful copy. */
  readonly copiedLabel = input('Copied');

  protected readonly html = computed(() => renderTranscriptMarkdown(this.markdown()));
  protected readonly announcement = signal('');

  constructor() {
    afterRenderEffect(() => {
      this.html();
      this.decorate(this.copyLabel());
    });
    this.destroyRef.onDestroy(() => this.timers.forEach((t) => clearTimeout(t)));
  }

  /** Puts every code block not yet decorated in a wrapper with a copy button; refreshes the label of the others. */
  private decorate(label: string): void {
    const root = this.content().nativeElement;
    for (const pre of Array.from(root.querySelectorAll('pre'))) {
      const parent = pre.parentElement;
      if (parent?.classList.contains('mm-code-block')) {
        const button = parent.querySelector<HTMLElement>(':scope > .mm-code-copy');
        if (button && !this.timers.has(button)) {
          this.label(button, label, false);
        }
        continue;
      }
      const block = this.renderer.createElement('div') as HTMLElement;
      this.renderer.addClass(block, 'mm-code-block');
      this.renderer.insertBefore(pre.parentNode, block, pre);
      this.renderer.appendChild(block, pre);
      const button = this.renderer.createElement('button') as HTMLElement;
      this.renderer.setAttribute(button, 'type', 'button');
      this.renderer.addClass(button, 'mm-code-copy');
      this.renderer.setAttribute(button, 'data-action', 'copy-code');
      this.label(button, label, false);
      this.renderer.appendChild(block, button);
    }
  }

  /** Sets icon, tooltip and accessible name of a copy button (`copied`: the feedback state). */
  private label(button: HTMLElement, text: string, copied: boolean): void {
    this.renderer.setAttribute(button, 'aria-label', text);
    this.renderer.setAttribute(button, 'title', text);
    if (copied) {
      this.renderer.addClass(button, 'mm-code-copy--copied');
    } else {
      this.renderer.removeClass(button, 'mm-code-copy--copied');
    }
    while (button.firstChild) {
      this.renderer.removeChild(button, button.firstChild);
    }
    this.renderer.appendChild(button, this.icon(copied ? checkIcon : copyIcon));
    if (copied) {
      const span = this.renderer.createElement('span') as HTMLElement;
      this.renderer.appendChild(span, this.renderer.createText(text));
      this.renderer.appendChild(button, span);
    }
  }

  /** A Kendo SVG icon (a static constant of the icon package, never transcript content). */
  private icon(icon: SVGIcon): SVGElement {
    const svg = this.renderer.createElement('svg', 'svg') as SVGElement;
    this.renderer.setAttribute(svg, 'viewBox', icon.viewBox);
    this.renderer.setAttribute(svg, 'aria-hidden', 'true');
    this.renderer.setAttribute(svg, 'focusable', 'false');
    this.renderer.setProperty(svg, 'innerHTML', icon.content);
    return svg;
  }

  protected onClick(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLElement>('.mm-code-copy');
    if (!button) {
      return;
    }
    const code = button.parentElement?.querySelector('pre')?.textContent ?? '';
    void this.copy(button, code);
  }

  private async copy(button: HTMLElement, code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    const copied = this.copiedLabel();
    clearTimeout(this.timers.get(button));
    this.label(button, copied, true);
    this.announcement.set(copied);
    this.timers.set(
      button,
      setTimeout(() => {
        this.timers.delete(button);
        this.label(button, this.copyLabel(), false);
        this.announcement.set('');
      }, TRANSCRIPT_COPY_FEEDBACK_MS)
    );
  }
}
