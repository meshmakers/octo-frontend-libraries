import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { GetCkTypesDtoGQL } from '@meshmakers/octo-services';
import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { ConfirmationService, InputService } from '@meshmakers/shared-ui';
import { NotificationService } from '@progress/kendo-angular-notification';
import { GetRuntimeEntityByIdDtoGQL } from '../graphQL/getRuntimeEntityById';
import { RuntimeBrowserDataSource } from './data-sources/runtime-browser-data-source.service';
import { RuntimeBrowserComponent } from './runtime-browser.component';
import { RuntimeBrowserPageComponent } from './runtime-browser-page.component';
import {
  DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES,
  RuntimeBrowserCreateBaseTypes,
} from './runtime-browser.model';
import { RUNTIME_BROWSER_CREATE_BASE_TYPES } from './runtime-browser.tokens';
import { AssociationValidationService } from './services/association-validation.service';
import { RuntimeBrowserStateService } from './services/runtime-browser-state.service';
import { TypeHelperService } from './services/type-helper.service';

/** The parts of RuntimeBrowserComponent the create action uses (protected members). */
interface CreateAccess {
  selectedItem: TreeItemDataTyped<unknown> | null;
  detailsPanel: { enterCreateMode: (parent: unknown, derivedFromRtCkTypeId?: string) => void };
  onCreate(): void;
}

/** Stub of the details panel: records what the create action passes to the type selector. */
function stubDetailsPanel(access: CreateAccess) {
  const enterCreateMode = vi.fn();
  access.detailsPanel = { enterCreateMode };
  return enterCreateMode;
}

const treeNode = {
  text: 'Pump 1',
  item: { rtId: '65a1', ckTypeId: 'TestModel/Pump' },
} as unknown as TreeItemDataTyped<unknown>;

const serviceStubs = [
  { provide: GetCkTypesDtoGQL, useValue: {} },
  // The constructor reads the active tree perspective (AB#4263); nothing else of the data source runs.
  { provide: RuntimeBrowserDataSource, useValue: { getActivePerspectiveKey: () => 'default' } },
  { provide: GetRuntimeEntityByIdDtoGQL, useValue: {} },
  { provide: InputService, useValue: {} },
  { provide: ConfirmationService, useValue: {} },
  { provide: Router, useValue: {} },
  { provide: ActivatedRoute, useValue: {} },
  { provide: RuntimeBrowserStateService, useValue: {} },
  { provide: TypeHelperService, useValue: { isRuntimeEntity: () => true } },
  { provide: NotificationService, useValue: {} },
  { provide: AssociationValidationService, useValue: {} },
];

describe('RuntimeBrowserComponent create action (AB#10542)', () => {
  let fixture: ComponentFixture<RuntimeBrowserComponent>;
  let access: CreateAccess;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: serviceStubs });
    // The template (tree, details panel, kendo) is not under test; only onCreate is.
    TestBed.overrideComponent(RuntimeBrowserComponent, { set: { imports: [], template: '' } });
    fixture = TestBed.createComponent(RuntimeBrowserComponent);
    access = fixture.componentInstance as unknown as CreateAccess;
  });

  describe('default filter (Basic tree types, the existing tree behaviour)', () => {
    // The Basic type ids live in DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES only (System CK guard, AB#6203).
    it('restricts root-level creation to the default root type (the Basic tree root)', () => {
      const enterCreateMode = stubDetailsPanel(access);

      access.onCreate();

      expect(enterCreateMode).toHaveBeenCalledWith(null, DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES.root);
    });

    it('restricts creation below the selected node to the default child type and keeps the parent', () => {
      const enterCreateMode = stubDetailsPanel(access);
      access.selectedItem = treeNode;

      access.onCreate();

      expect(enterCreateMode).toHaveBeenCalledWith(treeNode, DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES.child);
    });
  });

  describe('tenant without the Basic model (createBaseTypes = null)', () => {
    beforeEach(() => fixture.componentRef.setInput('createBaseTypes', null));

    it('offers every type at root level: no base-type filter', () => {
      const enterCreateMode = stubDetailsPanel(access);

      access.onCreate();

      expect(enterCreateMode).toHaveBeenCalledWith(null, undefined);
    });

    it('creates at root level even when a node is selected (no known parent association)', () => {
      const enterCreateMode = stubDetailsPanel(access);
      access.selectedItem = treeNode;

      access.onCreate();

      expect(enterCreateMode).toHaveBeenCalledWith(null, undefined);
    });
  });

  it('uses custom base types', () => {
    fixture.componentRef.setInput('createBaseTypes', {
      root: 'TestModel/Site',
      child: 'TestModel/Area',
    } satisfies RuntimeBrowserCreateBaseTypes);
    const enterCreateMode = stubDetailsPanel(access);
    access.selectedItem = treeNode;

    access.onCreate();

    expect(enterCreateMode).toHaveBeenCalledWith(treeNode, 'TestModel/Area');
  });
});

@Component({ selector: 'mm-runtime-browser', template: '' })
class RuntimeBrowserStubComponent {
  readonly messages = input<unknown>();
  readonly createBaseTypes = input<unknown>();
}

describe('RuntimeBrowserPageComponent create filter (AB#10542)', () => {
  /** The value the page binds to <mm-runtime-browser [createBaseTypes]> (read from the rendered stub). */
  function boundCreateBaseTypesOf(providers: unknown[]): unknown {
    TestBed.configureTestingModule({ providers: providers as never[] });
    TestBed.overrideComponent(RuntimeBrowserPageComponent, {
      set: { imports: [RuntimeBrowserStubComponent] },
    });
    const page = TestBed.createComponent(RuntimeBrowserPageComponent);
    page.detectChanges();
    const browser = page.debugElement.query(By.directive(RuntimeBrowserStubComponent))
      .componentInstance as RuntimeBrowserStubComponent;
    return browser.createBaseTypes();
  }

  it('keeps the Basic tree types when the route provides nothing', () => {
    expect(boundCreateBaseTypesOf([])).toBe(DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES);
  });

  it('passes null from the route on to the browser (data app: unrestricted)', () => {
    expect(
      boundCreateBaseTypesOf([{ provide: RUNTIME_BROWSER_CREATE_BASE_TYPES, useValue: null }]),
    ).toBeNull();
  });
});
