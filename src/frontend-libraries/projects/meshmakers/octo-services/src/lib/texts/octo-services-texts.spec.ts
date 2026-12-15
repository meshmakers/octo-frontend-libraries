import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from '@meshmakers/shared-services';
import { liveMessages, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { JobManagementService } from '../services/job-management.service';
import { BotService } from '../services/bot-service';
import { ProgressWindowService } from '../shared/progress-window.service';
import {
  DEFAULT_OCTO_SERVICES_MESSAGES,
  OCTO_SERVICES_MESSAGES,
  OCTO_SERVICES_MESSAGE_KEYS,
  OctoServicesMessages,
  injectOctoServicesT,
} from './octo-services-texts';

function flatKeys(node: object, prefix = ''): string[] {
  return Object.entries(node).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : flatKeys(v as object, `${prefix}${k}.`));
}

/** The host wiring a Studio-like app uses: `liveMessages` over a store that answers in `language()`. */
function hostMessages(language: () => string) {
  return liveMessages(OCTO_SERVICES_MESSAGE_KEYS, (key) => (language() === 'de' ? lookupMmTable(DE, key) : undefined));
}

describe('octo-services texts', () => {
  it('en.json mirrors the English defaults key by key, de.json translates every key', () => {
    const members = Object.keys(DEFAULT_OCTO_SERVICES_MESSAGES) as (keyof OctoServicesMessages)[];
    expect(Object.keys(OCTO_SERVICES_MESSAGE_KEYS).sort()).toEqual([...members].sort());
    const keys = members.map((m) => OCTO_SERVICES_MESSAGE_KEYS[m]);
    expect(flatKeys(EN).sort()).toEqual([...keys].sort());
    expect(flatKeys(DE).sort()).toEqual([...keys].sort());
    for (const member of members) {
      expect(lookupMmTable(EN, OCTO_SERVICES_MESSAGE_KEYS[member]), member).toBe(DEFAULT_OCTO_SERVICES_MESSAGES[member]);
    }
  });

  it('a consumer without OCTO_SERVICES_MESSAGES sees the English defaults', () => {
    TestBed.configureTestingModule({});
    const t = TestBed.runInInjectionContext(() => injectOctoServicesT());
    expect(t('jobNotFound', { operation: 'Import' })).toBe('Import: Job not found');
    expect(t('uploadFailed', { message: 'HTTP 500' })).toBe('Upload failed: HTTP 500');
  });

  it('follows the host language (DE, then EN), shows a server message as sent, a host override wins', () => {
    const language = signal('de');
    TestBed.configureTestingModule({ providers: [{ provide: OCTO_SERVICES_MESSAGES, useValue: hostMessages(language) }] });
    const t = TestBed.runInInjectionContext(() => injectOctoServicesT());
    expect(t('uploadFailed', { message: 'Quota exceeded' })).toBe('Upload fehlgeschlagen: Quota exceeded');
    expect(t('recipientNotCreated')).toBe('Der Empfänger wurde nicht angelegt.');
    language.set('en');
    expect(t('uploadFailed', { message: 'Quota exceeded' })).toBe('Upload failed: Quota exceeded');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: OCTO_SERVICES_MESSAGES, useValue: () => ({ unknownError: 'Oops' }) }] });
    const t2 = TestBed.runInInjectionContext(() => injectOctoServicesT());
    expect(t2('unknownError')).toBe('Oops');
    expect(t2('uploadWithoutUrl')).toBe(DEFAULT_OCTO_SERVICES_MESSAGES.uploadWithoutUrl);
  });

  it('JobManagementService shows its messages in the host language at the time they are shown', async () => {
    const language = signal('de');
    const messages = { showInformation: vi.fn(), showError: vi.fn() };
    const bot = { downloadJobResultBinary: vi.fn().mockResolvedValue(null), getJobStatus: vi.fn().mockResolvedValue(null) };
    const progress = { showIndeterminateProgress: vi.fn().mockReturnValue({ close: () => undefined }) };
    TestBed.configureTestingModule({
      providers: [
        { provide: OCTO_SERVICES_MESSAGES, useValue: hostMessages(language) },
        { provide: MessageService, useValue: messages },
        { provide: BotService, useValue: bot },
        { provide: ProgressWindowService, useValue: progress },
      ],
    });
    const service = TestBed.inject(JobManagementService);

    await service.downloadJobResult('t1', 'j1', 'x.zip');
    expect(messages.showInformation).toHaveBeenCalledWith('Vorgang abgeschlossen. Das Herunterladen wurde gestartet.');
    await service.waitForJob('j1', 'Import', 'Import');
    expect(messages.showError).toHaveBeenCalledWith('Import: Job nicht gefunden');

    language.set('en');
    await service.waitForJob('j1', 'Import', 'Import');
    expect(messages.showError).toHaveBeenCalledWith('Import: Job not found');
  });
});
