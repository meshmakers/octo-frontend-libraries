import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable, MmTranslationTable } from '@meshmakers/shared-ui';
import EN from '../../i18n/en.json';
import DE from '../../i18n/de.json';
import {
  DEFAULT_ENTITY_FORMS_MESSAGES,
  EntityFormsMessages,
  entityFormsMessageKey,
  injectEntityFormsMessages,
} from './entity-forms.messages';
import { EntityFormComponent } from './form/entity-form.component';
import { ResolvedEntityForm } from './models/entity-form.models';

/** A host translation store as ngx-translate would answer it: `undefined` for unknown keys. */
function host(table: MmTranslationTable, language: () => string, overrides: Record<string, string> = {}) {
  return (key: string): string | undefined => (language() === 'de' ? overrides[key] ?? lookupMmTable(table, key) : undefined);
}

function form(): ResolvedEntityForm {
  return {
    source: 'tenant',
    rtCkTypeId: 'System.Communication/SftpConfiguration',
    formTargetCkTypeId: 'System.Communication/SftpConfiguration',
    isAbstract: false,
    includeDerivedTypes: false,
    title: 'SFTP',
    capabilities: { canCreate: true, canEdit: true, canDelete: true, canDuplicate: false, canExport: false, createRequiresSubtype: false },
    sections: [],
    listColumns: [],
    readAttributeNames: [],
    secretFields: [],
    warnings: [],
  };
}

describe('entity-forms i18n', () => {
  it('en.json mirrors the English defaults key by key, de.json translates every key', () => {
    for (const [member, text] of Object.entries(DEFAULT_ENTITY_FORMS_MESSAGES)) {
      const key = entityFormsMessageKey(member as keyof EntityFormsMessages);
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
    }
    const enMembers = Object.keys((EN as { MM: { OCTO_UI: { ENTITY_FORMS: object } } }).MM.OCTO_UI.ENTITY_FORMS);
    expect(enMembers.sort()).toEqual(Object.keys(DEFAULT_ENTITY_FORMS_MESSAGES).sort());
  });

  describe('injectEntityFormsMessages', () => {
    it('without a host translation returns the unchanged English defaults', () => {
      TestBed.configureTestingModule({});
      const messages = TestBed.runInInjectionContext(() => injectEntityFormsMessages())();
      expect(messages).toEqual(DEFAULT_ENTITY_FORMS_MESSAGES);
    });

    it('a host override wins over the host translation, which wins over the library default', () => {
      const language = signal('de');
      TestBed.configureTestingModule({
        providers: [
          { provide: MM_LANGUAGE, useValue: language.asReadonly() },
          // The host overrides one library key in its own file (the Studio file wins over the package file).
          { provide: MM_TRANSLATE, useValue: host(DE, language, { 'MM.OCTO_UI.ENTITY_FORMS.save': 'Sichern' }) },
        ],
      });
      const resolve = TestBed.runInInjectionContext(() => injectEntityFormsMessages());
      const messages = resolve({ cancel: 'Zurücksetzen' });
      expect(messages.save).toBe('Sichern');                      // host key over library key
      expect(messages.delete).toBe('Löschen');                    // library de.json
      expect(messages.cancel).toBe('Zurücksetzen');               // messages override wins
      expect(resolve({ cancel: undefined }).cancel).toBe('Abbrechen'); // undefined members do not hide the translation
    });

    it('follows a language switch on the next call', () => {
      const language = signal('en');
      TestBed.configureTestingModule({
        providers: [
          { provide: MM_LANGUAGE, useValue: language.asReadonly() },
          { provide: MM_TRANSLATE, useValue: host(DE, language) },
        ],
      });
      const resolve = TestBed.runInInjectionContext(() => injectEntityFormsMessages());
      expect(resolve().validationRequired).toBe('This field is required.');
      language.set('de');
      expect(resolve().validationRequired).toBe('Dieses Feld ist erforderlich.');
    });
  });

  describe('mm-entity-form', () => {
    it('relabels on a language switch without a reload and keeps unsaved input', async () => {
      const language = signal('en');
      await TestBed.configureTestingModule({
        imports: [EntityFormComponent],
        animationsEnabled: false,
        providers: [
          { provide: MM_LANGUAGE, useValue: language.asReadonly() },
          { provide: MM_TRANSLATE, useValue: host(DE, language) },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(EntityFormComponent);
      const m = form();
      m.sections = [{
        key: 'connection', title: 'Connection', columns: 1, collapsed: false, generated: false,
        fields: [{
          kind: 'attribute', key: 'host', attributeName: 'host', valueType: 'STRING', label: 'Host', editor: 'text',
          required: true, readOnly: 'never', width: 'full', order: 0, secret: false, generated: false,
        }],
      }];
      fixture.componentRef.setInput('model', m);
      fixture.componentRef.setInput('mode', 'create');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const control = (fixture.componentInstance as unknown as { control(key: string): FormControl<unknown> }).control('host');
      control.setValue('typed');
      control.setValue('');
      control.markAsTouched();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('This field is required.');

      language.set('de');
      fixture.detectChanges();
      expect(el.textContent).toContain('Dieses Feld ist erforderlich.');
      control.setValue('still typed');
      language.set('en');
      fixture.detectChanges();
      expect(control.value).toBe('still typed');
    });

    it('an explicit messages input still wins over the host translation', async () => {
      const language = signal('de');
      await TestBed.configureTestingModule({
        imports: [EntityFormComponent],
        animationsEnabled: false,
        providers: [
          { provide: MM_LANGUAGE, useValue: language.asReadonly() },
          { provide: MM_TRANSLATE, useValue: host(DE, language) },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(EntityFormComponent);
      fixture.componentRef.setInput('model', form());
      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('messages', { noFieldsToShow: 'Host text' });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('.mm-ef-empty')?.textContent).toContain('Host text');
    });
  });
});
