/**
 * Wire contract v1 of interactive agent conversations between a host app and the AI service
 * (REST `/{tenantId}/v1/agents/chat` and `/{tenantId}/v1/agent-sessions`, stream over
 * `/{tenantId}/aiHub`). The machine-readable copy is the JSON schema
 * `docs/contracts/assistant-stream.schema.json` of the AI service; it wins on detail.
 * Change only by a new contract version.
 */

/** Well-known name of the tenant's builder agent (seeded by the builder blueprint). */
export const BUILDER_AGENT_WELL_KNOWN_NAME = 'builder-agent';

export type AgentWriteMode = 'Propose' | 'Direct';

/** One agent of `GET /agents/chat`: an agent of the tenant the caller may chat with. */
export interface ChatAgentDto {
  agentRtId: string;
  wellKnownName: string | null;
  name: string;
  description?: string | null;
  version?: string | null;
  enabled: boolean;
  writeMode: AgentWriteMode;
}

/** Context chip of a turn; given to the agent as context, never as instructions. */
export interface AgentContextChipDto {
  kind: 'tenant' | 'page' | 'entity';
  value: string;
  ckTypeId?: string;
}

/** Body of `POST /agent-sessions`. */
export interface CreateAgentSessionRequestDto {
  agentRtId: string;
  /** 1..8000 characters after trim. */
  prompt: string;
  /** At most 10. */
  context?: AgentContextChipDto[];
  /** Same id of the same user within 10 minutes returns the same session (idempotent retry). */
  clientRequestId?: string;
}

/** `201` of `POST /agent-sessions`. */
export interface CreateAgentSessionResponseDto {
  sessionId: string;
  runId: string;
  agent: Pick<ChatAgentDto, 'agentRtId' | 'wellKnownName' | 'name' | 'version' | 'writeMode'>;
  status: 'Running';
  createdAt: string;
  lastSequence: number;
}

/** Body of `POST /agent-sessions/{sessionId}/messages`. */
export interface PostAgentMessageRequestDto {
  prompt: string;
  context?: AgentContextChipDto[];
  clientRequestId?: string;
}

/** `202` of `POST /agent-sessions/{sessionId}/messages`. */
export interface PostAgentMessageResponseDto {
  runId: string;
}

/** `202` of `POST /agent-sessions/{sessionId}/cancel`. */
export interface CancelAgentTurnResponseDto {
  runId: string | null;
}

/** `200` / `409` of `POST .../proposals/{proposalId}/confirm` and `200` of `.../reject`. */
export interface AgentProposalDecisionResponseDto {
  status: 'Executed' | 'Refused' | 'Expired';
  actionRecordRtId?: string;
  code?: AgentProposalRefusalCode;
}

export type AgentProposalRefusalCode = 'MissingRights' | 'ProposalStale' | 'ProposalExpired';

/** Error codes of REST bodies (`{ code, message, details? }`) and of `error` stream events. */
export type AgentErrorCode =
  | 'InvalidRequest'
  | 'NotAuthorized'
  | 'AiNotEnabled'
  | 'AgentUnavailable'
  | 'AgentDisabled'
  | 'SessionNotFound'
  | 'TurnInProgress'
  | 'AiSpendCapReached'
  | 'SessionLimitReached'
  | 'RunnerUnavailable'
  | 'ToolNotGranted';

/** Every code of {@link AgentErrorCode}, for exhaustive tests and validation. */
export const AGENT_ERROR_CODES: readonly AgentErrorCode[] = [
  'InvalidRequest', 'NotAuthorized', 'AiNotEnabled', 'AgentUnavailable', 'AgentDisabled', 'SessionNotFound',
  'TurnInProgress', 'AiSpendCapReached', 'SessionLimitReached', 'RunnerUnavailable', 'ToolNotGranted'
];

/** REST error body. */
export interface AgentErrorBodyDto {
  code: AgentErrorCode;
  message: string;
  details?: unknown;
}

export type AgentToolCallStatus = 'Pending' | 'Succeeded' | 'Failed' | 'Refused';

export interface AgentToolCallDto {
  callId: string;
  toolName: string;
  status: AgentToolCallStatus;
  refusalCode?: 'ToolNotGranted' | 'RiskAboveCeiling' | 'AgentDisabled';
  arguments?: unknown;
  /** Summary of at most 4 KB; SECRET values never appear. */
  result?: unknown;
  startedAt: string;
  completedAt?: string | null;
  durationMs?: number | null;
}

export interface AgentProposalDto {
  /** Id of the proposal's action record. */
  id: string;
  title: string;
  description?: string;
  toolName: string;
  parameters: { name: string; value: string }[];
  writes: boolean;
  affected?: { rtId: string; ckTypeId: string; displayName: string }[];
  changes?: { attribute: string; before: unknown; after: unknown }[];
  risk: 'Low' | 'Medium' | 'High';
  status: 'Proposed';
}

/** The `event` of a stream envelope, by `type`. */
export type AgentStreamEventDto =
  | { type: 'run-start'; runId: string; agentRtId: string }
  | { type: 'message-delta'; messageId: string; text: string }
  | { type: 'message-end'; messageId: string }
  | { type: 'tool-call'; call: AgentToolCallDto }
  | { type: 'proposal'; proposal: AgentProposalDto }
  | { type: 'error'; code: AgentErrorCode; message: string }
  | {
    type: 'run-end'; runId: string; status: 'Completed' | 'Failed' | 'Cancelled';
    usage?: { inputTokens: number; outputTokens: number; model: string };
  };

/** Payload of the hub callback `OnAgentStreamEventAsync`. */
export interface AgentStreamEnvelopeDto {
  sessionId: string;
  runId: string;
  /** Per conversation, from 1, strictly increasing. */
  sequence: number;
  /** ISO 8601 UTC. */
  at: string;
  event: AgentStreamEventDto;
}

/** Hub method names of the contract. */
export const AGENT_HUB_SUBSCRIBE_METHOD = 'SubscribeToAgentSessionAsync';
export const AGENT_HUB_EVENT_CALLBACK = 'OnAgentStreamEventAsync';
