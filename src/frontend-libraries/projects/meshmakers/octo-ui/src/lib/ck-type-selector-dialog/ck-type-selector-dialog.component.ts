import { Component, OnInit, OnDestroy, inject, Input, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef, WindowModule } from '@progress/kendo-angular-dialog';
import { GridModule, GridDataResult, SelectionEvent, PageChangeEvent, RowArgs, CellClickEvent } from '@progress/kendo-angular-grid';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { IconsModule } from '@progress/kendo-angular-icons';
import { LoaderModule } from '@progress/kendo-angular-indicators';
import { searchIcon, filterClearIcon } from '@progress/kendo-svg-icons';
import {
  CkTypeSelectorService,
  CkTypeSelectorItem,
  CkTypeSelectorResult
} from '@meshmakers/octo-services';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { withoutExcludedCkModels } from '../ck-type-selector-input/excluded-ck-models';
import { formatCkTypeLoadError } from '../ck-type-selector-input/ck-type-load-error';
import {
  CkTypeSelectorDialogMessages,
  DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES,
  CK_TYPE_SELECTOR_DIALOG_I18N_AREA,
} from './ck-type-selector-dialog.messages';
import { injectOctoUiTexts } from '../texts/octo-ui-texts';

export interface CkTypeSelectorDialogData {
  selectedCkTypeId?: string;
  ckModelIds?: string[];
  dialogTitle?: string;
  allowAbstract?: boolean;
  derivedFromRtCkTypeId?: string;
  /** CK models whose types the dialog leaves out, each with every model below it. A UI filter only. */
  excludedCkModels?: readonly string[];
  messages?: Partial<CkTypeSelectorDialogMessages>;
}

export interface CkTypeSelectorDialogResult {
  selectedCkType: CkTypeSelectorItem;
}

