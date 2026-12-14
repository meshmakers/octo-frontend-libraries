import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitContextService } from '../../cockpit-context.service';
import { COCKPIT_ROLES } from '../../cockpit-host';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { ADAPTER_OFFLINE_GRACE_MS, adaptersInError, adaptersOffline, CockpitAdapterState, CockpitAdapterStatesService } from '../../data/cockpit-adapter-states.service';
import { AttentionContext, AttentionFinding, AttentionLink, AttentionProvider, nameList } from '../attention.models';

type Texts = Signal<Required<CockpitWidgetMessages>>;
type Kind = 'Error' | 'Offline';

/**
 * Adapters in error (deployment or configuration failed) and adapters expected to run that stayed
 * offline (Helm-deployed and edge/local alike). One query (shared with the "Adapter status" KPI),
 * up to two findings; capped reads say "≥". Needs what the adapters page needs. The texts are
 * getters over the cockpit messages, so a finding follows a language switch without a reload.
 */
@Injectable()
export class AdaptersAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  private readonly adapterStates = inject(CockpitAdapterStatesService);
  private readonly m: Texts;

  readonly id = 'adapters';

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionAdaptersLabel;
  }

  get description(): string {
    return this.m().attentionAdaptersDescription;
  }

  isVisible(): Promise<boolean> {
    return this.context.allows([COCKPIT_ROLES.CommunicationManagement], ['System.Communication']);
  }

  load(context: AttentionContext): Observable<AttentionFinding[]> {
    const m = this.m;
    return this.adapterStates.states(context.tenantId).pipe(map(({ states, totalCount }) => {
      const truncated = totalCount > states.length;
      const findings: AttentionFinding[] = [];
      const failed = adaptersInError(states);
      if (failed.length > 0) {
        findings.push(finding(`${this.id}:error`, 'error', 'Error', failed, truncated, m));
      }
      const failedIds = new Set(failed.map(state => state.rtId));
      const offline = adaptersOffline(states, Date.now()).filter(state => !failedIds.has(state.rtId));
      if (offline.length > 0) {
        findings.push(finding(`${this.id}:offline`, 'warning', 'Offline', offline, truncated, m));
      }
      return findings;
    }));
  }
}

function finding(id: string, severity: 'error' | 'warning', kind: Kind, states: CockpitAdapterState[], truncated: boolean, m: Texts): AttentionFinding {
  const count = states.length;
  const names = states.map(nameOf);
  return {
    id,
    severity,
    get title() {
      const texts = m();
      return fmt(count === 1 ? texts[`attentionAdapters${kind}TitleOne` as const] : texts[`attentionAdapters${kind}TitleOther` as const], { count: `${truncated ? '≥ ' : ''}${count}` });
    },
    get text() {
      const texts = m();
      return fmt(texts[`attentionAdapters${kind}Text` as const], { names: nameList(names, 3, names.length, texts), minutes: ADAPTER_OFFLINE_GRACE_MS / 60_000 });
    },
    links: links(states, m),
    explain: explainTarget(states, kind, m)
  };
}

function nameOf(state: CockpitAdapterState): string {
  return state.name || String(state.rtId);
}

function links(states: CockpitAdapterState[], m: Texts): AttentionLink[] {
  return states.length === 1
    ? [
      { get label() { return m().attentionAdaptersOpenOne; }, target: { kind: 'adapter', rtId: String(states[0].rtId) } },
      { get label() { return m().attentionAdaptersAll; }, target: { kind: 'adapters' } }
    ]
    : [{ get label() { return m().attentionAdaptersOpen; }, target: { kind: 'adapters' } }];
}

function explainTarget(states: CockpitAdapterState[], kind: Kind, m: Texts): AttentionFinding['explain'] {
  if (states.length === 1) {
    const name = nameOf(states[0]);
    return {
      label: name,
      rtId: String(states[0].rtId),
      ckTypeId: 'System.Communication/Adapter',
      get prompt() { return fmt(m()[`attentionAdapters${kind}ExplainOne` as const], { name }); }
    };
  }
  const count = states.length;
  return {
    get label() { return fmt(m()[`attentionAdapters${kind}TitleOther` as const], { count }); },
    get prompt() { return fmt(m()[`attentionAdapters${kind}ExplainOther` as const], { count }); }
  };
}
