import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, untracked } from '@angular/core';
import { AssistantProposal, AssistantProposalDecisionKind, AssistantProposalOutcome, AssistantMessages, assistantMessages, formatAssistantMessage, proposalDecisionLabel } from '@meshmakers/shared-ui/assistant-core';

/**
 * A write the assistant proposes (ui-concept §5.3/§5.6, wireframe screen 6):
 * violet card with a parameter table and Run / Edit / Discard. The buttons only
 * emit — the card never executes anything; the host forwards the decision.
 *
 * Focus: Run and Discard replace the buttons with the decision; when the pressed button took the
 * focus with it (focus on the page body), the focus moves to "Ask again", else to the audit link,
 * else to the decision text, so keyboard and screen reader users stay on the card.
 */
@Component({
  selector: 'mm-assistant-proposal-card',
  templateUrl: './assistant-proposal-card.component.html',
  styleUrl: './assistant-proposal-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantProposalCardComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly proposal = input.required<AssistantProposal>();
  /** Set once the person ran or discarded the proposal; disables the buttons. */
  readonly decision = input<AssistantProposalDecisionKind | null>(null);
  /** What the backend made of the decision (executing, executed with audit link, refused). */
  readonly outcome = input<AssistantProposalOutcome | null>(null);
  /** "Ask again" of a refused stale or expired proposal. */
  readonly askAgain = output<AssistantProposal>();

  readonly run = output<AssistantProposal>();
  readonly edit = output<AssistantProposal>();
  readonly discard = output<AssistantProposal>();
  /** Translations; members left out fall back to {@link ASSISTANT_MESSAGES}, then English. */
  readonly messages = input<Partial<AssistantMessages> | null>(null);
  protected readonly m = assistantMessages(this.messages);
  protected readonly cardLabel = computed(() => formatAssistantMessage(this.m().proposalLabel, { title: this.proposal().title }));

  protected readonly decisionLabel = computed(() => {
    const decision = this.decision();
    return decision ? proposalDecisionLabel(decision, this.m()) : null;
  });

  /** Set by a Run or Discard click of this card; the next footer change may then move the focus. */
  private keepFocus = false;

  constructor() {
    effect(() => {
      this.decision();
      this.outcome();
      untracked(() => {
        if (this.keepFocus) {
          afterNextRender(() => this.restoreFocus(), { injector: this.injector });
        }
      });
    });
  }

  protected onRun(): void {
    this.keepFocus = true;
    this.run.emit(this.proposal());
  }

  protected onDiscard(): void {
    this.keepFocus = true;
    this.discard.emit(this.proposal());
  }

  private restoreFocus(): void {
    const settled = this.decision() !== null && this.outcome()?.status !== 'executing';
    const active = document.activeElement;
    // Leave a focus that is still somewhere useful (a confirmation dialog, the buttons themselves).
    if (!active || active === document.body || !active.isConnected) {
      const root = this.host.nativeElement;
      const target = root.querySelector<HTMLElement>('[data-testid="proposal-ask-again"]')
        ?? root.querySelector<HTMLElement>('[data-testid="proposal-audit"]')
        ?? root.querySelector<HTMLElement>('.proposal-decision');
      target?.focus();
    }
    if (settled) {
      this.keepFocus = false;
    }
  }
}