@Component({
  selector: 'mm-ck-type-selector-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    GridModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule,
    IconsModule,
    LoaderModule,
    WindowModule
  ],
  template: `
    <div class="ck-type-selector-container">
      <div class="filter-container">
        <div class="filter-row">
          <div class="filter-item" *ngIf="!derivedFromRtCkTypeId">
            <label>{{ _messages.modelFilterLabel }}</label>
            <kendo-combobox
              [data]="availableModels"
              [(ngModel)]="selectedModel"
              (valueChange)="onModelFilterChange($event)"
              [allowCustom]="false"
              [clearButton]="true"
              [placeholder]="_messages.modelFilterPlaceholder"
              class="filter-input">
            </kendo-combobox>
          </div>
          <div class="filter-item flex-grow">
            <label>{{ _messages.typeSearchLabel }}</label>
            <kendo-textbox
              [(ngModel)]="searchText"
              (ngModelChange)="onSearchChange($event)"
              [placeholder]="_messages.typeSearchPlaceholder"
              class="filter-input">
              <ng-template kendoTextBoxSuffixTemplate>
                <button kendoButton [svgIcon]="searchIcon" fillMode="clear" size="small" [title]="_messages.search" [attr.aria-label]="_messages.search"></button>
              </ng-template>
            </kendo-textbox>
          </div>
          <div class="filter-item filter-actions">
            <label aria-hidden="true">&nbsp;</label> <!-- i18n-raw-ok: spacer label aligning the clear button -->
            <button kendoButton [svgIcon]="filterClearIcon" (click)="clearFilters()" [title]="_messages.clearFiltersTitle" [attr.aria-label]="_messages.clearFiltersTitle"></button>
          </div>
        </div>
      </div>

      <div class="load-error" *ngIf="loadError" role="alert">{{ loadError }}</div>

      <div class="grid-container">
        <kendo-grid
          [data]="gridData"
          [loading]="isLoading"
          [selectable]="{ mode: 'single' }"
          [pageable]="{ pageSizes: [25, 50, 100] }"
          [pageSize]="pageSize"
          [skip]="skip"
          (pageChange)="onPageChange($event)"
          (selectionChange)="onSelectionChange($event)"
          (cellClick)="onCellClick($event)"
          [kendoGridSelectBy]="selectItemBy"
          [(selectedKeys)]="selectedKeys"
          class="type-grid">
          <kendo-grid-column field="rtCkTypeId" [title]="_messages.columnTypeTitle" [width]="300">
            <ng-template kendoGridCellTemplate let-dataItem>
              <span [class.abstract-type]="dataItem.isAbstract" [class.final-type]="dataItem.isFinal">
                {{ dataItem.rtCkTypeId }}
              </span>
              <span *ngIf="dataItem.isAbstract" class="type-badge abstract">{{ _messages.badgeAbstract }}</span>
              <span *ngIf="dataItem.isFinal" class="type-badge final">{{ _messages.badgeFinal }}</span>
            </ng-template>
          </kendo-grid-column>
          <kendo-grid-column field="baseTypeRtCkTypeId" [title]="_messages.columnBaseTypeTitle" [width]="200">
            <ng-template kendoGridCellTemplate let-dataItem>
              {{ dataItem.baseTypeRtCkTypeId || '-' }}
            </ng-template>
          </kendo-grid-column>
          <kendo-grid-column field="description" [title]="_messages.columnDescriptionTitle">
            <ng-template kendoGridCellTemplate let-dataItem>
              {{ dataItem.description || '-' }}
            </ng-template>
          </kendo-grid-column>
          <kendo-grid-messages
            [pagerItemsPerPage]="_messages.pagerItemsPerPage"
            [pagerOf]="_messages.pagerOf"
            [pagerItems]="_messages.pagerItems"
            [pagerPage]="_messages.pagerPage"
            [pagerFirstPage]="_messages.pagerFirstPage"
            [pagerLastPage]="_messages.pagerLastPage"
            [pagerPreviousPage]="_messages.pagerPreviousPage"
            [pagerNextPage]="_messages.pagerNextPage"
            [noRecords]="_messages.noRecords"
          />
        </kendo-grid>
      </div>

      <div class="selection-info" *ngIf="selectedType">
        <strong>{{ _messages.selectedLabel }}</strong> {{ selectedType.rtCkTypeId }}
      </div>

      <div class="mm-dialog-actions">
        <button kendoButton (click)="onCancel()">{{ _messages.cancel }}</button>
        <button kendoButton themeColor="primary" [disabled]="!selectedType || (selectedType.isAbstract && !allowAbstract)" (click)="onConfirm()">{{ _messages.ok }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .ck-type-selector-container {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      padding: 20px;
      box-sizing: border-box;
      gap: 12px;
    }

    .filter-container {
      margin-bottom: 16px;
      flex-shrink: 0;
    }

    .filter-row {
      display: flex;
      gap: 16px;
      align-items: flex-end;
    }

    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .filter-item label {
      font-size: 12px;
      font-weight: 500;
    }

    .filter-item.flex-grow {
      flex: 1;
    }

    .filter-item.filter-actions {
      flex-shrink: 0;
    }

    .filter-input {
      min-width: 180px;
    }

    .grid-container {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }

    .grid-container kendo-grid,
    .grid-container .type-grid {
      flex: 1;
      min-height: 200px;
    }

    .type-grid {
      border-radius: 4px;
    }

    .type-grid ::ng-deep .k-grid-table tbody tr {
      cursor: pointer;
    }

    .abstract-type {
      font-style: italic;
      opacity: 0.7;
    }

    .final-type {
      font-weight: 600;
    }

    .type-badge {
      display: inline-block;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 10px;
      margin-left: 8px;
    }

    .type-badge.abstract {
      background-color: var(--kendo-color-warning, #ffc107);
      color: var(--kendo-color-on-warning, #000);
      opacity: 0.8;
    }

    .type-badge.final {
      background-color: var(--kendo-color-success, #28a745);
      color: var(--kendo-color-on-success, #fff);
      opacity: 0.8;
    }

    .load-error {
      padding: 8px 12px;
      border: 1px solid var(--kendo-color-error);
      border-radius: 4px;
      color: var(--kendo-color-error);
      font-size: 14px;
      flex-shrink: 0;
    }

    .selection-info {
      margin-top: 12px;
      padding: 8px 12px;
      background: var(--kendo-color-success-subtle, #d4edda);
      border: 1px solid var(--kendo-color-success, #28a745);
      border-radius: 4px;
      font-size: 14px;
      flex-shrink: 0;
    }

  `]
})
export class CkTypeSelectorDialogComponent implements OnInit, OnDestroy {
  private readonly windowRef = inject(WindowRef);
  private readonly ckTypeSelectorService = inject(CkTypeSelectorService);
  private searchSubject = new Subject<string>();
  private subscriptions = new Subscription();
  /** The running type load; a new load replaces it. */
  private loadSubscription?: Subscription;

