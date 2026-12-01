import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { CONFIGURATION_SERVICE } from '@meshmakers/octo-services';
import { TenantSwitcherComponent, ThemeModeService } from '@meshmakers/octo-ui';
import { BrandingDataSource } from '@meshmakers/octo-ui/branding';
import { AuthorizeService } from '@meshmakers/shared-auth';
import { BreadCrumbData, BreadCrumbService } from '@meshmakers/shared-services';
import { messagesFromTranslate } from '@meshmakers/shared-ui';
import {
  ShellNavNode,
  ShellNavigationService,
  ShellRailComponent,
  ShellThemePreference,
  ShellTopBarComponent,
  ShellUser,
  SpaceHeaderService,
  SpaceShellComponent,
  isAreaCrumb,
  shellBreadcrumbs,
} from '@meshmakers/shared-ui/shell';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonComponent } from '@progress/kendo-angular-buttons';
import { DialogContainerDirective, WindowContainerDirective } from '@progress/kendo-angular-dialog';
import { BreadCrumbComponent, BreadCrumbItem } from '@progress/kendo-angular-navigation';
import { filter, map } from 'rxjs/operators';
import { VERSION } from '../environments/currentVersion';
import { AppLanguageService } from './i18n/app-language.service';
import { SHELL_MESSAGE_KEYS } from './i18n/shell-messages.i18n';
import { AppConfigurationService } from './services/configuration.service';
import { StatusPanelComponent } from './status/status-panel.component';

