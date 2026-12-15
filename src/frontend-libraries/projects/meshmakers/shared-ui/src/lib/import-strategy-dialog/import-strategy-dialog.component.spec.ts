import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DialogRef } from '@progress/kendo-angular-dialog';

import { ChangeDetectorRef } from '@angular/core';
import { ImportStrategyDialogComponent } from './import-strategy-dialog.component';
import { IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS } from './import-strategy-dialog.messages';
import { liveMessages } from '../i18n/live-messages';
import { lookupMmTable } from '../i18n/mm-translate';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';

describe('ImportStrategyDialogComponent', () => {
  let component: ImportStrategyDialogComponent;
  let fixture: ComponentFixture<ImportStrategyDialogComponent>;

  beforeEach(async () => {
    const mockDialogRef = {
      close: vi.fn().mockName('DialogRef.close')
    } as unknown as MockedObject<DialogRef>;

    await TestBed.configureTestingModule({
      imports: [ImportStrategyDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: DialogRef, useValue: mockDialogRef }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ImportStrategyDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function texts(selector: string): string[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(selector))
      .map((e) => (e.textContent ?? '').trim());
  }

  it('shows the English texts without messages', () => {
    expect(texts('.strategy-message')).toEqual(['Select an import strategy:']);
    expect(texts('.strategy-label')).toEqual(['Insert Only', 'Upsert (Recommended)']);
    expect(texts('.strategy-description')).toEqual([
      'Only insert new entities. Fails if entities already exist.',
      'Update existing entities and insert new ones.'
    ]);
    expect(texts('button')).toEqual(['Cancel', 'Import']);
  });

  it('shows the texts of its messages', () => {
    component.messages = {
      selectStrategy: 'Importstrategie wählen:',
      insertOnly: 'Nur einfügen',
      insertOnlyDescription: 'Nur neue Entitäten einfügen.',
      upsert: 'Upsert (empfohlen)',
      upsertDescription: 'Bestehende aktualisieren, neue einfügen.',
      cancel: 'Abbrechen',
      import: 'Importieren'
    };
    fixture.detectChanges();

    expect(texts('.strategy-message')).toEqual(['Importstrategie wählen:']);
    expect(texts('.strategy-label')).toEqual(['Nur einfügen', 'Upsert (empfohlen)']);
    expect(texts('.strategy-description')).toEqual(['Nur neue Entitäten einfügen.', 'Bestehende aktualisieren, neue einfügen.']);
    expect(texts('button')).toEqual(['Abbrechen', 'Importieren']);
  });

  it('follows a language switch of live host messages (getters over the translation, AB#6082)', () => {
    let language: 'de' | 'en' = 'de';
    component.messages = liveMessages(IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS, (key) =>
      lookupMmTable(language === 'de' ? DE : EN, key));
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(texts('.strategy-label')).toEqual(['Nur einfügen', 'Einfügen oder aktualisieren (empfohlen)']);
    expect(texts('button')).toEqual(['Abbrechen', 'Importieren']);

    language = 'en';
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(texts('.strategy-label')).toEqual(['Insert Only', 'Upsert (Recommended)']);
    expect(texts('button')).toEqual(['Cancel', 'Import']);
  });

  it('prefers an explicit message over selectStrategy and keeps defaults for missing members', () => {
    component.message = 'Wie importieren?';
    component.messages = { selectStrategy: 'Importstrategie wählen:', cancel: 'Abbrechen', import: '' };
    fixture.detectChanges();

    expect(texts('.strategy-message')).toEqual(['Wie importieren?']);
    expect(texts('button')).toEqual(['Abbrechen', 'Import']);
  });
});
