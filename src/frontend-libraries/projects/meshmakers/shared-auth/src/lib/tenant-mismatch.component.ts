import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthorizeService } from './authorize.service';
import {
  DEFAULT_TENANT_MISMATCH_MESSAGES,
  TENANT_MISMATCH_MESSAGES,
  TenantMismatchMessages,
  formatSharedAuthMessage,
  resolveSharedAuthMessages,
} from './shared-auth-messages';

/**
 * Blocking screen shown when the signed-in token belongs to another tenant than the route
 * (AB#6731). Hosts register it on `/:tenantId/tenant-mismatch` ({@link TENANT_MISMATCH_PATH});
 * `authorizeGuard` redirects there when the tenant switch did not complete. It never loads
 * tenant data.
 *
 * - First visit: offers a user-initiated "Sign in to <route tenant>" (one fresh authorization-code
 *   flow, see {@link AuthorizeService.retryTenantSignIn}).
 * - After that retry the mismatch is final: "not a member, contact your administrator" and only
 *   the way back to a usable tenant remains. There is never an automatic redirect.
 *
 * Texts: {@link TENANT_MISMATCH_MESSAGES} (host language), English by default.
 */
@Component({
  selector: 'mm-tenant-mismatch',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-tenant-mismatch">
      <section class="mm-tenant-mismatch__panel" aria-labelledby="mm-tenant-mismatch-title">
        @let m = texts();
        <span class="mm-tenant-mismatch__chip">{{ m.accessDeniedChip }}</span>
        <h1 id="mm-tenant-mismatch-title">{{ format(m.title, routeTenantId()) }}</h1>
        @if (retried()) {
          @let notMember = tenantParts(m.notMember);
          <p>
            {{ signedInAs() }} {{ notMember[0] }}<code>{{ routeTenantId() }}</code>{{ notMember[1] }}
          </p>
        } @else {
          @let notUsable = tenantParts(m.sessionNotUsable);
          <p>
            {{ signedInAs() }} {{ notUsable[0] }}<code>{{ routeTenantId() }}</code>{{ notUsable[1] }}
          </p>
          <button #signInButton type="button" class="k-button k-button-solid k-button-solid-primary" (click)="signIn()">
            {{ format(m.signIn, routeTenantId()) }}
          </button>
        }
        @if (tokenTenantId(); as current) {
          <a class="mm-tenant-mismatch__link" [routerLink]="['/', current]">{{ format(m.backTo, current) }}</a>
        }
        @if (otherTenants().length === 0 && retried()) {
          <p class="mm-tenant-mismatch__hint">{{ m.noOtherTenants }}</p>
        }
        @if (otherTenants().length > 0) {
          <div class="mm-tenant-mismatch__tenants">
            <span>{{ m.allowedTenants }}</span>
            @for (tenant of otherTenants(); track tenant) {
              <a class="mm-tenant-mismatch__link" [routerLink]="['/', tenant]">{{ tenant }}</a>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    :host { display: flex; flex: 1; width: 100%; }
    .mm-tenant-mismatch { display: grid; place-items: center; flex: 1; padding: 2rem 1rem;
      background: var(--kendo-color-app-surface); color: var(--kendo-color-on-app-surface); }
    .mm-tenant-mismatch__panel { display: grid; justify-items: start; gap: 0.75rem; width: min(480px, 100%);
      padding: 1.5rem; background: var(--kendo-color-surface); border: 1px solid var(--kendo-color-border);
      border-radius: var(--kendo-border-radius-md, 4px); }
    h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
    .mm-tenant-mismatch__chip { display: inline-flex; align-items: center; height: 20px; padding: 0 7px;
      border-radius: 2px; font-size: 0.71875rem; font-weight: 500; color: var(--kendo-color-error);
      background: color-mix(in srgb, var(--kendo-color-error) 15%, transparent); }
    .mm-tenant-mismatch__hint { color: var(--kendo-color-subtle); }
    p { margin: 0; }
    code { font-family: var(--kendo-font-family-monospace, monospace); }
    .mm-tenant-mismatch__tenants { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .mm-tenant-mismatch__link { color: var(--kendo-color-primary); }
  `
})
export class TenantMismatchComponent {
  private readonly authorizeService = inject(AuthorizeService);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(TENANT_MISMATCH_MESSAGES, { optional: true });

  protected readonly routeTenantId = computed(() => this.route.snapshot.paramMap.get('tenantId') ?? '');
  protected readonly tokenTenantId = this.authorizeService.tokenTenantId;
  protected readonly signInButton = viewChild<ElementRef<HTMLButtonElement>>('signInButton');
  protected signedInAs(): string {
    const current = this.tokenTenantId();
    const m = this.texts();
    return current ? this.format(m.signedInTo, current) : m.signedInElsewhere;
  }
  protected readonly retried = computed(() => this.authorizeService.isTenantSignInRetried(this.routeTenantId()));
  protected readonly otherTenants = computed(() =>
    this.authorizeService
      .allowedTenants()
      .filter(t => t.toLowerCase() !== (this.tokenTenantId() ?? '').toLowerCase()));

  constructor() {
    // The primary action gets keyboard focus when it is offered.
    effect(() => this.signInButton()?.nativeElement.focus());
  }

  /**
   * The texts in the host language. A method on purpose, not a `computed`: a host source with
   * getters (`liveMessages`) is read again on every render; a signal source is tracked by the template.
   */
  protected texts(): Required<TenantMismatchMessages> {
    return resolveSharedAuthMessages<TenantMismatchMessages>(this.messages, DEFAULT_TENANT_MISMATCH_MESSAGES);
  }

  protected format(text: string, tenant: string): string {
    return formatSharedAuthMessage(text, { tenant });
  }

  /** The text before and after `{tenant}`, so the template renders the tenant id as `<code>`. */
  protected tenantParts(text: string): [string, string] {
    const at = text.indexOf('{tenant}');
    return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + '{tenant}'.length)];
  }

  protected signIn(): void {
    const tenantId = this.routeTenantId();
    this.authorizeService.retryTenantSignIn(tenantId, `${window.location.origin}/${tenantId}`);
  }
}
