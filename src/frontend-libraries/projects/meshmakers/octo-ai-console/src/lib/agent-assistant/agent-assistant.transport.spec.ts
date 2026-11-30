import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AssistantContextChip, AssistantStreamEvent } from '@meshmakers/shared-ui/assistant-core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AGENT_ERROR_CODES, AGENT_PROPOSAL_REFUSAL_CODES, AgentProposalDecisionResponseDto, AgentStreamEnvelopeDto, CreateAgentSessionRequestDto, PostAgentMessageRequestDto } from './agent-contract';
import { AGENT_ERROR_EVENT_FIXTURE, AGENT_STREAM_FIXTURE } from './agent-contract.fixture';
import { AGENT_ASSISTANT_CONFIG, AgentAssistantConfig, AgentAssistantTransport, PROPOSAL_PARAMETER_MAX_LENGTH, mapAgentStreamEvent, proposalParameterText } from './agent-assistant.transport';
import { AGENT_ASSISTANT_MESSAGES, BLOCKING_AGENT_ERROR_CODES, DEFAULT_AGENT_ASSISTANT_MESSAGES } from './agent-assistant.messages';
import { AGENT_CONVERSATION_API, AgentApiError, AgentConversationApi } from './agent-conversation-api';
import { FAKE_AGENT_SCENARIOS, FAKE_BUILDER_AGENT, FakeAgentConversationApi, FakeAgentConversationOptions, FakeAgentScenario, fakeAgentScenarioOptions, parseFakeAgentScenario } from './fake-agent-conversation-api';

const CHIPS: AssistantContextChip[] = [
  { id: 'tenant:t1', kind: 'tenant', label: 'Tenant: t1', value: 't1' },
  { id: 'entity:e1', kind: 'entity', label: 'Machine 1', value: 'e1', ckTypeId: 'System/Entity' }
];

/** A hand-driven API: the spec pushes envelopes into `stream`. */
class StubApi implements AgentConversationApi {
  stream = new Subject<AgentStreamEnvelopeDto>();
  created: CreateAgentSessionRequestDto[] = [];
  posted: PostAgentMessageRequestDto[] = [];
  subscriptions: { sessionId: string; lastSeenSequence: number }[] = [];
  cancelled: string[] = [];
  listChatAgents = vi.fn(() => of([FAKE_BUILDER_AGENT]));
  createSession = vi.fn((request: CreateAgentSessionRequestDto) => {
    this.created.push(request);
    return of({ sessionId: 's-1', runId: 'r-1', agent: FAKE_BUILDER_AGENT, status: 'Running' as const, createdAt: '', lastSequence: 0 });
  });
  postMessage = vi.fn((_sessionId: string, request: PostAgentMessageRequestDto) => {
    this.posted.push(request);
    return of({ runId: 'r-2' });
  });
  cancel = vi.fn((sessionId: string) => {
    this.cancelled.push(sessionId);
    return of({ runId: 'r-1' });
  });
  confirmProposal = vi.fn(() => of({ status: 'Executed' as const, actionRecordRtId: 'ar-1' }));
  rejectProposal = vi.fn(() => of({ status: 'Refused' as const }));
  subscribe = vi.fn((sessionId: string, lastSeenSequence: number): Observable<AgentStreamEnvelopeDto> => {
    this.subscriptions.push({ sessionId, lastSeenSequence });
    return this.stream.asObservable();
  });
}

function setup(api: AgentConversationApi, config?: AgentAssistantConfig): AgentAssistantTransport {
  TestBed.configureTestingModule({
    providers: [
      AgentAssistantTransport,
      { provide: AGENT_CONVERSATION_API, useValue: api },
      ...(config ? [{ provide: AGENT_ASSISTANT_CONFIG, useValue: config }] : [])
    ]
  });
  return TestBed.inject(AgentAssistantTransport);
}

function collect(observable: Observable<AssistantStreamEvent>): { events: AssistantStreamEvent[]; done: () => boolean } {
  const events: AssistantStreamEvent[] = [];
  let completed = false;
  observable.subscribe({ next: event => events.push(event), complete: () => (completed = true) });
  return { events, done: () => completed };
}