/**
 * The page frame of the demo / data app: the shell of the Meshmakers App and the Refinery Studio
 * (`@meshmakers/shared-ui/shell`): top bar with brand, tenant and avatar menu, the rail and the
 * space header with the breadcrumb. The navigation is `MyCommandSettingsService` (one area "Data"
 * in data-app mode, "Demos" otherwise). A platform that cannot be reached shows the connection-error
 * panel instead of the shell; a tenant the user may not open shows the no-access panel.
 */
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    TranslatePipe,
    ButtonComponent,
    BreadCrumbComponent,
    DialogContainerDirective,
    WindowContainerDirective,
    ShellTopBarComponent,
    ShellRailComponent,
    SpaceShellComponent,
    TenantSwitcherComponent,
    StatusPanelComponent,
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly breadCrumbService = inject(BreadCrumbService);
  private readonly brandingDataSource = inject(BrandingDataSource);
  private readonly themeMode = inject(ThemeModeService);
  private readonly configuration = inject(CONFIGURATION_SERVICE) as AppConfigurationService;
  protected readonly authorizeService = inject(AuthorizeService);
  protected readonly language = inject(AppLanguageService);
  protected readonly nav = inject(ShellNavigationService);
  protected readonly spaceHeader = inject(SpaceHeaderService);

  protected readonly version = VERSION.version;
  protected readonly connectionError = this.configuration.connectionError;
  /** Data-app mode: one tenant, no tenant switcher, no demo pages. */
  protected readonly dataApp = computed(() => this.configuration.defaultTenant !== null);

  private readonly t = (key: string): string => this.translate.instant(key) as string;

  protected readonly shellMessages = computed(() => {
    this.language.lang();
    return messagesFromTranslate(SHELL_MESSAGE_KEYS, this.t);
  });

  /** "OctoMesh Data", or the tenant's branding name when it set one. */
  protected readonly brandName = computed(() => this.brandingDataSource.branding().appName);

  private readonly activeUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly tenantId = computed(() => {
    this.activeUrl();
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (route) {
      const tenantId = route.params['tenantId'] as string | undefined;
      if (tenantId) {
        return tenantId;
      }
      route = route.firstChild;
    }
    return null;
  });

  /** The token names the tenants the user may open, and this one is not among them. */
  protected readonly isTenantDenied = computed(() => {
    const tenantId = this.tenantId();
    const allowed = this.authorizeService.allowedTenants();
    return (
      !!tenantId &&
      this.authorizeService.isAuthenticated() &&
      allowed.length > 0 &&
      !allowed.some((t) => t.toLowerCase() === tenantId.toLowerCase())
    );
  });

  protected readonly inTenant = computed(
    () => !!this.tenantId() && this.authorizeService.isAuthenticated() && !this.isTenantDenied(),
  );
  protected readonly showRail = computed(
    () => this.inTenant() && this.nav.topAreas().length + this.nav.bottomAreas().length > 0,
  );
  protected readonly showSpaceShell = computed(() => this.inTenant() && this.nav.activeArea() !== null);

  protected readonly shellUser = computed<ShellUser | null>(() => {
    const user = this.authorizeService.user();
    if (!user) {
      return null;
    }
    const issuer = this.authorizeService.issuer();
    const tokenTenant = this.authorizeService.tokenTenantId();
    return {
      initials: this.authorizeService.userInitials() ?? '',
      displayName: this.authorizeService.displayName(),
      userName: user.name,
      profileUri: issuer && tokenTenant ? `${issuer}${tokenTenant}/manage` : null,
    };
  });
  protected readonly theme = computed<ShellThemePreference>(() => this.themeMode.preference());

  private readonly routeCrumbs = toSignal(
    this.breadCrumbService.breadCrumbItems.pipe(map((items) => [...items])),
    { initialValue: [] as BreadCrumbData[] },
  );

  /**
   * The breadcrumb of the space header. Route labels may be translation keys (data app); the area
   * comes first. A trail that only repeats the space title is left out.
   */
  protected readonly crumbs = computed(() => {
    this.language.lang();
    const translated = this.routeCrumbs().map((item) => ({
      ...item,
      text: item.text ? this.t(item.text) : item.text,
      title: item.title ? this.t(item.title) : item.title,
    }));
    const area = this.nav.activeArea();
    const crumbs = shellBreadcrumbs(translated, area);
    return AppComponent.beyondArea(crumbs, area) ? crumbs : [];
  });

  constructor() {
    // Branding (its name in the top bar) is tenant data: load it once signed in, per tenant.
    let lastBrandingTenant: string | null = null;
    effect(() => {
      const tenantId = this.tenantId();
      if (this.authorizeService.isAuthenticated() && tenantId && tenantId !== lastBrandingTenant) {
        lastBrandingTenant = tenantId;
        this.brandingDataSource.load().catch((error) => console.error('[AppComponent] Branding load failed', error));
      }
    });
  }

  /** True when the trail says more than the space title (area crumb plus at least one more). */
  static beyondArea(crumbs: readonly BreadCrumbData[], area: ShellNavNode | null): boolean {
    if (crumbs.length === 0) {
      return false;
    }
    if (!area) {
      return true;
    }
    const [first, ...rest] = crumbs;
    const startsWithArea =
      isAreaCrumb(first) || (first.text ?? '').trim().toLowerCase() === area.text.trim().toLowerCase();
    return (startsWithArea ? rest : crumbs).length > 0;
  }

  protected onSignIn(): void {
    this.authorizeService.login(this.tenantId() ?? undefined);
  }

  protected onSignOut(): void {
    this.authorizeService.logout();
  }

  protected onThemeChange(theme: ShellThemePreference): void {
    this.themeMode.setPreference(theme);
  }

  protected onLanguageChange(code: string): void {
    this.language.change(code);
  }

  protected onTenantSelected(tenantId: string): void {
    void this.router.navigate(['/', tenantId]);
  }

  protected onRetryConnection(): void {
    window.location.reload();
  }

  protected onBreadCrumbItemClick(item: BreadCrumbItem): void {
    if (isAreaCrumb(item)) {
      const area = [...this.nav.topAreas(), ...this.nav.bottomAreas()].find((a) => a.id === item.areaId);
      if (area) {
        void this.nav.openArea(area);
      }
      return;
    }
    const url = (item as BreadCrumbData).url;
    if (url) {
      void this.router.navigate(url.split('/'), { relativeTo: this.activatedRoute.firstChild });
    }
  }
}
