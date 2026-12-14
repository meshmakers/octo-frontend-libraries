import { Injectable, Injector, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitContextService } from '../../cockpit-context.service';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { CockpitServiceHealthService } from '../../data/cockpit-service-health.service';
import { serviceStateText } from '../../kpi/cockpit-kpi';
import { AttentionContext, AttentionFinding, AttentionProvider } from '../attention.models';

/**
 * Platform services whose health check is not Healthy (system cockpit, AB#5558): one finding per
 * service — unhealthy or not answering is an error, degraded a warning — linking to the service's
 * health details. The services serve the whole installation, so the check runs on the system
 * tenant only (tenant cockpits are unchanged). Shares its requests with the "Services healthy" KPI.
 */
@Injectable()
export class ServicesHealthAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  /** Resolved on first load: hosts and tests that never run the check need no data providers. */
  private readonly injector = inject(Injector);
  private readonly m: Signal<Required<CockpitWidgetMessages>>;

  readonly id = 'services-unhealthy';

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionServicesLabel;
  }

  get description(): string {
    return this.m().attentionServicesDescription;
  }

  async isVisible(context: AttentionContext): Promise<boolean> {
    return this.context.isSystemTenant(context.tenantId) && await this.context.allows([]);
  }

  load(): Observable<AttentionFinding[]> {
    const m = this.m;
    return this.injector.get(CockpitServiceHealthService).services().pipe(map(services => services
      .filter(service => service.status !== 'healthy')
      .map((service): AttentionFinding => {
        const state = () => serviceStateText(service.status, m());
        const title = () => fmt(m().attentionServiceTitle, { name: service.name, state: state() });
        return {
          id: `${this.id}:${service.service}`,
          severity: service.status === 'degraded' ? 'warning' : 'error',
          get title() { return title(); },
          get text() { return service.status === 'unknown' ? m().attentionServiceUnreachableText : m().attentionServiceText; },
          links: [{ get label() { return m().attentionServiceLink; }, target: { kind: 'serviceHealth', service: service.service } }],
          explain: {
            get label() { return title(); },
            get prompt() { return fmt(m().attentionServiceExplain, { name: service.name, state: state() }); }
          }
        };
      })));
  }
}
