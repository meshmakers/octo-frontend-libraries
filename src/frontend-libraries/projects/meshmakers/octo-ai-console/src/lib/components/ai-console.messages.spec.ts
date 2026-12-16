import { Provider, Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, interpolateMm, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { AiSessionEventDto, AiToolCallDto } from '../models/ai-session-event';
import { AgentConversationSummaryDto } from '../agent-assistant/agent-contract';
import { AI_CONSOLE_I18N_PREFIX, AI_CONSOLE_MESSAGES, AiConsoleMessageOverrides, DEFAULT_AI_CONSOLE_MESSAGES } from './ai-console.messages';
import { AiChatStreamComponent } from './ai-chat-stream/ai-chat-stream.component';
import { AiToolCallComponent } from './ai-tool-call/ai-tool-call.component';
import { AiApprovalModalComponent } from './ai-approval-modal/ai-approval-modal.component';
import { AiQuotaIndicatorComponent } from './ai-quota-indicator/ai-quota-indicator.component';
import { AiJobStatusBadgeComponent } from './ai-job-status-badge/ai-job-status-badge.component';
import { AiSessionListComponent } from './ai-session-list/ai-session-list.component';
import { AiNewAppDialogComponent } from './ai-new-app-dialog/ai-new-app-dialog.component';
import {
  AgentConversationListComponent,
  DEFAULT_AGENT_CONVERSATION_LIST_LABELS
} from './agent-conversation-list/agent-conversation-list.component';

/** AB#10963: the octo-ai-console components ship en/de texts and follow the host language without a reload. */
describe('octo-ai-console texts (AB#10963)', () => {
  const language = signal('en');

  /** A host like the Studio: MM_TRANSLATE answers from de.json while the language is German. */
  function hostProviders(): Provider[] {
    return [
      { provide: MM_LANGUAGE, useValue: language.asReadonly() },
      {
        provide: MM_TRANSLATE,
        useValue: (key: string, params?: Record<string, unknown>) => {
          const text = language() === 'de' ? lookupMmTable(DE, key) : undefined;
          return text === undefined ? undefined : interpolateMm(text, params);
        }
      }
    ];
  }

  function create<T>(component: Type<T>, inputs: Record<string, unknown>, providers: Provider[] = hostProviders()): ComponentFixture<T> {
    TestBed.configureTestingModule({ imports: [component], providers });
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  function text<T>(fixture: ComponentFixture<T>): string {
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function switchTo<T>(fixture: ComponentFixture<T>, lang: string): void {
    language.set(lang);
    fixture.detectChanges();
  }

  const event = (overrides: Partial<AiSessionEventDto>): AiSessionEventDto => ({
    sessionId: 'session-1', kind: 'Message', sequence: 0, payload: '{}', actorRef: 'agent', at: '2026-01-01T10:20:30Z', ...overrides
  });

  const transcript: AiSessionEventDto[] = [
    event({ kind: 'StatusChange', sequence: 1, payload: JSON.stringify({ type: 'system', subtype: 'init', model: 'claude-opus-4-7' }) }),
    event({ sequence: 2, payload: JSON.stringify({ type: 'assistant', message: { model: 'claude-opus-4-7', content: [{ type: 'text', text: 'pong' }] } }) }),
    event({ kind: 'ToolResult', sequence: 3, payload: JSON.stringify({ callId: 'c1', result: 'boom', isError: true }) }),
    event({ kind: 'StatusChange', sequence: 4, payload: JSON.stringify({ newStatus: 'QuotaBlocked' }) }),
    event({ kind: 'StatusChange', sequence: 5, payload: JSON.stringify({ type: 'result', result: 'done', duration_ms: 2050, total_cost_usd: 0.0696, terminal_reason: 'completed' }) }),
  ];

  const toolCall: AiToolCallDto = {
    sessionId: 'session-1', callId: 'c1', toolName: 'create_ck_type', arguments: { name: 'Machine' }, result: { ok: true },
    status: 'Succeeded', startedAt: '2026-01-01T10:20:30Z', durationMs: 1234
  };

  beforeEach(() => language.set('en'));

  it('mirrors every English default in en.json and has a German text for every key', () => {
    for (const [area, members] of Object.entries(DEFAULT_AI_CONSOLE_MESSAGES)) {
      for (const [member, value] of Object.entries(members)) {
        const key = `${AI_CONSOLE_I18N_PREFIX}.${area}.${member}`;
        expect(lookupMmTable(EN, key), key).toBe(value);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
    }
  });

  it('keeps the conversation list defaults in step with en.json', () => {
    expect(DEFAULT_AGENT_CONVERSATION_LIST_LABELS).toEqual(DEFAULT_AI_CONSOLE_MESSAGES.CONVERSATION_LIST);
  });

  it('shows the English defaults in a host without translation', () => {
    const fixture = create(AiChatStreamComponent, { events: transcript }, []);
    const shown = text(fixture);
    expect(shown).toContain('Worker initialised — claude-opus-4-7');
    expect(shown).toContain('Assistant');
    expect(shown).toContain('Tool result');
    expect(shown).toContain('Duration');
    expect(shown).toContain('2.05 s');
    expect(shown).toContain('$0.0696');
  });

  it('lets AI_CONSOLE_MESSAGES win over the host translation', () => {
    const overrides: AiConsoleMessageOverrides = { CHAT_STREAM: { assistant: 'Bot' }, SESSION_STATUS: { Running: 'Busy' } };
    language.set('de');
    const providers = [...hostProviders(), { provide: AI_CONSOLE_MESSAGES, useValue: overrides }];
    const chat = create(AiChatStreamComponent, { events: transcript }, providers);
    expect(text(chat)).toContain('Bot');
    expect(text(chat)).not.toContain('Assistent');
    expect(text(chat)).toContain('Tool-Ergebnis');
    TestBed.resetTestingModule();
    const badge = create(AiJobStatusBadgeComponent, { status: 'Running' }, providers);
    expect(text(badge).trim()).toBe('Busy');
  });

  it('relabels the chat stream at runtime and keeps the open conversation', () => {
    const fixture = create(AiChatStreamComponent, { events: transcript });
    const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.mm-ai-chat__system--init')!;
    row.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.mm-ai-chat__system-detail')).not.toBeNull();

    switchTo(fixture, 'de');
    const shown = text(fixture);
    expect(shown).toContain('Worker gestartet – claude-opus-4-7');
    expect(shown).toContain('Assistent');
    expect(shown).toContain('Tool-Ergebnis');
    expect(shown).toContain('Fehler');
    expect(shown).toContain('Kontingent erschöpft');
    expect(shown).toContain('Dauer');
    expect(shown).toContain('2,05 s');
    expect(shown).toContain('0,0696');
    // the conversation and its open detail stay; agent text and model ids are not translated
    expect(shown).toContain('pong');
    expect(shown).toContain('boom');
    expect((fixture.nativeElement as HTMLElement).querySelector('.mm-ai-chat__system-detail')).not.toBeNull();

    switchTo(fixture, 'en');
    expect(text(fixture)).toContain('Assistant');
  });

  it('relabels a tool-call card at runtime and keeps it open', () => {
    const fixture = create(AiToolCallComponent, { call: toolCall });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.mm-ai-tool-call__header')!.click();
    fixture.detectChanges();
    expect(text(fixture)).toContain('Succeeded');
    expect(text(fixture)).toContain('Arguments');
    expect(text(fixture)).toContain('1,234 ms');

    switchTo(fixture, 'de');
    expect(text(fixture)).toContain('Erfolgreich');
    expect(text(fixture)).toContain('Argumente');
    expect(text(fixture)).toContain('Ergebnis');
    expect(text(fixture)).toContain('1.234 ms');
    expect(text(fixture)).toContain('create_ck_type');
  });

  it('relabels the approval modal at runtime and keeps the comment', async () => {
    const fixture = create(AiApprovalModalComponent, {
      request: { requestId: 'r1', sessionId: 'session-1', toolName: 'delete_entity', payload: '{"id":1}', reason: 'HighRisk', at: '2026-01-01T10:20:30Z' }
    });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const textarea = element.querySelector('textarea')!;
    textarea.value = 'looks fine';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(text(fixture)).toContain('Approve tool call');

    switchTo(fixture, 'de');
    expect(text(fixture)).toContain('Tool-Aufruf genehmigen');
    expect(text(fixture)).toContain('Genehmigen');
    expect(text(fixture)).toContain('Ablehnen');
    expect(text(fixture)).toContain('delete_entity');
    expect(textarea.getAttribute('placeholder')).toBe('Warum wird das genehmigt oder abgelehnt?');
    expect(element.querySelector('textarea')!.value).toBe('looks fine');
  });

  it('relabels the quota indicator and the status badge at runtime', () => {
    const quota = create(AiQuotaIndicatorComponent, { dailyConsumed: 1500, dailyCap: 2000, monthlyConsumed: 1, monthlyCap: 10 });
    expect(text(quota)).toContain('Daily');
    expect(text(quota)).toContain('1,500 / 2,000 (75%)');
    switchTo(quota, 'de');
    expect(text(quota)).toContain('Täglich');
    expect(text(quota)).toContain('Monatlich');
    expect(text(quota)).toContain('1.500 / 2.000 (75');

    TestBed.resetTestingModule();
    language.set('en');
    const badge = create(AiJobStatusBadgeComponent, { status: 'Cancelled' });
    expect(text(badge).trim()).toBe('Cancelled');
    switchTo(badge, 'de');
    expect(text(badge).trim()).toBe('Abgebrochen');
  });

  it('translates the session list, the new-app dialog and the conversation list', () => {
    language.set('de');
    const list = create(AiSessionListComponent, { sessions: [] });
    expect(text(list)).toContain('Noch keine Sessions.');

    TestBed.resetTestingModule();
    const dialog = create(AiNewAppDialogComponent, { templates: [] });
    expect(text(dialog)).toContain('Neue App');
    expect(text(dialog)).toContain('App-Session erstellen');

    TestBed.resetTestingModule();
    const conversation: AgentConversationSummaryDto = {
      sessionId: 's1', title: 'Build a model', agent: null as unknown as AgentConversationSummaryDto['agent'],
      createdAt: '2026-01-01T10:20:30Z', lastActivityAt: '2026-01-01T10:20:30Z', state: 'AwaitingConfirmation', openProposals: 1
    };
    const conversations = create(AgentConversationListComponent, { conversations: [conversation] });
    expect(text(conversations)).toContain('Wartet auf Bestätigung');
    const action = (conversations.nativeElement as HTMLElement).querySelector('[data-testid="agent-conversation-continue"]')!;
    expect(action.getAttribute('aria-label')).toBe('„Build a model“ im Builder-Chat fortsetzen');

    conversations.componentRef.setInput('labels', { awaiting: 'Host text' });
    conversations.detectChanges();
    expect(text(conversations)).toContain('Host text');
  });
});
