import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { BreadCrumbService } from '@meshmakers/shared-services';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';
import {
  ASSISTANT_ENABLED,
  ASSISTANT_TRANSPORT,
  AssistantProposal,
  AssistantProposalOutcome,
  AssistantSessionSummary,
  AssistantStreamEvent,
  AssistantThreadItem
} from './assistant.models';
import { AssistantService } from './assistant.service';
import { FakeAssistantTransport } from './testing/fake-assistant-transport';

const CARD_1: AssistantProposal = { id: 'p1', title: 'Import the model', toolName: 'import_ck_model', writes: true, parameters: [] };
const CARD_2: AssistantProposal = { id: 'p2', title: 'Deploy the pipeline', toolName: 'deploy_pipeline', writes: true, parameters: [] };

/** A transport whose decisions answer with the outcome the spec sets, and whose sessions the spec fills. */
class FollowUpTransport extends FakeAssistantTransport {
  outcome: AssistantProposalOutcome = { status: 'executed' };
  readonly sessions = signal<readonly AssistantSessionSummary[]>([]);
  readonly activeSessionId = signal<string | null>(null);
  loaded: AssistantThreadItem[] = [];
  running: Observable<AssistantStreamEvent> | null = null;

  decideProposal(): Observable<AssistantProposalOutcome> {
    return of(this.outcome);
  }

  loadSession(id: string): Observable<AssistantThreadItem[]> {
    this.activeSessionId.set(id);
    return of(this.loaded);
  }

  runningTurn(): Observable<AssistantStreamEvent> | null {
    const running = this.running;
    this.running = null;
    return running;
  }
}

