import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BreadCrumbService } from '@meshmakers/shared-services';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';
import {
  ASSISTANT_ENABLED,
  ASSISTANT_PROPOSAL_CONFIRMATION,
  ASSISTANT_TRANSPORT,
  AssistantNewSessionOptions,
  AssistantProposal,
  AssistantProposalConfirmation,
  AssistantProposalDecision,
  AssistantProposalOutcome,
  AssistantSessionSummary,
  AssistantThreadItem
} from './assistant.models';
import { AssistantService } from './assistant.service';
import { FakeAssistantTransport } from './testing/fake-assistant-transport';

const PROPOSAL: AssistantProposal = {
  id: 'p1', title: 'Create the type Machine', toolName: 'create_ck_type', writes: true,
  parameters: [{ name: 'name', value: 'Machine' }], risk: 'Low'
};

/** Fake transport that records the options of every new session. */
class SessionOptionsTransport extends FakeAssistantTransport {
  readonly newSessions: (AssistantNewSessionOptions | undefined)[] = [];

  newSession(options?: AssistantNewSessionOptions): void {
    this.newSessions.push(options);
  }
}

/** Fake transport that also executes proposals; the spec settles each decision. */
class DecidingTransport extends FakeAssistantTransport {
  readonly decided: { kind: 'run' | 'discard'; proposal: AssistantProposal }[] = [];
  outcome$ = new Subject<AssistantProposalOutcome>();

  decideProposal(decision: { kind: 'run' | 'discard'; proposal: AssistantProposal }): Observable<AssistantProposalOutcome> {
    this.decided.push(decision);
    return this.outcome$;
  }
}

/** A transport with sessions whose stored thread differs from what was streamed. */
class SessionTransport extends FakeAssistantTransport {
  readonly activeSessionId = signal<string | null>('s-1');
  readonly sessions = signal<AssistantSessionSummary[]>([]);
  loads = 0;
  loadSession(): Observable<AssistantThreadItem[]> {
    this.loads += 1;
    return of([{ kind: 'assistant', id: 'assistant:stored', markdown: 'The full answer', streaming: false }]);
  }
}

