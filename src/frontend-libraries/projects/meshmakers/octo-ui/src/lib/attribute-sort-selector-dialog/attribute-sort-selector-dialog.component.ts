import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AttributeItem,
  AttributeSelectorService,
  AttributeValueTypeDto,
} from '@meshmakers/octo-services';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { WindowModule, WindowRef } from '@progress/kendo-angular-dialog';
import { DropDownListModule } from '@progress/kendo-angular-dropdowns';
import {
  CellClickEvent,
  GridDataResult,
  GridModule,
} from '@progress/kendo-angular-grid';
import { IconsModule } from '@progress/kendo-angular-icons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import {
  searchIcon,
  sortAscSmallIcon,
  sortDescSmallIcon,
} from '@progress/kendo-svg-icons';
import { Subject } from 'rxjs';
import { injectOctoUiTexts, formatOctoUiText } from '../texts/octo-ui-texts';
import {
  ATTRIBUTE_SELECTOR_I18N_AREA,
  DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES,
  ValueTypeFilterOption,
  valueTypeFilterOptions,
} from '../attribute-selector-dialog/attribute-selector-dialog.messages';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

export interface AttributeSortItem {
  attributePath: string;
  attributeValueType: string;
  sortOrder: 'standard' | 'ascending' | 'descending';
}

export interface AttributeSortSelectorDialogData {
  ckTypeId: string;
  selectedAttributes?: AttributeSortItem[];
  dialogTitle?: string;
  /** When set, controls whether navigation properties are included in the attribute list */
  includeNavigationProperties?: boolean;
  /** When true, hides the navigation property controls (if they were to be added) */
  hideNavigationControls?: boolean;
  /** When set, restricts the available attributes to only these attribute paths (filtered client-side after fetching) */
  attributePaths?: string[];
  /**
   * Virtual attributes appended to the available list — useful for stream-data fields
   * like `timestamp` that aren't part of the CK type's attribute graph but are sortable
   * on the per-archive CrateDB table. Bypasses the `attributePaths` restriction.
   */
  additionalAttributes?: AttributeItem[];
}

export interface AttributeSortSelectorDialogResult {
  selectedAttributes: AttributeSortItem[];
}

export interface SortOption {
  text: string;
  value: 'standard' | 'ascending' | 'descending';
}