describe('AssistantService (turns the agent starts itself, state line)', () => {
  function setup(transport: FakeAssistantTransport): AssistantService {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events: new Subject(), url: '/t1/home', routerState: { snapshot: { root: { params: {}, firstChild: null } } } } },
        { provide: ASSISTANT_ENABLED, useValue: true },
        { provide: ASSISTANT_TRANSPORT, useValue: transport },
        { provide: BreadCrumbService, useValue: { breadCrumbItems: new BehaviorSubject([]) } }
      ]
    });
    return TestBed.inject(AssistantService);
  }

  function cardsOf(assistant: AssistantService): Extract<AssistantThreadItem, { kind: 'proposal' }>[] {
    return assistant.thread().filter((item): item is Extract<AssistantThreadItem, { kind: 'proposal' }> => item.kind === 'proposal');
  }

  it('streams the follow-up of a confirm without a user message: its text and its card, which is decidable', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build me a pump model');
    transport.emit({ type: 'proposal', proposal: CARD_1 });
    transport.complete();
    const followUp = new Subject<AssistantStreamEvent>();
    transport.outcome = { status: 'executed', followUp };

    await assistant.decideProposal('run', CARD_1);
    expect(assistant.sending()).toBe(true);
    expect(assistant.activity()).toEqual({ state: 'working', step: null, openProposals: 0 });
    followUp.next({ type: 'message-delta', messageId: 'm2', text: 'Imported. Next I deploy the pipeline.' });
    followUp.next({ type: 'proposal', proposal: CARD_2 });
    followUp.complete();

    expect(assistant.thread().filter(item => item.kind === 'user')).toHaveLength(1);
    expect(assistant.thread().some(item => item.kind === 'assistant' && item.markdown.includes('Next I deploy'))).toBe(true);
    expect(cardsOf(assistant).map(card => [card.proposal.id, card.decision])).toEqual([['p1', 'run'], ['p2', null]]);
    expect(cardsOf(assistant)[0].outcome).toEqual({ status: 'executed' });
    expect(assistant.sending()).toBe(false);
    expect(assistant.activity()).toEqual({ state: 'awaiting-confirmation', step: null, openProposals: 1 });

    transport.outcome = { status: 'executed' };
    await assistant.decideProposal('run', CARD_2);
    expect(cardsOf(assistant)[1]).toMatchObject({ decision: 'run', outcome: { status: 'executed' } });
    expect(assistant.activity().state).toBe('done');
  });

  it('a follow-up that arrives while a turn still streams starts after that turn', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build');
    transport.emit({ type: 'proposal', proposal: CARD_1 });
    const followUp = new Subject<AssistantStreamEvent>();
    transport.outcome = { status: 'executed', followUp };

    await assistant.decideProposal('run', CARD_1);
    expect(followUp.observed).toBe(false);

    transport.complete();
    expect(followUp.observed).toBe(true);
    expect(assistant.sending()).toBe(true);
    followUp.complete();
    expect(assistant.sending()).toBe(false);
  });

  it('Stop ends the follow-up and drops one that waits', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build');
    transport.emit({ type: 'proposal', proposal: CARD_1 });
    const followUp = new Subject<AssistantStreamEvent>();
    transport.outcome = { status: 'executed', followUp };
    await assistant.decideProposal('run', CARD_1);

    assistant.stop();
    transport.complete();

    expect(followUp.observed).toBe(false);
    expect(assistant.sending()).toBe(false);
  });

  it('the follow-up of a chat that was left meanwhile is not streamed into the new chat', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build');
    transport.emit({ type: 'proposal', proposal: CARD_1 });
    transport.complete();
    const followUp = new Subject<AssistantStreamEvent>();
    let settle!: (outcome: AssistantProposalOutcome) => void;
    transport.decideProposal = () => new Observable<AssistantProposalOutcome>(subscriber => {
      settle = outcome => {
        subscriber.next(outcome);
        subscriber.complete();
      };
    });

    const deciding = assistant.decideProposal('run', CARD_1);
    assistant.newThread();
    settle({ status: 'executed', followUp });
    await deciding;

    expect(followUp.observed).toBe(false);
    expect(assistant.thread()).toEqual([]);
  });

  it('names the tool that runs as the current step while working', () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build');

    transport.emit({ type: 'tool-call', call: { callId: 'c1', toolName: 'validate_pipeline', status: 'Pending' } });
    expect(assistant.activity()).toEqual({ state: 'working', step: 'validate_pipeline', openProposals: 0 });

    transport.emit({ type: 'tool-call', call: { callId: 'c1', toolName: 'validate_pipeline', status: 'Succeeded' } });
    expect(assistant.activity().step).toBeNull();
    transport.complete();
    expect(assistant.activity()).toEqual({ state: 'done', step: null, openProposals: 0 });
  });

  it('opening another chat detaches the running turn (it goes on on the server); Stop does not', async () => {
    const transport = new FollowUpTransport();
    const detach = vi.fn();
    (transport as unknown as { detach: () => void }).detach = detach;
    const assistant = setup(transport);

    assistant.send('build');
    assistant.stop();
    expect(detach).not.toHaveBeenCalled();

    assistant.send('build again');
    await assistant.openSession('s2');
    expect(detach).toHaveBeenCalledTimes(1);
  });

  it('is working while a Run waits for the transport', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    assistant.send('build');
    transport.emit({ type: 'proposal', proposal: CARD_1 });
    transport.complete();
    let settle!: (outcome: AssistantProposalOutcome) => void;
    transport.decideProposal = () => new Observable<AssistantProposalOutcome>(subscriber => {
      settle = outcome => {
        subscriber.next(outcome);
        subscriber.complete();
      };
    });

    const deciding = assistant.decideProposal('run', CARD_1);
    expect(assistant.activity().state).toBe('working');
    settle({ status: 'executed' });
    await deciding;
    expect(assistant.activity().state).toBe('done');
  });

  it('is idle in an empty chat', () => {
    expect(setup(new FollowUpTransport()).activity()).toEqual({ state: 'idle', step: null, openProposals: 0 });
  });

  it('openSession shows the saved thread and follows a turn that still runs, without a second card', async () => {
    const transport = new FollowUpTransport();
    const assistant = setup(transport);
    transport.loaded = [
      { kind: 'user', id: 'user:r1', text: 'build me a pump model' },
      { kind: 'proposal', id: 'proposal:p1', proposal: CARD_1, decision: null }
    ];
    const running = new Subject<AssistantStreamEvent>();
    transport.running = running;

    expect(await assistant.openSession('s1')).toBe(true);
    expect(assistant.activity().state).toBe('working');
    running.next({ type: 'proposal', proposal: CARD_1 });
    running.next({ type: 'message-delta', messageId: 'm1', text: 'Here is the import.' });
    running.complete();

    expect(cardsOf(assistant)).toHaveLength(1);
    expect(assistant.thread().at(-1)).toMatchObject({ kind: 'assistant', markdown: 'Here is the import.', streaming: false });
    expect(assistant.activity()).toEqual({ state: 'awaiting-confirmation', step: null, openProposals: 1 });
  });
});
