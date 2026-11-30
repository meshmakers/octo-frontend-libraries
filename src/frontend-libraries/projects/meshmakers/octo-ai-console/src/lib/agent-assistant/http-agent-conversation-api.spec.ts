import { TestBed } from '@angular/core/testing';
import { HttpContext, HttpContextToken, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AI_SESSION_STREAM_CONNECTION_FACTORY, AiHubConnectionLike } from '../services/ai-adapter-options';
import { AgentStreamEnvelopeDto } from './agent-contract';
import { AGENT_STREAM_FIXTURE } from './agent-contract.fixture';
import { AgentApiError } from './agent-conversation-api';
import { AGENT_CONVERSATION_OPTIONS, HttpAgentConversationApi } from './http-agent-conversation-api';

class FakeHub implements AiHubConnectionLike {
  handlers = new Map<string, (payload: unknown) => void>();
  invocations: unknown[][] = [];
  reconnected: (() => void) | null = null;
  closed: ((error?: Error) => void) | null = null;
  stopped = false;
  on(method: string, handler: (payload: unknown) => void): void { this.handlers.set(method, handler); }
  start(): Promise<void> { return Promise.resolve(); }
  stop(): Promise<void> { this.stopped = true; return Promise.resolve(); }
  invoke<T>(...args: unknown[]): Promise<T> { this.invocations.push(args); return Promise.resolve(undefined as T); }
  onreconnected(handler: () => void): void { this.reconnected = handler; }
  onclose(handler: (error?: Error) => void): void { this.closed = handler; }
  push(envelope: AgentStreamEnvelopeDto): void { this.handlers.get('OnAgentStreamEventAsync')?.(envelope); }
}

