import { AssistantProposal, AssistantProposalDecisionKind, AssistantProposalOutcome } from '@meshmakers/shared-ui/assistant-core';
import { AgentProposalDecisionResponseDto, AgentProposalDto, AgentProposalRefusalCode, AgentProposalViewDto } from './agent-contract';
import { AgentAssistantMessages } from './agent-assistant.messages';

/** Refusal code of a proposal the person discarded (`GET .../proposals`, `GET /agent-sessions/{id}`). */
export const PROPOSAL_REJECTED_BY_USER = 'RejectedByUser';

/** Link to the audit record of an executed proposal, or nothing (host setting). */
export type ProposalAuditLink = ((actionRecordRtId: string) => string | null) | undefined;

/** Longest parameter text a proposal card shows; the rest is cut with an ellipsis. */
export const PROPOSAL_PARAMETER_MAX_LENGTH = 300;

/**
 * Text of a proposal parameter for the card. The contract allows any JSON value (an object or an
 * array, e.g. the files of `import_ck_model`); it is shown as compact JSON, never as
 * `[object Object]`, and cut at {@link PROPOSAL_PARAMETER_MAX_LENGTH} characters.
 */
export function proposalParameterText(value: unknown): string {
  const text = proposalParameterFullText(value);
  return text.length > PROPOSAL_PARAMETER_MAX_LENGTH ? `${text.slice(0, PROPOSAL_PARAMETER_MAX_LENGTH - 1)}…` : text;
}

/** Full text of a proposal parameter (compact JSON for objects and arrays), never shortened. */
export function proposalParameterFullText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined) {
    return '';
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The card model of a contract proposal (title, description, tool, parameters, writes, risk). */
export function assistantProposalOf(proposal: AgentProposalDto): AssistantProposal {
  return {
    id: proposal.id, title: proposal.title, description: proposal.description,
    toolName: proposal.toolName,
    parameters: proposal.parameters.map(parameter => {
      const fullValue = proposalParameterFullText(parameter.value);
      const value = proposalParameterText(parameter.value);
      return value === fullValue ? { name: parameter.name, value } : { name: parameter.name, value, fullValue };
    }),
    writes: proposal.writes,
    risk: proposal.risk
  };
}

/**
 * What the card shows after Run (confirm) or Discard (reject): executed with its audit link, discarded, or refused
 * in the words of {@link AgentAssistantMessages.refusals} - never the server's text.
 */
export function proposalOutcomeOf(kind: AssistantProposalDecisionKind, response: AgentProposalDecisionResponseDto,
  messages: AgentAssistantMessages, auditLink?: ProposalAuditLink): AssistantProposalOutcome {
  if (response.status === 'Executed') {
    const rtId = response.actionRecordRtId ?? null;
    return { status: 'executed', auditLink: rtId ? auditLink?.(rtId) ?? null : null };
  }
  // A proposal rejected before (e.g. in another tab) comes back as ProposalExpired: it is discarded either way.
  if (kind === 'discard' && (!response.code || response.code === 'ProposalExpired')) {
    return { status: 'refused', message: messages.discarded };
  }
  const code = response.code ?? (response.status === 'Expired' ? 'ProposalExpired' : 'MissingRights');
  return {
    status: 'refused', code, message: messages.refusals[code] ?? messages.errors.Unknown,
    // Stale, expired and failed proposals have one way on: the agent proposes again with the current data.
    askAgain: code === 'ProposalStale' || code === 'ProposalExpired' || code === 'ExecutionFailed'
  };
}

/** A listed proposal as a card: the card, the decision taken (none while it is open) and its outcome. */
export interface ProposalCardState {
  proposal: AssistantProposal;
  decision: AssistantProposalDecisionKind | null;
  outcome?: AssistantProposalOutcome;
}

/** The card of a listed proposal with its decision; an open (`Proposed`) proposal stays decidable. */
export function proposalCardOf(entry: AgentProposalViewDto & { proposal: AgentProposalDto }, messages: AgentAssistantMessages,
  auditLink?: ProposalAuditLink): ProposalCardState {
  const proposal = assistantProposalOf(entry.proposal);
  switch (entry.status) {
    case 'Executed':
      return {
        proposal, decision: 'run',
        outcome: { status: 'executed', auditLink: entry.actionRecordRtId ? auditLink?.(entry.actionRecordRtId) ?? null : null }
      };
    case 'Refused':
      if (!entry.code || entry.code === PROPOSAL_REJECTED_BY_USER) {
        return { proposal, decision: 'discard', outcome: { status: 'refused', message: messages.discarded } };
      }
      return { proposal, decision: 'run', outcome: proposalOutcomeOf('run', { status: 'Refused', code: entry.code as AgentProposalRefusalCode }, messages, auditLink) };
    case 'Expired':
      return { proposal, decision: 'run', outcome: proposalOutcomeOf('run', { status: 'Expired', code: 'ProposalExpired' }, messages, auditLink) };
    default:
      return { proposal, decision: null };
  }
}
