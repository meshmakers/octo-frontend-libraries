import { AGENT_ERROR_CODES, AgentStreamEnvelopeDto } from './agent-contract';

/**
 * Contract v1 fixture for the specs: one envelope of every event type in stream order, followed by
 * one error event per contract error code. Mirrors the examples of the AI service's JSON schema
 * `docs/contracts/assistant-stream.schema.json`; when the schema changes, change this fixture with it.
 */
export const AGENT_STREAM_FIXTURE_SESSION = 's-1';
export const AGENT_STREAM_FIXTURE_RUN = 'r-1';

const at = '2026-11-29T12:00:00Z';

export const AGENT_STREAM_FIXTURE: AgentStreamEnvelopeDto[] = [
  { sessionId: 's-1', runId: 'r-1', sequence: 1, at, event: { type: 'run-start', runId: 'r-1', agentRtId: 'a-1' } },
  { sessionId: 's-1', runId: 'r-1', sequence: 2, at, event: { type: 'message-delta', messageId: 'm-1', text: 'Looking at ' } },
  { sessionId: 's-1', runId: 'r-1', sequence: 3, at, event: { type: 'tool-call', call: { callId: 'c-1', toolName: 'list_ck_models', status: 'Pending', startedAt: at } } },
  {
    sessionId: 's-1', runId: 'r-1', sequence: 4, at,
    event: { type: 'tool-call', call: { callId: 'c-1', toolName: 'list_ck_models', status: 'Succeeded', startedAt: at, completedAt: at, durationMs: 40, result: '3 models' } }
  },
  {
    sessionId: 's-1', runId: 'r-1', sequence: 5, at,
    event: { type: 'tool-call', call: { callId: 'c-2', toolName: 'delete_entity', status: 'Refused', refusalCode: 'ToolNotGranted', startedAt: at } }
  },
  { sessionId: 's-1', runId: 'r-1', sequence: 6, at, event: { type: 'message-delta', messageId: 'm-1', text: 'your tenant.' } },
  {
    sessionId: 's-1', runId: 'r-1', sequence: 7, at,
    event: {
      type: 'proposal',
      proposal: {
        id: 'ar-1', title: 'Create type Machine', description: 'Adds a type', toolName: 'create_ck_type',
        parameters: [{ name: 'name', value: 'Machine' }], writes: true,
        affected: [{ rtId: 'x', ckTypeId: 'System/Entity', displayName: 'Machine' }],
        changes: [{ attribute: 'name', before: null, after: 'Machine' }], risk: 'Medium', status: 'Proposed'
      }
    }
  },
  { sessionId: 's-1', runId: 'r-1', sequence: 8, at, event: { type: 'message-end', messageId: 'm-1' } },
  { sessionId: 's-1', runId: 'r-1', sequence: 9, at, event: { type: 'run-end', runId: 'r-1', status: 'Completed', usage: { inputTokens: 10, outputTokens: 5, model: 'm' } } }
];

/** One `error` event per contract code, as they arrive in a failing turn. */
export const AGENT_ERROR_EVENT_FIXTURE: AgentStreamEnvelopeDto[] = AGENT_ERROR_CODES.map((code, index) => ({
  sessionId: 's-1', runId: 'r-1', sequence: 100 + index, at, event: { type: 'error', code, message: `raw ${code} exception text` }
}));
