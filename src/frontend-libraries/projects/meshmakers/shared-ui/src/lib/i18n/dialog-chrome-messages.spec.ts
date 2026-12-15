import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { WindowRef, WindowService } from '@progress/kendo-angular-dialog';
import { Subject } from 'rxjs';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { liveMessages } from './live-messages';
import { lookupMmTable } from './mm-translate';
import { definedMessages } from './defined-messages';
import {
  DEFAULT_NOTIFICATION_DISPLAY_MESSAGES,
  NOTIFICATION_DISPLAY_MESSAGE_KEYS,
} from '../services/notification-display.messages';
import {
  DEFAULT_MESSAGE_DETAILS_DIALOG_MESSAGES,
  MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS,
} from '../message-details-dialog/message-details-dialog.messages';
import {
  DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES,
  IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS,
} from '../import-strategy-dialog/import-strategy-dialog.messages';
import { MessageDetailsDialogService } from '../message-details-dialog/message-details-dialog.service';
import { MessageDetailsDialogComponent } from '../message-details-dialog/message-details-dialog.component';
import { WindowStateService, WindowDimensions } from '../services/window-state.service';

const AREAS: [string, Readonly<Record<string, string>>, Readonly<Record<string, string>>][] = [
  ['NOTIFICATION_DISPLAY', NOTIFICATION_DISPLAY_MESSAGE_KEYS, DEFAULT_NOTIFICATION_DISPLAY_MESSAGES as unknown as Record<string, string>],
  ['MESSAGE_DETAILS_DIALOG', MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS, DEFAULT_MESSAGE_DETAILS_DIALOG_MESSAGES as unknown as Record<string, string>],
  ['IMPORT_STRATEGY_DIALOG', IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS, DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES as unknown as Record<string, string>],
];

describe('toast and dialog chrome texts (AB#6082)', () => {
  it('every key map names MM.SHARED_UI.<AREA>.<member>; en.json mirrors the defaults, de.json translates every key', () => {
    for (const [area, keys, defaults] of AREAS) {
      expect(Object.keys(keys).sort()).toEqual(Object.keys(defaults).sort());
      for (const [member, key] of Object.entries(keys)) {
        expect(key).toBe(`MM.SHARED_UI.${area}.${member}`);
        expect(lookupMmTable(EN, key), key).toBe(defaults[member]);
        const german = lookupMmTable(DE, key);
        expect(german, key).toBeTruthy();
        expect(german, key).not.toBe(defaults[member]);
      }
    }
  });

  it('definedMessages drops undefined, null and empty members and reads getters now', () => {
    let text: string | undefined = 'A';
    const source = { get a() { return text; }, b: undefined, c: '' } as Record<string, string | undefined>;
    expect(definedMessages(source)).toEqual({ a: 'A' });
    text = undefined;
    expect(definedMessages(source)).toEqual({});
    expect(definedMessages(null)).toEqual({});
  });
});

describe('MessageDetailsDialogService with live default messages (AB#6082)', () => {
  let windowServiceMock: MockedObject<WindowService>;
  let windowRefMock: { content: { instance: Partial<MessageDetailsDialogComponent> }; window: unknown; result: unknown };

  beforeEach(() => {
    windowRefMock = {
      result: new Subject().asObservable(),
      content: { instance: { data: undefined } },
      window: { location: { nativeElement: { style: {}, getBoundingClientRect: () => ({ width: 900, height: 600 }) } } },
    };
    windowServiceMock = { open: vi.fn().mockReturnValue(windowRefMock) } as unknown as MockedObject<WindowService>;
    TestBed.configureTestingModule({
      providers: [MessageDetailsDialogService, { provide: WindowService, useValue: windowServiceMock }],
    });
    const windowState = TestBed.inject(WindowStateService);
    vi.spyOn(windowState as unknown as { viewportSize: () => WindowDimensions }, 'viewportSize')
      .mockReturnValue({ width: 1920, height: 1080 });
    vi.spyOn(windowState, 'applyModalBehavior').mockImplementation(() => undefined);
  });

  it('opens in German, after a switch in English; an untranslated key keeps the English default', () => {
    let language: 'de' | 'en' = 'de';
    const service = TestBed.inject(MessageDetailsDialogService);
    service.defaultMessages = liveMessages(MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS, (key) =>
      key.endsWith('.restoreTitle') ? undefined : lookupMmTable(language === 'de' ? DE : EN, key));

    service.showDetailsDialog({ title: 'Fehler', details: 'stack', level: 'error' });
    let settings = vi.mocked(windowServiceMock.open).mock.lastCall![0];
    expect(settings.messages?.closeTitle).toBe('Schließen');
    expect(settings.messages?.maximizeTitle).toBe('Maximieren');
    expect(settings.messages?.restoreTitle).toBeUndefined();
    const data = windowRefMock.content.instance.data!;
    expect(data.messages?.copyToClipboard).toBe('In die Zwischenablage kopieren');
    expect('restoreTitle' in (data.messages ?? {})).toBe(false);

    language = 'en';
    service.showDetailsDialog({ title: 'Error', details: 'stack', level: 'error' });
    settings = vi.mocked(windowServiceMock.open).mock.lastCall![0];
    expect(settings.messages?.closeTitle).toBe('Close');
    expect(windowRefMock.content.instance.data!.messages?.copyToClipboard).toBe('Copy to Clipboard');
  });
});

describe('MessageDetailsDialogComponent with live messages (AB#6082)', () => {
  it('keeps the English default for a member a live source answers with undefined', () => {
    TestBed.configureTestingModule({
      imports: [MessageDetailsDialogComponent],
      providers: [{ provide: WindowRef, useValue: { close: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(MessageDetailsDialogComponent);
    fixture.componentInstance.data = {
      title: 'Fehler',
      details: 'stack',
      level: 'error',
      messages: { copyToClipboard: 'In die Zwischenablage kopieren', close: undefined },
    };
    fixture.detectChanges();
    expect(fixture.componentInstance.copyLabel).toBe('In die Zwischenablage kopieren');
    expect(fixture.componentInstance.closeLabel).toBe(DEFAULT_MESSAGE_DETAILS_DIALOG_MESSAGES.close);
  });
});
