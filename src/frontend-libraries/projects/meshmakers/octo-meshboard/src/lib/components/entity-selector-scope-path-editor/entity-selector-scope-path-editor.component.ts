import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  QueryList,
  Signal,
  ViewChildren,
  computed,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { arrowDownIcon, arrowUpIcon, plusIcon } from '@progress/kendo-svg-icons';
import { MM_ACTION_ICONS } from '@meshmakers/shared-ui';
import { CkTypeSelectorInputComponent } from '@meshmakers/octo-ui';
import type { CkTypeSelectorItem } from '@meshmakers/octo-services';
import { MAX_SCOPE_HOPS, type EntitySelectorScopeHop } from '../../models/meshboard.models';
import { GetCkTypeAssociationRolesDtoGQL } from '../../graphQL/getCkTypeAssociationRoles';
import { scopePathLabel } from '../../utils/entity-selector-scope-path';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the scope path editor: keys `MM.OCTO_MESHBOARD.ENTITY_SELECTOR_SCOPE_PATH_EDITOR.<member>`. */
export const ENTITY_SELECTOR_SCOPE_PATH_EDITOR_I18N_AREA = 'ENTITY_SELECTOR_SCOPE_PATH_EDITOR';
/** English defaults of the scope path editor texts (mirrored in i18n/en.json). */
export const DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES = {
  description: 'Optional. Path of associations from the picked entity to the entities whose rtIds scope bound stream-data widgets (up to {max} hops).',
  pickedEntity: 'picked entity',
  emptyText: 'No child scope: widgets use the picked entity\'s own rtId.',
  from: 'From:',
  metadataFailed: 'Associations could not be loaded; enter the role manually.',
  hopTitle: 'Hop {n}',
  hopSourceFrom: 'from',
  moveUp: 'Move hop {n} up',
  moveDown: 'Move hop {n} down',
  removeHop: 'Remove hop {n}',
  association: 'Association',
  selectAssociation: 'Select an association…',
  otherRole: 'Other role…',
  inbound: 'inbound',
  outbound: 'outbound',
  directionInbound: 'Inbound',
  directionOutbound: 'Outbound',
  rolePlaceholder: 'Association role (e.g. System/ParentChild)',
  directionOf: 'Direction of hop {n}',
  associationWarning: 'Association {role} is not defined on {source}.',
  theSourceType: 'the source type',
  targetType: 'Target type',
  fixedTarget: '(fixed: this selector\'s CK type)',
  targetPlaceholder: 'Target CK type…',
  hopError: 'Hop {n} needs an association and a target type.',
  addHop: 'Add hop',
  atMostHops: 'At most {max} hops.',
  path: 'Path: {path}',
};

/** One association of a CK type as the "Association" dropdown offers it. */
export interface ScopeAssociationOption {
  /** `<direction>|<roleId>|<baseTargetCkTypeId>`, or {@link OTHER_ASSOCIATION}. */
  key: string;
  roleId: string;
  direction: 'in' | 'out';
  /** Target type of the association in the CK metadata (base type for the target-type picker). */
  baseTargetCkTypeId: string;
  label: string;
}

/** Key of the "Other role…" entry: free-text role and direction. */
export const OTHER_ASSOCIATION = '__other__';

/** Association metadata of one CK type: loaded, empty, or failed to load. */
type AssociationLoad =
  | { state: 'loading' }
  | { state: 'loaded'; options: ScopeAssociationOption[] }
  | { state: 'failed' };

/** Editor row of one hop. */
interface HopRow {
  roleId: string;
  direction: 'in' | 'out';
  targetCkTypeId: string;
  targetItem: CkTypeSelectorItem | null;
  /** Key of the chosen association, or {@link OTHER_ASSOCIATION} for free text. */
  associationKey: string;
}

/**
 * Hop list of an entity selector's child scope (AB#7723; wireframe agreed by
 * Freya, AB#7723 comment 6625315). Each hop picks an association of its source
 * type from the CK metadata (role + direction + base target in one entry, or
 * "Other role…" for free text) and a target type restricted to types derived
 * from the association's target. The source type of hop 1 is the selector's
 * CK type, of every later hop the previous hop's target type. Hops can be
 * added (at most {@link MAX_SCOPE_HOPS}), removed and moved up/down.
 *
 * Two-way bindable; emits the hops as configured (validation is the host's,
 * see `scopeHopsValidationError`):
 * ```html
 * <mm-entity-selector-scope-path-editor
 *   [sourceCkTypeId]="ckTypeId"
 *   [(hops)]="hops">
 * </mm-entity-selector-scope-path-editor>
 * ```
 */