@Component({
  selector: 'mm-attribute-sort-selector-dialog',
  standalone: true,
  host: { 'data-component': 'attribute-sort-selector' },
  imports: [
    CommonModule,
    FormsModule,
    GridModule,
    ButtonsModule,
    InputsModule,
    DropDownListModule,
    IconsModule,
    WindowModule,
  ],
  template: `
    <div class="attribute-sort-selector-container">
      <!-- Filter Section -->
      <div class="filter-container">
        <kendo-textbox
          [(ngModel)]="searchText"
          (ngModelChange)="onSearchChange($event)"
          [placeholder]="m().searchPlaceholder"
          class="search-input"
        >
          <ng-template kendoTextBoxSuffixTemplate>
            <button
              kendoButton
              [svgIcon]="searchIcon"
              fillMode="clear"
            [title]="m().search"
            [attr.aria-label]="m().search"
            ></button>
          </ng-template>
        </kendo-textbox>
        <kendo-dropdownlist
          [data]="valueTypeOptions"
          [(ngModel)]="selectedValueTypeFilter"
          (valueChange)="onValueTypeFilterChange($event)"
          textField="text"
          valueField="value"
          [valuePrimitive]="true"
          class="type-filter-dropdown"
        >
        </kendo-dropdownlist>
      </div>

      <!-- Main Content Area - All side by side -->
      <div class="lists-container">
        <!-- Available Attributes -->
        <div class="list-section">
          <h4>{{ m().availableAttributes }}</h4>
          <kendo-grid
            [data]="availableGridData"
            [scrollable]="'scrollable'"
            [selectable]="{ mode: 'single', enabled: true }"
            [kendoGridSelectBy]="'attributePath'"
            [(selectedKeys)]="selectedAvailableKeys"
            (cellClick)="onAvailableCellClick($event)"
            [resizable]="true"
            class="attribute-grid"
          >
            <kendo-grid-column
              field="attributePath"
              [title]="m().columnAttributePath"
              [width]="250"
            ></kendo-grid-column>
            <kendo-grid-column
              field="attributeValueType"
              [title]="m().columnType"
              [width]="100"
            ></kendo-grid-column>
            <kendo-grid-column
              field="description"
              [title]="m().columnDescription"
            ></kendo-grid-column>
          </kendo-grid>
        </div>

        <!-- Sort Options in center -->
        <div class="sort-options-section">
          <h4>{{ m().sortOrder }}</h4>
          <div class="sort-buttons">
            <button
              kendoButton
              [fillMode]="currentSortOrder === 'standard' ? 'solid' : 'outline'"
              [themeColor]="
                currentSortOrder === 'standard' ? 'primary' : 'base'
              "
              (click)="setSortOrder('standard')"
              class="sort-button"
              [title]="m().sortStandardHint"
            >
              —
            </button>
            <button
              kendoButton
              [svgIcon]="sortAscIcon"
              [fillMode]="
                currentSortOrder === 'ascending' ? 'solid' : 'outline'
              "
              [themeColor]="
                currentSortOrder === 'ascending' ? 'primary' : 'base'
              "
              (click)="setSortOrder('ascending')"
              class="sort-button"
              [title]="m().sortAscending" [attr.aria-label]="m().sortAscending"
            ></button>
            <button
              kendoButton
              [svgIcon]="sortDescIcon"
              [fillMode]="
                currentSortOrder === 'descending' ? 'solid' : 'outline'
              "
              [themeColor]="
                currentSortOrder === 'descending' ? 'primary' : 'base'
              "
              (click)="setSortOrder('descending')"
              class="sort-button"
              [title]="m().sortDescending" [attr.aria-label]="m().sortDescending"
            ></button>
          </div>

          <button
            kendoButton
            themeColor="primary"
            [disabled]="selectedAvailableKeys.length === 0"
            (click)="addAttributeWithSort()"
            class="add-button"
          >
            {{ m().addWithSort }}
          </button>
        </div>

        <!-- Selected Attributes -->
        <div class="list-section">
          <h4>{{ format(m().selectedCount, { count: selectedAttributes.length }) }}</h4>
          <kendo-grid
            [data]="selectedGridData"
            [scrollable]="'scrollable'"
            [selectable]="{ mode: 'single', enabled: true }"
            [kendoGridSelectBy]="'attributePath'"
            [(selectedKeys)]="selectedChosenKeys"
            (cellClick)="onSelectedCellClick($event)"
            [resizable]="true"
            class="attribute-grid"
          >
            <kendo-grid-column
              field="attributePath"
              [title]="m().columnAttributePath"
              [width]="180"
            ></kendo-grid-column>
            <kendo-grid-column field="sortOrder" [title]="m().columnSort" [width]="100">
              <ng-template kendoGridCellTemplate let-dataItem>
                <div class="sort-display">
                  <span class="sort-indicator">{{
                    getSortIndicator(dataItem.sortOrder)
                  }}</span>
                  <span>{{ getSortText(dataItem.sortOrder) }}</span>
                </div>
              </ng-template>
            </kendo-grid-column>
            <kendo-grid-column title="" [width]="50">
              <ng-template kendoGridCellTemplate let-dataItem>
                <button
                  kendoButton
                  size="small"
                  fillMode="flat"
                  (click)="removeAttribute(dataItem)"
                  [title]="m().remove"
                  [attr.aria-label]="m().remove"
                >
                  ✕
                </button>
              </ng-template>
            </kendo-grid-column>
          </kendo-grid>
        </div>
      </div>

      <!-- Action Bar -->
      <div class="mm-dialog-actions">
        <button kendoButton (click)="onCancel()">{{ m().cancel }}</button>
        <button kendoButton themeColor="primary" (click)="onOk()">{{ m().apply }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }

      .attribute-sort-selector-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        padding: 16px 20px;
        box-sizing: border-box;
        gap: 16px;
      }

      .filter-container {
        display: flex;
        gap: 12px;
        flex-shrink: 0;
      }

      .search-input {
        flex: 1;
      }

      .type-filter-dropdown {
        width: 160px;
        flex-shrink: 0;
      }

      .lists-container {
        display: flex;
        gap: 16px;
        flex: 1;
        min-height: 0;
      }

      .list-section {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
      }

      .list-section h4,
      .sort-options-section h4 {
        margin: 0 0 10px 0;
        font-size: 0.85rem;
        font-weight: 600;
        flex-shrink: 0;
      }

      .attribute-grid {
        border-radius: 4px;
        flex: 1;
        min-height: 200px;
      }

      .attribute-grid ::ng-deep .k-grid-table tbody tr {
        cursor: pointer;
      }

      .sort-options-section {
        width: 120px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        padding-top: 32px;
      }

      .sort-buttons {
        display: flex;
        flex-direction: row;
        gap: 4px;
      }

      .sort-button {
        flex: 1;
        min-width: 36px;
        height: 36px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .add-button {
        width: 100%;
        margin-top: 16px;
      }

      .sort-display {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .sort-indicator {
        font-size: 14px;
        font-weight: bold;
        color: var(--kendo-color-primary, #ff6358);
      }

    `,
  ],
})
export class AttributeSortSelectorDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);
  private readonly attributeService = inject(AttributeSelectorService);
  private searchSubject = new Subject<string>();

  // Dialog data
  public data!: AttributeSortSelectorDialogData;
  public ckTypeId!: string;
  public includeNavigationProperties: boolean | undefined = undefined;
  private attributePathsSet: Set<string> | null = null;
  public searchText = '';
  public currentSortOrder: 'standard' | 'ascending' | 'descending' = 'standard';
  public selectedValueTypeFilter: AttributeValueTypeDto | null = null;

  // Grid data
  public availableAttributes: AttributeItem[] = [];
  public selectedAttributes: AttributeSortItem[] = [];
  public availableGridData: GridDataResult = { data: [], total: 0 };
  public selectedGridData: GridDataResult = { data: [], total: 0 };

  // Selection tracking
  public selectedAvailableKeys: string[] = [];
  public selectedChosenKeys: string[] = [];

  // Double-click tracking
  private lastClickTime = 0;
  private lastClickedItem: string | null = null;
  private readonly doubleClickDelay = 300;

  // UI configuration
  public dialogTitle = DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES.sortDialogTitle;

  /** The dialog texts in the host's language (follow a language switch). */
  protected readonly m = injectOctoUiTexts(ATTRIBUTE_SELECTOR_I18N_AREA, DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES);
  protected readonly format = formatOctoUiText;
  private readonly sortOptionsSignal = computed<SortOption[]>(() => [
    { text: this.m().sortStandard, value: 'standard' },
    { text: this.m().sortAscending, value: 'ascending' },
    { text: this.m().sortDescending, value: 'descending' },
  ]);
  private readonly valueTypeOptionsSignal = computed(() => valueTypeFilterOptions(this.m().allTypes));

  public get sortOptions(): SortOption[] {
    return this.sortOptionsSignal();
  }

  /** Value type filter: "all types" in the host's language, then the CK value type names. */
  public get valueTypeOptions(): ValueTypeFilterOption[] {
    return this.valueTypeOptionsSignal();
  }

  // Icons
  protected readonly searchIcon = searchIcon;
  protected readonly sortAscIcon = sortAscSmallIcon;
  protected readonly sortDescIcon = sortDescSmallIcon;

  ngOnInit(): void {
    // Get dialog data
    if (this.data) {
      this.ckTypeId = this.data.ckTypeId;
      this.dialogTitle =
        this.data.dialogTitle || this.m().sortDialogTitle;
      this.includeNavigationProperties = this.data.includeNavigationProperties;
      this.attributePathsSet = this.data.attributePaths ? new Set(this.data.attributePaths) : null;

      if (
        this.data.selectedAttributes &&
        this.data.selectedAttributes.length > 0
      ) {
        this.selectedAttributes = [...this.data.selectedAttributes];
        this.updateSelectedGrid();
      }
    }

    // Set up search debouncing
    this.searchSubject
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe((searchText) => {
        this.loadAvailableAttributes(searchText);
      });

    // Load initial data
    this.loadAvailableAttributes();
  }

  private loadAvailableAttributes(searchTerm?: string): void {
    this.attributeService.getAvailableAttributes(
      this.ckTypeId, undefined, undefined, undefined,
      this.selectedValueTypeFilter || undefined,
      searchTerm || undefined,
      this.includeNavigationProperties,
      undefined
    ).subscribe(result => {
      // Filter out already selected attributes
      const selectedPaths = new Set(this.selectedAttributes.map(a => a.attributePath));

      // Apply client-side attribute path restriction if set
      const filteredItems = this.attributePathsSet
        ? result.items.filter(item => this.attributePathsSet!.has(item.attributePath))
        : result.items;

      // Append virtual attributes (e.g. stream-data `timestamp`) — these bypass the
      // attributePaths restriction since they're not part of the CK type's graph.
      const virtuals = (this.data?.additionalAttributes ?? []).filter(a =>
        !selectedPaths.has(a.attributePath) &&
        !filteredItems.some(i => i.attributePath === a.attributePath) &&
        (searchTerm ? a.attributePath.toLowerCase().includes(searchTerm.toLowerCase()) : true)
      );

      this.availableAttributes = [
        ...filteredItems.filter(item => !selectedPaths.has(item.attributePath)),
        ...virtuals
      ];
      this.updateAvailableGrid();
    });
  }

  public onSearchChange(value: string): void {
    this.searchSubject.next(value);
  }

  public onValueTypeFilterChange(_value: AttributeValueTypeDto | null): void {
    this.loadAvailableAttributes(this.searchText || undefined);
  }

  public setSortOrder(order: 'standard' | 'ascending' | 'descending'): void {
    this.currentSortOrder = order;
  }

  public addAttributeWithSort(): void {
    if (this.selectedAvailableKeys.length === 0) return;

    const attributePath = this.selectedAvailableKeys[0];
    const attribute = this.availableAttributes.find(
      (a) => a.attributePath === attributePath,
    );

    if (attribute) {
      this.addAttributeToSelected(attribute);
    }
  }

  public onAvailableCellClick(event: CellClickEvent): void {
    const dataItem = event.dataItem as AttributeItem;
    if (!dataItem) return;

    const currentTime = Date.now();
    const attributePath = dataItem.attributePath;

    if (
      this.lastClickedItem === attributePath &&
      currentTime - this.lastClickTime <= this.doubleClickDelay
    ) {
      // Double-click detected - add attribute with current sort
      this.addAttributeToSelected(dataItem);
      this.lastClickTime = 0;
      this.lastClickedItem = null;
    } else {
      this.lastClickTime = currentTime;
      this.lastClickedItem = attributePath;
    }
  }

  public onSelectedCellClick(event: CellClickEvent): void {
    const dataItem = event.dataItem as AttributeSortItem;
    if (!dataItem) return;

    const currentTime = Date.now();
    const attributePath = dataItem.attributePath;

    if (
      this.lastClickedItem === attributePath &&
      currentTime - this.lastClickTime <= this.doubleClickDelay
    ) {
      // Double-click detected - remove attribute
      this.removeAttribute(dataItem);
      this.lastClickTime = 0;
      this.lastClickedItem = null;
    } else {
      this.lastClickTime = currentTime;
      this.lastClickedItem = attributePath;
    }
  }

  private addAttributeToSelected(attribute: AttributeItem): void {
    const sortItem: AttributeSortItem = {
      attributePath: attribute.attributePath,
      attributeValueType: attribute.attributeValueType,
      sortOrder: this.currentSortOrder,
    };

    this.selectedAttributes.push(sortItem);

    // Remove from available
    this.availableAttributes = this.availableAttributes.filter(
      (item) => item.attributePath !== attribute.attributePath,
    );

    // Clear selections
    this.selectedAvailableKeys = [];

    this.updateGrids();
  }

  public removeAttribute(attribute: AttributeSortItem): void {
    // Remove from selected
    this.selectedAttributes = this.selectedAttributes.filter(
      (item) => item.attributePath !== attribute.attributePath,
    );

    // Add back to available (convert back to AttributeItem)
    const availableItem: AttributeItem = {
      attributePath: attribute.attributePath,
      attributeValueType: attribute.attributeValueType,
    };

    this.availableAttributes.push(availableItem);
    this.availableAttributes.sort((a, b) =>
      a.attributePath.localeCompare(b.attributePath),
    );

    // Clear selections
    this.selectedChosenKeys = this.selectedChosenKeys.filter(
      (key) => key !== attribute.attributePath,
    );

    this.updateGrids();
  }

  public getSortIndicator(sortOrder: string): string {
    switch (sortOrder) {
      case 'ascending':
        return '↑';
      case 'descending':
        return '↓';
      default:
        return '';
    }
  }

  public getSortText(sortOrder: string): string {
    const option = this.sortOptions.find((opt) => opt.value === sortOrder);
    return option?.text || sortOrder;
  }

  private updateGrids(): void {
    this.updateAvailableGrid();
    this.updateSelectedGrid();
  }

  private updateAvailableGrid(): void {
    this.availableGridData = {
      data: this.availableAttributes,
      total: this.availableAttributes.length,
    };
  }

  private updateSelectedGrid(): void {
    this.selectedGridData = {
      data: this.selectedAttributes,
      total: this.selectedAttributes.length,
    };
  }

  public onOk(): void {
    const result: AttributeSortSelectorDialogResult = {
      selectedAttributes: this.selectedAttributes,
    };
    this.windowRef.close(result);
  }

  public onCancel(): void {
    this.windowRef.close();
  }
}
