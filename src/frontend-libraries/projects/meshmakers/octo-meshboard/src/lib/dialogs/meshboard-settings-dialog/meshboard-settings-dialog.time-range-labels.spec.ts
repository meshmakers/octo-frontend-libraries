import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { FormFieldComponent } from '@progress/kendo-angular-inputs';
import { TabStripComponent } from '@progress/kendo-angular-layout';
import { TimeRangePickerComponent, TimeRangePickerLabels } from '@meshmakers/shared-ui';
import { MESHBOARD_MESSAGES, MeshBoardMessages } from '../../utils/meshboard-messages';
import { MeshBoardSettingsDialogComponent } from './meshboard-settings-dialog.component';

const GERMAN: TimeRangePickerLabels = {
  rangeType: 'Zeitraumtyp', typeYear: 'Jahr', typeQuarter: 'Quartal', typeMonth: 'Monat', typeDay: 'Tag', typeRelative: 'Relativ'
};
const ENGLISH: TimeRangePickerLabels = {
  rangeType: 'Period type', typeYear: 'Year', typeQuarter: 'Quarter', typeMonth: 'Month', typeDay: 'Day', typeRelative: 'Relative'
};
/** Index of the "Time filter" tab in the dialog's tab strip. */
const TIME_FILTER_TAB = 2;

/**
 * The default-selection picker of the settings dialog shows the host's translated time-range labels, the same
 * as the board's own picker, and follows a language switch (AB#11211).
 */
describe('MeshBoardSettingsDialogComponent time-range labels (AB#11211)', () => {
  // Kendo's dev-mode check of `kendo-formfield` throws in TestBed for the time-filter tab (its controls are no
  // reactive-form controls); it has nothing to do with the labels, so it is switched off here.
  beforeEach(() => {
    vi.spyOn(FormFieldComponent.prototype as unknown as { validateFormControl: () => void }, 'validateFormControl').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  function render(messages: WritableSignal<MeshBoardMessages | null>): ComponentFixture<MeshBoardSettingsDialogComponent> {
    TestBed.configureTestingModule({
      imports: [MeshBoardSettingsDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: WindowRef, useValue: { close: vi.fn() } },
        { provide: MESHBOARD_MESSAGES, useValue: messages },
      ],
    });
    const fixture = TestBed.createComponent(MeshBoardSettingsDialogComponent);
    fixture.componentInstance.timeFilterEnabled = true;
    fixture.detectChanges();
    // Open the "Time filter" tab as a user does: a click on its header (the tab content renders lazily).
    const headers = (fixture.debugElement.query(By.directive(TabStripComponent)).nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.k-tabstrip-item');
    expect(headers.length).toBeGreaterThan(TIME_FILTER_TAB);
    headers[TIME_FILTER_TAB].click();
    fixture.detectChanges();
    return fixture;
  }

  const picker = (fixture: ComponentFixture<MeshBoardSettingsDialogComponent>) => {
    const de = fixture.debugElement.query(By.directive(TimeRangePickerComponent));
    expect(de, 'time-range picker rendered').toBeTruthy();
    return { text: (de.nativeElement as HTMLElement).textContent ?? '', labels: (de.componentInstance as TimeRangePickerComponent).labels };
  };

  it('passes the host labels to the picker and relabels it on a language switch', () => {
    const messages = signal<MeshBoardMessages | null>({ timeRangeLabels: GERMAN });
    const fixture = render(messages);
    expect(picker(fixture).labels).toEqual(GERMAN);
    expect(picker(fixture).text).toContain('Zeitraumtyp');

    messages.set({ timeRangeLabels: ENGLISH });
    fixture.detectChanges();
    expect(picker(fixture).labels).toEqual(ENGLISH);
    expect(picker(fixture).text).toContain('Period type');
    expect(picker(fixture).text).not.toContain('Zeitraumtyp');
  });

  it('uses the labels signal the MeshBoard view hands over (route data labels included)', () => {
    const fixture = render(signal<MeshBoardMessages | null>({ timeRangeLabels: GERMAN }));
    fixture.componentInstance.timeRangeLabels = signal(ENGLISH);
    fixture.detectChanges();
    expect(picker(fixture).labels).toEqual(ENGLISH);
  });

  it('keeps the picker defaults without host labels', () => {
    const fixture = render(signal<MeshBoardMessages | null>(null));
    expect(picker(fixture).labels).toEqual({});
  });
});
