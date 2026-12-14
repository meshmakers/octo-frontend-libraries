import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { RuntimeBrowserComponent } from './runtime-browser.component';
import {
  RuntimeBrowserMessages,
} from './runtime-browser.model';
import { RUNTIME_BROWSER_MESSAGES } from './runtime-browser.tokens';

/**
 * Page component that wraps RuntimeBrowserComponent with optional message override.
 * Use RUNTIME_BROWSER_MESSAGES token to provide custom/translated messages at route level.
 */
@Component({
  selector: 'mm-runtime-browser-page',
  standalone: true,
  imports: [RuntimeBrowserComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<mm-runtime-browser [messages]="messages" />`,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
        width: 100%;
      }
    `,
  ],
})
export class RuntimeBrowserPageComponent {
  private readonly injectedMessages = inject(RUNTIME_BROWSER_MESSAGES, {
    optional: true,
  });

  /**
   * Only the route's overrides: `mm-runtime-browser` resolves the rest from the host's translation
   * (`MM_TRANSLATE`) and the English defaults. Passing the full English defaults here would
   * hide the translation.
   */
  protected readonly messages: Partial<RuntimeBrowserMessages> = this.injectedMessages ?? {};
}
