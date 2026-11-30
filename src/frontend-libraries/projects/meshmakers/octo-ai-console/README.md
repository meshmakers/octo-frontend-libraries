# @meshmakers/octo-ai-console

Reusable Angular UI building blocks for the OctoMesh AI Adapter session console (ADR-21).

The library targets host applications that want to surface an agent session — Refinery
Studio integrates it as the `AI Console` tab in #4122 — but every component is standalone
and can be dropped into any Angular host with the right `AiAdapterClientService` provider
configuration.

## Phase 1 surface

| Class                      | Kind       | Responsibility                                            |
|----------------------------|------------|-----------------------------------------------------------|
| `AiSessionListComponent`   | component  | List of sessions with status, age, quota indicator        |
| `AiChatStreamComponent`    | component  | Markdown render of the session transcript                 |
| `AiToolCallComponent`      | component  | Expandable tool-call card with inputs/outputs/duration    |
| `AiApprovalModalComponent` | component  | Approval payload preview + Approve/Reject + comment       |
| `AiQuotaIndicatorComponent`| component  | Daily/monthly usage bars with threshold colour state      |
| `AiJobStatusBadgeComponent`| component  | Status pill (Running/Paused/Failed/Completed/Queued)      |
| `AiAdapterClientService`   | service    | REST wrapper over the adapter's `/sessions` endpoints     |
| `AiSessionStreamService`   | service    | Observable over SignalR events with resume-from-sequence  |

## Assistant transport

`AgentAssistantTransport` connects the assistant panel of `@meshmakers/shared-ui/assistant` to the
agent conversations of the AI service (contract v1: REST `/{tenantId}/v1/agents/chat` and
`/{tenantId}/v1/agent-sessions`, stream over `/{tenantId}/aiHub`). The JSON schema
`docs/contracts/assistant-stream.schema.json` of the AI service is the machine-readable contract. A
copy lives next to the transport (`src/lib/agent-assistant/assistant-stream.schema.json`);
`agent-contract.schema.spec.ts` fails when the error, confirm-refusal or tool-refusal codes of the
TypeScript contract or its user words drift from it. Refresh the copy from the AI service's `main`
when the contract changes.

```ts
providers: [
  provideAgentAssistant({ api: 'http', config: { auditLink: rtId => `/repository/${rtId}` } }),
  { provide: AGENT_CONVERSATION_OPTIONS, useValue: { baseUrl: () => aiServiceUrl, tenantId: () => currentTenant() } },
  { provide: AI_SESSION_STREAM_CONNECTION_FACTORY, useFactory: hubConnectionFactory },
]
```

`AgentConversationOptions.httpContext()` (optional) sets the HTTP context of every REST call, e.g.
`new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [400, 403, 404, 409, 429, 503])` so the host's error
interceptor does not show a second, raw toast next to the panel's own words (Refinery Studio does this).

`api: 'fake'` swaps in `FakeAgentConversationApi`: the same contract answered in memory (envelopes
with sequences, `run-start`/`run-end`, error codes, confirm/reject), for local development without
a backend and for specs. Nothing else changes. Message and tool-call ids are made unique per turn
(`<runId>:<id>`), so a script may reuse `m1`. For manual testing of the error, refusal and high-risk
states, `fakeAgentScenarioOptions(scenario)` returns the options of a named scenario
(`FAKE_AGENT_SCENARIOS`: `default`, `ai-not-enabled`, `spend-cap`, `not-authorized`,
`agent-missing`, `agent-disabled`, `turn-error`, `runner-unavailable`, `spend-cap-turn`,
`high-risk`, `stale`, `expired`, `missing-rights`, `execution-failed`, `confirm-timeout`; `parseFakeAgentScenario` validates a switch value).
`spend-cap` answers like the AI service: the agent list works and starting a conversation fails with
`AiSpendCapReached` (option `failStartWith`). The host decides
how a tester selects one, and only in development builds.

The transport's `agentName` signal holds the display name of the conversation's agent (from the
agent list when `newSession({ agentId })` names a listed agent, else from the session response of
the first send); the assistant panel shows it as its title.

| Contract (stream event / call) | Panel (`AssistantStreamEvent` / transport) |
|--------------------------------|--------------------------------------------|
| first send | `POST /agent-sessions` with the agent of `newSession({ agentId })`, else the agent with `wellKnownName` `builder-agent`; then `SubscribeToAgentSessionAsync(sessionId, 0)` |
| later sends | `POST /agent-sessions/{id}/messages`, then subscribe from the last complete sequence |
| replay and live events (join, reconnect) | each sequence once and in order: a live event that overtakes the replay is held until the join completes |
| `run-start` | (not shown) |
| `message-delta`, `message-end` | the same event |
| `tool-call` | `tool-call` (a refused call carries the refusal in user words as its result) |
| `proposal` | `proposal` (with `risk`; parameter values that are objects or arrays as compact JSON, at most 300 characters) |
| `error` (`code`) | `error` with `code`, a user-word message per code (never the raw text) and `retryable` |
| `run-end` of the turn's run | the send observable completes |
| hub closed for good | `error` with code `Disconnected`, `retryable: true`; the turn ends |
| Stop in the panel | `POST /agent-sessions/{id}/cancel` |
| Run / Discard on a card | `decideProposal`: `confirm` / `reject`; executed (audit link, when the host gives `auditLink`) or refused (`MissingRights`, `ProposalStale`, `ProposalExpired`, `ExecutionFailed`; all but `MissingRights` offer "Ask again") |
| confirm answers `503 RunnerUnavailable` (no answer within the confirm timeout) | refused with `confirmUnavailable`: the change may still have run, check before running again |

Status: `unavailable` while `AgentAssistantConfig.available()` is false (e.g. outside a tenant),
`busy` during a turn, `error` after `NotAuthorized`, `AiNotEnabled`, `AiSpendCapReached`,
`AgentUnavailable` or `AgentDisabled` (until the next `newSession`), `ready` otherwise. `lastError`
holds the code of the last failed turn (`null` after a new chat or send): together with
`activeSessionId` a host that started a conversation sees whether the backend accepted the first turn.
Translate the messages with `AGENT_ASSISTANT_MESSAGES`; the transport reads it at every use, so its
members may be getters that follow the current language. A transient failure of Run or Discard
offers "Ask again"; Edit uses a parameter's `fullValue` when the card shows it cut.

## Styling

The library ships neutral defaults — every coloured token is exposed as a CSS custom
property (`--mm-ai-*`) so host applications can theme the console without overriding
`!important` cascades.

## Build

```bash
npm run build:octo-ai-console
```

## Concept references

- Concept §10 — Frontend integration
- ADR-21 — `@meshmakers/octo-ai-console` package boundaries
- Issue #4121
