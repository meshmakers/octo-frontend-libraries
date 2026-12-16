import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, interpolateMm, lookupMmTable } from '@meshmakers/shared-ui';
import {
  ASSISTANT_SLASH_COMMANDS,
  AssistantSlashCommand,
  DEFAULT_ASSISTANT_SLASH_COMMANDS
} from '@meshmakers/shared-ui/assistant-core';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { ASSISTANT_SLASH_COMMANDS_I18N_PREFIX, AssistantComposerComponent } from './assistant-composer.component';

/** AB#10963: the default slash command descriptions follow the host language; the English defaults stay as they were. */
describe('AssistantComposerComponent slash command texts (AB#10963)', () => {
  const language = signal('de');

  function render(commands?: readonly AssistantSlashCommand[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AssistantComposerComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        {
          provide: MM_TRANSLATE,
          useValue: (key: string, params?: Record<string, unknown>) => {
            const text = language() === 'de' ? lookupMmTable(DE, key) : undefined;
            return text === undefined ? undefined : interpolateMm(text, params);
          }
        },
        ...(commands ? [{ provide: ASSISTANT_SLASH_COMMANDS, useValue: commands }] : [])
      ]
    });
    const fixture = TestBed.createComponent(AssistantComposerComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const textarea = element.querySelector('textarea')!;
    textarea.value = '/';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return element;
  }

  const descriptions = (element: HTMLElement): string[] =>
    Array.from(element.querySelectorAll('[role="option"] .cmd-desc')).map(d => d.textContent!.trim());

  beforeEach(() => language.set('de'));

  it('keeps the English defaults byte-identical (other hosts match on them)', () => {
    expect(DEFAULT_ASSISTANT_SLASH_COMMANDS).toEqual([
      { command: '/explain', description: 'Explain the object in context' },
      { command: '/query', description: 'Turn a question into a query' },
      { command: '/summarise', description: 'Summarise events or a selection' },
      { command: '/draft-pipeline', description: 'Draft a pipeline as a diff' }
    ]);
  });

  it('mirrors the defaults in en.json and has German texts', () => {
    const members = ['explain', 'query', 'summarise', 'draftPipeline'];
    members.forEach((member, i) => {
      const key = `${ASSISTANT_SLASH_COMMANDS_I18N_PREFIX}.${member}`;
      expect(lookupMmTable(EN, key), key).toBe(DEFAULT_ASSISTANT_SLASH_COMMANDS[i].description);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
    });
  });

  it('shows the default descriptions in the host language', () => {
    expect(descriptions(render())).toEqual([
      'Das Objekt im Kontext erklären',
      'Eine Frage in eine Abfrage umwandeln',
      'Ereignisse oder eine Auswahl zusammenfassen',
      'Eine Pipeline als Diff entwerfen'
    ]);
  });

  it('shows the English defaults without a host translation', () => {
    language.set('en');
    expect(descriptions(render())).toEqual(DEFAULT_ASSISTANT_SLASH_COMMANDS.map(c => c.description));
  });

  it('shows a host list as the host wrote it', () => {
    const own: AssistantSlashCommand[] = [
      { command: '/explain', description: 'Erkläre das bitte' },
      { command: '/open', description: 'Offene Punkte' }
    ];
    expect(descriptions(render(own))).toEqual(['Erkläre das bitte', 'Offene Punkte']);
  });
});
