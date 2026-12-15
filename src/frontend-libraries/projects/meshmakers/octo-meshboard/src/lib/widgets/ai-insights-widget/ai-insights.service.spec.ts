import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { AiInsightContext, AiInsightsService } from './ai-insights.service';

/** The default AI prompt follows the UI language at request time; a user prompt is sent as entered (AB#6082). */
describe('AiInsightsService — prompt language', () => {
  const language = signal('en');
  let service: AiInsightsService;
  let fetchSpy: ReturnType<typeof vi.fn>;
  const realFetch = globalThis.fetch;

  const context = (extra: Partial<AiInsightContext> = {}): AiInsightContext => ({
    apiKey: 'test-key', maxInsights: 3, domainContext: 'energy management', widgetSummaries: [], ...extra
  });

  /** The system prompt of the last request to the AI. */
  function sentPrompt(): string {
    const init = fetchSpy.mock.calls.at(-1)![1] as unknown as RequestInit;
    return (JSON.parse(init.body as string) as { system: string }).system;
  }

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]
    });
    service = TestBed.inject(AiInsightsService);
    fetchSpy = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ content: [{ text: '[]' }] }) }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('sends the default prompt in the language of the moment of the request', async () => {
    await service.generateInsights(context());
    const english = sentPrompt();
    expect(english).toContain('industrial energy management dashboard');
    expect(english).toContain('in English');
    expect(english).toContain('Return at most 3 insights');
    expect(english).not.toContain('German');

    language.set('de');
    await service.generateInsights(context());
    const german = sentPrompt();
    expect(german).toContain('Dashboard zum Thema Energiemanagement');
    expect(german).toContain('auf Deutsch');
    expect(german).toContain('höchstens 3 Einblicke');
  });

  it('sends a prompt the user entered unchanged, in every language, and keeps a domain the user entered', async () => {
    language.set('de');
    await service.generateInsights(context({ systemPrompt: 'Answer like a pirate.' }));
    expect(sentPrompt()).toBe('Answer like a pirate.');

    await service.generateInsights(context({ domainContext: 'water treatment' }));
    expect(sentPrompt()).toContain('Dashboard zum Thema water treatment');
  });

  it('treats an empty prompt or the unchanged default as no prompt of its own', () => {
    const options = { domainContext: 'energy management', maxInsights: 4 };
    expect(service.isDefaultSystemPrompt('', options)).toBe(true);
    expect(service.isDefaultSystemPrompt('   ', options)).toBe(true);
    expect(service.isDefaultSystemPrompt(service.defaultSystemPrompt(options), options)).toBe(true);
    expect(service.isDefaultSystemPrompt('My own prompt', options)).toBe(false);
  });
});
