import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitContextService } from '../../cockpit-context.service';
import { COCKPIT_ROLES } from '../../cockpit-host';
import { CockpitCkModelStatesService } from '../../data/cockpit-ck-model-states.service';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { AttentionContext, AttentionFinding, AttentionProvider, nameList } from '../attention.models';

/**
 * CK models in `ResolveFailed`: their data is intact, but their types are not served (typically
 * after a dependency such as System was bumped). Links to the model libraries, so it needs the
 * same role as that page (AdminPanelManagement). Shares its query with the "CK model state" KPI.
 */
@Injectable()
export class CkModelsResolveFailedAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  private readonly ckModelStates = inject(CockpitCkModelStatesService);

  readonly id = 'ck-models-resolve-failed';
  private readonly m: Signal<Required<CockpitWidgetMessages>>;

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionCkModelsLabel;
  }

  get description(): string {
    return this.m().attentionCkModelsDescription;
  }

  isVisible(): Promise<boolean> {
    return this.context.allows([COCKPIT_ROLES.AdminPanelManagement]);
  }

  load(context: AttentionContext): Observable<AttentionFinding[]> {
    const m = this.m;
    return this.ckModelStates.counts(context.tenantId).pipe(map(({ resolveFailed: count, resolveFailedNames: names }) => {
      if (count === 0) {
        return [];
      }
      const title = () => fmt(count === 1 ? m().attentionCkModelsTitleOne : m().attentionCkModelsTitleOther, { count });
      return [{
        id: this.id,
        severity: 'error',
        get title() { return title(); },
        get text() { return fmt(m().attentionCkModelsText, { names: nameList(names, 3, count, m()) }); },
        links: [{ get label() { return m().attentionCkModelsLink; }, target: { kind: 'ckModels' } }],
        explain: {
          get label() { return title(); },
          get prompt() { return fmt(count === 1 ? m().attentionCkModelsExplainOne : m().attentionCkModelsExplainOther, { count }); }
        }
      }];
    }));
  }
}
