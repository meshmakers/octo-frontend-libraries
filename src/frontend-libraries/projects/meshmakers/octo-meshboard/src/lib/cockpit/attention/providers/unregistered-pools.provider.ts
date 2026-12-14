import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitUnregisteredPoolsDtoGQL } from '../../../graphQL/cockpitUnregisteredPools';
import { CockpitContextService } from '../../cockpit-context.service';
import { COCKPIT_ROLES } from '../../cockpit-host';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { AttentionFinding, AttentionProvider, nameList } from '../attention.models';

const NAMES_FETCHED = 10;

/**
 * Deployment sites (`System.Communication/DeploymentSite`, called "pools" before
 * System.Communication 4.x) no Communication Operator has registered for: the adapters and
 * applications they host are not rolled out. Needs what the deployment sites page needs
 * (CommunicationManagement + System.Communication).
 *
 * The class name and the provider id `pools-unregistered` keep the pre-4.x wording on purpose:
 * the id is persisted in attention-list widget configs (`providerIds`) and must never change
 * (AB#5842).
 */
@Injectable()
export class UnregisteredPoolsAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  private readonly sitesGql = inject(CockpitUnregisteredPoolsDtoGQL);

  /** Persisted in widget configs — stable since AB#5558, deliberately not renamed in AB#5842. */
  readonly id = 'pools-unregistered';
  private readonly m: Signal<Required<CockpitWidgetMessages>>;

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionSitesLabel;
  }

  get description(): string {
    return this.m().attentionSitesDescription;
  }

  isVisible(): Promise<boolean> {
    return this.context.allows([COCKPIT_ROLES.CommunicationManagement], ['System.Communication']);
  }

  load(): Observable<AttentionFinding[]> {
    const m = this.m;
    return this.sitesGql.fetch({ variables: { first: NAMES_FETCHED }, fetchPolicy: 'network-only' }).pipe(map(result => {
      const connection = result.data?.runtime?.systemCommunicationDeploymentSite;
      const sites = (connection?.items ?? []).filter((site): site is NonNullable<typeof site> => !!site);
      const count = connection?.totalCount ?? sites.length;
      if (count === 0) {
        return [];
      }
      const single = count === 1 && sites.length === 1 ? sites[0] : null;
      if (single) {
        const name = single.name ?? String(single.rtId);
        return [{
          id: this.id,
          severity: 'warning',
          get title() { return fmt(m().attentionSiteTitle, { name }); },
          get text() { return m().attentionSiteText; },
          links: [
            { get label() { return m().attentionSiteOpen; }, target: { kind: 'deployment-site', rtId: String(single.rtId) } },
            { get label() { return m().attentionSitesAll; }, target: { kind: 'deployment-sites' } }
          ],
          explain: {
            label: name,
            rtId: String(single.rtId),
            ckTypeId: 'System.Communication/DeploymentSite',
            get prompt() { return fmt(m().attentionSiteExplain, { name }); }
          }
        }];
      }
      const names = sites.map(site => site.name ?? String(site.rtId));
      return [{
        id: this.id,
        severity: 'warning',
        get title() { return fmt(count === 1 ? m().attentionSitesTitleOne : m().attentionSitesTitleOther, { count }); },
        get text() { return fmt(m().attentionSitesText, { names: nameList(names, 3, count, m()) }); },
        links: [{ get label() { return m().attentionSitesOpen; }, target: { kind: 'deployment-sites' } }],
        explain: {
          get label() { return fmt(m().attentionSitesExplainLabel, { count }); },
          get prompt() { return fmt(m().attentionSitesExplain, { count }); }
        }
      }];
    }));
  }
}
