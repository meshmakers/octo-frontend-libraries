import { Injectable, Signal, inject } from '@angular/core';
import { AssetRepoService, CONFIGURATION_SERVICE, TenantFeaturesStatus } from '@meshmakers/octo-services';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitContextService } from '../../cockpit-context.service';
import { COCKPIT_ROLES } from '../../cockpit-host';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { AttentionContext, AttentionFinding, AttentionProvider, nameList } from '../attention.models';

/**
 * An unconfigured optional service is an empty URL; older platform-services answered `/` (same
 * rule as the Studio's Tenant Features panel).
 */
export function isServiceConfigured(url: string | undefined | null): boolean {
  return !!url && url !== '/';
}

/** Capabilities switched on for the tenant whose service is not part of this installation. */
export function enabledButNotInstalled(
  status: TenantFeaturesStatus | null,
  config: { reportingServices?: string | null; aiServices?: string | null } | undefined
): string[] {
  if (!status) {
    return [];
  }
  const names: string[] = [];
  if (status.reporting?.tenantEnabled && !isServiceConfigured(config?.reportingServices)) {
    names.push('Reporting');
  }
  if (status.aiServices?.tenantEnabled && !isServiceConfigured(config?.aiServices)) {
    names.push('AI Services');
  }
  if (status.streamData?.tenantEnabled && status.streamData.instanceEnabled === false) {
    names.push('Stream Data');
  }
  return names;
}

/**
 * A capability enabled for the tenant whose service is not installed: the tenant delete/detach
 * guard keeps refusing (AB#4255). One REST call — the aggregate feature status (AB#4884). Links
 * to the tenant settings, so it needs TenantManagement.
 */
@Injectable()
export class FeaturesNotInstalledAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  private readonly assetRepoService = inject(AssetRepoService);
  private readonly configurationService = inject(CONFIGURATION_SERVICE, { optional: true });

  readonly id = 'features-not-installed';
  private readonly m: Signal<Required<CockpitWidgetMessages>>;

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionFeaturesLabel;
  }

  get description(): string {
    return this.m().attentionFeaturesDescription;
  }

  isVisible(): Promise<boolean> {
    return this.context.allows([COCKPIT_ROLES.TenantManagement]);
  }

  load(context: AttentionContext): Observable<AttentionFinding[]> {
    const m = this.m;
    return from(this.assetRepoService.getTenantFeaturesStatus(context.tenantId)).pipe(map(status => {
      const names = enabledButNotInstalled(status, this.configurationService?.config);
      if (names.length === 0) {
        return [];
      }
      return [{
        id: this.id,
        severity: 'info',
        get title() { return fmt(m().attentionFeaturesTitle, { list: nameList(names, names.length, names.length, m()) }); },
        get text() { return m().attentionFeaturesText; },
        links: [{ get label() { return m().attentionFeaturesLink; }, target: { kind: 'tenantSettings' } }]
      }];
    }));
  }
}
