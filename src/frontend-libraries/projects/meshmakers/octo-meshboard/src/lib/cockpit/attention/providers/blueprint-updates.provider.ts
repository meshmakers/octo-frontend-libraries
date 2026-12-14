import { Injectable, Injector, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CockpitContextService } from '../../cockpit-context.service';
import { COCKPIT_ROLES } from '../../cockpit-host';
import { CockpitWidgetMessages, formatCockpitMessage as fmt, injectCockpitWidgetMessages } from '../../cockpit-messages';
import { CockpitBlueprintStatusService, CockpitBlueprintUpdate } from '../../data/cockpit-blueprint-status.service';
import { AttentionContext, AttentionFinding, AttentionProvider, nameList } from '../attention.models';

/** "Name 1.0.0 → 1.1.0". */
function describe(update: CockpitBlueprintUpdate): string {
  return `${update.name} ${update.installedVersion} → ${update.availableVersion}`;
}

/**
 * Installed blueprints with a newer catalog version (system cockpit, AB#5558): one info finding
 * with the count as badge, linking to the installed blueprints. Service-managed blueprints
 * (`System.*`) are named separately — their service applies them. Runs on the system tenant only
 * for now (it reads the catalogs, so tenant cockpits do not pay for it); same role as the
 * Blueprints pages. Shares its request with the "Blueprint updates" KPI.
 */
@Injectable()
export class BlueprintUpdatesAttentionProvider implements AttentionProvider {
  private readonly context = inject(CockpitContextService);
  /** Resolved on first load: hosts and tests that never run the check need no data providers. */
  private readonly injector = inject(Injector);
  private readonly m: Signal<Required<CockpitWidgetMessages>>;

  readonly id = 'blueprint-updates';

  constructor() {
    this.m = injectCockpitWidgetMessages();
  }

  get label(): string {
    return this.m().attentionBlueprintUpdatesLabel;
  }

  get description(): string {
    return this.m().attentionBlueprintUpdatesDescription;
  }

  async isVisible(context: AttentionContext): Promise<boolean> {
    return this.context.isSystemTenant(context.tenantId) && await this.context.allows([COCKPIT_ROLES.AdminPanelManagement]);
  }

  load(context: AttentionContext): Observable<AttentionFinding[]> {
    const m = this.m;
    return this.injector.get(CockpitBlueprintStatusService).status(context.tenantId).pipe(map(status => {
      if (status.updates.length === 0) {
        return [];
      }
      const own = status.updates.filter(update => !update.isServiceManaged).map(describe);
      const managed = status.updates.filter(update => update.isServiceManaged).map(describe);
      return [{
        id: this.id,
        severity: 'info',
        get title() { return m().attentionBlueprintUpdatesTitle; },
        get text() {
          const texts: string[] = [];
          if (own.length > 0) {
            texts.push(fmt(m().attentionBlueprintUpdatesText, { list: nameList(own, 3, own.length, m()) }));
          }
          if (managed.length > 0) {
            texts.push(fmt(m().attentionBlueprintUpdatesServiceManaged, { list: nameList(managed, 3, managed.length, m()) }));
          }
          return texts.join(' ');
        },
        count: status.updates.length,
        links: [{ get label() { return m().attentionBlueprintUpdatesLink; }, target: { kind: 'blueprints' } }]
      }];
    }));
  }
}
