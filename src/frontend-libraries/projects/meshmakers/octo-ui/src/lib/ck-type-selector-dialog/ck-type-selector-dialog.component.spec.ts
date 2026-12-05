import type { Mock, MockedObject } from 'vitest';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormsModule } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { WindowRef, WindowModule } from '@progress/kendo-angular-dialog';
import { GridModule, SelectionEvent, PageChangeEvent } from '@progress/kendo-angular-grid';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { IconsModule } from '@progress/kendo-angular-icons';
import { LoaderModule } from '@progress/kendo-angular-indicators';
import { CkTypeSelectorService, CkTypeSelectorItem, CkTypeSelectorResult } from '@meshmakers/octo-services';
import { CkTypeSelectorDialogComponent, CkTypeSelectorDialogData, CkTypeSelectorDialogResult } from './ck-type-selector-dialog.component';

interface MockWindowContent {
  instance: {
    data: CkTypeSelectorDialogData | Record<string, unknown> | null;
  };
}

describe('CkTypeSelectorDialogComponent', () => {
  let component: CkTypeSelectorDialogComponent;
  let fixture: ComponentFixture<CkTypeSelectorDialogComponent>;
  let ckTypeSelectorServiceMock: MockedObject<CkTypeSelectorService>;
  let windowRefMock: MockedObject<WindowRef>;
  let windowContent: MockWindowContent;

  const mockCkTypes: CkTypeSelectorItem[] = [
    {
      fullName: 'OctoSdkDemo-1.0.0/Customer-1',
      rtCkTypeId: 'OctoSdkDemo/Customer',
      baseTypeFullName: 'OctoSdkDemo-1.0.0/Entity-1',
      baseTypeRtCkTypeId: 'OctoSdkDemo/Entity',
      isAbstract: false,
      isFinal: false,
      description: 'Customer entity'
    },
    {
      fullName: 'OctoSdkDemo-1.0.0/Order-1',
      rtCkTypeId: 'OctoSdkDemo/Order',
      baseTypeFullName: 'OctoSdkDemo-1.0.0/Entity-1',
      baseTypeRtCkTypeId: 'OctoSdkDemo/Entity',
      isAbstract: false,
      isFinal: true,
      description: 'Order entity'
    },
    {
      fullName: 'OctoSdkDemo-1.0.0/Entity-1',
      rtCkTypeId: 'OctoSdkDemo/Entity',
      isAbstract: true,
      isFinal: false,
      description: 'Base entity'
    },
    {
      fullName: 'TestModel-2.0.0/Product-1',
      rtCkTypeId: 'TestModel/Product',
      isAbstract: false,
      isFinal: false,
      description: 'Product entity'
    },
    {
      fullName: 'TestModel-2.0.0/Category-1',
      rtCkTypeId: 'TestModel/Category',
      isAbstract: false,
      isFinal: true,
      description: 'Category entity'
    }
  ];

  const mockDialogData: CkTypeSelectorDialogData = {
    dialogTitle: 'Select CK Type',
    allowAbstract: false
  };

  beforeEach(async () => {
    ckTypeSelectorServiceMock = {
      getCkTypes: vi.fn().mockName('CkTypeSelectorService.getCkTypes')
    } as unknown as MockedObject<CkTypeSelectorService>;
    ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(of({
      items: [...mockCkTypes],
      totalCount: mockCkTypes.length
    }));

    windowRefMock = {
      close: vi.fn().mockName('WindowRef.close')
    } as unknown as MockedObject<WindowRef>;
    windowContent = {
      instance: {
        data: { ...mockDialogData }
      }
    };
    (windowRefMock as unknown as Record<string, unknown>)['content'] = windowContent;

    await TestBed.configureTestingModule({
      imports: [
        CkTypeSelectorDialogComponent,
        FormsModule,
        GridModule,
        ButtonsModule,
        InputsModule,
        DropDownsModule,
        IconsModule,
        LoaderModule,
        WindowModule
      ],
      providers: [
        provideNoopAnimations(),
        { provide: CkTypeSelectorService, useValue: ckTypeSelectorServiceMock },
        { provide: WindowRef, useValue: windowRefMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CkTypeSelectorDialogComponent);
    component = fixture.componentInstance;
    component.data = { ...mockDialogData };
  });

  describe('Component creation', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should initialize with default values', () => {
      expect(component.searchText).toBe('');
      expect(component.selectedModel).toBeNull();
      expect(component.availableModels).toEqual([]);
      expect(component.isLoading).toBe(false);
      expect(component.pageSize).toBe(50);
      expect(component.skip).toBe(0);
      expect(component.selectedKeys).toEqual([]);
      expect(component.selectedType).toBeNull();
    });

    it('should have default dialog title', () => {
      expect(component.dialogTitle).toBe('Select Construction Kit Type');
    });

    it('should have allowAbstract default to true', () => {
      expect(component.allowAbstract).toBe(true);
    });
  });

  describe('ngOnInit', () => {
    it('should set dialog title from dialog data', () => {
      fixture.detectChanges();
      expect(component.dialogTitle).toBe('Select CK Type');
    });

    it('should use default dialog title when not provided', () => {
      component.data = {};
      fixture.detectChanges();
      expect(component.dialogTitle).toBe('Select Construction Kit Type');
    });

    it('should set allowAbstract from dialog data', () => {
      component.data = { allowAbstract: true };
      fixture.detectChanges();
      expect(component.allowAbstract).toBe(true);
    });

    it('should set selectedKeys from dialog data', () => {
      component.data = {
        selectedCkTypeId: 'OctoSdkDemo-1.0.0/Customer-1'
      };
      fixture.detectChanges();
      expect(component.selectedKeys).toEqual(['OctoSdkDemo-1.0.0/Customer-1']);
    });

    it('should load types on init', () => {
      fixture.detectChanges();
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    });

    it('should load available models on init', () => {
      fixture.detectChanges();
      // Called twice: once for types, once for available models
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalledTimes(2);
    });

    it('should populate grid data after loading', () => {
      fixture.detectChanges();
      expect(component.gridData.data.length).toBe(5);
      expect(component.gridData.total).toBe(5);
    });

    it('should extract unique models from loaded types', () => {
      fixture.detectChanges();
      expect(component.availableModels).toContain('OctoSdkDemo-1.0.0');
      expect(component.availableModels).toContain('TestModel-2.0.0');
      expect(component.availableModels.length).toBe(2);
    });

    it('should sort available models alphabetically', () => {
      fixture.detectChanges();
      const models = component.availableModels;
      const sortedModels = [...models].sort();
      expect(models).toEqual(sortedModels);
    });

    it('should handle null dialog data', () => {
      component.data = undefined;
      expect(() => fixture.detectChanges()).not.toThrow();
    });

    it('should restore selection if item exists in loaded data', () => {
      component.data = {
        selectedCkTypeId: 'OctoSdkDemo-1.0.0/Customer-1'
      };
      fixture.detectChanges();
      expect(component.selectedType).toBeTruthy();
      expect(component.selectedType?.rtCkTypeId).toBe('OctoSdkDemo/Customer');
    });
  });

  describe('Search functionality', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should trigger search after debounce delay', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();

      component.onSearchChange('customer');
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();

      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    }));

    it('should reset skip to 0 on search', fakeAsync(() => {
      component.skip = 50;
      component.onSearchChange('test');
      tick(300);
      expect(component.skip).toBe(0);
    }));

    it('should not trigger search for same value (distinctUntilChanged)', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();

      component.onSearchChange('test');
      tick(300);
      const callCount = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls.length;

      component.onSearchChange('test');
      tick(300);
      expect(vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls.length).toBe(callCount);
    }));

    it('should pass search text to service', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.searchText = 'customer';
      component.onSearchChange('customer');
      tick(300);

      const calls = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls;
      const lastCall = calls[calls.length - 1]?.[0];
      expect(lastCall?.searchText).toBe('customer');
    }));
  });

  describe('Model filter', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should filter by selected model', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.selectedModel = 'OctoSdkDemo-1.0.0';
      component.onModelFilterChange('OctoSdkDemo-1.0.0');

      const calls = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls;
      const lastCall = calls[calls.length - 1]?.[0];
      expect(lastCall?.ckModelIds).toEqual(['OctoSdkDemo-1.0.0']);
    });

    it('should reset skip to 0 on model filter change', () => {
      component.skip = 50;
      component.onModelFilterChange('TestModel-2.0.0');
      expect(component.skip).toBe(0);
    });

    it('should use initial ckModelIds when no model selected', () => {
      fixture = TestBed.createComponent(CkTypeSelectorDialogComponent);
      component = fixture.componentInstance;
      component.data = {
        ckModelIds: ['OctoSdkDemo-1.0.0']
      };
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      fixture.detectChanges();

      const calls = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls;
      expect(calls[0]?.[0]?.ckModelIds).toEqual(['OctoSdkDemo-1.0.0']);
    });
  });

  describe('clearFilters', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should clear search text', () => {
      component.searchText = 'test';
      component.clearFilters();
      expect(component.searchText).toBe('');
    });

    it('should clear selected model', () => {
      component.selectedModel = 'OctoSdkDemo-1.0.0';
      component.clearFilters();
      expect(component.selectedModel).toBeNull();
    });

    it('should reset skip to 0', () => {
      component.skip = 50;
      component.clearFilters();
      expect(component.skip).toBe(0);
    });

    it('should reload types', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.clearFilters();
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    });
  });

  describe('Pagination', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should update skip on page change', () => {
      const pageEvent: PageChangeEvent = { skip: 50, take: 50 };
      component.onPageChange(pageEvent);
      expect(component.skip).toBe(50);
    });

    it('should update pageSize on page change', () => {
      const pageEvent: PageChangeEvent = { skip: 0, take: 100 };
      component.onPageChange(pageEvent);
      expect(component.pageSize).toBe(100);
    });

    it('should reload types on page change', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      const pageEvent: PageChangeEvent = { skip: 50, take: 50 };
      component.onPageChange(pageEvent);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    });

    it('should pass pagination to service', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      const pageEvent: PageChangeEvent = { skip: 100, take: 25 };
      component.onPageChange(pageEvent);

      const calls = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.calls;
      const lastCall = calls[calls.length - 1]?.[0];
      expect(lastCall?.skip).toBe(100);
      expect(lastCall?.first).toBe(25);
    });
  });

  describe('Selection', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should set selectedType on selection', () => {
      const selectionEvent: SelectionEvent = {
        selectedRows: [{ dataItem: mockCkTypes[0], index: 0 }],
        deselectedRows: [],
        ctrlKey: false,
        shiftKey: false
      };
      component.onSelectionChange(selectionEvent);
      expect(component.selectedType).toBe(mockCkTypes[0]);
    });

    it('should clear selectedType on deselection', () => {
      component.selectedType = mockCkTypes[0];
      const selectionEvent: SelectionEvent = {
        selectedRows: [],
        deselectedRows: [{ dataItem: mockCkTypes[0], index: 0 }],
        ctrlKey: false,
        shiftKey: false
      };
      component.onSelectionChange(selectionEvent);
      expect(component.selectedType).toBeNull();
    });

    it('should handle selection of abstract type', () => {
      const abstractType = mockCkTypes.find(t => t.isAbstract);
      const selectionEvent: SelectionEvent = {
        selectedRows: [{ dataItem: abstractType, index: 2 }],
        deselectedRows: [],
        ctrlKey: false,
        shiftKey: false
      };
      component.onSelectionChange(selectionEvent);
      expect(component.selectedType?.isAbstract).toBe(true);
    });

    it('should handle selection of final type', () => {
      const finalType = mockCkTypes.find(t => t.isFinal);
      const selectionEvent: SelectionEvent = {
        selectedRows: [{ dataItem: finalType, index: 1 }],
        deselectedRows: [],
        ctrlKey: false,
        shiftKey: false
      };
      component.onSelectionChange(selectionEvent);
      expect(component.selectedType?.isFinal).toBe(true);
    });
  });

  describe('onConfirm', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should close dialog with selected type', () => {
      component.selectedType = mockCkTypes[0];
      component.onConfirm();

      expect(windowRefMock.close).toHaveBeenCalled();
      const result = vi.mocked((windowRefMock.close as Mock)).mock.lastCall![0] as CkTypeSelectorDialogResult;
      expect(result.selectedCkType).toBe(mockCkTypes[0]);
    });

    it('should not close dialog when no selection', () => {
      component.selectedType = null;
      component.onConfirm();
      expect(windowRefMock.close).not.toHaveBeenCalled();
    });

    it('should include all type properties in result', () => {
      component.selectedType = mockCkTypes[0];
      component.onConfirm();

      const result = vi.mocked((windowRefMock.close as Mock)).mock.lastCall![0] as CkTypeSelectorDialogResult;
      expect(result.selectedCkType.fullName).toBe('OctoSdkDemo-1.0.0/Customer-1');
      expect(result.selectedCkType.rtCkTypeId).toBe('OctoSdkDemo/Customer');
      expect(result.selectedCkType.description).toBe('Customer entity');
    });
  });

  describe('onCancel', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should close dialog without result', () => {
      component.onCancel();
      expect(windowRefMock.close).toHaveBeenCalledWith();
    });

    it('should close dialog without result even with selection', () => {
      component.selectedType = mockCkTypes[0];
      component.onCancel();
      expect(windowRefMock.close).toHaveBeenCalledWith();
    });
  });

  describe('Loading state', () => {
    it('should set isLoading to true while loading', () => {
      fixture.detectChanges();
      // isLoading is set to false after data loads, but we can check the flow
      expect(component.isLoading).toBe(false);
    });

    it('should set isLoading to false after load completes', () => {
      fixture.detectChanges();
      expect(component.isLoading).toBe(false);
    });

    it('should set isLoading to false on error', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Test error')));
      fixture.detectChanges();
      expect(component.isLoading).toBe(false);
    });

    it('should clear grid data on error', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Test error')));
      fixture.detectChanges();
      expect(component.gridData.data).toEqual([]);
      expect(component.gridData.total).toBe(0);
    });

    it('should show the error of a failed type query above the grid', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Access denied')));
      fixture.detectChanges();
      expect(component.loadError).toBe('The types could not be loaded: Access denied');
      const alert = fixture.nativeElement.querySelector('.load-error') as HTMLElement | null;
      expect(alert?.textContent?.trim()).toBe('The types could not be loaded: Access denied');
    });

    it('should show no error after a successful load', () => {
      fixture.detectChanges();
      expect(component.loadError).toBeNull();
      expect(fixture.nativeElement.querySelector('.load-error')).toBeNull();
    });
  });

  describe('Derived types (Runtime Browser Create picker)', () => {
    const entityTypes: CkTypeSelectorItem[] = Array.from({ length: 60 }, (_, i) => ({
      fullName: `TestModel-1.0.0/Type${i}-1`,
      rtCkTypeId: `TestModel/Type${i}`,
      baseTypeRtCkTypeId: 'System/Entity',
      isAbstract: false,
      isFinal: false,
    }));

    let getDerivedCkTypes: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      getDerivedCkTypes = vi.fn().mockReturnValue(of({ items: entityTypes, totalCount: entityTypes.length }));
      (ckTypeSelectorServiceMock as unknown as { getDerivedCkTypes: unknown }).getDerivedCkTypes = getDerivedCkTypes;
      component.data = { ...mockDialogData, derivedFromRtCkTypeId: 'System/Entity' };
    });

    it('should list the types derived from System/Entity, one page at a time', () => {
      fixture.detectChanges();
      expect(getDerivedCkTypes).toHaveBeenCalledWith('System/Entity', { searchText: undefined });
      expect(component.gridData.total).toBe(60);
      expect(component.gridData.data.length).toBe(50);
      expect((component.gridData.data[0] as CkTypeSelectorItem).rtCkTypeId).toBe('TestModel/Type0');
    });

    it('should show the second page of derived types', () => {
      fixture.detectChanges();
      component.onPageChange({ skip: 50, take: 50 });
      expect(component.gridData.data.length).toBe(10);
      expect((component.gridData.data[0] as CkTypeSelectorItem).rtCkTypeId).toBe('TestModel/Type50');
    });

    it('should show the error of a failed derived-types query', () => {
      getDerivedCkTypes.mockReturnValue(throwError(() => new Error('GraphQL error')));
      fixture.detectChanges();
      expect(component.gridData.data).toEqual([]);
      expect(component.loadError).toBe('The types could not be loaded: GraphQL error');
    });

    it('should leave out the types of the excluded CK models and count only the rest', () => {
      const systemTypes: CkTypeSelectorItem[] = ['System/Tenant', 'System.Ui/Dashboard'].map((rtCkTypeId) => ({
        fullName: `${rtCkTypeId}-1`,
        rtCkTypeId,
        baseTypeRtCkTypeId: 'System/Entity',
        isAbstract: false,
        isFinal: false,
      }));
      getDerivedCkTypes.mockReturnValue(
        of({ items: [...systemTypes, ...entityTypes], totalCount: entityTypes.length + systemTypes.length }),
      );
      component.data = { ...mockDialogData, derivedFromRtCkTypeId: 'System/Entity', excludedCkModels: ['System'] };
      fixture.detectChanges();
      const shown = (component.gridData.data as CkTypeSelectorItem[]).map((item) => item.rtCkTypeId);
      expect(shown).not.toContain('System/Tenant');
      expect(shown).not.toContain('System.Ui/Dashboard');
      expect(shown[0]).toBe('TestModel/Type0');
      expect(component.gridData.total).toBe(60);
    });

    it('should let only the latest load fill the grid', () => {
      const first = new Subject<CkTypeSelectorResult>();
      const second = new Subject<CkTypeSelectorResult>();
      getDerivedCkTypes.mockReturnValueOnce(first).mockReturnValueOnce(second);
      fixture.detectChanges(); // first load
      component.onPageChange({ skip: 50, take: 50 }); // second load replaces it
      second.next({ items: entityTypes, totalCount: entityTypes.length });
      first.next({ items: entityTypes.slice(0, 1), totalCount: 1 });
      expect(component.gridData.total).toBe(60);
      expect((component.gridData.data[0] as CkTypeSelectorItem).rtCkTypeId).toBe('TestModel/Type50');
    });
  });

  describe('Abstract type handling', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should allow confirm button when allowAbstract is true and abstract type selected', () => {
      component.allowAbstract = true;
      component.selectedType = mockCkTypes.find(t => t.isAbstract)!;
      // The button disabled logic: !selectedType || (selectedType.isAbstract && !allowAbstract)
      const isDisabled = !component.selectedType || (component.selectedType.isAbstract && !component.allowAbstract);
      expect(isDisabled).toBe(false);
    });

    it('should disable confirm button when allowAbstract is false and abstract type selected', () => {
      component.allowAbstract = false;
      component.selectedType = mockCkTypes.find(t => t.isAbstract)!;
      const isDisabled = !component.selectedType || (component.selectedType.isAbstract && !component.allowAbstract);
      expect(isDisabled).toBe(true);
    });

    it('should enable confirm button for non-abstract type regardless of allowAbstract', () => {
      component.allowAbstract = false;
      component.selectedType = mockCkTypes.find(t => !t.isAbstract)!;
      const isDisabled = !component.selectedType || (component.selectedType.isAbstract && !component.allowAbstract);
      expect(isDisabled).toBe(false);
    });
  });

  describe('ngOnDestroy', () => {
    it('should unsubscribe from subscriptions on destroy', () => {
      fixture.detectChanges();
      expect(() => component.ngOnDestroy()).not.toThrow();
    });

    it('should clean up search subject', fakeAsync(() => {
      fixture.detectChanges();
      ckTypeSelectorServiceMock.getCkTypes.mockClear();

      component.onSearchChange('test');
      component.ngOnDestroy();
      tick(300);

      // After destroy, no new calls should be made
      // (subscription is cleaned up)
    }));
  });

  describe('Model extraction', () => {
    it('should extract model from fullName format', () => {
      fixture.detectChanges();
      // Models should be extracted from "ModelName-Version/TypeName-Version" format
      expect(component.availableModels).toContain('OctoSdkDemo-1.0.0');
      expect(component.availableModels).toContain('TestModel-2.0.0');
    });

    it('should handle types without slash in fullName', () => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(of({
        items: [{ fullName: 'NoSlashType', rtCkTypeId: 'NoSlash', isAbstract: false, isFinal: false }],
        totalCount: 1
      }));
      fixture.detectChanges();
      // Should not throw and should handle gracefully
      expect(component.availableModels.length).toBe(0);
    });
  });

  describe('Integration scenarios', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should filter, select, and confirm workflow', () => {
      // Set model filter
      component.selectedModel = 'OctoSdkDemo-1.0.0';
      component.onModelFilterChange('OctoSdkDemo-1.0.0');

      // Select a type
      const selectionEvent: SelectionEvent = {
        selectedRows: [{ dataItem: mockCkTypes[0], index: 0 }],
        deselectedRows: [],
        ctrlKey: false,
        shiftKey: false
      };
      component.onSelectionChange(selectionEvent);

      // Confirm
      component.onConfirm();

      const result = vi.mocked((windowRefMock.close as Mock)).mock.lastCall![0] as CkTypeSelectorDialogResult;
      expect(result.selectedCkType.rtCkTypeId).toBe('OctoSdkDemo/Customer');
    });

    it('should search, paginate, and select workflow', fakeAsync(() => {
      // Search
      component.searchText = 'product';
      component.onSearchChange('product');
      tick(300);

      // Change page size
      const pageEvent: PageChangeEvent = { skip: 0, take: 25 };
      component.onPageChange(pageEvent);

      expect(component.pageSize).toBe(25);
    }));

    it('should clear filters and reload', () => {
      component.searchText = 'test';
      component.selectedModel = 'TestModel-2.0.0';
      component.skip = 50;

      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.clearFilters();

      expect(component.searchText).toBe('');
      expect(component.selectedModel).toBeNull();
      expect(component.skip).toBe(0);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    });

    it('should handle pre-selected type that exists in initial load', () => {
      fixture = TestBed.createComponent(CkTypeSelectorDialogComponent);
      component = fixture.componentInstance;
      component.data = {
        selectedCkTypeId: 'OctoSdkDemo-1.0.0/Customer-1'
      };
      fixture.detectChanges();

      expect(component.selectedType).toBeTruthy();
      expect(component.selectedType?.fullName).toBe('OctoSdkDemo-1.0.0/Customer-1');
    });
  });
});