describe('AssistantService (agent sessions and proposal outcomes)', () => {
  function setup(transport: FakeAssistantTransport, confirmation?: AssistantProposalConfirmation): AssistantService {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events: new Subject(), url: '/t1/home', routerState: { snapshot: { root: { params: {}, firstChild: null } } } } },
        { provide: ASSISTANT_ENABLED, useValue: true },
        { provide: ASSISTANT_TRANSPORT, useValue: transport },
        { provide: BreadCrumbService, useValue: { breadCrumbItems: new BehaviorSubject([]) } },
        ...(confirmation ? [{ provide: ASSISTANT_PROPOSAL_CONFIRMATION, useValue: confirmation }] : [])
      ]
    });
    return TestBed.inject(AssistantService);
  }

  function withProposal(transport: FakeAssistantTransport, assistant: AssistantService): void {
    assistant.send('build me something');
    transport.emit({ type: 'proposal', proposal: PROPOSAL });
  }

  afterEach(() => document.body.replaceChildren());

  describe('newSession options', () => {
    it('startSession opens the panel, starts a fresh chat with the agent and sends the first message', () => {
      const transport = new SessionOptionsTransport();
      const assistant = setup(transport);

      expect(assistant.startSession({ agentId: 'agent-1', initialPrompt: '  Track my machines  ' })).toBe(true);

      expect(assistant.isOpen()).toBe(true);
      expect(transport.newSessions).toEqual([{ agentId: 'agent-1', initialPrompt: '  Track my machines  ' }]);
      expect(transport.requests.map(request => request.text)).toEqual(['Track my machines']);
      expect(assistant.thread()[0]).toMatchObject({ kind: 'user', text: 'Track my machines' });
    });

    it('keeps the prompt in the composer when the transport is not ready', () => {
      const transport = new SessionOptionsTransport();
      transport.status.set('unavailable');
      const assistant = setup(transport);

      expect(assistant.startSession({ agentId: 'agent-1', initialPrompt: 'Track my machines' })).toBe(false);

      expect(transport.requests).toHaveLength(0);
      expect(assistant.draft()).toBe('Track my machines');
    });

    it('existing callers without options still call newSession without arguments', () => {
      const transport = new SessionOptionsTransport();
      const assistant = setup(transport);

      assistant.newThread();

      expect(transport.newSessions).toEqual([undefined]);
    });
  });

  describe('retry', () => {
    it('a retryable error offers Retry, which sends the failed turn again once', () => {
      const transport = new FakeAssistantTransport();
      const assistant = setup(transport);
      assistant.send('first question');
      transport.emit({ type: 'error', message: 'Connection lost', code: 'Disconnected', retryable: true });
      transport.complete();

      const error = assistant.thread().find(item => item.kind === 'error');
      expect(error).toMatchObject({ text: 'Connection lost', retry: 'first question' });
      expect(assistant.sending()).toBe(false);

      expect(assistant.retry(error!.id)).toBe(true);
      expect(transport.requests.map(request => request.text)).toEqual(['first question', 'first question']);
      expect(assistant.thread().find(item => item.id === error!.id)).toMatchObject({ retry: undefined });
      expect(assistant.retry(error!.id)).toBe(false);
    });

    it('a non-retryable error has no Retry', () => {
      const transport = new FakeAssistantTransport();
      const assistant = setup(transport);
      assistant.send('q');
      transport.emit({ type: 'error', message: 'Not allowed', code: 'NotAuthorized' });

      expect(assistant.thread().find(item => item.kind === 'error')).not.toHaveProperty('retry');
    });
  });

  describe('proposal decisions with a deciding transport', () => {
    it('Run moves the card executing -> executed with the audit link', () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport);
      withProposal(transport, assistant);

      void assistant.decideProposal('run', PROPOSAL);
      expect(transport.decided).toEqual([{ kind: 'run', proposal: PROPOSAL }]);
      expect(assistant.thread()[1]).toMatchObject({ decision: 'run', outcome: { status: 'executing' } });

      transport.outcome$.next({ status: 'executed', auditLink: '/t1/repository/browser/a1' });
      transport.outcome$.complete();
      return Promise.resolve().then(() => {
        expect(assistant.thread()[1]).toMatchObject({ outcome: { status: 'executed', auditLink: '/t1/repository/browser/a1' } });
      });
    });

    it('Discard rejects and the card shows the refusal', async () => {
      const transport = new DecidingTransport();
      transport.decideProposal = (decision): Observable<AssistantProposalOutcome> => {
        transport.decided.push(decision);
        return of({ status: 'refused', message: 'Discarded' });
      };
      const assistant = setup(transport);
      withProposal(transport, assistant);

      await assistant.decideProposal('discard', PROPOSAL);

      expect(transport.decided.map(decision => decision.kind)).toEqual(['discard']);
      expect(assistant.thread()[1]).toMatchObject({ decision: 'discard', outcome: { status: 'refused' } });
    });

    it('a double click on Run sends one confirm', () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport);
      withProposal(transport, assistant);

      void assistant.decideProposal('run', PROPOSAL);
      void assistant.decideProposal('run', PROPOSAL);

      expect(transport.decided).toHaveLength(1);
    });

    it('a failing decision shows a refusal instead of staying in executing', async () => {
      const transport = new DecidingTransport();
      transport.decideProposal = (): Observable<AssistantProposalOutcome> => new Observable(subscriber => subscriber.error(new Error('Service unavailable')));
      const assistant = setup(transport);
      withProposal(transport, assistant);

      await assistant.decideProposal('run', PROPOSAL);

      expect(assistant.thread()[1]).toMatchObject({ outcome: { status: 'refused', message: 'Service unavailable' } });
    });

    it('Edit prefills the composer with the proposal and sends nothing', () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport);
      const decisions: AssistantProposalDecision[] = [];
      assistant.proposalDecisions$.subscribe(decision => decisions.push(decision));
      withProposal(transport, assistant);

      void assistant.decideProposal('edit', PROPOSAL);

      expect(transport.decided).toHaveLength(0);
      expect(assistant.draft()).toContain('Create the type Machine');
      expect(assistant.draft()).toContain('name: Machine');
      expect(assistant.thread()[1]).toMatchObject({ decision: null });
      expect(decisions.map(decision => decision.kind)).toEqual(['edit']);
    });

    it('Edit puts the full value of a parameter the card shows shortened into the composer', () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport);
      const long = 'v'.repeat(400);
      const proposal: AssistantProposal = { ...PROPOSAL, parameters: [{ name: 'files', value: `${long.slice(0, 299)}…`, fullValue: long }] };

      void assistant.decideProposal('edit', proposal);

      expect(assistant.draft()).toContain(`files: ${long}`);
      expect(assistant.draft()).not.toContain('…');
    });

    it('Ask again prefills the composer with the proposal title', () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport);

      assistant.askAgain(PROPOSAL);

      expect(assistant.draft()).toContain('Create the type Machine');
      expect(transport.requests).toHaveLength(0);
    });
  });

  describe('resync (AB#10472)', () => {
    it('reloads the active session when the transport missed the end of the turn', async () => {
      const transport = new SessionTransport();
      const assistant = setup(transport);
      assistant.send('x');
      transport.emit({ type: 'message-delta', messageId: 'm1', text: 'The fu' });

      transport.emit({ type: 'resync' });
      transport.complete();
      await Promise.resolve();
      await Promise.resolve();

      expect(transport.loads).toBe(1);
      expect(assistant.thread().map(item => item.id)).toEqual(['assistant:stored']);
      expect(assistant.sending()).toBe(false);
    });

    it('a turn without resync reloads nothing', () => {
      const transport = new SessionTransport();
      const assistant = setup(transport);
      assistant.send('x');
      transport.complete();

      expect(transport.loads).toBe(0);
    });
  });

  describe('high-risk proposals', () => {
    const HIGH: AssistantProposal = { ...PROPOSAL, id: 'p2', risk: 'High' };

    it('asks the host confirmation before Run; cancel sends nothing and leaves the card open', async () => {
      const transport = new DecidingTransport();
      const confirmation = vi.fn().mockResolvedValue(false);
      const assistant = setup(transport, confirmation);
      assistant.send('x');
      transport.emit({ type: 'proposal', proposal: HIGH });

      await assistant.decideProposal('run', HIGH);

      expect(confirmation).toHaveBeenCalledWith(HIGH);
      expect(transport.decided).toHaveLength(0);
      expect(assistant.thread()[1]).toMatchObject({ decision: null });
    });

    it('sends Run once the host confirmed', async () => {
      const transport = new DecidingTransport();
      const assistant = setup(transport, () => Promise.resolve(true));
      assistant.send('x');
      transport.emit({ type: 'proposal', proposal: HIGH });

      const decided = assistant.decideProposal('run', HIGH);
      await Promise.resolve();
      await Promise.resolve();
      expect(transport.decided).toHaveLength(1);
      transport.outcome$.next({ status: 'executed' });
      transport.outcome$.complete();
      await decided;
      expect(assistant.thread()[1]).toMatchObject({ decision: 'run', outcome: { status: 'executed' } });
    });

    it('the state line waits for the person while the confirmation dialog is open, then works (AB#10424)', async () => {
      const transport = new DecidingTransport();
      let answer: (confirmed: boolean) => void = () => undefined;
      const assistant = setup(transport, () => new Promise<boolean>(resolve => { answer = resolve; }));
      assistant.send('x');
      transport.emit({ type: 'proposal', proposal: HIGH });
      transport.complete();

      const decided = assistant.decideProposal('run', HIGH);
      expect(assistant.activity()).toEqual({ state: 'awaiting-confirmation', step: null, openProposals: 1 });

      answer(true);
      await Promise.resolve();
      await Promise.resolve();
      expect(transport.decided).toHaveLength(1);
      expect(assistant.activity().state).toBe('working');

      transport.outcome$.next({ status: 'executed' });
      transport.outcome$.complete();
      await decided;
      expect(assistant.activity().state).toBe('done');
    });

    it('a cancelled confirmation dialog leaves the card waiting, never working', async () => {
      const transport = new DecidingTransport();
      let answer: (confirmed: boolean) => void = () => undefined;
      const assistant = setup(transport, () => new Promise<boolean>(resolve => { answer = resolve; }));
      assistant.send('x');
      transport.emit({ type: 'proposal', proposal: HIGH });
      transport.complete();

      const decided = assistant.decideProposal('run', HIGH);
      expect(assistant.activity().state).toBe('awaiting-confirmation');
      answer(false);
      await decided;

      expect(transport.decided).toHaveLength(0);
      expect(assistant.activity()).toEqual({ state: 'awaiting-confirmation', step: null, openProposals: 1 });
    });

    it('Discard of a high-risk proposal needs no confirmation', async () => {
      const transport = new DecidingTransport();
      const confirmation = vi.fn().mockResolvedValue(false);
      const assistant = setup(transport, confirmation);
      assistant.send('x');
      transport.emit({ type: 'proposal', proposal: HIGH });

      void assistant.decideProposal('discard', HIGH);

      expect(confirmation).not.toHaveBeenCalled();
      expect(transport.decided.map(decision => decision.kind)).toEqual(['discard']);
    });
  });
});