describe('HttpAgentConversationApi', () => {
  let api: HttpAgentConversationApi;
  let http: HttpTestingController;
  let hub: FakeHub;
  let hubUrl: string | null;

  beforeEach(() => {
    hub = new FakeHub();
    hubUrl = null;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), HttpAgentConversationApi,
        { provide: AGENT_CONVERSATION_OPTIONS, useValue: { baseUrl: () => 'https://ai.example/', tenantId: () => 't1' } },
        { provide: AI_SESSION_STREAM_CONNECTION_FACTORY, useValue: (url: string) => { hubUrl = url; return hub; } }
      ]
    });
    api = TestBed.inject(HttpAgentConversationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the contract routes under /{tenantId}/v1', () => {
    api.listChatAgents().subscribe();
    api.createSession({ agentRtId: 'a', prompt: 'p' }).subscribe();
    api.postMessage('s 1', { prompt: 'p' }).subscribe();
    api.cancel('s1').subscribe();
    api.confirmProposal('s1', 'p1').subscribe();
    api.rejectProposal('s1', 'p1').subscribe();

    expect(http.expectOne('https://ai.example/t1/v1/agents/chat').request.method).toBe('GET');
    expect(http.expectOne('https://ai.example/t1/v1/agent-sessions').request.body).toEqual({ agentRtId: 'a', prompt: 'p' });
    expect(http.expectOne('https://ai.example/t1/v1/agent-sessions/s%201/messages').request.method).toBe('POST');
    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/cancel');
    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/proposals/p1/confirm');
    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/proposals/p1/reject');
  });

  it('sends the host\'s HTTP context with every REST call (e.g. caller-handled statuses)', () => {
    const marker = new HttpContextToken<string>(() => 'unset');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), HttpAgentConversationApi,
        {
          provide: AGENT_CONVERSATION_OPTIONS,
          useValue: { baseUrl: () => 'https://ai.example', tenantId: () => 't1', httpContext: () => new HttpContext().set(marker, 'agent') }
        }
      ]
    });
    const withContext = TestBed.inject(HttpAgentConversationApi);
    const controller = TestBed.inject(HttpTestingController);
    withContext.listChatAgents().subscribe();
    withContext.createSession({ agentRtId: 'a', prompt: 'p' }).subscribe();
    withContext.postMessage('s1', { prompt: 'p' }).subscribe();
    withContext.cancel('s1').subscribe();
    withContext.confirmProposal('s1', 'p1').subscribe();
    withContext.rejectProposal('s1', 'p1').subscribe();

    const requests = controller.match(() => true);
    expect(requests).toHaveLength(6);
    for (const request of requests) {
      expect(request.request.context.get(marker)).toBe('agent');
    }
    requests.forEach(request => request.flush({}));
    controller.verify();
  });

  it('turns an error body into an AgentApiError with its contract code', () => {
    let error: AgentApiError | undefined;
    api.createSession({ agentRtId: 'a', prompt: 'p' }).subscribe({ error: e => (error = e) });

    http.expectOne('https://ai.example/t1/v1/agent-sessions').flush({ code: 'AiSpendCapReached', message: 'cap' }, { status: 429, statusText: 'Too Many' });

    expect(error).toBeInstanceOf(AgentApiError);
    expect(error?.code).toBe('AiSpendCapReached');
    expect(error?.status).toBe(429);
  });

  it('ExecutionFailed (409) and a 503 RunnerUnavailable of confirm reach the transport (live contract)', () => {
    let refusal: unknown;
    let error: AgentApiError | undefined;
    api.confirmProposal('s1', 'p1').subscribe(value => (refusal = value));
    api.confirmProposal('s1', 'p2').subscribe({ error: e => (error = e) });

    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/proposals/p1/confirm')
      .flush({ status: 'Refused', code: 'ExecutionFailed', message: 'The change could not be applied; ask the agent again.' }, { status: 409, statusText: 'Conflict' });
    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/proposals/p2/confirm')
      .flush({ code: 'RunnerUnavailable', message: 'no answer' }, { status: 503, statusText: 'Service Unavailable' });

    expect(refusal).toMatchObject({ status: 'Refused', code: 'ExecutionFailed' });
    expect(error?.code).toBe('RunnerUnavailable');
    expect(error?.status).toBe(503);
  });

  it('a 409 refusal of confirm is a value, not an error', () => {
    let response: unknown;
    api.confirmProposal('s1', 'p1').subscribe(value => (response = value));

    http.expectOne('https://ai.example/t1/v1/agent-sessions/s1/proposals/p1/confirm')
      .flush({ status: 'Refused', code: 'ProposalStale' }, { status: 409, statusText: 'Conflict' });

    expect(response).toEqual({ status: 'Refused', code: 'ProposalStale' });
  });

  it('subscribes on the tenant hub with the last seen sequence, drops duplicates and re-joins after a reconnect', async () => {
    const received: number[] = [];
    const subscription = api.subscribe('s-1', 0).subscribe(envelope => received.push(envelope.sequence));
    await Promise.resolve();
    await Promise.resolve();

    expect(hubUrl).toBe('https://ai.example/t1/aiHub');
    expect(hub.invocations).toEqual([['SubscribeToAgentSessionAsync', 's-1', 0]]);
    hub.push(AGENT_STREAM_FIXTURE[0]);
    hub.push(AGENT_STREAM_FIXTURE[1]);
    hub.push(AGENT_STREAM_FIXTURE[1]);
    hub.push({ ...AGENT_STREAM_FIXTURE[2], sessionId: 'other' });
    expect(received).toEqual([1, 2]);

    hub.reconnected?.();
    expect(hub.invocations[1]).toEqual(['SubscribeToAgentSessionAsync', 's-1', 2]);

    subscription.unsubscribe();
    expect(hub.stopped).toBe(true);
  });

  it('errors with Disconnected when the connection closes for good', () => {
    let error: AgentApiError | undefined;
    api.subscribe('s-1', 0).subscribe({ error: e => (error = e) });

    hub.closed?.(new Error('gone'));

    expect(error?.code).toBe('Disconnected');
  });
});