  protected readonly searchIcon = searchIcon;
  protected readonly filterClearIcon = filterClearIcon;

  public dialogTitle = DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES.defaultDialogTitle;
  public allowAbstract = true;

  private readonly messageOverrides = signal<Partial<CkTypeSelectorDialogMessages> | undefined>(undefined);
  /** Host overrides (`messages` input, dialog data) > host translation > English defaults. */
  private readonly texts = injectOctoUiTexts(
    CK_TYPE_SELECTOR_DIALOG_I18N_AREA,
    DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES,
    () => this.messageOverrides(),
  );

  /** The dialog texts in the host's language; follows a language switch. */
  public get _messages(): CkTypeSelectorDialogMessages & { search: string } {
    return this.texts() as CkTypeSelectorDialogMessages & { search: string };
  }

  @Input() set messages(value: Partial<CkTypeSelectorDialogMessages> | undefined) {
    this.messageOverrides.set(value);
  }

  public searchText = '';
  public selectedModel: string | null = null;
  public availableModels: string[] = [];

  public gridData: GridDataResult = { data: [], total: 0 };
  public isLoading = false;
  /** The error of the last failed type query, shown above the grid; null when the last query succeeded. */
  public loadError: string | null = null;
  public pageSize = 50;
  public skip = 0;

  public selectedKeys: string[] = [];
  public selectedType: CkTypeSelectorItem | null = null;

  // Selection key function - returns fullName as unique identifier
  public selectItemBy = (context: RowArgs): string => (context.dataItem as CkTypeSelectorItem).fullName;

  private initialCkModelIds?: string[];
  public derivedFromRtCkTypeId?: string;
  private excludedCkModels: readonly string[] = [];
  private lastClickTime = 0;
  private lastClickRtCkTypeId: string | null = null;

  /** Data passed from the service */
  public data?: CkTypeSelectorDialogData;

