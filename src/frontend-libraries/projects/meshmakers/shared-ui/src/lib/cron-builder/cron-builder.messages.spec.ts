import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '../i18n/mm-translate';
import { CronBuilderComponent } from './cron-builder.component';
import {
  CRON_BUILDER_I18N_PREFIX,
  CRON_PRESETS,
  HOUR_INTERVALS,
  RELATIVE_WEEKS,
  SECOND_INTERVALS,
  WEEKDAYS,
  CronBuilderMessages,
  DEFAULT_CRON_BUILDER_MESSAGES,
  cronPresetMessageKey
} from './cron-builder.messages';
import { CronHumanizerService } from './services/cron-humanizer.service';
import { CronParserService } from './services/cron-parser.service';

@Component({
  standalone: true,
  imports: [CronBuilderComponent, ReactiveFormsModule],
  template: `<mm-cron-builder [formControl]="cron" [messages]="messages()"></mm-cron-builder>`
})
class HostComponent {
  readonly cron = new FormControl('0 0 9 * * *', { nonNullable: true });
  readonly messages = signal<Partial<CronBuilderMessages> | null>(null);
}

const language = signal('en');

function setup() {
  language.set('en');
  return TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [
      provideNoopAnimations(),
      { provide: MM_LANGUAGE, useValue: language.asReadonly() },
      { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
    ]
  });
}

describe('cron builder texts', () => {
  it('en.json mirrors every default, de.json translates every key', () => {
    for (const [member, text] of Object.entries(DEFAULT_CRON_BUILDER_MESSAGES)) {
      const key = `${CRON_BUILDER_I18N_PREFIX}.${member}`;
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
    }
    const enMembers = Object.keys((EN as { MM: { SHARED_UI: { CRON_BUILDER: object } } }).MM.SHARED_UI.CRON_BUILDER);
    expect(enMembers.sort()).toEqual(Object.keys(DEFAULT_CRON_BUILDER_MESSAGES).sort());
  });

  it('has label and hint texts for every built-in preset', () => {
    const table = DEFAULT_CRON_BUILDER_MESSAGES as Record<string, string>;
    for (const preset of CRON_PRESETS) {
      const key = cronPresetMessageKey(preset.id);
      expect(table[key], preset.id).toBeTruthy();
      expect(table[`${key}Hint`], preset.id).toBeTruthy();
      expect(preset.label, preset.id).not.toBe(preset.id);
    }
  });

  it('keeps the English public lists of earlier versions (built from the default messages)', () => {
    expect(CRON_PRESETS.length).toBe(16);
    expect(CRON_PRESETS[1]).toEqual({
      id: 'every-5-minutes', label: 'Every 5 minutes', description: 'Runs every 5 minutes', expression: '0 */5 * * * *', category: 'frequent'
    });
    expect(CRON_PRESETS.find(p => p.id === 'weekdays-9am')?.description).toBe('Runs Monday-Friday at 09:00');
    expect(SECOND_INTERVALS.map(o => o.label)).toEqual([
      'Every second', 'Every 2 seconds', 'Every 5 seconds', 'Every 10 seconds', 'Every 15 seconds', 'Every 20 seconds', 'Every 30 seconds'
    ]);
    expect(HOUR_INTERVALS.map(o => o.value)).toEqual([1, 2, 3, 4, 6, 8, 12]);
    expect(WEEKDAYS[0]).toEqual({ value: 0, label: 'Sunday' });
    expect(RELATIVE_WEEKS.map(o => o.value)).toEqual(['first', 'second', 'third', 'fourth', 'last']);
  });

  it('relabels on a language switch, keeps the value and lets the host messages win', () => {
    const fixture = setup().createComponent(HostComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const label = () => root.querySelector('.expression-label')?.textContent?.trim();
    const presets = () => [...root.querySelectorAll('.preset-button')].map(b => b.textContent?.trim());
    const description = () => root.querySelector('.human-readable span')?.textContent?.trim();

    expect(label()).toBe('Cron Expression');
    expect(presets()[0]).toBe('Every minute');
    expect(description()).toBe('At 09:00');

    language.set('de');
    fixture.detectChanges();
    expect(label()).toBe('Cron-Ausdruck');
    expect(presets()[0]).toBe('Jede Minute');
    // Without config.locale the description follows the host language.
    expect(description()).toBe('Um 09:00');
    expect(fixture.componentInstance.cron.value).toBe('0 0 9 * * *');
    expect(fixture.componentInstance.cron.dirty).toBe(false);

    fixture.componentInstance.messages.set({ cronExpression: 'Zeitplan' });
    fixture.detectChanges();
    expect(label()).toBe('Zeitplan');
  });

  it('humanizer and parser texts follow the host translation, a caller\'s messages win', () => {
    setup();
    const humanizer = TestBed.inject(CronHumanizerService);
    const parser = TestBed.inject(CronParserService);
    expect(humanizer.toHumanReadable('', 'en')).toBe('No schedule configured');
    expect(humanizer.toHumanReadable('not a cron', 'en')).toBe('Invalid cron expression');
    language.set('de');
    expect(humanizer.toHumanReadable('', 'de')).toBe('Kein Zeitplan konfiguriert');
    expect(humanizer.toHumanReadable('not a cron', 'de')).toBe('Ungültiger Cron-Ausdruck');
    expect(humanizer.toHumanReadable('', 'de', { noSchedule: 'Nie' })).toBe('Nie');
    expect(humanizer.toDetailedDescription('', 'de').frequency).toBe('-');

    expect(parser.validate('').error).toBe('Cron expression is required');
    expect(parser.validate('* * *', { expectedSixFields: '6 Felder erwartet, erhalten: {count}' }).error)
      .toBe('6 Felder erwartet, erhalten: 3');
  });

  it('errors of the cron parser itself are translated, the parser message stays in detail', () => {
    setup();
    const parser = TestBed.inject(CronParserService);
    const de = (DE as { MM: { SHARED_UI: { CRON_BUILDER: Partial<CronBuilderMessages> } } }).MM.SHARED_UI.CRON_BUILDER;

    const value = parser.validate('0 70 * * * *', de);
    expect(value.isValid).toBe(false);
    expect(value.error).toBe('Wert 70 liegt außerhalb des erlaubten Bereichs 0-59');
    expect(value.detail).toContain('Constraint error');

    expect(parser.validate('0 x 0 * * *', de).error).toBe('Ungültige Zeichen: x');
    expect(parser.validate('0 x 0 * * *').error).toBe('Invalid characters: x');

    const unknown = parser.validate('0 0 * 5-2 * *', de);
    expect(unknown.isValid).toBe(false);
    expect(unknown.error).toBe('Ungültiger Cron-Ausdruck');
    expect(unknown.detail).toBeTruthy();
  });
});
