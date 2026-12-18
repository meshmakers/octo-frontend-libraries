import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ASSISTANT_PROPOSAL_CONFIRMATION, AssistantMessages, AssistantProposal, AssistantProposalDecisionKind, AssistantProposalOutcome } from '@meshmakers/shared-ui/assistant-core';
import { AssistantProposalCardComponent } from '@meshmakers/shared-ui/assistant';
import { Subscription } from 'rxjs';

import { AGENT_ASSISTANT_MESSAGES, AgentAssistantErrorCode, AgentAssistantMessages, RETRYABLE_AGENT_ERROR_CODES, resolveAgentAssistantMessages } from '../../agent-assistant/agent-assistant.messages';
import { AGENT_ASSISTANT_CONFIG } from '../../agent-assistant/agent-assistant.transport';
import { AgentProposalDecisionResponseDto, AgentProposalDto, AgentProposalViewDto } from '../../agent-assistant/agent-contract';
import { AGENT_CONVERSATION_API, AgentApiError } from '../../agent-assistant/agent-conversation-api';
import { assistantProposalOf, proposalOutcomeOf } from '../../agent-assistant/agent-proposal.mapping';
import { formatAiConsoleMessage, injectAiConsoleMessages } from '../ai-console.messages';

/** How long a decided card stays in the list with its outcome before it leaves (Freya's sketch, AB#11298). */
export const SESSION_PROPOSAL_SETTLED_MS = 5000;

/** One card of the list: the proposal and what the person decided on it here. */
interface ProposalCardItem {
  id: string;
  proposal: AssistantProposal;
  decision: AssistantProposalDecisionKind | null;
  outcome: AssistantProposalOutcome | null;
  /** A transient failure (network, 5xx): Retry makes the card decidable again. */
  retry: boolean;
  /** A refusal text stays until the host reloads the list (new run end, another session). */
  sticky: boolean;
}

/** What the section shows. */
type ProposalsView = 'hidden' | 'loading' | 'noAccess' | 'error' | 'empty' | 'list';

let nextSectionId = 0;

/**
 * The open proposals of one AI Console session (`GET agent-sessions/{sessionId}/proposals`, AB#11298) with Confirm and
 * Reject on the existing `mm-assistant-proposal-card`. Worker sessions of the System Builder write through proposals
 * (AB#11294); the session owner decides them here.
 *
 * - Loads on every new {@link sessionId} and on every change of {@link refreshKey} (the host bumps it after a run end
 *   or a status change of the session) and when the browser tab becomes visible again (a decision in another tab);
 *   it never polls.
 * - Confirm calls `POST .../confirm` once (the card's buttons are gone while it runs; a `High` risk proposal asks the
 *   host's `ASSISTANT_PROPOSAL_CONFIRMATION` first), Reject calls `POST .../reject`. A decided card shows its outcome
 *   for {@link SESSION_PROPOSAL_SETTLED_MS}, then leaves; a refused one keeps its refusal text (the words of
 *   `AgentAssistantMessages.refusals`, never the server's text) until the host reloads, and the list reloads at once.
 * - `403`/`404` (not the owner, another tenant) is one neutral "no access" line without buttons, never an empty list;
 *   a load failure is a line with Retry; a transient decision failure offers Retry on its card only.
 */
