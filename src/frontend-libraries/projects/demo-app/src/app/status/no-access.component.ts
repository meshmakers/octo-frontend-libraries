import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthorizeService } from '@meshmakers/shared-auth';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonComponent } from '@progress/kendo-angular-buttons';
import { StatusPanelComponent } from './status-panel.component';

/**
 * The data app's no-access page (`/:tenantId/tenant-mismatch`): the session belongs to another
 * tenant and the switch did not complete. Offers one fresh sign-in to this tenant, then only Sign
 * out (the data app has no other tenant to go to). It never loads tenant data.
 */
@Component({
  selector: 'app-no-access',
  imports: [StatusPanelComponent, TranslatePipe, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-status-panel
      titleId="no-access-title"
      [chip]="'STATUS.NO_ACCESS.CHIP' | translate"
      [heading]="'STATUS.NO_ACCESS.TITLE' | translate"
      [message]="'STATUS.NO_ACCESS.MESSAGE' | translate: { tenant: tenantId() }"
      [hint]="'STATUS.NO_ACCESS.HINT' | translate"
    >
      @if (!retried()) {
        <button kendoButton themeColor="primary" (click)="signIn()">
          {{ 'STATUS.NO_ACCESS.SIGN_IN_AGAIN' | translate }}
        </button>
      }
      <button kendoButton (click)="signOut()">{{ 'SHELL.MESSAGES.SIGN_OUT' | translate }}</button>
    </app-status-panel>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      min-height: 100%;
    }
  `,
})
export class NoAccessComponent {
  private readonly authorizeService = inject(AuthorizeService);
  private readonly route = inject(ActivatedRoute);

  protected readonly tenantId = computed(() => this.route.snapshot.paramMap.get('tenantId') ?? '');
  protected readonly retried = computed(() => this.authorizeService.isTenantSignInRetried(this.tenantId()));

  protected signIn(): void {
    const tenantId = this.tenantId();
    this.authorizeService.retryTenantSignIn(tenantId, `${window.location.origin}/${tenantId}`);
  }

  protected signOut(): void {
    this.authorizeService.logout();
  }
}
