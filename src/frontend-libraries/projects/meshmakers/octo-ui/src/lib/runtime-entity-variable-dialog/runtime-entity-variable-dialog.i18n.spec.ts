import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { GetEntitiesByCkTypeDtoGQL } from '@meshmakers/octo-services';
import { ColumnDefinition, MM_LANGUAGE, MM_TRANSLATE, MmTranslationTable, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { AttributeSelectorDialogService } from '../attribute-selector-dialog';
import { octoUiTextKey } from '../texts/octo-ui-texts';
import { DEFAULT_TENANT_SWITCHER_MESSAGES, TENANT_SWITCHER_I18N_AREA, TenantSwitcherComponent } from '../tenant-switcher/tenant-switcher.component';
import { RuntimeEntityVariableDialogComponent } from './runtime-entity-variable-dialog.component';
import {
  DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES,
  RUNTIME_ENTITY_VARIABLE_DIALOG_I18N_AREA,
} from './runtime-entity-variable-dialog.models';

/** A host translation store as ngx-translate would answer it: `undefined` for unknown keys. */
function host(table: MmTranslationTable, language: () => string) {
  return (key: string): string | undefined => (language() === 'de' ? lookupMmTable(table, key) : undefined);
}

/** The header of a column definition (a plain string or a column object). */
function displayNameOf(column: ColumnDefinition): string | null | undefined {
  return typeof column === 'string' ? column : column.displayName;
}

/** The host language providers, or none (a consumer without the hook). */
function languageProviders(language?: WritableSignal<string>) {
  if (!language) {
    return [];
  }
  return [
    { provide: MM_LANGUAGE, useValue: language.asReadonly() },
    { provide: MM_TRANSLATE, useValue: host(DE, language) },
  ];
}

describe('octo-ui texts: runtime entity variable dialog and tenant switcher', () => {
  it('en.json mirrors the English defaults key by key, de.json translates every key', () => {
    const areas: [string, Record<string, string>][] = [
      [RUNTIME_ENTITY_VARIABLE_DIALOG_I18N_AREA, DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES],
      [TENANT_SWITCHER_I18N_AREA, DEFAULT_TENANT_SWITCHER_MESSAGES],
    ];
    for (const [area, defaults] of areas) {
      for (const [member, text] of Object.entries(defaults)) {
        const key = octoUiTextKey(area, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
      const enArea = (EN as unknown as { MM: { OCTO_UI: Record<string, object> } }).MM.OCTO_UI[area];
      expect(Object.keys(enArea).sort()).toEqual(Object.keys(defaults).sort());
    }
  });

  describe('mm-runtime-entity-variable-dialog', () => {
    /** The dialog class in an injection context (its template pulls in Kendo and selector inputs). */
    function create(language?: WritableSignal<string>) {
      TestBed.configureTestingModule({
        providers: [
          { provide: WindowRef, useValue: { close: vi.fn() } },
          { provide: GetEntitiesByCkTypeDtoGQL, useValue: {} },
          { provide: AttributeSelectorDialogService, useValue: {} },
          ...languageProviders(language),
        ],
      });
      return TestBed.runInInjectionContext(() => new RuntimeEntityVariableDialogComponent());
    }

    type Texts = typeof DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES;
    const texts = (dialog: RuntimeEntityVariableDialogComponent) =>
      (dialog as unknown as { texts: () => Texts }).texts();
    const ckType = { fullName: 'System.Communication/Adapter', rtCkTypeId: 'System.Communication/Adapter', isAbstract: false, isFinal: false };

    it('a consumer without MM_TRANSLATE sees the English texts and column headers', () => {
      const dialog = create();
      expect(texts(dialog)).toEqual(DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES);
      dialog.onCkTypeSelected(ckType);
      expect(dialog.entityDialogDataSource()!.getColumns().map(displayNameOf))
        .toEqual(['Name', 'Description', 'RT-ID', 'CK Type']);
      expect(dialog.getNameError('', 0)).toBe('Name required');
    });

    it('relabels the texts and the search dialog columns on a language switch (DE, then EN)', () => {
      const language = signal('de');
      const dialog = create(language);
      dialog.onCkTypeSelected(ckType);
      const source = dialog.entityDialogDataSource()!;
      expect(texts(dialog).ckTypeLabel).toBe('CK-Typ');
      expect(source.getColumns().map(displayNameOf)).toEqual(['Name', 'Beschreibung', 'RT-ID', 'CK-Typ']);
      expect(dialog.getNameError('', 0)).toBe('Name erforderlich');

      language.set('en');
      expect(texts(dialog).ckTypeLabel).toBe('CK Type');
      // the same data source instance (an open search dialog) follows the switch
      expect(source.getColumns().map(displayNameOf)).toEqual(['Name', 'Description', 'RT-ID', 'CK Type']);
    });
  });

  describe('mm-tenant-switcher', () => {
    function create(language?: WritableSignal<string>) {
      TestBed.configureTestingModule({
        imports: [TenantSwitcherComponent],
        providers: languageProviders(language),
      });
      const fixture = TestBed.createComponent(TenantSwitcherComponent);
      fixture.componentInstance.currentTenantId = 'sbeg';
      fixture.componentInstance.isDenied = true;
      fixture.detectChanges();
      return fixture;
    }

    it('a consumer without MM_TRANSLATE sees the English label', () => {
      const el = create().nativeElement as HTMLElement;
      expect(el.querySelector('.denied-label')?.textContent?.trim()).toBe('NO ACCESS');
    });

    it('follows a language switch (DE, then EN)', () => {
      const language = signal('de');
      const fixture = create(language);
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.denied-label')?.textContent?.trim()).toBe('KEIN ZUGRIFF');
      language.set('en');
      fixture.detectChanges();
      expect(el.querySelector('.denied-label')?.textContent?.trim()).toBe('NO ACCESS');
    });
  });
});
