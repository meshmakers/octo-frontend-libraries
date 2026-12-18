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
`high-risk`, `stale`, `expired`, `missing-rights`, `execution-failed`, `confirm-timeout`, `continuation`;
`parseFakeAgentScenario` validates a switch value). `continuation` continues after every Run like the AI service
(option `continueAfterConfirm`, at most 8 in a row; `continuationScript` sets the events of such a turn), slowly
enough to watch the state line. The fake also answers `GET /agent-sessions` and `GET /agent-sessions/{id}`.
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
| later send answered `409 TurnInProgress` (a turn runs on the server that this page does not follow) | the message waits: the running turn (from `GET /agent-sessions/{id}`) is streamed into the reply, then the message is posted again with the same `clientRequestId` (at most 3 times; a short, growing pause when no turn is stored as running yet); never a bare error |
| the panel opens another chat while a turn streams (`detach`) | the stream is dropped, the turn goes on on the server (it shows as running in the list); only Stop cancels it |
| replay and live events (join, reconnect) | each sequence once and in order: a live event that overtakes the replay is held until the join completes |
| `run-start` | (not shown) |
| `message-delta`, `message-end` | the same event |
| `tool-call` | `tool-call` (a refused call carries the refusal in user words as its result) |
| `proposal` | `proposal` (with `risk`; parameter values that are objects or arrays as compact JSON, at most 300 characters) |
| `error` (`code`) | `error` with `code`, a user-word message per code (never the raw text) and `retryable` |
| `run-end` of the turn's run | the send observable completes |
| events of other runs | not part of this turn; each turn keeps its own sequence tracker, so the turn that follows another run (a continuation) still gets all its events |
| hub closed for good | `error` with code `Disconnected`, `retryable: true`; the turn ends |
| Stop in the panel | `POST /agent-sessions/{id}/cancel` |
| Run / Discard on a card | `decideProposal`: `confirm` / `reject`; executed (audit link, when the host gives `auditLink`) or refused (`MissingRights`, `ProposalStale`, `ProposalExpired`, `ExecutionFailed`; all but `MissingRights` offer "Ask again") |
| confirm answers `503 RunnerUnavailable` (no answer within the confirm timeout) | refused with `confirmUnavailable`: the change may still have run, check before running again |
| confirm answers `continuationStatus: Started` with `continuationRunId` | the outcome carries `followUp`: the continuation turn, subscribed from the sequence before the confirm, so the panel streams its text and cards without a user message (chained confirms follow every continuation up to the server's cap); unsubscribing cancels it. Other `continuationStatus` values: no follow-up |
| chat list (`sessions`, `refreshSessions`) | `GET /agent-sessions`: the person's own conversations with their state (`working`, `awaiting-confirmation`, `done`); the raw list is `conversations` |
| `loadSession(id)` | `GET /agent-sessions/{id}`: the person's messages (not the continuation prompts), each turn's answer, the cards with their outcome (executed, discarded, refused, expired); open cards stay decidable |
| `runningTurn()` after `loadSession` | the turn that still runs, replayed from sequence 0 and then live; `null` when none |

Status: `unavailable` while `AgentAssistantConfig.available()` is false (e.g. outside a tenant),
`busy` during a turn, `error` after `NotAuthorized`, `AiNotEnabled`, `AiSpendCapReached`,
`AgentUnavailable` or `AgentDisabled` (until the next `newSession`), `ready` otherwise. `lastError`
holds the code of the last failed turn (`null` after a new chat or send): together with
`activeSessionId` a host that started a conversation sees whether the backend accepted the first turn.
`AgentAssistantConfig.storageKey()` (optional, e.g. per tenant) remembers the active conversation in
`localStorage`; `rememberedSessionId()` returns it, so the host reopens it after a reload with
`AssistantService.openSession(id)` (Refinery Studio does this when the conversation is still in the list;
`newSession` forgets it).

`AgentConversationListComponent` (`mm-agent-conversation-list`) shows `conversations` with their state and one icon
action per row (`continueRequested` emits the session id); the host opens the chat. Labels come from the `labels`
input (`DEFAULT_AGENT_CONVERSATION_LIST_LABELS`). Refinery Studio uses it in its AI console.

### Open proposals of a session (AB#11298)

`AiSessionProposalsComponent` (`mm-ai-session-proposals`) lists the open proposals of one AI Console session (worker
sessions run as the System Builder, so their writes become proposals, AB#11294) and lets the session owner confirm or
reject each one on the existing `mm-assistant-proposal-card` (labels Confirm / Reject):

- `sessionId` input: the session; `GET /{tenantId}/v1/agent-sessions/{sessionId}/proposals`
  (`AgentConversationApi.listProposals`) loads it, with a skeleton while it runs. Only proposals with status `Proposed`
  are shown, each with a risk label.
- `refreshKey` input: bump it (e.g. on every status change of the session, i.e. after a run end) to reload; the list
  also reloads when the browser tab becomes visible again (a decision in another tab). It never polls.
- Confirm calls `POST .../proposals/{id}/confirm` once (a `High` risk proposal asks `ASSISTANT_PROPOSAL_CONFIRMATION`
  first), Reject `POST .../reject`. A decided card shows its outcome (with the audit link of
  `AGENT_ASSISTANT_CONFIG.auditLink`, if any) for `SESSION_PROPOSAL_SETTLED_MS` (5 s), then leaves; the focus moves to
  the next card or the section heading.
- A refusal (`ProposalExpired`, `ProposalStale`, `MissingRights`, `ExecutionFailed`, already decided) shows the text of
  `AgentAssistantMessages.refusals` (never the server's text) and the list reloads; the text stays until the host's
  next reload. A network or 5xx failure offers Retry on its card; the other cards stay usable. A load failure shows a
  line with Retry.
- `403`/`404` (not the owner, another tenant) shows one neutral line "You can only decide proposals of your own
  sessions" without buttons, never an empty list. No open proposal: one muted line "No open proposals for this
  session".
- The heading "Open proposals (n)" is a button that collapses the section (per session, not persisted); with more
  than three cards the section scrolls inside. `openCountChange` emits the open count for a header badge (null while
  unknown or without access); `editRequested` emits the card's Edit.

It needs `AGENT_CONVERSATION_API` (e.g. from `provideAgentAssistant`); texts are `MM.AI_CONSOLE.SESSION_PROPOSALS.*`.
The card and refusal mapping are shared with the transport (`agent-proposal.mapping.ts`: `assistantProposalOf`,
`proposalOutcomeOf`, `proposalCardOf`).

Translate the messages with `AGENT_ASSISTANT_MESSAGES`; the transport reads it at every use, so its
members may be getters that follow the current language. A transient failure of Run or Discard
offers "Ask again"; Edit uses a parameter's `fullValue` when the card shows it cut.

## Translations (AB#10963)

The components (`ai-chat-stream`, `ai-tool-call`, `ai-approval-modal`, `ai-quota-indicator`,
`ai-job-status-badge`, `ai-session-list`, `agent-conversation-list`, `ai-new-app-dialog`) read their texts from
`MM.AI_CONSOLE.<AREA>.<member>` through `MM_TRANSLATE` and follow `MM_LANGUAGE` of `@meshmakers/shared-ui`: a
language switch relabels them without a reload, and numbers, dates and durations use the host language.

- **Assets:** the package ships `i18n/en.json` and `i18n/de.json`. A host copies them to its translation folder
  and merges them before its own files, e.g. in `angular.json`:
  `{ "glob": "*.json", "input": "node_modules/@meshmakers/octo-ai-console/i18n", "output": "/i18n/octo-ai-console" }`
  (Refinery Studio: `LIB_TRANSLATION_PACKAGES` in `studio-translate.loader.ts`).
- **Order per text:** the host override from `AI_CONSOLE_MESSAGES` (`AiConsoleMessageOverrides`, members may be
  getters), then the host translation of `MM.AI_CONSOLE.*`, then the English default in
  `DEFAULT_AI_CONSOLE_MESSAGES`. A host without translations keeps the English defaults.
- **Not translated:** agent and tool names, model ids, run and session ids, tool arguments and LLM output, and the
  server's own error text (only its client-side frame is translated).
- The slash-command list `DEFAULT_ASSISTANT_SLASH_COMMANDS` stays English; the composer shows the translated
  descriptions. The assistant panel texts (`ASSISTANT_MESSAGES` of shared-ui) are not part of this package.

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
