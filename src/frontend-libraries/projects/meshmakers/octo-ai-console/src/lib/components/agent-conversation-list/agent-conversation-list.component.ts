import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AgentConversationSummaryDto } from '../../agent-assistant/agent-contract';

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
  readonly labels = input<AgentConversationListLabels>(DEFAULT_AGENT_CONVERSATION_LIST_LABELS);

  /** The session id of the conversation to continue in the builder chat. */
  readonly continueRequested = output<string>();

  protected titleOf(conversation: AgentConversationSummaryDto): string {
    return conversation.title || this.labels().untitled;
  }

  protected stateLabel(conversation: AgentConversationSummaryDto): string {
    switch (conversation.state) {
      case 'Running': return this.labels().running;
      case 'AwaitingConfirmation': return this.labels().awaiting;
      default: return this.labels().done;
    }
  }

  protected continueLabel(conversation: AgentConversationSummaryDto): string {
    return this.labels().continue.replace('{title}', this.titleOf(conversation));
  }

  protected when(conversation: AgentConversationSummaryDto): string {
    const at = new Date(conversation.lastActivityAt || conversation.createdAt);
    return Number.isNaN(at.getTime()) ? '' : at.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  }
}
