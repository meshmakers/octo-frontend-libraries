import { InjectionToken } from '@angular/core';
import { AgentErrorCode, AgentProposalRefusalCode, AgentToolRefusalCode } from './agent-contract';

/** Codes the transport maps to words: the contract codes plus a lost connection and anything else. */
export type AgentAssistantErrorCode = AgentErrorCode | 'Disconnected' | 'Unknown';

/**
 * User words of the agent assistant transport: one message per error code (never the raw
 * exception text) and per proposal refusal. Provide translations with {@link AGENT_ASSISTANT_MESSAGES};
 * missing members keep the English default. The transport reads them at every use, so members may be
 * getters that follow the current language.
 */
export interface AgentAssistantMessages {
  errors: Record<AgentAssistantErrorCode, string>;
  refusals: Record<AgentProposalRefusalCode, string>;
  /** Result text of a tool call the policy refused (`refusalCode`); the turn goes on. */
  toolRefusals: Record<AgentToolRefusalCode, string>;
  /** Card text after Discard. */
  discarded: string;
  /**
   * Card text when Run got no answer in time (`503 RunnerUnavailable` of a confirm): the AI service
   * may still have applied the change, so the person checks before running it again.
   */
  confirmUnavailable: string;
  /** Status while no tenant or AI service is configured. */
  unavailable: string;
}

export const DEFAULT_AGENT_ASSISTANT_MESSAGES: AgentAssistantMessages = {
  errors: {
    InvalidRequest: 'The message is empty or too long.',
    NotAuthorized: 'The assistant is not allowed in this tenant for your account. A tenant administrator can grant you the AI role.',
    AiNotEnabled: 'AI is not enabled for this tenant. Ask your tenant administrator to enable it.',
    AgentUnavailable: 'The agent is not set up in this tenant. A tenant administrator can install it.',
    AgentDisabled: 'The agent is switched off in this tenant. A tenant administrator can switch it on.',
    SessionNotFound: 'This conversation is no longer available. Start a new chat.',
    TurnInProgress: 'The previous answer is still running. Wait for it, then send again.',
    AiSpendCapReached: 'The AI budget of this tenant is used up. Ask your tenant administrator to raise it.',
    SessionLimitReached: 'Too many conversations are running at the moment. Try again shortly.',
    RunnerUnavailable: 'The assistant service is not available right now. Try again in a few minutes; if it stays, tell your administrator.',
    ToolNotGranted: 'The agent is not allowed to use a tool it needed for this.',
    TurnTimeLimitReached: 'The agent stopped at its time limit for one answer. Send a message to let it continue.',
    TurnLimitReached: 'The agent stopped after its most steps for one answer. Send a message to let it continue.',
    Disconnected: 'The connection to the assistant was lost.',
    Unknown: 'Something went wrong with the assistant. Try again.'
  },
  refusals: {
    MissingRights: 'You or the agent do not have the rights for this change; nothing was changed. A tenant administrator can grant them.',
    ProposalStale: 'The data changed since this proposal was made.',
    ProposalExpired: 'This proposal has expired.',
    ExecutionFailed: 'The change could not be applied. Ask the agent again.'
  },
  toolRefusals: {
    ToolNotGranted: 'Not allowed: the agent may not use this tool.',
    RiskAboveCeiling: 'Not allowed: this step is riskier than the agent may take.',
    AgentDisabled: 'Not allowed: the agent is switched off.'
  },
  discarded: 'Discarded, nothing was changed.',
  confirmUnavailable: 'No answer in time. The change may still have been applied; check the data before you run it again.',
  unavailable: 'The assistant is available inside a tenant only.'
};

export const AGENT_ASSISTANT_MESSAGES = new InjectionToken<Partial<AgentAssistantMessages>>('mm-octo-ai-console.agent-assistant-messages');

/** Merges partial translations over the English defaults (per member, also inside `errors` and `refusals`). */
export function resolveAgentAssistantMessages(overrides?: Partial<AgentAssistantMessages> | null): AgentAssistantMessages {
  return {
    ...DEFAULT_AGENT_ASSISTANT_MESSAGES,
    ...(overrides ?? {}),
    errors: { ...DEFAULT_AGENT_ASSISTANT_MESSAGES.errors, ...(overrides?.errors ?? {}) },
    refusals: { ...DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals, ...(overrides?.refusals ?? {}) },
    toolRefusals: { ...DEFAULT_AGENT_ASSISTANT_MESSAGES.toolRefusals, ...(overrides?.toolRefusals ?? {}) }
  };
}

/** Codes after which sending the same turn again may work. */
export const RETRYABLE_AGENT_ERROR_CODES: readonly AgentAssistantErrorCode[] = [
  'Disconnected', 'RunnerUnavailable', 'SessionLimitReached', 'TurnInProgress', 'Unknown'
];

/** Codes that make the transport unusable until a new chat starts (status `error`). */
export const BLOCKING_AGENT_ERROR_CODES: readonly AgentAssistantErrorCode[] = [
  'NotAuthorized', 'AiNotEnabled', 'AiSpendCapReached', 'AgentUnavailable', 'AgentDisabled'
];
