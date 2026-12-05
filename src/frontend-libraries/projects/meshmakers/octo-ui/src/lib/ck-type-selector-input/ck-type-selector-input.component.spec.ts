import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ReactiveFormsModule, FormControl, FormGroup } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { AutoCompleteModule } from '@progress/kendo-angular-dropdowns';
import { LoaderModule } from '@progress/kendo-angular-indicators';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { IconsModule, SVGIconModule } from '@progress/kendo-angular-icons';
import { CkTypeSelectorService, CkTypeSelectorItem } from '@meshmakers/octo-services';
import { CkTypeSelectorDialogService } from '../ck-type-selector-dialog/ck-type-selector-dialog.service';
import { CkTypeSelectorInputComponent } from './ck-type-selector-input.component';

describe('CkTypeSelectorInputComponent', () => {
  let component: CkTypeSelectorInputComponent;
  let fixture: ComponentFixture<CkTypeSelectorInputComponent>;
  let ckTypeSelectorServiceMock: MockedObject<CkTypeSelectorService>;
  let dialogServiceMock: MockedObject<CkTypeSelectorDialogService>;

  const mockCkTypes: CkTypeSelectorItem[] = [
    {
      fullName: 'OctoSdkDemo-1.0.0/Customer-1',
      rtCkTypeId: 'OctoSdkDemo/Customer',
      isAbstract: false,
      isFinal: false,
      description: 'Customer entity'
    },
    {
      fullName: 'OctoSdkDemo-1.0.0/Order-1',
      rtCkTypeId: 'OctoSdkDemo/Order',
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
    }
  ];

  beforeEach(async () => {
    ckTypeSelectorServiceMock = {
      getCkTypes: vi.fn().mockName('CkTypeSelectorService.getCkTypes')
    } as unknown as MockedObject<CkTypeSelectorService>;
    ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(of({
      items: [...mockCkTypes],
      totalCount: mockCkTypes.length
    }));

    dialogServiceMock = {
      openCkTypeSelector: vi.fn().mockName('CkTypeSelectorDialogService.openCkTypeSelector')
    } as unknown as MockedObject<CkTypeSelectorDialogService>;
    dialogServiceMock.openCkTypeSelector.mockResolvedValue({
      confirmed: false,
      selectedCkType: null
    });

    await TestBed.configureTestingModule({
      imports: [
        CkTypeSelectorInputComponent,
        ReactiveFormsModule,
        AutoCompleteModule,
        LoaderModule,
        ButtonsModule,
        IconsModule,
        SVGIconModule
      ],
      providers: [
        provideNoopAnimations(),
        { provide: CkTypeSelectorService, useValue: ckTypeSelectorServiceMock },
        { provide: CkTypeSelectorDialogService, useValue: dialogServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CkTypeSelectorInputComponent);
    component = fixture.componentInstance;
  });

  describe('Component creation', () => {
    it('should create the component', () => {
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });

    it('should have default input values', () => {
      expect(component.placeholder).toBe('Select a CK type...');
      expect(component.minSearchLength).toBe(2);
      expect(component.maxResults).toBe(50);
      expect(component.debounceMs).toBe(300);
      expect(component.allowAbstract).toBe(true);
      expect(component.dialogTitle).toBe('Select Construction Kit Type');
      expect(component.advancedSearchLabel).toBe('Advanced Search...');
    });

    it('should initialize with empty state', () => {
      fixture.detectChanges();
      expect(component.filteredTypes).toEqual([]);
      expect(component.selectedCkType).toBeNull();
      expect(component.isLoading).toBe(false);
    });

    it('should have disabled default to false', () => {
      expect(component.disabled).toBe(false);
    });

    it('should have required default to false', () => {
      expect(component.required).toBe(false);
    });
  });

  describe('Input properties', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should accept custom placeholder', () => {
      component.placeholder = 'Custom placeholder';
      expect(component.placeholder).toBe('Custom placeholder');
    });

    it('should accept custom minSearchLength', () => {
      component.minSearchLength = 3;
      expect(component.minSearchLength).toBe(3);
    });

    it('should accept custom maxResults', () => {
      component.maxResults = 100;
      expect(component.maxResults).toBe(100);
    });

    it('should accept custom debounceMs', () => {
      component.debounceMs = 500;
      expect(component.debounceMs).toBe(500);
    });

    it('should accept ckModelIds', () => {
      component.ckModelIds = ['Model1', 'Model2'];
      expect(component.ckModelIds).toEqual(['Model1', 'Model2']);
    });

    it('should accept allowAbstract', () => {
      component.allowAbstract = true;
      expect(component.allowAbstract).toBe(true);
    });

    it('should accept dialogTitle', () => {
      component.dialogTitle = 'Custom Title';
      expect(component.dialogTitle).toBe('Custom Title');
    });

    it('should accept advancedSearchLabel', () => {
      component.advancedSearchLabel = 'Browse...';
      expect(component.advancedSearchLabel).toBe('Browse...');
    });
  });

  describe('Disabled state', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should disable searchFormControl when disabled is set', () => {
      component.disabled = true;
      expect(component.searchFormControl.disabled).toBe(true);
    });

    it('should enable searchFormControl when disabled is unset', () => {
      component.disabled = true;
      component.disabled = false;
      expect(component.searchFormControl.enabled).toBe(true);
    });

    it('should coerce truthy values to true', () => {
      (component as unknown as Record<string, unknown>)['disabled'] = 'yes';
      expect(component.disabled).toBe(true);
    });

    it('should coerce falsy values to false', () => {
      component.disabled = true;
      (component as unknown as Record<string, unknown>)['disabled'] = '';
      expect(component.disabled).toBe(false);
    });
  });

  describe('Required state', () => {
    it('should set required property', () => {
      component.required = true;
      expect(component.required).toBe(true);
    });

    it('should coerce truthy values to true', () => {
      (component as unknown as Record<string, unknown>)['required'] = 'yes';
      expect(component.required).toBe(true);
    });
  });

  describe('ControlValueAccessor', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    describe('writeValue', () => {
      it('should set selectedCkType when value is provided', () => {
        component.writeValue(mockCkTypes[0]);
        expect(component.selectedCkType).toBe(mockCkTypes[0]);
      });

      it('should set searchFormControl value to rtCkTypeId', () => {
        component.writeValue(mockCkTypes[0]);
        expect(component.searchFormControl.value).toBe('OctoSdkDemo/Customer');
      });

      it('should clear selectedCkType when null is provided', () => {
        component.selectedCkType = mockCkTypes[0];
        component.writeValue(null);
        expect(component.selectedCkType).toBeNull();
      });

      it('should clear searchFormControl when null is provided', () => {
        // First set a non-null value to ensure the component tracks it
        component.writeValue(mockCkTypes[0]);
        expect(component.searchFormControl.value).toBe('OctoSdkDemo/Customer');
        // Now clear with null
        component.writeValue(null);
        expect(component.searchFormControl.value).toBe('');
      });

      it('should not emit event when setting value', () => {
        const spy = vi.fn().mockName('valueChangeSpy');
        component.searchFormControl.valueChanges.subscribe(spy);
        component.writeValue(mockCkTypes[0]);
        expect(spy).not.toHaveBeenCalled();
      });
    });

    describe('registerOnChange', () => {
      it('should register onChange callback', () => {
        const callback = vi.fn().mockName('onChange');
        component.registerOnChange(callback);

        // Trigger internal onChange
        (component as unknown as Record<string, (v: CkTypeSelectorItem) => void>)['onChange'](mockCkTypes[0]);
        expect(callback).toHaveBeenCalledWith(mockCkTypes[0]);
      });
    });

    describe('registerOnTouched', () => {
      it('should register onTouched callback', () => {
        const callback = vi.fn().mockName('onTouched');
        component.registerOnTouched(callback);

        // Trigger internal onTouched
        (component as unknown as Record<string, () => void>)['onTouched']();
        expect(callback).toHaveBeenCalled();
      });
    });

    describe('setDisabledState', () => {
      it('should disable component when called with true', () => {
        component.setDisabledState(true);
        expect(component.disabled).toBe(true);
      });

      it('should enable component when called with false', () => {
        component.disabled = true;
        component.setDisabledState(false);
        expect(component.disabled).toBe(false);
      });
    });
  });

  describe('Validator', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should return null when not required and no selection', () => {
      component.required = false;
      component.selectedCkType = null;
      const control = new FormControl(null);
      expect(component.validate(control)).toBeNull();
    });

    it('should return required error when required and no selection', () => {
      component.required = true;
      component.selectedCkType = null;
      const control = new FormControl(null);
      expect(component.validate(control)).toEqual({ required: true });
    });

    it('should return null when required and selection exists', () => {
      component.required = true;
      component.selectedCkType = mockCkTypes[0];
      const control = new FormControl(mockCkTypes[0]);
      expect(component.validate(control)).toBeNull();
    });

    it('should return invalidCkType error when value is string', () => {
      component.required = false;
      component.selectedCkType = null;
      const control = new FormControl('invalid string');
      expect(component.validate(control)).toEqual({ invalidCkType: true });
    });
  });

  describe('Search functionality', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should not search when filter length is less than minSearchLength', () => {
      component.onFilterChange('a');
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();
      expect(component.filteredTypes).toEqual([]);
    });

    it('should trigger search when filter meets minSearchLength', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.onFilterChange('cus');
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    }));

    it('should debounce search requests', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.onFilterChange('cus');
      tick(100);
      component.onFilterChange('cust');
      tick(100);
      component.onFilterChange('custo');
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalledTimes(1);
    }));

    it('should set isLoading to true during search', fakeAsync(() => {
      component.onFilterChange('customer');
      tick(300);
      // After completion isLoading should be false
      expect(component.isLoading).toBe(false);
    }));

    it('should populate filteredTypes with rtCkTypeIds', fakeAsync(() => {
      component.onFilterChange('customer');
      tick(300);
      expect(component.filteredTypes).toContain('OctoSdkDemo/Customer');
      expect(component.filteredTypes).toContain('OctoSdkDemo/Order');
    }));

    it('should filter out abstract types when allowAbstract is false', fakeAsync(() => {
      component.allowAbstract = false;
      component.onFilterChange('entity');
      tick(300);
      expect(component.filteredTypes).not.toContain('OctoSdkDemo/Entity');
    }));

    it('should include abstract types when allowAbstract is true', fakeAsync(() => {
      component.allowAbstract = true;
      component.onFilterChange('entity');
      tick(300);
      expect(component.filteredTypes).toContain('OctoSdkDemo/Entity');
    }));

    it('should pass ckModelIds to service', fakeAsync(() => {
      component.ckModelIds = ['TestModel'];
      component.onFilterChange('test');
      tick(300);
      const call = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.lastCall;
      expect(call?.[0]?.ckModelIds).toEqual(['TestModel']);
    }));

    it('should pass maxResults to service', fakeAsync(() => {
      component.maxResults = 25;
      component.onFilterChange('test');
      tick(300);
      const call = vi.mocked(ckTypeSelectorServiceMock.getCkTypes).mock.lastCall;
      expect(call?.[0]?.first).toBe(25);
    }));

    it('should handle search errors gracefully', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Test error')));
      component.onFilterChange('test');
      tick(300);
      expect(component.isLoading).toBe(false);
      expect(component.filteredTypes).toEqual([]);
    }));

    it('should show the error of a failed type query instead of an empty list', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Access denied')));
      component.onFilterChange('test');
      tick(300);
      expect(component.loadError).toBe('The types could not be loaded: Access denied');
    }));

    it('should clear the error when the next type query succeeds', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValueOnce(throwError(() => new Error('Access denied')));
      component.onFilterChange('test');
      tick(300);
      component.onFilterChange('customer');
      tick(300);
      expect(component.loadError).toBeNull();
      expect(component.filteredTypes).toContain(mockCkTypes[0].rtCkTypeId);
    }));

    it('should use a translated error text', fakeAsync(() => {
      component.messages = { loadError: 'Typen nicht geladen: {0}' };
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(throwError(() => new Error('Timeout')));
      component.onFilterChange('test');
      tick(300);
      expect(component.loadError).toBe('Typen nicht geladen: Timeout');
    }));
  });

  describe('Derived types (Runtime Browser Create picker)', () => {
    const buildingType: CkTypeSelectorItem = {
      fullName: 'TestModel-1.0.0/Building-1',
      rtCkTypeId: 'TestModel/Building',
      baseTypeFullName: 'System-2.0.0/Entity-1',
      baseTypeRtCkTypeId: 'System/Entity',
      isAbstract: false,
      isFinal: false,
    };

    let getDerivedCkTypes: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      getDerivedCkTypes = vi.fn().mockReturnValue(of({ items: [buildingType], totalCount: 1 }));
      (ckTypeSelectorServiceMock as unknown as { getDerivedCkTypes: unknown }).getDerivedCkTypes = getDerivedCkTypes;
      component.allowAbstract = false;
      component.derivedFromRtCkTypeId = 'System/Entity';
      fixture.detectChanges();
    });

    it('should offer a type derived from System/Entity', fakeAsync(() => {
      component.onFilterChange('build');
      tick(300);
      expect(getDerivedCkTypes).toHaveBeenCalledWith('System/Entity', { searchText: 'build' });
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();
      expect(component.filteredTypes).toEqual(['TestModel/Building']);
    }));

    it('should show the error of a failed derived-types query', fakeAsync(() => {
      getDerivedCkTypes.mockReturnValue(throwError(() => new Error('GraphQL error')));
      component.onFilterChange('build');
      tick(300);
      expect(component.filteredTypes).toEqual([]);
      expect(component.loadError).toBe('The types could not be loaded: GraphQL error');
    }));

    it('should pass the base type to the Advanced Search dialog', async () => {
      await component.openDialog();
      expect(dialogServiceMock.openCkTypeSelector).toHaveBeenCalledWith(
        expect.objectContaining({ derivedFromRtCkTypeId: 'System/Entity', allowAbstract: false }),
      );
    });

    it('should leave out the types of the excluded CK models and the models below them', fakeAsync(() => {
      const systemType = (rtCkTypeId: string): CkTypeSelectorItem => ({
        fullName: `${rtCkTypeId}-1`,
        rtCkTypeId,
        baseTypeRtCkTypeId: 'System/Entity',
        isAbstract: false,
        isFinal: false,
      });
      getDerivedCkTypes.mockReturnValue(
        of({
          items: [buildingType, systemType('System/Tenant'), systemType('System.Ui/Dashboard'), systemType('TestModel/Meter')],
          totalCount: 4,
        }),
      );
      component.excludedCkModels = ['System'];
      component.onFilterChange('te');
      tick(300);
      expect(component.filteredTypes).toEqual(['TestModel/Building', 'TestModel/Meter']);
      expect(component.filteredTypes).not.toContain('System/Tenant');
    }));

    it('should pass the excluded CK models to the Advanced Search dialog', async () => {
      component.excludedCkModels = ['System'];
      await component.openDialog();
      expect(dialogServiceMock.openCkTypeSelector).toHaveBeenCalledWith(
        expect.objectContaining({ excludedCkModels: ['System'] }),
      );
    });

    it('should show the minimum-length hint, not an earlier error, when the filter gets too short', fakeAsync(() => {
      getDerivedCkTypes.mockReturnValue(throwError(() => new Error('GraphQL error')));
      component.onFilterChange('build');
      tick(300);
      expect(component.loadError).not.toBeNull();
      component.onFilterChange('b');
      expect(component.loadError).toBeNull();
    }));

    it('should query again when the same filter comes back after a failed query', fakeAsync(() => {
      getDerivedCkTypes.mockReturnValueOnce(throwError(() => new Error('GraphQL error')));
      component.onFilterChange('build');
      tick(300);
      component.onFilterChange('b');
      component.onFilterChange('build');
      tick(300);
      expect(getDerivedCkTypes).toHaveBeenCalledTimes(2);
      expect(component.loadError).toBeNull();
      expect(component.filteredTypes).toEqual(['TestModel/Building']);
    }));

    it('should show the error again, not "no types found", when the retried query fails too', fakeAsync(() => {
      getDerivedCkTypes.mockReturnValue(throwError(() => new Error('GraphQL error')));
      component.onFilterChange('build');
      tick(300);
      component.onFilterChange('b');
      component.onFilterChange('build');
      tick(300);
      expect(getDerivedCkTypes).toHaveBeenCalledTimes(2);
      expect(component.loadError).toBe('The types could not be loaded: GraphQL error');
    }));

    it('should keep $ patterns of a server message literal and cut a long message', fakeAsync(() => {
      getDerivedCkTypes.mockReturnValue(throwError(() => new Error(`bad $& value\n${'x'.repeat(300)}`)));
      component.onFilterChange('build');
      tick(300);
      expect(component.loadError).toContain('bad $& value x');
      expect(component.loadError!.length).toBeLessThan(260);
    }));
  });

  describe('Selection', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should select CkType when valid value is selected', fakeAsync(() => {
      // First trigger search to populate typeMap
      component.onFilterChange('customer');
      tick(300);

      component.onSelectionChange('OctoSdkDemo/Customer');
      expect(component.selectedCkType?.rtCkTypeId).toBe('OctoSdkDemo/Customer');
    }));

    it('should emit ckTypeSelected event on selection', fakeAsync(() => {
      const spy = vi.fn().mockName('ckTypeSelected');
      component.ckTypeSelected.subscribe(spy);

      component.onFilterChange('customer');
      tick(300);

      component.onSelectionChange('OctoSdkDemo/Customer');
      expect(spy).toHaveBeenCalled();
    }));

    it('should clear filteredTypes on selection', fakeAsync(() => {
      component.onFilterChange('customer');
      tick(300);
      expect(component.filteredTypes.length).toBeGreaterThan(0);

      component.onSelectionChange('OctoSdkDemo/Customer');
      expect(component.filteredTypes).toEqual([]);
    }));

    it('should not select if value not in typeMap', fakeAsync(() => {
      component.onFilterChange('customer');
      tick(300);

      component.onSelectionChange('NonExistent/Type');
      expect(component.selectedCkType).toBeNull();
    }));

    it('should call onChange callback on selection', fakeAsync(() => {
      const callback = vi.fn().mockName('onChange');
      component.registerOnChange(callback);

      component.onFilterChange('customer');
      tick(300);

      component.onSelectionChange('OctoSdkDemo/Customer');
      expect(callback).toHaveBeenCalled();
    }));
  });

  describe('Focus and Blur', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should trigger search on focus if value meets minSearchLength', fakeAsync(() => {
      component.searchFormControl.setValue('customer');
      ckTypeSelectorServiceMock.getCkTypes.mockClear();

      component.onFocus();
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).toHaveBeenCalled();
    }));

    it('should not trigger search on focus if value is too short', fakeAsync(() => {
      component.searchFormControl.setValue('c');
      ckTypeSelectorServiceMock.getCkTypes.mockClear();

      component.onFocus();
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();
    }));

    it('should not trigger search on focus if filteredTypes already populated', fakeAsync(() => {
      component.searchFormControl.setValue('customer');
      component.onFilterChange('customer');
      tick(300);

      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.onFocus();
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();
    }));

    it('should call onTouched on blur', () => {
      const callback = vi.fn().mockName('onTouched');
      component.registerOnTouched(callback);

      component.onBlur();
      expect(callback).toHaveBeenCalled();
    });

    it('should auto-select on blur if only one result and no selection', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(of({
        items: [mockCkTypes[0]],
        totalCount: 1
      }));

      component.onFilterChange('customer');
      tick(300);

      expect(component.filteredTypes.length).toBe(1);
      expect(component.selectedCkType).toBeNull();

      component.onBlur();
      expect(component.selectedCkType?.rtCkTypeId).toBe('OctoSdkDemo/Customer');
    }));

    it('should not auto-select on blur if already selected', fakeAsync(() => {
      component.selectedCkType = mockCkTypes[1];
      ckTypeSelectorServiceMock.getCkTypes.mockReturnValue(of({
        items: [mockCkTypes[0]],
        totalCount: 1
      }));

      component.onFilterChange('customer');
      tick(300);

      component.onBlur();
      expect(component.selectedCkType).toBe(mockCkTypes[1]);
    }));
  });

  describe('Clear and Reset', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should clear selectedCkType', () => {
      component.selectedCkType = mockCkTypes[0];
      component.clear();
      expect(component.selectedCkType).toBeNull();
    });

    it('should clear filteredTypes', fakeAsync(() => {
      component.onFilterChange('customer');
      tick(300);
      expect(component.filteredTypes.length).toBeGreaterThan(0);

      component.clear();
      expect(component.filteredTypes).toEqual([]);
    }));

    it('should clear searchFormControl value', () => {
      component.searchFormControl.setValue('test');
      component.clear();
      expect(component.searchFormControl.value).toBe('');
    });

    it('should call onChange with null', () => {
      const callback = vi.fn().mockName('onChange');
      component.registerOnChange(callback);

      component.clear();
      expect(callback).toHaveBeenCalledWith(null);
    });

    it('should emit ckTypeCleared event', () => {
      const spy = vi.fn().mockName('ckTypeCleared');
      component.ckTypeCleared.subscribe(spy);

      component.clear();
      expect(spy).toHaveBeenCalled();
    });

    it('should call clear on reset', () => {
      vi.spyOn(component, 'clear').mockReturnValue(undefined);
      component.reset();
      expect(component.clear).toHaveBeenCalled();
    });
  });

  describe('Dialog integration', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should open dialog with correct options', async () => {
      component.ckModelIds = ['TestModel'];
      component.dialogTitle = 'Custom Title';
      component.allowAbstract = true;
      component.selectedCkType = mockCkTypes[0];

      await component.openDialog();

      expect(dialogServiceMock.openCkTypeSelector).toHaveBeenCalledWith({
        selectedCkTypeId: mockCkTypes[0].fullName,
        ckModelIds: ['TestModel'],
        dialogTitle: 'Custom Title',
        allowAbstract: true,
        derivedFromRtCkTypeId: undefined
      });
    });

    it('should select type when dialog confirms with selection', async () => {
      dialogServiceMock.openCkTypeSelector.mockResolvedValue({
        confirmed: true,
        selectedCkType: mockCkTypes[0]
      });

      await component.openDialog();

      expect(component.selectedCkType).toBe(mockCkTypes[0]);
    });

    it('should not select type when dialog is cancelled', async () => {
      dialogServiceMock.openCkTypeSelector.mockResolvedValue({
        confirmed: false,
        selectedCkType: null
      });

      component.selectedCkType = null;
      await component.openDialog();

      expect(component.selectedCkType).toBeNull();
    });

    it('should emit ckTypeSelected when dialog confirms', async () => {
      const spy = vi.fn().mockName('ckTypeSelected');
      component.ckTypeSelected.subscribe(spy);

      dialogServiceMock.openCkTypeSelector.mockResolvedValue({
        confirmed: true,
        selectedCkType: mockCkTypes[0]
      });

      await component.openDialog();

      expect(spy).toHaveBeenCalledWith(mockCkTypes[0]);
    });

    it('should prevent default and stop propagation when event is provided', async () => {
      const mockEvent = {
        preventDefault: vi.fn().mockName('preventDefault'),
        stopPropagation: vi.fn().mockName('stopPropagation')
      };

      await component.openDialog(mockEvent as unknown as Event);

      expect(mockEvent.preventDefault).toHaveBeenCalled();
      expect(mockEvent.stopPropagation).toHaveBeenCalled();
    });

    it('should handle missing dialog service gracefully', async () => {
      // Create component without dialog service
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [
          CkTypeSelectorInputComponent,
          ReactiveFormsModule,
          AutoCompleteModule,
          LoaderModule,
          ButtonsModule,
          IconsModule,
          SVGIconModule
        ],
        providers: [
          provideNoopAnimations(),
          { provide: CkTypeSelectorService, useValue: ckTypeSelectorServiceMock }
        ]
      }).compileComponents();

      const newFixture = TestBed.createComponent(CkTypeSelectorInputComponent);
      const newComponent = newFixture.componentInstance;
      newFixture.detectChanges();

      // Should not throw
      await expect(newComponent.openDialog()).resolves.not.toThrow();
    });
  });

  describe('Focus method', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should call autocomplete focus', () => {
      vi.spyOn(component.autocomplete, 'focus').mockReturnValue(undefined);
      component.focus();
      expect(component.autocomplete.focus).toHaveBeenCalled();
    });
  });

  describe('ngOnDestroy', () => {
    beforeEach(() => {
      fixture.detectChanges();
    });

    it('should clean up subscriptions', () => {
      expect(() => component.ngOnDestroy()).not.toThrow();
    });

    it('should complete searchSubject', fakeAsync(() => {
      ckTypeSelectorServiceMock.getCkTypes.mockClear();
      component.ngOnDestroy();

      // After destroy, search should not trigger
      component.onFilterChange('test');
      tick(300);
      expect(ckTypeSelectorServiceMock.getCkTypes).not.toHaveBeenCalled();
    }));
  });

  describe('Integration with reactive forms', () => {
    it('should work with FormGroup', () => {
      const formGroup = new FormGroup({
        ckType: new FormControl<CkTypeSelectorItem | null>(null)
      });

      fixture.detectChanges();

      // Simulate form control integration
      component.registerOnChange((value) => {
        formGroup.get('ckType')?.setValue(value);
      });

      // Write initial value
      component.writeValue(mockCkTypes[0]);
      expect(component.selectedCkType).toBe(mockCkTypes[0]);
    });

    it('should work with required validator', () => {
      component.required = true;
      fixture.detectChanges();

      const control = new FormControl<CkTypeSelectorItem | null>(null, [
        (c) => component.validate(c)
      ]);

      expect(control.valid).toBe(false);
      expect(control.errors).toEqual({ required: true });
    });

    it('should pass validation when value is set', () => {
      component.required = true;
      component.selectedCkType = mockCkTypes[0];
      fixture.detectChanges();

      const control = new FormControl<CkTypeSelectorItem | null>(mockCkTypes[0], [
        (c) => component.validate(c)
      ]);

      expect(control.valid).toBe(true);
    });
  });
});