  ngOnInit(): void {
    if (this.data) {
      if (this.data.messages) {
        this.messageOverrides.set(this.data.messages);
      }
      this.dialogTitle = this.data.dialogTitle || this._messages.defaultDialogTitle;
      this.allowAbstract = this.data.allowAbstract ?? true;
      this.initialCkModelIds = this.data.ckModelIds;
      this.derivedFromRtCkTypeId = this.data.derivedFromRtCkTypeId;
      this.excludedCkModels = this.data.excludedCkModels ?? [];

      if (this.data.selectedCkTypeId) {
        this.selectedKeys = [this.data.selectedCkTypeId];
      }
    }

    // Set up search debouncing
    this.subscriptions.add(
      this.searchSubject.pipe(
        debounceTime(300),
        distinctUntilChanged()
      ).subscribe(() => {
        this.skip = 0;
        this.loadTypes();
      })
    );

    // Load initial types and extract available models
    this.loadTypes();
    if (!this.derivedFromRtCkTypeId) {
      this.loadAvailableModels();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.loadSubscription?.unsubscribe();
  }

  private loadTypes(): void {
    this.isLoading = true;
    this.loadError = null;

    const source$ = this.derivedFromRtCkTypeId
      ? this.getDerivedTypes(this.searchText || undefined)
      : this.ckTypeSelectorService.getCkTypes({
        ckModelIds: this.selectedModel ? [this.selectedModel] : this.initialCkModelIds,
        searchText: this.searchText || undefined,
        first: this.pageSize,
        skip: this.skip
      });

    // Only the latest load may fill the grid: an older answer arriving late must not overwrite a newer search or page.
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = source$.subscribe({
      next: (result: CkTypeSelectorResult) => {
        const items = withoutExcludedCkModels(result.items, this.excludedCkModels);
        if (this.derivedFromRtCkTypeId) {
          // The derived-types query returns the whole list (e.g. every type derived from System/Entity),
          // so the grid pages it here, without the excluded models.
          this.gridData = {
            data: items.slice(this.skip, this.skip + this.pageSize),
            total: items.length
          };
        } else {
          // The plain type query is already paged by the server; excluded types are left out of the page.
          this.gridData = {
            data: items,
            total: result.totalCount - (result.items.length - items.length)
          };
        }

        // Restore selection if exists (never an excluded type)
        if (this.selectedKeys.length > 0) {
          const selectedItem = items.find(
            (item: CkTypeSelectorItem) =>
              item.fullName === this.selectedKeys[0]
          );
          if (selectedItem) {
            this.selectedType = selectedItem;
          }
        }

        this.isLoading = false;
      },
      error: (error: unknown) => {
        console.error('CK type load error:', error);
        this.isLoading = false;
        this.gridData = { data: [], total: 0 };
        // Show the failure instead of an empty grid that reads as "no types exist".
        this.loadError = formatCkTypeLoadError(this._messages.loadError, error);
      }
    });
  }

  private getDerivedTypes(searchText?: string) {
    const derivedService = this.ckTypeSelectorService as {
      getDerivedCkTypes?: (
        rtCkTypeId: string,
        options?: {
          searchText?: string;
          ignoreAbstractTypes?: boolean;
          includeSelf?: boolean;
        }
      ) => import('rxjs').Observable<CkTypeSelectorResult>;
    };

    if (derivedService.getDerivedCkTypes) {
      return derivedService.getDerivedCkTypes(this.derivedFromRtCkTypeId!, {
        searchText
      });
    }

    return this.ckTypeSelectorService
      .getCkTypes({
        searchText,
        first: 1000,
        skip: 0
      })
      .pipe(
        map(result => this.filterDerivedTypesFallback(result, this.derivedFromRtCkTypeId!))
      );
  }

  private filterDerivedTypesFallback(
    result: CkTypeSelectorResult,
    baseRtCkTypeId: string
  ): CkTypeSelectorResult {
    const allowed = new Set<string>([baseRtCkTypeId]);
    let changed = true;

    while (changed) {
      changed = false;
      for (const item of result.items) {
        if (
          item.baseTypeRtCkTypeId &&
          allowed.has(item.baseTypeRtCkTypeId) &&
          !allowed.has(item.rtCkTypeId)
        ) {
          allowed.add(item.rtCkTypeId);
          changed = true;
        }
      }
    }

    const items = result.items.filter(item =>
      allowed.has(item.rtCkTypeId) && (this.allowAbstract || !item.isAbstract)
    );

    return { items, totalCount: items.length };
  }

  private loadAvailableModels(): void {
    // Load all types to extract unique models
    this.subscriptions.add(
      this.ckTypeSelectorService.getCkTypes({
        first: 1000
      }).subscribe(result => {
        const modelSet = new Set<string>();
        result.items.forEach(item => {
          // Extract model from fullName (format: "ModelName-Version/TypeName-Version")
          const modelMatch = item.fullName.match(/^([^/]+)\//);
          if (modelMatch) {
            modelSet.add(modelMatch[1]);
          }
        });
        this.availableModels = Array.from(modelSet).sort();
      })
    );
  }

  public onSearchChange(value: string): void {
    this.searchSubject.next(value);
  }

  public onModelFilterChange(_value: string | null): void {
    this.skip = 0;
    this.loadTypes();
  }

  public clearFilters(): void {
    this.searchText = '';
    this.selectedModel = null;
    this.skip = 0;
    this.loadTypes();
  }

  public onPageChange(event: PageChangeEvent): void {
    this.skip = event.skip;
    this.pageSize = event.take;
    this.loadTypes();
  }

  public onSelectionChange(event: SelectionEvent): void {
    const selectedItems = event.selectedRows;
    if (selectedItems && selectedItems.length > 0) {
      this.selectedType = selectedItems[0].dataItem as CkTypeSelectorItem;
    } else {
      this.selectedType = null;
    }
  }

  public onCellClick(event: CellClickEvent): void {
    const item = event.dataItem as CkTypeSelectorItem;
    const now = Date.now();
    if (item && item.rtCkTypeId === this.lastClickRtCkTypeId && (now - this.lastClickTime) < 400) {
      // Double-click detected
      if (!item.isAbstract || this.allowAbstract) {
        this.selectedType = item;
        this.onConfirm();
      }
    }
    this.lastClickTime = now;
    this.lastClickRtCkTypeId = item?.rtCkTypeId ?? null;
  }

  public onCancel(): void {
    this.windowRef.close();
  }

  public onConfirm(): void {
    if (this.selectedType) {
      const result: CkTypeSelectorDialogResult = {
        selectedCkType: this.selectedType
      };
      this.windowRef.close(result);
    }
  }
}