@Component({
  selector: 'mm-entity-selector-scope-path-editor',
  standalone: true,
  imports: [FormsModule, ButtonModule, DropDownsModule, InputsModule, CkTypeSelectorInputComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './entity-selector-scope-path-editor.component.html',
  styleUrl: './entity-selector-scope-path-editor.component.scss'
})
export class EntitySelectorScopePathEditorComponent {
  private readonly rolesGQL = inject(GetCkTypeAssociationRolesDtoGQL);
  private readonly cdr = inject(ChangeDetectorRef);

  @Output() hopsChange = new EventEmitter<EntitySelectorScopeHop[]>();

  @ViewChildren('hopCard') private hopCards?: QueryList<ElementRef<HTMLElement>>;

  protected readonly texts: Signal<typeof DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES>;
  /** Placeholder entry of the association dropdown (follows a language switch). */
  protected readonly defaultAssociationItem: Signal<{ key: string; label: string }>;
  protected readonly fill = formatMeshBoardMessage;

  protected rows: HopRow[] = [];
  protected readonly plusIcon = plusIcon;
  protected readonly arrowUpIcon = arrowUpIcon;
  protected readonly arrowDownIcon = arrowDownIcon;
  protected readonly trashIcon = MM_ACTION_ICONS.delete;

  /**
   * Intro text above the hop list. Unset = the child-scope text (AB#7723);
   * the scope-source section of the selector editor passes its own (AB#7917).
   */
  @Input() description: string | null = null;
  /** What the source of hop 1 is, shown after its type. Unset = "picked entity". */
  @Input() sourceDescription: string | null = null;
  /** Text shown while there is no hop. Unset = the child-scope text. */
  @Input() emptyText: string | null = null;

  private _sourceCkTypeId = '';
  private _lockedTargetCkTypeId = '';
  private lastEmitted: EntitySelectorScopeHop[] | null = null;
  private readonly associations = new Map<string, AssociationLoad>();

  constructor() {
    this.texts = injectMeshBoardTexts(ENTITY_SELECTOR_SCOPE_PATH_EDITOR_I18N_AREA, DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES);
    this.defaultAssociationItem = computed(() => ({ key: '', label: this.texts().selectAssociation }));
  }

  /** CK type of the picked entity — the source type of hop 1. */
  @Input()
  set sourceCkTypeId(value: string | null | undefined) {
    this._sourceCkTypeId = value ?? '';
    this.syncAssociationKeys();
  }
  get sourceCkTypeId(): string {
    return this._sourceCkTypeId;
  }

  /**
   * When set, the last hop's target type is fixed to this type (AB#7917: the
   * scope source path always ends at the dependent selector's CK type). The
   * last hop then shows the type read-only, new hops are inserted before it,
   * and it cannot be moved; removing it makes the previous hop the fixed one.
   */
  @Input()
  set lockedTargetCkTypeId(value: string | null | undefined) {
    this._lockedTargetCkTypeId = value ?? '';
    this.applyLock();
    this.syncAssociationKeys();
  }
  get lockedTargetCkTypeId(): string {
    return this._lockedTargetCkTypeId;
  }

  /** The configured hops (one-hop form = one hop). */
  @Input()
  set hops(value: EntitySelectorScopeHop[] | null | undefined) {
    // Our own emission coming back through the two-way binding: keep the rows
    // (free-text mode) as they are.
    if (value && value === this.lastEmitted) return;
    this.rows = (value ?? []).map(h => ({
      roleId: h.roleId ?? '',
      direction: h.direction ?? 'in',
      targetCkTypeId: h.targetCkTypeId ?? '',
      targetItem: h.targetCkTypeId ? ckTypeItem(h.targetCkTypeId) : null,
      associationKey: ''
    }));
    this.applyLock();
    this.syncAssociationKeys();
  }

  /** True when the last hop's target type is fixed ({@link lockedTargetCkTypeId}). */
  get isLocked(): boolean {
    return !!this._lockedTargetCkTypeId;
  }

  /** True when hop `index` is the last hop and its target type is fixed. */
  isLockedHop(index: number): boolean {
    return this.isLocked && index === this.rows.length - 1;
  }

  /** True when hop `index` offers "move up" (a fixed last hop stays last). */
  canMoveUp(index: number): boolean {
    return index > 0 && !this.isLockedHop(index);
  }

  /** True when hop `index` offers "move down" (nothing moves below a fixed last hop). */
  canMoveDown(index: number): boolean {
    return index < this.rows.length - 1 && !this.isLockedHop(index + 1);
  }

  /** Maximum hop count (getter: relative imports must not initialise fields, see CLAUDE.md). */
  get maxHops(): number {
    return MAX_SCOPE_HOPS;
  }

  get canAddHop(): boolean {
    return this.rows.length < MAX_SCOPE_HOPS;
  }

  /** "Test/Site → Test/System → Test/Device". */
  get pathLabel(): string {
    return scopePathLabel(this.sourceCkTypeId || '?', this.rows);
  }

  /** True when the association metadata of any shown source type could not be loaded. */
  get metadataFailed(): boolean {
    return this.rows.some((_, i) => this.loadOf(i)?.state === 'failed');
  }

  /** Source type of hop `index`. */
  sourceTypeOf(index: number): string {
    return index === 0 ? this.sourceCkTypeId : this.rows[index - 1]?.targetCkTypeId ?? '';
  }

  /** Dropdown entries of hop `index`: the source type's associations plus "Other role…". */
  associationOptions(index: number): ScopeAssociationOption[] {
    const load = this.loadOf(index);
    const texts = this.texts();
    // Labels are built on every call so they follow a language switch.
    const options = (load?.state === 'loaded' ? load.options : []).map(o => ({
      ...o,
      label: associationLabel(o.roleId, o.direction, o.baseTargetCkTypeId, texts)
    }));
    return [...options, {
      key: OTHER_ASSOCIATION,
      roleId: '',
      direction: 'in',
      baseTargetCkTypeId: '',
      label: texts.otherRole
    }];
  }

  /** True when hop `index` offers the association dropdown (metadata loaded with ≥1 association). */
  hasAssociationList(index: number): boolean {
    const load = this.loadOf(index);
    return load?.state === 'loaded' && load.options.length > 0;
  }

  /** True when hop `index` shows the free-text role and direction fields. */
  isFreeText(index: number): boolean {
    return !this.hasAssociationList(index) || this.rows[index].associationKey === OTHER_ASSOCIATION;
  }

  /** Base type the target-type picker of hop `index` is restricted to (undefined = any type). */
  baseTargetOf(index: number): string | undefined {
    const row = this.rows[index];
    const option = this.associationOptions(index).find(o => o.key === row.associationKey && o.key !== OTHER_ASSOCIATION);
    return option?.baseTargetCkTypeId || undefined;
  }

  /**
   * Warning of hop `index` when its role is not an association of its (new)
   * source type — after a reorder, a removal or a changed earlier target. The
   * values are kept; it does not block saving.
   */
  associationWarning(index: number): string {
    const row = this.rows[index];
    if (!row.roleId.trim() || !this.hasAssociationList(index)) return '';
    const load = this.loadOf(index);
    const defined = load?.state === 'loaded'
      && load.options.some(o => o.roleId === row.roleId.trim() && o.direction === row.direction);
    const texts = this.texts();
    return defined ? '' : formatMeshBoardMessage(texts.associationWarning, {
      role: row.roleId.trim(),
      source: this.sourceTypeOf(index) || texts.theSourceType
    });
  }

  /** Validation message of hop `index`: an incomplete hop blocks saving (see `scopeHopsValidationError`). */
  hopError(index: number): string {
    const row = this.rows[index];
    return !row.roleId.trim() || this.isTargetInvalid(index)
      ? formatMeshBoardMessage(this.texts().hopError, { n: index + 1 })
      : '';
  }

  isRoleInvalid(index: number): boolean {
    return !this.rows[index].roleId.trim();
  }

  isTargetInvalid(index: number): boolean {
    return !this.isLockedHop(index) && !this.rows[index].targetCkTypeId.trim();
  }

  addHop(): void {
    if (!this.canAddHop) return;
    const hop: HopRow = {
      roleId: 'System/ParentChild',
      direction: 'in',
      targetCkTypeId: '',
      targetItem: null,
      associationKey: ''
    };
    // A fixed last hop stays last: the new hop goes in front of it.
    this.rows = this.isLocked && this.rows.length > 0
      ? [...this.rows.slice(0, -1), hop, this.rows[this.rows.length - 1]]
      : [...this.rows, hop];
    this.applyLock();
    this.syncAssociationKeys();
    this.emit();
  }

  removeHop(index: number): void {
    this.rows = this.rows.filter((_, i) => i !== index);
    this.applyLock();
    this.syncAssociationKeys();
    this.emit();
  }

  moveHop(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.rows.length) return;
    if (this.isLockedHop(index) || this.isLockedHop(target)) return;
    const rows = [...this.rows];
    [rows[index], rows[target]] = [rows[target], rows[index]];
    this.rows = rows;
    this.syncAssociationKeys();
    this.emit();
    this.focusHop(target);
  }

  onAssociationChanged(index: number, key: string): void {
    const row = this.rows[index];
    row.associationKey = key;
    const option = this.associationOptions(index).find(o => o.key === key);
    if (option && key !== OTHER_ASSOCIATION) {
      row.roleId = option.roleId;
      row.direction = option.direction;
    }
    this.emit();
  }

  onRoleChanged(index: number, roleId: string): void {
    this.rows[index].roleId = roleId;
    this.emit();
  }

  onDirectionChanged(index: number, direction: 'in' | 'out'): void {
    this.rows[index].direction = direction;
    this.emit();
  }

  onTargetSelected(index: number, ckType: CkTypeSelectorItem): void {
    const row = this.rows[index];
    row.targetCkTypeId = ckType.rtCkTypeId;
    row.targetItem = ckType;
    // Later hops keep their values; their source type changed, so re-match them.
    this.syncAssociationKeys();
    this.emit();
  }

  onTargetCleared(index: number): void {
    const row = this.rows[index];
    row.targetCkTypeId = '';
    row.targetItem = null;
    this.syncAssociationKeys();
    this.emit();
  }

  /** Sets the last hop's target type to the fixed type (no-op without a lock). */
  private applyLock(): void {
    const last = this.rows[this.rows.length - 1];
    if (!this.isLocked || !last || last.targetCkTypeId === this._lockedTargetCkTypeId) return;
    last.targetCkTypeId = this._lockedTargetCkTypeId;
    last.targetItem = ckTypeItem(this._lockedTargetCkTypeId);
  }

  private emit(): void {
    this.applyLock();
    this.lastEmitted = this.rows.map(r => ({ roleId: r.roleId, direction: r.direction, targetCkTypeId: r.targetCkTypeId }));
    this.hopsChange.emit(this.lastEmitted);
  }

  private loadOf(index: number): AssociationLoad | undefined {
    const type = this.sourceTypeOf(index);
    return type ? this.associations.get(type) : undefined;
  }

  /**
   * Matches every hop's role/direction to an entry of its source type's
   * associations (loading missing metadata); a hop whose association is not
   * listed switches to "Other role…" with its values kept.
   */
  private syncAssociationKeys(): void {
    this.rows.forEach((row, index) => {
      const type = this.sourceTypeOf(index);
      if (type && !this.associations.has(type)) {
        void this.loadAssociations(type);
      }
      const load = this.loadOf(index);
      if (load?.state !== 'loaded' || load.options.length === 0) {
        row.associationKey = '';
        return;
      }
      const match = load.options.find(o => o.roleId === row.roleId.trim() && o.direction === row.direction);
      row.associationKey = match ? match.key : (row.roleId.trim() ? OTHER_ASSOCIATION : '');
    });
  }

  private async loadAssociations(ckTypeId: string): Promise<void> {
    this.associations.set(ckTypeId, { state: 'loading' });
    try {
      const result = await firstValueFrom(this.rolesGQL.fetch({ variables: { ckTypeId } }));
      const ckType = result.data?.constructionKit?.types?.items?.[0];
      const options: ScopeAssociationOption[] = [];
      const add = (direction: 'in' | 'out', all: readonly ({ rtRoleId?: unknown; rtTargetCkTypeId?: unknown } | null)[] | null | undefined): void => {
        for (const assoc of all ?? []) {
          const roleId = assoc?.rtRoleId ? String(assoc.rtRoleId) : '';
          if (!roleId) continue;
          const base = assoc?.rtTargetCkTypeId ? String(assoc.rtTargetCkTypeId) : '';
          const key = `${direction}|${roleId}|${base}`;
          if (options.some(o => o.key === key)) continue;
          options.push({
            key,
            roleId,
            direction,
            baseTargetCkTypeId: base,
            label: associationLabel(roleId, direction, base, DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES)
          });
        }
      };
      add('in', ckType?.associations?.in?.all);
      add('out', ckType?.associations?.out?.all);
      this.associations.set(ckTypeId, { state: 'loaded', options });
    } catch (error) {
      console.warn(`Could not load the associations of ${ckTypeId}:`, error);
      this.associations.set(ckTypeId, { state: 'failed' });
    }
    this.syncAssociationKeys();
    this.cdr.markForCheck();
  }

  /** Keeps the keyboard focus on a moved hop (wireframe change 4). */
  private focusHop(index: number): void {
    setTimeout(() => {
      const card = this.hopCards?.get(index)?.nativeElement;
      const button = card?.querySelector<HTMLElement>(`[data-hop-action="${index > 0 ? 'up' : 'down'}"]`);
      (button ?? card)?.focus();
    });
  }
}

/** "System/ParentChild · inbound · System/Entity" (the direction in the given language). */
function associationLabel(
  roleId: string,
  direction: 'in' | 'out',
  base: string,
  texts: typeof DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES
): string {
  return `${roleId} · ${direction === 'in' ? texts.inbound : texts.outbound}${base ? ` · ${base}` : ''}`;
}

function ckTypeItem(ckTypeId: string): CkTypeSelectorItem {
  return { fullName: ckTypeId, rtCkTypeId: ckTypeId, isAbstract: false, isFinal: false };
}
