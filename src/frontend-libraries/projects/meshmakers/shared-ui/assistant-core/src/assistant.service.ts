import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadCrumbService } from '@meshmakers/shared-services';
import { Observable, Subject, Subscription, firstValueFrom, isObservable, lastValueFrom } from 'rxjs';
import { filter } from 'rxjs/operators';
import { deriveAssistantContext } from './assistant-context';
import { ASSISTANT_MESSAGES, formatAssistantMessage, resolveAssistantMessages } from './assistant.messages';
import {
  ASSISTANT_ENABLED,
  ASSISTANT_SLASH_COMMANDS,
  AssistantSlashCommand,
  ASSISTANT_PAGE_CONTEXT,
  AssistantPageContext,
  ASSISTANT_TRANSPORT,
  AssistantContextChip,
  AssistantExplainTarget,
  AssistantOpenRequest,
  AssistantProposal,
  AssistantProposalDecision,
  AssistantProposalDecisionKind,
  AssistantAsyncResult,
  AssistantAttachmentOptions,
  AssistantSendRequest,
  AssistantSessionSummary,
  AssistantStreamEvent,
  AssistantThreadItem,
  ASSISTANT_PROPOSAL_CONFIRMATION,
  AssistantNewSessionOptions,
  AssistantProposalOutcome,
  AssistantActivity
} from './assistant.models';

const NO_SESSIONS = signal<readonly AssistantSessionSummary[]>([]).asReadonly();
const NO_AGENT_NAME = signal<string | null>(null).asReadonly();
const NO_ACTIVE_SESSION = signal<string | null>(null).asReadonly();

/** Awaits a promise or the last value of an observable; an observable that completes empty (e.g. `EMPTY` for a void result) yields `undefined` instead of rejecting. */
/** `/word rest` → the word (lower-case) and the trimmed rest; anything else → null. */
function parseSlashCommand(text: string): { word: string; args: string } | null {
  const match = /^(\/[\w-]+)(?:\s+([\s\S]*))?$/.exec(text);
  return match ? { word: match[1].toLowerCase(), args: (match[2] ?? '').trim() } : null;
}

function settle<T>(result: AssistantAsyncResult<T>): Promise<T | undefined> {
  return isObservable(result) ? lastValueFrom(result, { defaultValue: undefined }) : result;
}

