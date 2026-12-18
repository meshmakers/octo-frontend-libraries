import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ASSISTANT_PROPOSAL_CONFIRMATION } from '@meshmakers/shared-ui/assistant-core';
import { Observable, Subject, of, throwError } from 'rxjs';

import { DEFAULT_AGENT_ASSISTANT_MESSAGES } from '../../agent-assistant/agent-assistant.messages';
import { AGENT_ASSISTANT_CONFIG } from '../../agent-assistant/agent-assistant.transport';
import { AGENT_PROPOSAL_REFUSAL_CODES, AgentProposalDecisionResponseDto, AgentProposalDto, AgentProposalViewDto } from '../../agent-assistant/agent-contract';
import { AGENT_CONVERSATION_API, AgentApiError } from '../../agent-assistant/agent-conversation-api';
import { AiSessionProposalsComponent, SESSION_PROPOSAL_SETTLED_MS } from './ai-session-proposals.component';

function proposalDto(id: string, overrides: Partial<AgentProposalDto> = {}): AgentProposalDto {
  return {
    id, title: `Create ${id}`, description: `Creates the entity ${id}.`, toolName: 'create_entity',
    parameters: [{ name: 'ckTypeId', value: 'System.Ai/AiAgentConfig' }, { name: 'attributes', value: { name: id } }],
    writes: true, risk: 'Low', status: 'Proposed', ...overrides
  };
}

function open(id: string, overrides: Partial<AgentProposalDto> = {}): AgentProposalViewDto {
  return { proposalId: id, status: 'Proposed', runId: 'r1', proposal: proposalDto(id, overrides) };
}

/** The proposal endpoints of the conversation API, answered by the spec. */
class StubApi {
  lists: (() => Observable<AgentProposalViewDto[]>)[] = [];
  listCalls: string[] = [];
  confirmCalls: [string, string][] = [];
  rejectCalls: [string, string][] = [];
  confirmAnswer: () => Observable<AgentProposalDecisionResponseDto> = () => of({ status: 'Executed', actionRecordRtId: 'ar1' });
  rejectAnswer: () => Observable<AgentProposalDecisionResponseDto> = () => of({ status: 'Refused', code: undefined });
  /** Fallback answer once {@link lists} is used up. */
  current: AgentProposalViewDto[] = [];

  listProposals(sessionId: string): Observable<AgentProposalViewDto[]> {
    this.listCalls.push(sessionId);
    const next = this.lists.shift();
    return next ? next() : of(this.current);
  }

  confirmProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    this.confirmCalls.push([sessionId, proposalId]);
    return this.confirmAnswer();
  }

  rejectProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    this.rejectCalls.push([sessionId, proposalId]);
    return this.rejectAnswer();
  }
}