@Component({
  selector: 'mm-ai-session-proposals',
  imports: [AssistantProposalCardComponent],
  templateUrl: './ai-session-proposals.component.html',
  styleUrl: './ai-session-proposals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiSessionProposalsComponent {
  /** The AI Console session (worker session id) whose proposals are shown; null shows nothing. */
  readonly sessionId = input<string | null>(null);
  /** Bump to reload the list (e.g. after a run end of the session); refusal texts on cards are cleared. */
  readonly refreshKey = input<number>(0);

  /** Number of open proposals for the host's header badge; null while unknown, without access or after a failure. */
  readonly openCountChange = output<number | null>();
  /** "Edit" of a card: the host may put the proposal into its follow-up message. */
  readonly editRequested = output<AssistantProposal>();

  private readonly api = inject(AGENT_CONVERSATION_API, { optional: true });
  private readonly assistantMessageOverrides = inject(AGENT_ASSISTANT_MESSAGES, { optional: true });
  private readonly auditLink = inject(AGENT_ASSISTANT_CONFIG, { optional: true })?.auditLink;
  private readonly confirmation = inject(ASSISTANT_PROPOSAL_CONFIRMATION, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly m = injectAiConsoleMessages();

  protected readonly sectionId = `mm-ai-session-proposals-${nextSectionId++}`;
  private readonly state = signal<'loading' | 'ready' | 'noAccess' | 'error'>('loading');
  protected readonly cards = signal<readonly ProposalCardItem[]>([]);
  /** Sections the person collapsed or expanded, per session (not persisted). */
  private readonly toggled = signal<ReadonlyMap<string, boolean>>(new Map());

  private load: Subscription | null = null;
  private loadedSession: string | null = null;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly busy = new Set<string>();

  protected readonly texts = computed(() => this.m().SESSION_PROPOSALS);
  /** Card words of the console: Confirm / Reject instead of Run / Discard, Retry for a transient failure. */
  protected readonly cardMessages = computed<Partial<AssistantMessages>>(() => ({
    run: this.texts().confirm, discard: this.texts().reject, askAgain: this.texts().retry
  }));

  /** Cards still waiting for a decision. */
  protected readonly openCount = computed(() => this.cards().filter(card => card.decision === null).length);

  protected readonly view = computed<ProposalsView>(() => {
    if (!this.sessionId() || !this.api) {
      return 'hidden';
    }
    const state = this.state();
    if (state === 'noAccess' || state === 'error') {
      return state;
    }
    if (this.cards().length > 0) {
      return 'list';
    }
    return state === 'loading' ? 'loading' : 'empty';
  });

  protected readonly expanded = computed(() => {
    const sessionId = this.sessionId();
    const choice = sessionId ? this.toggled().get(sessionId) : undefined;
    // Expanded by default while there are cards (a decided card keeps showing its outcome).
    return choice ?? this.cards().length > 0;
  });

  protected readonly heading = computed(() => formatAiConsoleMessage(this.texts().title, { count: this.openCount() }));

  constructor() {
    const destroyRef = inject(DestroyRef);
    // A new session or the host's refresh: reload, and drop the refusal texts of the previous state.
    effect(() => {
      const sessionId = this.sessionId();
      this.refreshKey();
      untracked(() => this.reload(sessionId, { keepSticky: false }));
    });
    effect(() => {
      const view = this.view();
      const count = this.openCount();
      untracked(() => this.openCountChange.emit(view === 'list' || view === 'empty' ? count : null));
    });
    const onVisible = (): void => {
      if (this.document.visibilityState === 'visible') {
        this.reload(this.sessionId(), { keepSticky: true });
      }
    };
    this.document.addEventListener('visibilitychange', onVisible);
    destroyRef.onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisible);
      this.load?.unsubscribe();
      this.timers.forEach(timer => clearTimeout(timer));
      this.timers.clear();
    });
  }

  /** Reloads the list of the current session (Retry of a load failure). */
  retryLoad(): void {
    this.reload(this.sessionId(), { keepSticky: true });
  }

  protected toggle(): void {
    const sessionId = this.sessionId();
    if (!sessionId) {
      return;
    }
    const next = !this.expanded();
    this.toggled.update(map => new Map(map).set(sessionId, next));
  }

  protected riskLabel(risk: AssistantProposal['risk']): string | null {
    if (!risk) {
      return null;
    }
    const texts = this.texts();
    const word = risk === 'High' ? texts.riskHigh : risk === 'Medium' ? texts.riskMedium : texts.riskLow;
    return formatAiConsoleMessage(texts.risk, { risk: word });
  }

  protected async confirm(card: ProposalCardItem): Promise<void> {
    if (this.busy.has(card.id) || card.decision !== null) {
      return;
    }
    this.busy.add(card.id);
    if (card.proposal.risk === 'High' && this.confirmation) {
      let confirmed: boolean;
      try {
        confirmed = await this.confirmation(card.proposal);
      } catch {
        confirmed = false;
      }
      if (!confirmed) {
        this.busy.delete(card.id);
        return;
      }
    }
    this.decide(card, 'run');
  }

  protected reject(card: ProposalCardItem): void {
    if (this.busy.has(card.id) || card.decision !== null) {
      return;
    }
    this.busy.add(card.id);
    this.decide(card, 'discard');
  }

  /** Retry of a card whose decision failed transiently: the card is decidable again. */
  protected retryDecision(card: ProposalCardItem): void {
    if (!card.retry) {
      return;
    }
    this.patch(card.id, { decision: null, outcome: null, retry: false, sticky: false });
  }

  private decide(card: ProposalCardItem, kind: AssistantProposalDecisionKind): void {
    const sessionId = this.sessionId();
    if (!sessionId || !this.api) {
      this.busy.delete(card.id);
      return;
    }
    this.patch(card.id, { decision: kind, outcome: { status: 'executing' }, retry: false, sticky: false });
    const call$ = kind === 'run' ? this.api.confirmProposal(sessionId, card.id) : this.api.rejectProposal(sessionId, card.id);
    call$.subscribe({
      next: response => {
        this.busy.delete(card.id);
        if (this.sessionId() !== sessionId) {
          return;
        }
        this.settle(card.id, kind, response);
      },
      error: (error: unknown) => {
        this.busy.delete(card.id);
        if (this.sessionId() !== sessionId) {
          return;
        }
        this.failDecision(card.id, kind, error);
      }
    });
  }

  private settle(id: string, kind: AssistantProposalDecisionKind, response: AgentProposalDecisionResponseDto): void {
    // The console has no composer: "Ask again" of a stale, expired or failed proposal does not apply here.
    const outcome: AssistantProposalOutcome = { ...proposalOutcomeOf(kind, response, this.assistantMessages(), this.auditLink), askAgain: false };
    const refused = outcome.status === 'refused' && !!outcome.code;
    this.patch(id, { outcome, sticky: refused });
    if (!refused) {
      this.removeLater(id);
    }
    // The current state of the session: a refusal may mean it was decided elsewhere or has expired.
    this.reload(this.sessionId(), { keepSticky: true });
  }

  private failDecision(id: string, kind: AssistantProposalDecisionKind, error: unknown): void {
    const code = codeOf(error);
    if (isNoAccess(error)) {
      this.state.set('noAccess');
      return;
    }
    const messages = this.assistantMessages();
    // A confirm without an answer in time may still have run on the server: say so instead of offering Retry.
    const mayHaveRun = kind === 'run' && code === 'RunnerUnavailable';
    const message = mayHaveRun ? messages.confirmUnavailable : messages.errors[code] ?? messages.errors.Unknown;
    const retry = !mayHaveRun && RETRYABLE_AGENT_ERROR_CODES.includes(code);
    this.patch(id, { outcome: { status: 'refused', code, message, askAgain: retry }, retry, sticky: true });
    if (mayHaveRun) {
      this.reload(this.sessionId(), { keepSticky: true });
    }
  }

  private reload(sessionId: string | null, options: { keepSticky: boolean }): void {
    this.load?.unsubscribe();
    this.load = null;
    if (!sessionId || !this.api) {
      this.loadedSession = null;
      this.clearCards();
      this.state.set('loading');
      return;
    }
    if (this.loadedSession !== sessionId) {
      // Another session starts from the server's state with a loading skeleton.
      this.loadedSession = sessionId;
      this.clearCards();
      this.state.set('loading');
    } else if (this.state() === 'noAccess' || this.state() === 'error') {
      this.state.set('loading');
    }
    this.load = this.api.listProposals(sessionId).subscribe({
      next: proposals => {
        this.cards.set(this.merge(proposals, options.keepSticky));
        this.state.set('ready');
      },
      error: (error: unknown) => {
        this.state.set(isNoAccess(error) ? 'noAccess' : 'error');
      }
    });
  }

  /**
   * The open proposals of the server in their order, with the cards decided here that still show their outcome kept
   * in place (a settled card until its timer, a refused one while `keepSticky`).
   */
  private merge(proposals: readonly AgentProposalViewDto[], keepSticky: boolean): ProposalCardItem[] {
    const open = proposals.filter((entry): entry is AgentProposalViewDto & { proposal: AgentProposalDto } =>
      entry.status === 'Proposed' && !!entry.proposal);
    const openIds = new Set(open.map(entry => entry.proposalId));
    const keep = (card: ProposalCardItem): boolean =>
      card.decision !== null && (this.timers.has(card.id) || card.outcome?.status === 'executing' || (keepSticky && card.sticky));
    const result: ProposalCardItem[] = [];
    const placed = new Set<string>();
    for (const card of this.cards()) {
      if (keep(card)) {
        result.push(card);
        placed.add(card.id);
      } else if (openIds.has(card.id)) {
        const entry = open.find(candidate => candidate.proposalId === card.id)!;
        result.push(card.decision === null ? { ...card, proposal: assistantProposalOf(entry.proposal) } : this.fresh(entry));
        placed.add(card.id);
      }
    }
    for (const entry of open) {
      if (!placed.has(entry.proposalId)) {
        result.push(this.fresh(entry));
      }
    }
    return result;
  }

  private fresh(entry: AgentProposalViewDto & { proposal: AgentProposalDto }): ProposalCardItem {
    return { id: entry.proposalId, proposal: assistantProposalOf(entry.proposal), decision: null, outcome: null, retry: false, sticky: false };
  }

  private patch(id: string, change: Partial<ProposalCardItem>): void {
    this.cards.update(cards => cards.map(card => card.id === id ? { ...card, ...change } : card));
  }

  /** A decided card leaves after {@link SESSION_PROPOSAL_SETTLED_MS}; the focus moves to the next card or the heading. */
  private removeLater(id: string): void {
    clearTimeout(this.timers.get(id));
    this.timers.set(id, setTimeout(() => {
      this.timers.delete(id);
      const root = this.host.nativeElement;
      const item = root.querySelector<HTMLElement>(`[data-proposal-id="${CSS.escape(id)}"]`);
      const active = this.document.activeElement;
      const hadFocus = !!item && !!active && (item.contains(active) || active === this.document.body);
      const index = this.cards().findIndex(card => card.id === id);
      this.cards.update(cards => cards.filter(card => card.id !== id));
      if (hadFocus) {
        afterNextRender(() => this.focusAfterRemoval(index), { injector: this.injector });
      }
    }, SESSION_PROPOSAL_SETTLED_MS));
  }

  private focusAfterRemoval(index: number): void {
    const root = this.host.nativeElement;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-proposal-id]'));
    const next = items[Math.min(index, items.length - 1)];
    const target = next?.querySelector<HTMLElement>('button') ?? root.querySelector<HTMLElement>('[data-testid="session-proposals-toggle"]');
    target?.focus();
  }

  private clearCards(): void {
    this.timers.forEach(timer => clearTimeout(timer));
    this.timers.clear();
    this.busy.clear();
    this.cards.set([]);
  }

  private assistantMessages(): AgentAssistantMessages {
    return resolveAgentAssistantMessages(this.assistantMessageOverrides);
  }
}

function codeOf(error: unknown): AgentAssistantErrorCode {
  return error instanceof AgentApiError ? error.code : 'Unknown';
}

/** Not the owner, another tenant or not allowed: `404 SessionNotFound` or `403 NotAuthorized`. */
function isNoAccess(error: unknown): boolean {
  return error instanceof AgentApiError &&
    (error.code === 'SessionNotFound' || error.code === 'NotAuthorized' || error.status === 403 || error.status === 404);
}
