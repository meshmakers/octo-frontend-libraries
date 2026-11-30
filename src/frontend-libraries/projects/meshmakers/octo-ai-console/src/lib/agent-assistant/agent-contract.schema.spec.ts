import schema from './assistant-stream.schema.json';
import { AGENT_ERROR_CODES, AGENT_HUB_EVENT_CALLBACK, AGENT_PROPOSAL_REFUSAL_CODES, AGENT_TOOL_REFUSAL_CODES, AgentStreamEnvelopeDto } from './agent-contract';
import { AGENT_ERROR_EVENT_FIXTURE, AGENT_STREAM_FIXTURE } from './agent-contract.fixture';
import { DEFAULT_AGENT_ASSISTANT_MESSAGES } from './agent-assistant.messages';

/**
 * The TypeScript copy of contract v1 against the AI service's JSON schema
 * (`octo-ai-services/docs/contracts/assistant-stream.schema.json`, vendored next to this spec as
 * `assistant-stream.schema.json`; refresh it from the AI service's main when the contract changes).
 * A code the server can send but this library does not know fails here, not in front of a user.
 */
type SchemaDefs = Record<string, { enum?: string[]; required?: string[]; properties?: Record<string, { const?: unknown; enum?: string[] }> }>;
const defs = (schema as unknown as { $defs: SchemaDefs }).$defs;

describe('agent contract v1 against the AI service JSON schema', () => {
  it('knows exactly the error codes of the schema', () => {
    expect([...AGENT_ERROR_CODES].sort()).toEqual([...(defs['errorCode'].enum ?? [])].sort());
  });

  it('knows exactly the confirm refusal codes of the schema, ExecutionFailed included', () => {
    const schemaCodes = defs['confirmRefused'].properties?.['code'].enum ?? [];
    expect([...AGENT_PROPOSAL_REFUSAL_CODES].sort()).toEqual([...schemaCodes].sort());
    expect(schemaCodes).toContain('ExecutionFailed');
  });

  it('knows exactly the tool refusal codes of the schema and has words for each', () => {
    const schemaCodes = defs['toolRefusalCode'].enum ?? [];
    expect([...AGENT_TOOL_REFUSAL_CODES].sort()).toEqual([...schemaCodes].sort());
    for (const code of AGENT_TOOL_REFUSAL_CODES) {
      expect(DEFAULT_AGENT_ASSISTANT_MESSAGES.toolRefusals[code]).toEqual(expect.any(String));
    }
  });

  it('has user words for every error and refusal code of the schema', () => {
    for (const code of defs['errorCode'].enum ?? []) {
      expect(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors[code as keyof typeof DEFAULT_AGENT_ASSISTANT_MESSAGES.errors]).toEqual(expect.any(String));
    }
    for (const code of defs['confirmRefused'].properties?.['code'].enum ?? []) {
      expect(DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals[code as keyof typeof DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals]).toEqual(expect.any(String));
    }
  });

  it('the fixture uses every event type of the schema and only those', () => {
    const schemaTypes = ['runStart', 'messageDelta', 'messageEnd', 'toolCallEvent', 'proposalEvent', 'errorEvent', 'runEnd']
      .map(name => defs[name].properties?.['type'].const);
    const fixtureTypes = new Set([...AGENT_STREAM_FIXTURE, ...AGENT_ERROR_EVENT_FIXTURE].map((envelope: AgentStreamEnvelopeDto) => envelope.event.type));
    expect([...fixtureTypes].sort()).toEqual([...schemaTypes].sort());
  });

  it('every fixture envelope carries the fields the schema requires', () => {
    for (const envelope of [...AGENT_STREAM_FIXTURE, ...AGENT_ERROR_EVENT_FIXTURE]) {
      for (const field of defs['envelope'].required ?? []) {
        expect(envelope).toHaveProperty(field);
      }
    }
  });

  it('listens on the hub callback the schema names', () => {
    const envelopeDescription = (defs['envelope'] as { description?: string }).description ?? '';
    expect(envelopeDescription).toContain(`${AGENT_HUB_EVENT_CALLBACK}(`);
    expect((schema as { description: string }).description).toContain('/aiHub');
  });
});