describe('AiSessionProposalsComponent (AB#11298)', () => {
  let fixture: ComponentFixture<AiSessionProposalsComponent>;
  let api: StubApi;
  let counts: (number | null)[];
  let confirmation: ReturnType<typeof vi.fn> | null;

  function render(sessionId: string | null = 'w1', extraProviders: unknown[] = []): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AiSessionProposalsComponent],
      providers: [
        { provide: AGENT_CONVERSATION_API, useValue: api },
        { provide: AGENT_ASSISTANT_CONFIG, useValue: { auditLink: (rtId: string) => `/audit/${rtId}` } },
        ...(confirmation ? [{ provide: ASSISTANT_PROPOSAL_CONFIRMATION, useValue: confirmation }] : []),
        ...extraProviders as never[]
      ]
    });
    fixture = TestBed.createComponent(AiSessionProposalsComponent);
    counts = [];
    fixture.componentInstance.openCountChange.subscribe(count => counts.push(count));
    fixture.componentRef.setInput('sessionId', sessionId);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function el(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function items(): HTMLElement[] {
    return Array.from(el().querySelectorAll<HTMLElement>('[data-testid="session-proposal"]'));
  }

  function button(item: HTMLElement, text: string): HTMLButtonElement | undefined {
    return Array.from(item.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.trim() === text);
  }

  function outcomeText(item: HTMLElement): string {
    return item.querySelector('[data-testid="proposal-outcome"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  beforeEach(() => {
    api = new StubApi();
    confirmation = null;
  });

  afterEach(() => vi.useRealTimers());

  describe('list loads (AC2)', () => {
    it('shows a loading skeleton while the GET runs, then the open proposals with title, description, tool, parameters, writes and risk', () => {
      const answer = new Subject<AgentProposalViewDto[]>();
      api.lists.push(() => answer);
      const host = render();

      expect(host.querySelector('[data-testid="session-proposals-loading"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="session-proposals-empty"]')).toBeNull();
      expect(api.listCalls).toEqual(['w1']);

      answer.next([open('p1', { risk: 'High' }), open('p2'), { proposalId: 'p3', status: 'Executed', proposal: proposalDto('p3') }]);
      answer.complete();

      const cards = items();
      expect(cards.map(card => card.getAttribute('data-proposal-id'))).toEqual(['p1', 'p2']);
      const text = cards[0].textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('Create p1');
      expect(text).toContain('Creates the entity p1.');
      expect(text).toContain('create_entity');
      expect(text).toContain('ckTypeId');
      expect(text).toContain('System.Ai/AiAgentConfig');
      expect(text).toContain('{"name":"p1"}');
      expect(cards[0].querySelector('.proposal-head')?.textContent).toContain('writes to the tenant');
      expect(cards[0].querySelector('[data-testid="session-proposal-risk"]')?.textContent?.trim()).toBe('Risk: High');
      expect(cards[0].querySelector('mm-assistant-proposal-card')).not.toBeNull();
      expect(el().querySelector('[data-testid="session-proposals-toggle"]')?.textContent).toContain('Open proposals (2)');
      expect(counts.at(-1)).toBe(2);
    });

    it('shows nothing and loads nothing without a session', () => {
      const host = render(null);
      expect(host.textContent?.trim()).toBe('');
      expect(api.listCalls).toEqual([]);
    });
  });

  describe('empty state (AC8)', () => {
    it('shows one muted line and no section frame when the session has no open proposals', () => {
      api.current = [{ proposalId: 'p9', status: 'Refused', code: 'RejectedByUser', proposal: proposalDto('p9') }];
      const host = render();

      expect(host.querySelector('[data-testid="session-proposals-empty"]')?.textContent?.trim()).toBe('No open proposals for this session');
      expect(host.querySelector('.mm-session-proposals')).toBeNull();
      expect(host.querySelector('button')).toBeNull();
      expect(counts.at(-1)).toBe(0);
    });
  });

  describe('owner only (AC7)', () => {
    it.each([
      ['404 SessionNotFound (another user or tenant)', new AgentApiError('SessionNotFound', 'not found', 404)],
      ['403 NotAuthorized', new AgentApiError('NotAuthorized', 'forbidden', 403)]
    ])('a %s is one neutral "no access" line without buttons, never the empty state', (_name, error) => {
      api.lists.push(() => throwError(() => error));
      const host = render();

      expect(host.querySelector('[data-testid="session-proposals-no-access"]')?.textContent?.trim())
        .toBe('You can only decide proposals of your own sessions');
      expect(host.querySelector('[data-testid="session-proposals-empty"]')).toBeNull();
      expect(host.querySelector('button')).toBeNull();
      expect(host.querySelector('mm-assistant-proposal-card')).toBeNull();
      expect(counts.at(-1)).toBeNull();
    });

    it('a 404 on a decision hides the cards and shows "no access"', () => {
      api.current = [open('p1')];
      render();
      api.confirmAnswer = () => throwError(() => new AgentApiError('SessionNotFound', 'gone', 404));

      button(items()[0], 'Confirm')!.click();

      expect(el().querySelector('[data-testid="session-proposals-no-access"]')).not.toBeNull();
      expect(el().querySelector('mm-assistant-proposal-card')).toBeNull();
    });
  });

  describe('confirm (AC4)', () => {
    it('calls POST confirm once, shows the executed outcome with its audit link, and the proposal leaves the open list', () => {
      vi.useFakeTimers();
      api.current = [open('p1'), open('p2')];
      render();
      const pending = new Subject<AgentProposalDecisionResponseDto>();
      api.confirmAnswer = () => pending;

      const confirm = button(items()[0], 'Confirm')!;
      confirm.click();
      confirm.click();
      fixture.detectChanges();

      expect(api.confirmCalls).toEqual([['w1', 'p1']]);
      expect(button(items()[0], 'Confirm')).toBeUndefined();
      expect(button(items()[0], 'Reject')).toBeUndefined();

      api.current = [open('p2')];
      pending.next({ status: 'Executed', actionRecordRtId: 'ar1' });
      pending.complete();

      const first = items()[0];
      expect(outcomeText(first)).toContain('Done');
      expect(first.querySelector<HTMLAnchorElement>('[data-testid="proposal-audit"]')?.getAttribute('href')).toBe('/audit/ar1');
      expect(el().querySelector('[data-testid="session-proposals-toggle"]')?.textContent).toContain('Open proposals (1)');
      expect(counts.at(-1)).toBe(1);
      expect(api.listCalls.length).toBe(2);

      vi.advanceTimersByTime(SESSION_PROPOSAL_SETTLED_MS);
      expect(items().map(item => item.getAttribute('data-proposal-id'))).toEqual(['p2']);
      expect(api.confirmCalls).toHaveLength(1);
    });

    it('a High risk proposal asks the host confirmation first; a cancel sends nothing', async () => {
      confirmation = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      api.current = [open('p1', { risk: 'High' })];
      render();

      button(items()[0], 'Confirm')!.click();
      await fixture.whenStable();
      expect(confirmation).toHaveBeenCalledTimes(1);
      expect(api.confirmCalls).toEqual([]);

      button(items()[0], 'Confirm')!.click();
      await fixture.whenStable();
      expect(api.confirmCalls).toEqual([['w1', 'p1']]);
    });
  });

  describe('reject (AC5)', () => {
    it('calls POST reject, shows the card as discarded and it leaves the open list', () => {
      vi.useFakeTimers();
      api.current = [open('p1')];
      render();
      api.current = [];

      button(items()[0], 'Reject')!.click();

      expect(api.rejectCalls).toEqual([['w1', 'p1']]);
      expect(outcomeText(items()[0])).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded);
      expect(counts.at(-1)).toBe(0);

      vi.advanceTimersByTime(SESSION_PROPOSAL_SETTLED_MS);
      expect(items()).toHaveLength(0);
      expect(el().querySelector('[data-testid="session-proposals-empty"]')).not.toBeNull();
    });

    it('a proposal already decided elsewhere (reject answered ProposalExpired) is shown as discarded', () => {
      api.current = [open('p1')];
      render();
      api.rejectAnswer = () => of({ status: 'Expired', code: 'ProposalExpired' });

      button(items()[0], 'Reject')!.click();

      expect(outcomeText(items()[0])).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded);
    });
  });

  describe('errors are explained (AC6)', () => {
    it.each(AGENT_PROPOSAL_REFUSAL_CODES.map(code => [code]))('refusal %s shows the assistant refusal text, never the server text, and reloads the list', code => {
      api.current = [open('p1'), open('p2')];
      render();
      api.confirmAnswer = () => of({ status: code === 'ProposalExpired' ? 'Expired' : 'Refused', code, message: 'raw server text 0x80004005' });

      button(items()[0], 'Confirm')!.click();

      const first = items()[0];
      expect(outcomeText(first)).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals[code]);
      expect(first.textContent).not.toContain('raw server text');
      expect(first.querySelector('[data-testid="proposal-ask-again"]')).toBeNull();
      expect(api.listCalls.length).toBe(2);
      // The other card can still be decided.
      expect(button(items()[1], 'Confirm')).toBeDefined();
    });

    it('a refusal text stays until the host reloads the list', () => {
      api.current = [open('p1')];
      render();
      api.confirmAnswer = () => of({ status: 'Refused', code: 'MissingRights' });
      api.current = [];

      button(items()[0], 'Confirm')!.click();
      expect(outcomeText(items()[0])).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.MissingRights);

      fixture.componentRef.setInput('refreshKey', 1);
      fixture.detectChanges();
      expect(items()).toHaveLength(0);
    });

    it('a network or 5xx failure of a decision offers Retry on its card; the other cards stay decidable', () => {
      api.current = [open('p1'), open('p2')];
      render();
      api.confirmAnswer = () => throwError(() => new AgentApiError('Unknown', 'Http failure 502', 502));

      button(items()[0], 'Confirm')!.click();

      const first = items()[0];
      expect(outcomeText(first)).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.Unknown);
      expect(first.textContent).not.toContain('Http failure');
      const retry = first.querySelector<HTMLButtonElement>('[data-testid="proposal-ask-again"]')!;
      expect(retry.textContent?.trim()).toBe('Retry');
      expect(button(items()[1], 'Reject')).toBeDefined();

      api.rejectAnswer = () => of({ status: 'Refused' });
      button(items()[1], 'Reject')!.click();
      expect(api.rejectCalls).toEqual([['w1', 'p2']]);

      retry.click();
      api.confirmAnswer = () => of({ status: 'Executed' });
      button(items()[0], 'Confirm')!.click();
      expect(api.confirmCalls).toHaveLength(2);
      expect(outcomeText(items()[0])).toContain('Done');
    });

    it('a confirm without an answer in time (503 RunnerUnavailable) says it may have run and offers no Retry', () => {
      api.current = [open('p1')];
      render();
      api.confirmAnswer = () => throwError(() => new AgentApiError('RunnerUnavailable', 'no answer', 503));

      button(items()[0], 'Confirm')!.click();

      expect(outcomeText(items()[0])).toContain(DEFAULT_AGENT_ASSISTANT_MESSAGES.confirmUnavailable);
      expect(items()[0].querySelector('[data-testid="proposal-ask-again"]')).toBeNull();
      expect(api.listCalls.length).toBe(2);
    });

    it('a load failure shows a line with Retry, which loads again', () => {
      api.lists.push(() => throwError(() => new AgentApiError('Unknown', 'boom', 500)));
      api.current = [open('p1')];
      const host = render();

      expect(host.querySelector('[data-testid="session-proposals-error"]')?.textContent).toContain('The proposals could not be loaded.');
      expect(host.querySelector('[data-testid="session-proposals-empty"]')).toBeNull();

      host.querySelector<HTMLButtonElement>('[data-testid="session-proposals-retry"]')!.click();

      expect(items()).toHaveLength(1);
    });
  });

  describe('list updates (AC3)', () => {
    it('reloads when the host bumps refreshKey (run end) and shows a new proposal without a page reload', () => {
      api.current = [open('p1')];
      render();
      api.current = [open('p1'), open('p2')];

      fixture.componentRef.setInput('refreshKey', 1);

      expect(items().map(item => item.getAttribute('data-proposal-id'))).toEqual(['p1', 'p2']);
      expect(counts.at(-1)).toBe(2);
    });

    it('reloads when the tab becomes visible again, so a decision in another tab disappears', () => {
      api.current = [open('p1'), open('p2')];
      render();
      api.current = [open('p2')];

      document.dispatchEvent(new Event('visibilitychange'));

      expect(items().map(item => item.getAttribute('data-proposal-id'))).toEqual(['p2']);
    });

    it('switching the session shows the loading state and the other session\'s proposals only', () => {
      api.current = [open('p1')];
      render();
      const answer = new Subject<AgentProposalViewDto[]>();
      api.lists.push(() => answer);

      fixture.componentRef.setInput('sessionId', 'w2');
      fixture.detectChanges();
      expect(el().querySelector('[data-testid="session-proposals-loading"]')).not.toBeNull();
      expect(items()).toHaveLength(0);

      answer.next([open('q1')]);
      expect(items().map(item => item.getAttribute('data-proposal-id'))).toEqual(['q1']);
      expect(api.listCalls).toEqual(['w1', 'w2']);
    });
  });

  describe('keyboard and section (AC9)', () => {
    it('the heading is a button that toggles the section; Confirm and Reject are buttons in the tab order', () => {
      api.current = [open('p1')];
      render();
      const toggle = el().querySelector<HTMLButtonElement>('[data-testid="session-proposals-toggle"]')!;

      expect(toggle.tagName).toBe('BUTTON');
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      for (const label of ['Confirm', 'Reject']) {
        const action = button(items()[0], label)!;
        expect(action.type).toBe('button');
        expect(action.tabIndex).toBe(0);
        expect(action.disabled).toBe(false);
      }

      toggle.click();
      expect(items()).toHaveLength(0);
      expect(toggle.getAttribute('aria-expanded')).toBe('false');

      toggle.click();
      expect(items()).toHaveLength(1);
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
    });

    it('after a decided card leaves, the focus moves to the next card, else to the section heading', async () => {
      vi.useFakeTimers();
      api.current = [open('p1'), open('p2')];
      render();
      document.body.appendChild(fixture.nativeElement);
      api.current = [open('p2')];

      button(items()[0], 'Reject')!.click();
      vi.advanceTimersByTime(SESSION_PROPOSAL_SETTLED_MS);
      fixture.detectChanges();
      await vi.runAllTimersAsync();
      fixture.detectChanges();

      const focused = document.activeElement as HTMLElement;
      expect(items()[0].contains(focused)).toBe(true);
      fixture.nativeElement.remove();
    });

    it('scrolls inside the section with more than three cards', () => {
      api.current = [open('p1'), open('p2'), open('p3'), open('p4')];
      render();

      expect(el().querySelector('[data-testid="session-proposals-list"]')?.classList).toContain('mm-session-proposals__list--scroll');
    });
  });
});