describe('AgentAssistantTransport', () => {
  it('maps the contract fixture 1:1 onto the panel events, in order, and completes on run-end', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'Hello', context: CHIPS }));
    expect(transport.status()).toBe('busy');

    AGENT_STREAM_FIXTURE.forEach(envelope => api.stream.next(envelope));

    expect(turn.events.map(event => event.type)).toEqual(['message-delta', 'tool-call', 'tool-call', 'tool-call', 'message-delta', 'proposal', 'message-end']);
    expect(turn.events[0]).toEqual({ type: 'message-delta', messageId: 'm-1', text: 'Looking at ' });
    expect(turn.events[3]).toMatchObject({ type: 'tool-call', call: { callId: 'c-2', status: 'Refused', result: DEFAULT_AGENT_ASSISTANT_MESSAGES.toolRefusals.ToolNotGranted } });
    expect(turn.events[5]).toEqual({
      type: 'proposal',
      proposal: { id: 'ar-1', title: 'Create type Machine', description: 'Adds a type', toolName: 'create_ck_type', parameters: [{ name: 'name', value: 'Machine' }], writes: true, risk: 'Medium' }
    });
    expect(turn.done()).toBe(true);
    expect(transport.status()).toBe('ready');
  });

  it('starts the conversation with the builder agent, the text and the remaining chips without id/label', () => {
    const api = new StubApi();
    const transport = setup(api);

    collect(transport.send({ text: 'Track my machines', context: CHIPS }));

    expect(api.created).toEqual([expect.objectContaining({
      agentRtId: FAKE_BUILDER_AGENT.agentRtId, prompt: 'Track my machines',
      context: [{ kind: 'tenant', value: 't1' }, { kind: 'entity', value: 'e1', ckTypeId: 'System/Entity' }]
    })]);
    expect(api.created[0].clientRequestId).toBeTruthy();
    expect(api.subscriptions).toEqual([{ sessionId: 's-1', lastSeenSequence: 0 }]);
    expect(transport.activeSessionId()).toBe('s-1');
  });

  it('newSession({ agentId }) talks to that agent; the next send posts a turn to the same session', () => {
    const api = new StubApi();
    const transport = setup(api);
    transport.newSession({ agentId: 'agent-7' });

    collect(transport.send({ text: 'first', context: [] }));
    AGENT_STREAM_FIXTURE.forEach(envelope => api.stream.next(envelope));
    collect(transport.send({ text: 'second', context: [] }));

    expect(api.listChatAgents).not.toHaveBeenCalled();
    expect(api.created[0].agentRtId).toBe('agent-7');
    expect(api.posted.map(request => request.prompt)).toEqual(['second']);
    expect(api.subscriptions[1]).toEqual({ sessionId: 's-1', lastSeenSequence: 9 });
  });

  it('drops envelopes of other runs and duplicates at the replay seam', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'x', context: [] }));

    api.stream.next(AGENT_STREAM_FIXTURE[1]);
    api.stream.next(AGENT_STREAM_FIXTURE[1]);
    api.stream.next({ ...AGENT_STREAM_FIXTURE[5], runId: 'other', sequence: 6 });

    expect(turn.events).toHaveLength(1);
  });

  it('takes replayed events that a live event overtook, each exactly once (reconnect replay)', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'x', context: [] }));

    api.stream.next(AGENT_STREAM_FIXTURE[1]); // 2: "Looking at "
    api.stream.next(AGENT_STREAM_FIXTURE[6]); // live 7 (proposal) overtakes the replay
    [2, 3, 4, 5].forEach(index => api.stream.next(AGENT_STREAM_FIXTURE[index])); // replayed 3..6
    [1, 2, 3, 4, 5, 6].forEach(index => api.stream.next(AGENT_STREAM_FIXTURE[index])); // a second replay: all duplicates

    const proposals = turn.events.filter(event => event.type === 'proposal');
    const text = turn.events
      .filter((event): event is Extract<AssistantStreamEvent, { type: 'message-delta' }> => event.type === 'message-delta')
      .map(event => event.text).join('');
    expect(proposals).toHaveLength(1);
    expect(text).toBe('Looking at your tenant.');
    expect(turn.events).toHaveLength(6);
  });

  it('re-subscribes the next turn from the highest sequence below which every event was applied', () => {
    const api = new StubApi();
    const transport = setup(api);
    collect(transport.send({ text: 'x', context: [] }));
    api.stream.next(AGENT_STREAM_FIXTURE[0]); // 1
    api.stream.next(AGENT_STREAM_FIXTURE[1]); // 2
    api.stream.next(AGENT_STREAM_FIXTURE[6]); // 7, while 3..6 are still missing

    collect(transport.send({ text: 'next', context: [] }));

    expect(api.subscriptions[1]).toEqual({ sessionId: 's-1', lastSeenSequence: 2 });
  });

  describe('proposal parameters (any JSON value in contract v1)', () => {
    it('shows an object or array value as compact JSON, never [object Object] (seen live with import_ck_model)', () => {
      const event = mapAgentStreamEvent({
        type: 'proposal',
        proposal: {
          id: 'ar-1', title: 'Run import_ck_model', description: '', toolName: 'import_ck_model', writes: true, risk: 'Medium', status: 'Proposed',
          parameters: [
            { name: 'files', value: [{ name: 'ck-press-1.yaml', content: 'modelId: Press-1.0.0' }] },
            { name: 'name', value: 'Machine' },
            { name: 'count', value: 3 },
            { name: 'empty', value: null }
          ]
        }
      }, DEFAULT_AGENT_ASSISTANT_MESSAGES) as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(event.proposal.parameters).toEqual([
        { name: 'files', value: '[{"name":"ck-press-1.yaml","content":"modelId: Press-1.0.0"}]' },
        { name: 'name', value: 'Machine' },
        { name: 'count', value: '3' },
        { name: 'empty', value: 'null' }
      ]);
    });

    it('cuts a long value with an ellipsis', () => {
      const text = proposalParameterText('x'.repeat(PROPOSAL_PARAMETER_MAX_LENGTH + 50));
      expect(text).toHaveLength(PROPOSAL_PARAMETER_MAX_LENGTH);
      expect(text.endsWith('…')).toBe(true);
      expect(proposalParameterText(undefined)).toBe('');
    });

    it('keeps the full value of a cut parameter for Edit', () => {
      const long = 'y'.repeat(PROPOSAL_PARAMETER_MAX_LENGTH + 10);
      const event = mapAgentStreamEvent({
        type: 'proposal',
        proposal: {
          id: 'ar-1', title: 't', description: '', toolName: 'x', writes: true, risk: 'Low', status: 'Proposed',
          parameters: [{ name: 'long', value: long }, { name: 'short', value: 'z' }]
        }
      }, DEFAULT_AGENT_ASSISTANT_MESSAGES) as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(event.proposal.parameters[0].fullValue).toBe(long);
      expect(event.proposal.parameters[0].value).toHaveLength(PROPOSAL_PARAMETER_MAX_LENGTH);
      expect(event.proposal.parameters[1]).toEqual({ name: 'short', value: 'z' });
    });
  });

  describe('error codes', () => {
    for (const envelope of AGENT_ERROR_EVENT_FIXTURE) {
      const code = (envelope.event as { code: string }).code;
      it(`maps ${code} to user words, never the raw exception text`, () => {
        const api = new StubApi();
        const transport = setup(api);
        const turn = collect(transport.send({ text: 'x', context: [] }));

        api.stream.next(envelope);
        api.stream.next({ ...AGENT_STREAM_FIXTURE[8], sequence: 200 });

        const error = turn.events.find(event => event.type === 'error') as Extract<AssistantStreamEvent, { type: 'error' }>;
        expect(error.code).toBe(code);
        expect(error.message).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors[code as keyof typeof DEFAULT_AGENT_ASSISTANT_MESSAGES.errors]);
        expect(error.message).not.toContain('raw');
        const blocking = (BLOCKING_AGENT_ERROR_CODES as readonly string[]).includes(code);
        expect(transport.status()).toBe(blocking ? 'error' : 'ready');
        if (blocking) {
          expect(transport.statusMessage()).toBe(error.message);
        }
      });
    }

    it('covers every contract error code', () => {
      expect(AGENT_ERROR_EVENT_FIXTURE).toHaveLength(AGENT_ERROR_CODES.length);
    });

    it('a REST refusal at the start ends the turn with the mapped error', () => {
      const api = new StubApi();
      api.createSession.mockReturnValue(throwError(() => new AgentApiError('AiSpendCapReached', 'HTTP 429 raw', 429)));
      const transport = setup(api);

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AiSpendCapReached', retryable: false })]);
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('error');
    });

    it('a missing builder agent ends the turn with AgentUnavailable', () => {
      const api = new StubApi();
      api.listChatAgents.mockReturnValue(of([]));
      const transport = setup(api);

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events[0]).toMatchObject({ type: 'error', code: 'AgentUnavailable' });
      expect(api.created).toHaveLength(0);
    });

    it('newSession clears a blocking error', () => {
      const api = new StubApi();
      api.createSession.mockReturnValueOnce(throwError(() => new AgentApiError('NotAuthorized', 'raw', 403)));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      expect(transport.status()).toBe('error');

      transport.newSession();

      expect(transport.status()).toBe('ready');
      expect(transport.statusMessage()).toBeNull();
    });
  });

  it('a hub disconnect mid-turn ends the turn with a retryable error, no endless spinner', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'x', context: [] }));
    api.stream.next(AGENT_STREAM_FIXTURE[1]);

    api.stream.error(new AgentApiError('Disconnected', 'socket closed'));

    expect(turn.events.at(-1)).toEqual({ type: 'error', code: 'Disconnected', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.Disconnected, retryable: true });
    expect(turn.done()).toBe(true);
    expect(transport.status()).toBe('ready');
  });

  it('stopping a running turn cancels it on the server', () => {
    const api = new StubApi();
    const transport = setup(api);
    const subscription = transport.send({ text: 'x', context: [] }).subscribe();

    subscription.unsubscribe();

    expect(api.cancelled).toEqual(['s-1']);
    expect(transport.status()).toBe('ready');
  });

  it('is unavailable while the host says so (live)', () => {
    const inTenant = signal(false);
    const transport = setup(new StubApi(), { available: () => inTenant() });
    expect(transport.status()).toBe('unavailable');
    expect(transport.statusMessage()).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.unavailable);

    inTenant.set(true);

    expect(transport.status()).toBe('ready');
  });

  describe('proposal decisions', () => {
    async function decide(options: FakeAgentConversationOptions, kind: 'run' | 'discard', config?: AgentAssistantConfig) {
      const api = new FakeAgentConversationApi(options);
      const transport = setup(api, config);
      const turn = collect(transport.send({ text: 'Track my machines', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      return new Promise(resolve => transport.decideProposal({ kind, proposal: proposal.proposal }).subscribe(resolve));
    }

    it('Run confirms and returns executed with the audit link', async () => {
      const outcome = await decide({}, 'run', { auditLink: rtId => `/t1/repository/${rtId}` });
      expect(outcome).toEqual({ status: 'executed', auditLink: expect.stringMatching(/^\/t1\/repository\/fake-action-record-/) });
    });

    it('Discard rejects and says nothing changed', async () => {
      expect(await decide({}, 'discard')).toEqual({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded });
    });

    it('MissingRights is refused in user words without Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'MissingRights' }, 'run'))
        .toEqual({ status: 'refused', code: 'MissingRights', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.MissingRights, askAgain: false });
    });

    it('ProposalStale offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ProposalStale' }, 'run'))
        .toEqual({ status: 'refused', code: 'ProposalStale', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ProposalStale, askAgain: true });
    });

    it('ProposalExpired offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ProposalExpired' }, 'run'))
        .toEqual({ status: 'refused', code: 'ProposalExpired', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ProposalExpired, askAgain: true });
    });

    it('ExecutionFailed (additive v1) says it could not be applied and offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ExecutionFailed' }, 'run'))
        .toEqual({ status: 'refused', code: 'ExecutionFailed', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ExecutionFailed, askAgain: true });
    });

    it('every refusal code of the contract has its own user words', () => {
      for (const code of AGENT_PROPOSAL_REFUSAL_CODES) {
        expect(DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals[code]).toEqual(expect.any(String));
      }
    });

    it('an unknown refusal code from a newer server falls back to the generic words', async () => {
      const api = new StubApi();
      api.confirmProposal.mockReturnValue(of({ status: 'Refused', code: 'SomethingNew' } as unknown as AgentProposalDecisionResponseDto) as never);
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toMatchObject({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.Unknown });
    });

    it('Run without an answer in time (503 RunnerUnavailable) warns that the change may have run', async () => {
      expect(await decide({ failConfirmWith: 'RunnerUnavailable' }, 'run'))
        .toEqual({ status: 'refused', code: 'RunnerUnavailable', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.confirmUnavailable });
    });

    it('a failed call is a refusal in user words', async () => {
      const api = new StubApi();
      api.confirmProposal.mockReturnValue(throwError(() => new AgentApiError('SessionNotFound', 'raw 404', 404)));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toEqual({ status: 'refused', code: 'SessionNotFound', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.SessionNotFound });
    });

    it('a transient failure of Run (network, session limit, turn in progress) offers Ask again instead of ending the card', async () => {
      for (const code of ['Unknown', 'SessionLimitReached', 'TurnInProgress'] as const) {
        const api = new StubApi();
        api.confirmProposal.mockReturnValue(throwError(() => new AgentApiError(code, 'raw', 0)));
        const transport = setup(api);
        collect(transport.send({ text: 'x', context: [] }));
        const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
        expect(outcome).toEqual({ status: 'refused', code, message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors[code], askAgain: true });
        TestBed.resetTestingModule();
      }
    });

    it('Discard of a proposal already rejected elsewhere (ProposalExpired) says it was discarded', async () => {
      const api = new StubApi();
      api.rejectProposal.mockReturnValue(of({ status: 'Refused', code: 'ProposalExpired' } as AgentProposalDecisionResponseDto) as never);
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'discard', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toEqual({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded });
    });
  });

  describe('first turn outcome (lastError)', () => {
    it('names the code when the backend refuses the first turn, and stays without a conversation', () => {
      const api = new StubApi();
      api.createSession.mockReturnValue(throwError(() => new AgentApiError('AiSpendCapReached', 'raw 429', 429)) as never);
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(transport.lastError()).toBe('AiSpendCapReached');
      expect(transport.activeSessionId()).toBeNull();
      transport.newSession();
      expect(transport.lastError()).toBeNull();
    });

    it('stays null when the backend accepted the first turn', () => {
      const api = new StubApi();
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(transport.activeSessionId()).toBe('s-1');
      expect(transport.lastError()).toBeNull();
    });
  });

  it('reads the host messages at every use, so translations follow the current language', () => {
    let language = 'en';
    const overrides = { get errors() { return { AiSpendCapReached: language === 'de' ? 'Budget aufgebraucht' : 'Budget used up' }; } };
    TestBed.configureTestingModule({
      providers: [AgentAssistantTransport, { provide: AGENT_CONVERSATION_API, useValue: new StubApi() }, { provide: AGENT_ASSISTANT_MESSAGES, useValue: overrides }]
    });
    const transport = TestBed.inject(AgentAssistantTransport);
    const api = TestBed.inject(AGENT_CONVERSATION_API) as StubApi;

    const first = collect(transport.send({ text: 'x', context: [] }));
    language = 'de';
    api.stream.next({ ...AGENT_ERROR_EVENT_FIXTURE.find(e => (e.event as { code: string }).code === 'AiSpendCapReached')!, runId: 'r-1' });

    expect(first.events.at(-1)).toMatchObject({ type: 'error', message: 'Budget aufgebraucht' });
  });

  describe('client request id', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('is a version 4 UUID also where crypto.randomUUID is missing (http origin other than localhost)', () => {
      vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xab) });
      const api = new StubApi();
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(api.created[0].clientRequestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });
  });

  describe('with the fake API (contract behaviour end to end)', () => {
    it('streams a full turn and a second turn in the same conversation', () => {
      const transport = setup(new FakeAgentConversationApi());

      const first = collect(transport.send({ text: 'Track my machines', context: [] }));
      const second = collect(transport.send({ text: 'And their energy', context: [] }));

      for (const turn of [first, second]) {
        expect(turn.done()).toBe(true);
        expect(turn.events.map(event => event.type)).toContain('proposal');
        expect(turn.events.at(-1)).toMatchObject({ type: 'message-end' });
      }
    });

    it('gives every turn its own message and tool-call ids, so answers never merge into one bubble (AB#9576)', () => {
      const transport = setup(new FakeAgentConversationApi());
      const ids = (turn: { events: AssistantStreamEvent[] }): string[] => turn.events.flatMap(event =>
        event.type === 'message-delta' || event.type === 'message-end' ? [event.messageId] : event.type === 'tool-call' ? [event.call.callId] : []);

      const first = ids(collect(transport.send({ text: 'Track my machines', context: [] })));
      const second = ids(collect(transport.send({ text: 'And their energy', context: [] })));

      expect(first.length).toBeGreaterThan(0);
      expect(second.filter(id => first.includes(id))).toEqual([]);
    });

    it('names the conversation agent: from the agent list on newSession, from the backend on the first send (AB#9576)', () => {
      const transport = setup(new FakeAgentConversationApi());
      expect(transport.agentName()).toBeNull();

      transport.findAgent().subscribe();
      transport.newSession({ agentId: FAKE_BUILDER_AGENT.agentRtId });
      expect(transport.agentName()).toBe('System Builder');

      transport.newSession();
      expect(transport.agentName()).toBeNull();
      collect(transport.send({ text: 'Track my machines', context: [] }));
      expect(transport.agentName()).toBe('System Builder');
    });

    it('a failing turn arrives as an error event followed by the end of the turn', () => {
      const transport = setup(new FakeAgentConversationApi({ failTurnWith: 'AgentDisabled' }));

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AgentDisabled' })]);
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('error');
    });
  });

  describe('fake scenarios for manual testing (AB#9576)', () => {
    it('parses only known scenario names', () => {
      expect(parseFakeAgentScenario(' Spend-Cap ')).toBe('spend-cap');
      expect(parseFakeAgentScenario('nonsense')).toBeNull();
      expect(parseFakeAgentScenario(null)).toBeNull();
      expect(FAKE_AGENT_SCENARIOS).toContain('default');
    });

    it.each([
      ['ai-not-enabled', 'AiNotEnabled'],
      ['not-authorized', 'NotAuthorized']
    ] as const)('%s fails every call with %s', async (scenario, code) => {
      const api = new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario));
      const error = await new Promise<unknown>(resolve => api.listChatAgents().subscribe({ error: resolve }));
      expect(error).toMatchObject({ code });
    });

    it('spend-cap lists the agents but refuses the start with AiSpendCapReached, as the AI service does', async () => {
      const api = new FakeAgentConversationApi(fakeAgentScenarioOptions('spend-cap'));
      const agents = await new Promise<unknown>(resolve => api.listChatAgents().subscribe(resolve));
      const error = await new Promise<unknown>(resolve => api.createSession({ agentRtId: FAKE_BUILDER_AGENT.agentRtId, prompt: 'x' }).subscribe({ error: resolve }));
      expect(agents).toEqual([FAKE_BUILDER_AGENT]);
      expect(error).toMatchObject({ code: 'AiSpendCapReached' });
    });

    it('agent-missing and agent-disabled change the builder agent the onboarding finds', async () => {
      const find = (scenario: FakeAgentScenario): Promise<unknown> =>
        new Promise(resolve => setup(new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario))).findAgent().subscribe(resolve));
      expect(await find('agent-missing')).toBeNull();
      TestBed.resetTestingModule();
      expect(await find('agent-disabled')).toMatchObject({ enabled: false });
    });

    it('high-risk streams a High risk proposal; stale refuses Run with Ask again', async () => {
      const transport = setup(new FakeAgentConversationApi({ ...fakeAgentScenarioOptions('high-risk'), ...fakeAgentScenarioOptions('stale') }));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(proposal).toMatchObject({ proposal: { risk: 'High' } });

      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: proposal.proposal }).subscribe(resolve));
      expect(outcome).toMatchObject({ code: 'ProposalStale', askAgain: true });
    });

    it('runner-unavailable fails the turn retryably; default changes nothing', () => {
      expect(fakeAgentScenarioOptions('default')).toEqual({});
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions('runner-unavailable')));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'RunnerUnavailable' })]);
    });

    it('spend-cap-turn ends a running turn with AiSpendCapReached and blocks the panel', () => {
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions('spend-cap-turn')));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AiSpendCapReached', retryable: false })]);
      expect(transport.status()).toBe('error');
      expect(transport.statusMessage()).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.AiSpendCapReached);
    });

    it.each([
      ['execution-failed', { code: 'ExecutionFailed', askAgain: true }],
      ['confirm-timeout', { code: 'RunnerUnavailable', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.confirmUnavailable }]
    ] as const)('%s refuses Run as the contract says', async (scenario, expected) => {
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario)));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: proposal.proposal }).subscribe(resolve));
      expect(outcome).toMatchObject({ status: 'refused', ...expected });
    });
  });
});
