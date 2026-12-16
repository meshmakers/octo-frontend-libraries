import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { injectMmLanguage } from '@meshmakers/shared-ui';
import { AgentConversationSummaryDto } from '../../agent-assistant/agent-contract';
import { injectAiConsoleMessages } from '../ai-console.messages';

/** Words of {@link AgentConversationListComponent}; a host passes translations. */
export interface AgentConversationListLabels {
  empty: string;
  /** Tooltip and `aria-label` of the row action; `{title}` = the conversation's title. */
  continue: string;
  running: string;
  awaiting: string;
  done: string;
  /** Shown for a conversation without a title. */
  untitled: string;
}

export const DEFAULT_AGENT_CONVERSATION_LIST_LABELS: AgentConversationListLabels = {
  empty: 'No builder conversations yet.',
  continue: 'Continue “{title}” in the builder chat',
  running: 'Working',
  awaiting: 'Waiting for confirmation',
  done: 'Done',
  untitled: 'Conversation'
};

/**
 * The person's own agent conversations of the tenant (`GET /agent-sessions`): title, agent, time of
 * the last activity and state (working, waiting for confirmation, done), with one icon action that
 * continues a conversation in the builder chat. Presentation only: the host fetches the list (e.g.
 * `AgentAssistantTransport.refreshSessions`) and opens the chat on {@link continueRequested}.
 */
@Component({
  selector: 'mm-agent-conversation-list',
  templateUrl: './agent-conversation-list.component.html',
  styleUrl: './agent-conversation-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AgentConversationListComponent {
  readonly conversations = input.required<readonly AgentConversationSummaryDto[]>();
  /** The conversation the builder chat shows now; its row is marked. */
  readonly activeSessionId = input<string | null>(null);
  /**
   * Host texts; every defined, non-empty member wins over the translation of `MM.AI_CONSOLE.CONVERSATION_LIST`
   * (which falls back to {@link DEFAULT_AGENT_CONVERSATION_LIST_LABELS}). Missing members follow the host language.
   */
  readonly labels = input<Partial<AgentConversationListLabels> | null>(null);

  private readonly m = injectAiConsoleMessages();
  private readonly language = injectMmLanguage();

  /** The texts in the host language with the host's `labels` on top (AB#10963). */
  protected readonly texts = computed<AgentConversationListLabels>(() => {
    const labels = this.labels() ?? {};
    const defined = Object.fromEntries(Object.entries(labels).filter(([, v]) => typeof v === 'string' && v !== ''));
    return { ...this.m().CONVERSATION_LIST, ...defined } as AgentConversationListLabels;
  });

  /** The session id of the conversation to continue in the builder chat. */
  readonly continueRequested = output<string>();

  protected titleOf(conversation: AgentConversationSummaryDto): string {
    return conversation.title || this.texts().untitled;
  }

  protected stateLabel(conversation: AgentConversationSummaryDto): string {
    switch (conversation.state) {
      case 'Running': return this.texts().running;
      case 'AwaitingConfirmation': return this.texts().awaiting;
      default: return this.texts().done;
    }
  }

  protected continueLabel(conversation: AgentConversationSummaryDto): string {
    return this.texts().continue.replace('{title}', this.titleOf(conversation));
  }

  protected when(conversation: AgentConversationSummaryDto): string {
    const at = new Date(conversation.lastActivityAt || conversation.createdAt);
    return Number.isNaN(at.getTime()) ? '' : at.toLocaleString(this.language(), { dateStyle: 'short', timeStyle: 'short' });
  }
}