/**
 * State and entry points of the assistant panel (ui-concept §5.3, AB#5549).
 *
 * - **Flag.** Everything is gated by {@link ASSISTANT_ENABLED} (off by default):
 *   while it is off every entry point is a no-op that returns `false`, and the
 *   service does not even listen to the router.
 * - **Entry points.** {@link open} (top-bar ✦, Cmd/Ctrl+J, palette `?` scope),
 *   {@link requestExplain} ("✦ Explain <object>", AB#5545/5547), {@link toggle}.
 *   They open the panel with a prefilled composer and context; they never send.
 * - **Thread.** Survives closing the panel and navigating. Items only come from the
 *   {@link ASSISTANT_TRANSPORT}; the default transport is not connected, so the
 *   library itself never adds an assistant turn.
 * - **Context.** Tenant (route param `tenantId`), page (`ASSISTANT_PAGE_CONTEXT`, else the first
 *   breadcrumb of shared-services' `BreadCrumbService`) and entity chips; see {@link deriveAssistantContext}.
 * - **Proposals.** Run / Edit / Discard are published on {@link proposalDecisions$}
 *   and nothing else — executing a write is the backend's confirm round-trip (AB#5550).
 * - **Optional transport capabilities (AB#5621).** Sessions ({@link sessionsSupported},
 *   {@link openSession}, {@link deleteSession}, {@link newThread}), file attachments
 *   ({@link attachments}, {@link draftFiles}) and starter questions ({@link starterQuestions}) are
 *   only offered when the transport implements them; otherwise they are inert.
 * - **Slash commands (AB#5621).** A command of `ASSISTANT_SLASH_COMMANDS` with `expand` is sent as
 *   the prompt it returns; see {@link send}.
 * - **Turns the agent starts itself.** A decision whose outcome carries `followUp` (the agent
 *   continues after a confirmed change) and a turn that still runs after {@link openSession}
 *   (`runningTurn`) stream into the thread like a reply, without a user message; a turn that is
 *   still streaming is finished first. {@link activity} says what the assistant does meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  /** The feature flag. Read it to gate any assistant affordance. */
  readonly enabled = inject(ASSISTANT_ENABLED);

  private readonly transport = inject(ASSISTANT_TRANSPORT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** Only resolved while enabled: a disabled assistant binds nothing. */
  private readonly pageContext: AssistantPageContext | null = null;
  private readonly messages = inject(ASSISTANT_MESSAGES, { optional: true });
  private readonly slashCommands: readonly AssistantSlashCommand[] = inject(ASSISTANT_SLASH_COMMANDS);
  private readonly proposalConfirmation = inject(ASSISTANT_PROPOSAL_CONFIRMATION, { optional: true });
  /** Proposal ids whose Run/Discard is on its way (a second click sends nothing). */
  private readonly decidingProposals = new Set<string>();
  /** Number of Run / Discard requests that wait for the transport. */
  private readonly _deciding = signal(0);
  /** Number of high-risk Runs whose host confirmation (e.g. the typed-name dialog) waits for the person. */
  private readonly _confirming = signal(0);
  /** The streaming turn asked for a reload of the active session when it ends (`resync` event). */
  private resyncAfterTurn = false;
  /** Text of the turn that runs now; offered as Retry when the turn fails retryably. */
  private currentTurnText: string | null = null;

  private readonly _isOpen = signal(false);
  private readonly _draft = signal('');
  private readonly _focusRequest = signal(0);
  private readonly _explicitEntity = signal<AssistantExplainTarget | null>(null);
  private readonly _removedChips = signal<ReadonlySet<string>>(new Set());
  private readonly _thread = signal<AssistantThreadItem[]>([]);
  private readonly _sending = signal(false);
  private readonly _draftFiles = signal<readonly File[]>([]);
  private readonly _starterQuestions = signal<readonly string[]>([]);
  private starterRequest = 0;
  /** Bumped by every thread switch (open session, new chat, loadThread); stale session loads are dropped. */
  private threadGeneration = 0;
  private readonly _routeTick = signal(0);
  private readonly _breadcrumbs = signal<string[]>([]);
  private readonly decisions = new Subject<AssistantProposalDecision>();
  private returnFocusTo: HTMLElement | null = null;
  private pending: Subscription | null = null;
  /** Turns the agent started itself that wait for the running turn to finish (oldest first). */
  private queuedTurns: Observable<AssistantStreamEvent>[] = [];
  private itemCounter = 0;
  /** Bumped by {@link stop}: an async slash-command expansion that resolves later is dropped. */
  private expansionGeneration = 0;

  /** Whether the panel is shown. */
  readonly isOpen = this._isOpen.asReadonly();
  /** Composer text; prefilled by entry points. */
  readonly draft = this._draft.asReadonly();
  /** Bumped whenever an entry point wants the composer focused. */
  readonly focusRequest = this._focusRequest.asReadonly();
  /** The rendered thread. */
  readonly thread = this._thread.asReadonly();
  /** A turn is streaming. */
  readonly sending = this._sending.asReadonly();
  readonly transportStatus = this.transport.status;
  readonly transportMessage = this.transport.statusMessage;
  /** Display name of the conversation's agent (transport `agentName`); `null` = the generic panel title. */
  readonly agentName: Signal<string | null> = this.transport.agentName ?? NO_AGENT_NAME;
  /** The composer may send: the transport is ready and no turn is running. */
  readonly canSend = computed(() => this.transport.status() === 'ready' && !this._sending());

  /** The transport has saved sessions (`sessions` + `loadSession`): the panel shows its chat list. */
  readonly sessionsSupported = !!this.transport.sessions && typeof this.transport.loadSession === 'function';
  /** Saved sessions can be deleted (`deleteSession`). */
  readonly sessionDeleteSupported = this.sessionsSupported && typeof this.transport.deleteSession === 'function';
  /** Saved sessions of the transport (empty without session support). */
  readonly sessions: Signal<readonly AssistantSessionSummary[]> = this.transport.sessions ?? NO_SESSIONS;
  /** The session the next send writes to (`null` = fresh chat or no session support). */
  readonly activeSessionId: Signal<string | null> = this.transport.activeSessionId ?? NO_ACTIVE_SESSION;

  /** Accepted attachments, or `null` when the transport takes no files (no attach UI). */
  readonly attachments: AssistantAttachmentOptions | null = this.transport.attachments ?? null;
  /** Files attached in the composer; sent and cleared with the next turn. */
  readonly draftFiles = this._draftFiles.asReadonly();

  /** Starter questions for an empty thread (see {@link loadStarterQuestions}). */
  readonly starterQuestions = this._starterQuestions.asReadonly();

  /** Context of the current page minus the chips the person removed. */
  readonly contextChips: Signal<AssistantContextChip[]> = computed(() => {
    this._routeTick();
    const removed = this._removedChips();
    return deriveAssistantContext({
      root: this.router.routerState?.snapshot?.root,
      url: this.router.url ?? '',
      breadcrumbs: this._breadcrumbs(),
      areaText: this.pageContext?.areaText() ?? null,
      tabText: this.pageContext?.tabText() ?? null,
      explicitEntity: this._explicitEntity()
    }, this.messages).filter(chip => !removed.has(chip.id));
  });

  /**
   * What the assistant does now, for one state line in the panel: `working` while a turn streams
   * (with the tool it runs, when one is pending), `awaiting-confirmation` while proposals wait for a
   * decision (also while the host's confirmation dialog of a high-risk Run waits for the person: nothing runs
   * then), `done` after a turn ended, `idle` in an empty chat.
   */
  readonly activity: Signal<AssistantActivity> = computed(() => {
    const items = this._thread();
    const openProposals = items.filter(item => item.kind === 'proposal' && item.decision === null).length;
    if (this._confirming() > 0 && !this._sending() && this._deciding() === 0) {
      return { state: 'awaiting-confirmation', step: null, openProposals: Math.max(openProposals, 1) };
    }
    if (this._sending() || this._deciding() > 0) {
      let step: string | null = null;
      for (let index = items.length - 1; index >= 0; index--) {
        const item = items[index];
        if (item.kind === 'user') {
          break;
        }
        if (item.kind === 'tool-call') {
          step = item.call.status === 'Pending' ? item.call.toolName : null;
          break;
        }
      }
      return { state: 'working', step, openProposals };
    }
    if (openProposals > 0) {
      return { state: 'awaiting-confirmation', step: null, openProposals };
    }
    return { state: items.length ? 'done' : 'idle', step: null, openProposals };
  });

  /** Run / Edit / Discard on proposal cards. Only emitted, never executed here. */
  readonly proposalDecisions$: Observable<AssistantProposalDecision> = this.decisions.asObservable();

  constructor() {
    if (!this.enabled) {
      return;
    }
    this.pageContext = inject(ASSISTANT_PAGE_CONTEXT, { optional: true });
    inject(BreadCrumbService).breadCrumbItems.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(items => this._breadcrumbs.set(items.map(item => item.text ?? '').filter(text => text.length > 0)));
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        // An explicit Explain target belongs to the page it was requested on.
        this._explicitEntity.set(null);
        this._routeTick.update(tick => tick + 1);
      });
    this.destroyRef.onDestroy(() => this.pending?.unsubscribe());
  }

  /** Opens the panel (or re-focuses it) with an optional prefill. Returns false while disabled. */
  open(request: AssistantOpenRequest = {}): boolean {
    if (!this.enabled) {
      return false;
    }
    if (!this._isOpen()) {
      const active = document.activeElement;
      this.returnFocusTo = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    if (request.entity) {
      this._explicitEntity.set(request.entity);
      this._removedChips.update(removed => removed.size ? new Set() : removed);
    }
    if (request.prompt !== undefined) {
      this._draft.set(request.prompt);
    }
    this._isOpen.set(true);
    this._focusRequest.update(count => count + 1);
    return true;
  }

  /** "✦ Explain <object>": opens the panel with `/explain <label>` and the object as context chip. */
  requestExplain(target: AssistantExplainTarget): boolean {
    return this.open({ prompt: target.prompt ?? `/explain ${target.label}`, entity: target });
  }

  /** Hides the panel and gives focus back to where it was (the ✦ button if that is gone). */
  close(): void {
    if (!this._isOpen()) {
      return;
    }
    this._isOpen.set(false);
    const target = this.returnFocusTo?.isConnected
      ? this.returnFocusTo
      : document.querySelector<HTMLElement>('[data-assistant-toggle]');
    this.returnFocusTo = null;
    target?.focus();
  }

  /**
   * Forgets an open panel without moving focus — the host calls it when the
   * panel can no longer be shown (tenant left or denied, connection lost), so it
   * does not pop up again later with a stale return-focus target.
   */
  dismiss(): void {
    this._isOpen.set(false);
    this.returnFocusTo = null;
  }

  /** Opens when closed, closes when open. Returns false while disabled. */
  toggle(): boolean {
    if (!this.enabled) {
      return false;
    }
    if (this._isOpen()) {
      this.close();
    } else {
      this.open();
    }
    return true;
  }

  setDraft(text: string): void {
    this._draft.set(text);
  }

  /** Replaces the attached files (ignored while the transport takes no files). */
  setDraftFiles(files: readonly File[]): void {
    if (this.attachments) {
      this._draftFiles.set([...files]);
    }
  }

  /**
   * Asks the transport for its starter questions (the panel calls it when it opens).
   * No-op without `starterQuestions`; a failing source leaves the list empty. Of an observable
   * only the first emitted value counts (it need not complete); one that completes empty yields none.
   */
  loadStarterQuestions(): void {
    const source = this.transport.starterQuestions;
    if (!this.enabled || typeof source !== 'function') {
      return;
    }
    const request = ++this.starterRequest;
    const accept = (questions: readonly string[] | null | undefined): void => {
      if (request === this.starterRequest) {
        this._starterQuestions.set((questions ?? []).filter(q => typeof q === 'string' && q.trim().length > 0));
      }
    };
    try {
      const result = source.call(this.transport);
      if (Array.isArray(result)) {
        accept(result);
      } else if (isObservable(result)) {
        // The first emitted value counts, so a never-completing source (BehaviorSubject, signal stream) works too.
        firstValueFrom(result as Observable<readonly string[]>, { defaultValue: [] as readonly string[] }).then(accept, () => accept([]));
      } else {
        (result as Promise<readonly string[]>).then(accept, () => accept([]));
      }
    } catch {
      accept([]);
    }
  }

  /** Reloads the transport's session list. Resolves false without session support or on failure. */
  async refreshSessions(): Promise<boolean> {
    if (!this.enabled || !this.sessionsSupported || typeof this.transport.refreshSessions !== 'function') {
      return false;
    }
    try {
      await settle(this.transport.refreshSessions());
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Opens a saved session: stops a running turn, asks the transport for the session's thread and
   * shows it. On failure the current thread stays and an error row is added. Resolves whether the
   * session was opened.
   */
  async openSession(id: string): Promise<boolean> {
    if (!this.enabled || !this.sessionsSupported) {
      return false;
    }
    this.detach();
    const generation = ++this.threadGeneration;
    try {
      const items = await settle(this.transport.loadSession!(id));
      if (generation !== this.threadGeneration) {
        // Another session was opened (or a new chat started) meanwhile: that one wins.
        return false;
      }
      this.loadThread(items ?? []);
      const running = typeof this.transport.runningTurn === 'function' ? this.transport.runningTurn() : null;
      if (running) {
        this.followTurn(running);
      }
      return true;
    } catch {
      if (generation === this.threadGeneration) {
        this.append({ kind: 'error', id: this.nextId('error'), text: resolveAssistantMessages(this.messages).sessionLoadFailed });
      }
      return false;
    }
  }

  /**
   * Deletes a saved session; deleting the active one leaves an empty thread. On failure an error
   * row is added. Resolves whether it was deleted.
   */
  async deleteSession(id: string): Promise<boolean> {
    if (!this.enabled || !this.sessionDeleteSupported) {
      return false;
    }
    const wasActive = this.activeSessionId() === id;
    const generation = this.threadGeneration;
    try {
      await settle(this.transport.deleteSession!(id));
    } catch {
      this.append({ kind: 'error', id: this.nextId('error'), text: resolveAssistantMessages(this.messages).sessionDeleteFailed });
      return false;
    }
    // Only clear when the thread still shows the deleted session (no switch while deleting).
    if (wasActive && generation === this.threadGeneration) {
      this.detach();
      this.threadGeneration += 1;
      this._thread.set([]);
    }
    return true;
  }

  /**
   * Starts a fresh chat: stops a running turn, empties the thread and the attached files and tells
   * the transport (`newSession`, when it has one). Works without session support too.
   */
  newThread(options?: AssistantNewSessionOptions): void {
    if (!this.enabled) {
      return;
    }
    this.detach();
    this.threadGeneration += 1;
    this._thread.set([]);
    this._draftFiles.set([]);
    if (options) {
      this.transport.newSession?.(options);
    } else {
      this.transport.newSession?.();
    }
    this.loadStarterQuestions();
  }

  /**
   * Opens the panel on a fresh conversation with `options.agentId` and sends `options.initialPrompt`
   * as its first message (e.g. an onboarding that starts a builder conversation). Returns whether
   * the first message was sent; false while disabled, without a prompt, or when the transport is not
   * ready (the prompt then stays in the composer).
   */
  startSession(options: AssistantNewSessionOptions): boolean {
    if (!this.enabled) {
      return false;
    }
    this.open();
    this.newThread(options);
    const prompt = options.initialPrompt?.trim() ?? '';
    if (!prompt) {
      return false;
    }
    if (!this.canSend()) {
      this._draft.set(prompt);
      return false;
    }
    return this.send(prompt);
  }

  /** Sends the prompt of a retryable error row again (its Retry button). */
  retry(errorItemId: string): boolean {
    const item = this._thread().find(entry => entry.id === errorItemId);
    if (item?.kind !== 'error' || !item.retry) {
      return false;
    }
    const prompt = item.retry;
    if (!this.send(prompt)) {
      return false;
    }
    // The Retry button belongs to the failed turn; once resent it is gone.
    this._thread.update(items => items.map(entry => entry.id === errorItemId && entry.kind === 'error' ? { ...entry, retry: undefined } : entry));
    return true;
  }

  /** "Ask again" of a stale or expired proposal: prefills the composer and focuses it; sends nothing. */
  askAgain(proposal: AssistantProposal): void {
    this.open({ prompt: formatAssistantMessage(resolveAssistantMessages(this.messages).askAgainPrompt, { title: proposal.title }) });
  }

  /** Replaces the thread, e.g. with a conversation the host restored itself. Stops a running turn. */
  loadThread(items: readonly AssistantThreadItem[]): void {
    if (!this.enabled) {
      return;
    }
    this.detach();
    this.threadGeneration += 1;
    this._thread.set([...items]);
  }

  /** Drops a context chip; it stays dropped until its value changes. */
  removeChip(id: string): void {
    this._removedChips.update(removed => new Set(removed).add(id));
  }

  /**
   * Sends one user turn through the transport. Does nothing (returns false) unless
   * the transport is `ready` — the default transport never is.
   *
   * With a transport that takes attachments, `files` (default: {@link draftFiles}) go along and
   * the text may be empty; the attached files are cleared with the draft. Explicitly passed `files`
   * are not checked again against {@link attachments} (`accept`, `maxFiles`, `maxFileSizeBytes`) —
   * the composer validates on pick; a host passing files itself is responsible for them.
   *
   * **Slash commands (AB#5621).** When the text is `<command> [args]` and that command of
   * `ASSISTANT_SLASH_COMMANDS` has `expand`, its result is sent instead and shown as the user turn,
   * with the typed text as `slashCommand` (label in the thread, also on the send request). A
   * promise-returning `expand` makes the turn start once it resolves (the composer is busy and Stop
   * cancels meanwhile); returns true when the expansion started. If `expand` throws, rejects or yields
   * an empty prompt, nothing is sent: an error row is added and the draft (text and files) comes back.
   */
  send(text: string, files?: readonly File[]): boolean {
    const trimmed = text.trim();
    const attached = this.attachments ? [...(files ?? this._draftFiles())] : [];
    if (!this.enabled || (!trimmed && !attached.length) || !this.canSend()) {
      return false;
    }
    const parsed = parseSlashCommand(trimmed);
    const command = parsed ? this.slashCommands.find(c => c.command.toLowerCase() === parsed.word && typeof c.expand === 'function') : undefined;
    if (!parsed || !command) {
      this._draft.set('');
      this._draftFiles.set([]);
      this.startTurn(trimmed, attached);
      return true;
    }

    const restoreDraft = (): void => {
      if (!this._draft()) {
        this._draft.set(text);
      }
      if (this.attachments && !this._draftFiles().length) {
        this._draftFiles.set(attached);
      }
    };
    const fail = (): void => {
      this.append({
        kind: 'error', id: this.nextId('error'),
        text: formatAssistantMessage(resolveAssistantMessages(this.messages).slashCommandFailed, { command: command.command })
      });
      restoreDraft();
    };
    const accept = (prompt: unknown): boolean => {
      const expanded = typeof prompt === 'string' ? prompt.trim() : '';
      if (!expanded) {
        fail();
        return false;
      }
      this.startTurn(expanded, attached, trimmed);
      return true;
    };

    let result: string | Promise<string>;
    try {
      result = command.expand!(command.command, parsed.args);
    } catch {
      fail();
      return false;
    }
    this._draft.set('');
    this._draftFiles.set([]);
    if (typeof result === 'string' || !result || typeof (result as Promise<string>).then !== 'function') {
      return accept(result);
    }
    // Async: busy until the prompt is there; stop() (or a thread switch) drops it.
    const generation = ++this.expansionGeneration;
    this._sending.set(true);
    (result as Promise<string>).then(
      prompt => {
        if (generation === this.expansionGeneration) {
          this._sending.set(false);
          accept(prompt);
        }
      },
      () => {
        if (generation === this.expansionGeneration) {
          this._sending.set(false);
          fail();
        }
      });
    return true;
  }

  /**
   * Leaves the running turn for another chat: the thread no longer streams it, but a transport with
   * `detach` lets the turn go on on the server (the person opened another conversation, not Stop).
   */
  private detach(): void {
    if (this.pending && typeof this.transport.detach === 'function') {
      this.transport.detach();
    }
    this.stop();
  }

  /** Stops the running turn (the composer's stop button), including a pending slash-command expansion. */
  stop(): void {
    this.expansionGeneration += 1;
    this.queuedTurns = [];
    this.pending?.unsubscribe();
    this.finishTurn();
  }

  /**
   * Records a decision on a proposal card and publishes it on
   * {@link proposalDecisions$}. Run and Discard settle the card; Edit leaves it open.
   * Nothing is executed here.
   */
  async decideProposal(kind: AssistantProposalDecisionKind, proposal: AssistantProposal): Promise<void> {
    if (kind === 'edit') {
      // Edit writes nothing: the proposal goes into the composer for the person to change.
      const parameters = proposal.parameters.map(param => `${param.name}: ${param.fullValue ?? param.value}`).join('\n');
      this.open({
        prompt: formatAssistantMessage(resolveAssistantMessages(this.messages).editProposalPrompt, { title: proposal.title, parameters }).trimEnd()
      });
      this.decisions.next({ kind, proposal });
      return;
    }
    const current = this._thread().find(item => item.kind === 'proposal' && item.proposal.id === proposal.id);
    if (this.decidingProposals.has(proposal.id) || (current?.kind === 'proposal' && current.decision !== null)) {
      return;
    }
    this.decidingProposals.add(proposal.id);
    let counted = false;
    try {
      if (kind === 'run' && proposal.risk === 'High' && this.proposalConfirmation) {
        // The dialog waits for the person, not for the agent: the state line says so (AB#10424).
        let confirmed = false;
        this._confirming.update(count => count + 1);
        try {
          confirmed = await this.proposalConfirmation(proposal);
        } catch {
          confirmed = false;
        } finally {
          this._confirming.update(count => count - 1);
        }
        if (!confirmed) {
          return;
        }
      }
      this._deciding.update(count => count + 1);
      counted = true;
      const decide = this.transport.decideProposal;
      this.updateProposal(proposal.id, kind, typeof decide === 'function' ? { status: 'executing' } : undefined);
      this.decisions.next({ kind, proposal });
      if (typeof decide !== 'function') {
        return;
      }
      let outcome: AssistantProposalOutcome | undefined;
      const generation = this.threadGeneration;
      try {
        outcome = await settle(decide.call(this.transport, { kind, proposal }));
      } catch (error: unknown) {
        outcome = { status: 'refused', message: error instanceof Error ? error.message : String(error) };
      }
      const { followUp, ...settled } = outcome ?? { status: 'refused' as const };
      this.updateProposal(proposal.id, kind, settled);
      // The agent goes on by itself: stream its turn, unless another chat was opened meanwhile.
      if (followUp && generation === this.threadGeneration) {
        this.followTurn(followUp);
      }
    } finally {
      this.decidingProposals.delete(proposal.id);
      if (counted) {
        this._deciding.update(count => count - 1);
      }
    }
  }

  private updateProposal(id: string, decision: AssistantProposalDecisionKind, outcome: AssistantProposalOutcome | undefined): void {
    this._thread.update(items => items.map(item => {
      if (item.kind !== 'proposal' || item.proposal.id !== id) {
        return item;
      }
      const updated: AssistantThreadItem = { ...item, decision };
      if (outcome) {
        updated.outcome = outcome;
      }
      return updated;
    }));
  }

  /** Appends the user turn and streams the transport's answer. */
  private startTurn(text: string, attached: File[], slashCommand?: string): void {
    const user: Extract<AssistantThreadItem, { kind: 'user' }> = { kind: 'user', id: this.nextId('user'), text };
    if (attached.length) {
      user.attachments = attached.map(file => ({ name: file.name, size: file.size }));
    }
    if (slashCommand !== undefined) {
      user.slashCommand = slashCommand;
    }
    this.append(user);
    this.currentTurnText = text;
    this._sending.set(true);
    const request: AssistantSendRequest = { text, context: this.contextChips() };
    if (attached.length) {
      request.files = attached;
    }
    if (slashCommand !== undefined) {
      request.slashCommand = slashCommand;
    }
    this.stream(this.transport.send(request));
  }

  /**
   * Streams a turn the agent started itself (no user item). While another turn streams it waits for
   * that one; {@link stop} and a thread switch drop it.
   */
  private followTurn(events: Observable<AssistantStreamEvent>): void {
    if (this.pending) {
      this.queuedTurns.push(events);
      return;
    }
    this.currentTurnText = null;
    this._sending.set(true);
    this.stream(events);
  }

  /** Streams one turn into the thread; only one streams at a time (a stopped one emits nothing more). */
  private stream(events: Observable<AssistantStreamEvent>): void {
    let ended = false;
    const subscription = events.subscribe({
      next: event => this.apply(event),
      error: (error: unknown) => {
        ended = true;
        this.append({ kind: 'error', id: this.nextId('error'), text: error instanceof Error ? error.message : String(error) });
        this.turnEnded();
      },
      complete: () => {
        ended = true;
        this.turnEnded();
      }
    });
    // A turn that ended while subscribing has settled already; only a live one is pending.
    if (!ended) {
      this.pending = subscription;
    }
  }

  /** A turn ended by itself: settle it, then stream the next turn the agent began meanwhile. */
  private turnEnded(): void {
    this.finishTurn();
    if (this.resyncAfterTurn) {
      // The transport missed part of the turn (AB#10472): show the conversation as the server has it.
      this.resyncAfterTurn = false;
      const id = this.activeSessionId();
      if (id && this.sessionsSupported) {
        this.queuedTurns.length = 0;
        void this.openSession(id);
        return;
      }
    }
    const next = this.queuedTurns.shift();
    if (next) {
      this.followTurn(next);
    }
  }

  private apply(event: AssistantStreamEvent): void {
    switch (event.type) {
      case 'message-delta': {
        const id = `assistant:${event.messageId}`;
        const existing = this._thread().find(item => item.id === id);
        if (existing?.kind === 'assistant') {
          this._thread.update(items => items.map(item =>
            item.id === id && item.kind === 'assistant' ? { ...item, markdown: item.markdown + event.text } : item));
        } else {
          this.append({ kind: 'assistant', id, markdown: event.text, streaming: true });
        }
        break;
      }
      case 'message-end':
        this.endMessage(`assistant:${event.messageId}`);
        break;
      case 'tool-call': {
        const id = `tool:${event.call.callId}`;
        if (this._thread().some(item => item.id === id)) {
          this._thread.update(items => items.map(item => item.id === id ? { ...item, call: event.call } as AssistantThreadItem : item));
        } else {
          this.append({ kind: 'tool-call', id, call: event.call });
        }
        break;
      }
      case 'proposal': {
        const id = `proposal:${event.proposal.id}`;
        // A reopened chat already shows the cards of a turn that is still streaming.
        if (!this._thread().some(item => item.id === id)) {
          this.append({ kind: 'proposal', id, proposal: event.proposal, decision: null });
        }
        break;
      }
      case 'resync':
        this.resyncAfterTurn = true;
        break;
      case 'error': {
        const item: AssistantThreadItem = { kind: 'error', id: this.nextId('error'), text: event.message };
        if (event.retryable && this.currentTurnText) {
          item.retry = this.currentTurnText;
        }
        this.append(item);
        break;
      }
    }
  }

  private finishTurn(): void {
    this.pending = null;
    this.currentTurnText = null;
    this._sending.set(false);
    this._thread.update(items => items.map(item =>
      item.kind === 'assistant' && item.streaming ? { ...item, streaming: false } : item));
  }

  private endMessage(id: string): void {
    this._thread.update(items => items.map(item =>
      item.id === id && item.kind === 'assistant' ? { ...item, streaming: false } : item));
  }

  private append(item: AssistantThreadItem): void {
    this._thread.update(items => [...items, item]);
  }

  private nextId(prefix: string): string {
    this.itemCounter += 1;
    return `${prefix}:${this.itemCounter}`;
  }
}

/**
 * Cmd+J (macOS) / Ctrl+J toggles the assistant panel (ui-concept §4.3), also
 * from text fields — it types nothing. Events another handler consumed and
 * IME composition are ignored.
 */
export function assistantHotkey(event: KeyboardEvent): boolean {
  return !event.defaultPrevented && !event.isComposing && event.key?.toLowerCase() === 'j'
    && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}
