import { EnvironmentProviders, Provider, makeEnvironmentProviders } from '@angular/core';
import { ASSISTANT_TRANSPORT } from '@meshmakers/shared-ui/assistant-core';
import { AGENT_ASSISTANT_CONFIG, AgentAssistantConfig, AgentAssistantTransport } from './agent-assistant.transport';
import { AGENT_CONVERSATION_API } from './agent-conversation-api';
import { FakeAgentConversationApi, FakeAgentConversationOptions } from './fake-agent-conversation-api';
import { HttpAgentConversationApi } from './http-agent-conversation-api';

/** How {@link provideAgentAssistant} wires the transport. */
export interface AgentAssistantSetup {
  /**
   * `http`: the AI service (needs `AGENT_CONVERSATION_OPTIONS` and, for the stream,
   * `AI_SESSION_STREAM_CONNECTION_FACTORY` from the host). `fake`: in memory, same contract, no backend.
   */
  api: 'http' | 'fake';
  /** Behaviour of the fake API (only with `api: 'fake'`). */
  fake?: FakeAgentConversationOptions;
  /** Host settings of the transport (default agent, audit link, availability). */
  config?: AgentAssistantConfig;
}

/**
 * Provides {@link AgentAssistantTransport} as the assistant panel's `ASSISTANT_TRANSPORT`. Switching
 * between the AI service and the in-memory fake is the `api` setting only:
 *
 * ```ts
 * provideAgentAssistant({ api: 'http', config: { auditLink: rtId => `/repository/${rtId}` } }),
 * { provide: AGENT_CONVERSATION_OPTIONS, useValue: { baseUrl: () => aiUrl, tenantId: () => currentTenant() } },
 * ```
 */
export function provideAgentAssistant(setup: AgentAssistantSetup): EnvironmentProviders {
  const providers: Provider[] = [
    AgentAssistantTransport,
    { provide: ASSISTANT_TRANSPORT, useExisting: AgentAssistantTransport },
    setup.api === 'fake'
      ? { provide: AGENT_CONVERSATION_API, useFactory: () => new FakeAgentConversationApi(setup.fake) }
      : [HttpAgentConversationApi, { provide: AGENT_CONVERSATION_API, useExisting: HttpAgentConversationApi }]
  ];
  if (setup.config) {
    providers.push({ provide: AGENT_ASSISTANT_CONFIG, useValue: setup.config });
  }
  return makeEnvironmentProviders(providers);
}
