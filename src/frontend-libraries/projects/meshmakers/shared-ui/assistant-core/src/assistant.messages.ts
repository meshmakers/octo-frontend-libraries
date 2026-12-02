import { computed, inject, InjectionToken, Signal } from '@angular/core';
import type { AssistantProposalDecisionKind } from './assistant.models';

/**
 * UI strings of the assistant (`mm-assistant-panel`, composer, thread, proposal card), the
 * context chips and the default "not connected" transport.
 *
 * Provide translations app wide with {@link ASSISTANT_MESSAGES} or per component with the
 * `messages` input (wins over the token). Missing, `undefined` or `null` members keep the English
 * default of {@link DEFAULT_ASSISTANT_MESSAGES}; `{name}` placeholders are filled with
 * {@link formatAssistantMessage}. Slash command descriptions come from `ASSISTANT_SLASH_COMMANDS`.
 */
export interface AssistantMessages {
  // --- Panel ---
  title: string;
  /** Chip in the header while a backend is connected. */
  readsWithYourPermissions: string;
  closeAssistant: string;
  /** `aria-label` of the context chip list. */
  contextLabel: string;
  /** `aria-label` of a chip's remove button; `{label}` = chip label. */
  removeContext: string;
  /** Fallback when the transport gives no status message. */
  notAvailable: string;
  /** Status message of the default transport (no backend). */
  notConnected: string;
  // --- Composer ---
  commandsLabel: string;
  composerLabel: string;
  composerPlaceholder: string;
  send: string;
  stop: string;
  // --- Thread ---
  /** Greeting of an empty chat, next to the waving OctoBot (AB#3444). */
  greeting: string;
  /** Shown next to the thinking OctoBot while a reply streams (AB#3444). */
  thinking: string;
  conversationLabel: string;
  /** Screen-reader prefix of user turns. */
  youPrefix: string;
  /** Screen-reader prefix of assistant turns. */
  assistantPrefix: string;
  /** Screen-reader prefix of error rows. */
  errorPrefix: string;
  /** Screen-reader prefix of the typed slash command shown above its expanded prompt. */
  slashCommandPrefix: string;
  /** Error row when a slash command's `expand` fails; `{command}` = command word. */
  slashCommandFailed: string;
  // --- Proposal card ---
  /** `aria-label` of a proposal card; `{title}` = proposal title. */
  proposalLabel: string;
  proposal: string;
  /** Card header addition for writing proposals (after "Proposal ·"). */
  writesToTenant: string;
  tool: string;
  runsAfterConfirm: string;
  run: string;
  edit: string;
  discard: string;
  runRequested: string;
  editRequested: string;
  discarded: string;
  /** Card status while the transport executes or rejects the proposal. */
  proposalExecuting: string;
  /** Card status after the change was made. */
  proposalExecuted: string;
  /** Card status after a refusal (the reason follows). */
  proposalRefused: string;
  /** Link to the audit record of an executed change. */
  auditRecord: string;
  /** Button of a stale or expired proposal; prefills the composer. */
  askAgain: string;
  /** Composer prefill of "Ask again"; `{title}` = proposal title. */
  askAgainPrompt: string;
  /** Composer prefill of "Edit"; `{title}` = proposal title, `{parameters}` = `name: value` lines. */
  editProposalPrompt: string;
  /** Retry button of an error row whose turn can be sent again. */
  retry: string;
  // --- Context chips ---
  /** `{tenant}` = tenant id. */
  contextTenant: string;
  /** `{page}` = page label. */
  contextPage: string;
  // --- Sessions (only with a transport that has sessions) ---
  /** Header icon button that opens the list of saved chats (tooltip + `aria-label`). */
  sessions: string;
  /** Header icon button that starts a fresh chat (tooltip + `aria-label`). */
  newChat: string;
  /** `aria-label` of the saved chats list. */
  sessionsLabel: string;
  /** Shown when there are no saved chats. */
  noSessions: string;
  /** Leaves the chat list without opening a chat. */
  backToChat: string;
  /** `aria-label` of a chat's delete button; `{title}` = chat title. */
  deleteSession: string;
  /** Inline confirmation; `{title}` = chat title. */
  deleteSessionConfirm: string;
  /** Confirms the deletion. */
  delete: string;
  cancel: string;
  /** Error row when a saved chat cannot be opened. */
  sessionLoadFailed: string;
  /** Error row when a saved chat cannot be deleted. */
  sessionDeleteFailed: string;
  // --- Attachments (only with a transport that accepts files) ---
  /** `aria-label` / tooltip of the attach button. */
  attachFile: string;
  /** `aria-label` of the attached files list. */
  attachmentsLabel: string;
  /** `aria-label` of an attachment's remove button; `{name}` = file name. */
  removeAttachment: string;
  /** `{name}` = file name. */
  attachmentWrongType: string;
  /** `{name}` = file name, `{max}` = size limit (e.g. "10 MB"). */
  attachmentTooLarge: string;
  /** `{max}` = most files per message. */
  attachmentTooMany: string;
  // --- Starter questions (only with a transport that provides them) ---
  /** Heading above the starter questions of an empty chat. */
  startersTitle: string;
  // --- Resizing ---
  /** `aria-label` / tooltip of the panel's resize handle. */
  resizePanel: string;
  // --- State line (what the assistant does now) ---
  /** `aria-label` of the state line above the composer. */
  activityLabel: string;
  /** A turn streams and no tool runs. */
  activityWorking: string;
  /** A turn streams and runs a tool; `{step}` = the tool's name in words. */
  activityWorkingStep: string;
  /** Proposals wait for Run or Discard; `{count}` = how many. */
  activityAwaiting: string;
  /** The last turn ended and nothing waits. */
  activityDone: string;
  /** Badge of a saved chat whose proposals wait for a decision. */
  sessionAwaiting: string;
}

export const DEFAULT_ASSISTANT_MESSAGES: AssistantMessages = {
  title: 'Assistant',
  readsWithYourPermissions: 'Reads with your permissions',
  closeAssistant: 'Close assistant',
  contextLabel: 'Context sent with your message',
  removeContext: 'Remove context {label}',
  notAvailable: 'Assistant not available',
  notConnected: 'Assistant backend not available yet',
  commandsLabel: 'Commands',
  composerLabel: 'Message the assistant',
  composerPlaceholder: 'Ask something or type / for commands…',
  send: 'Send',
  stop: 'Stop',
  greeting: 'Hi! How can I help?',
  thinking: 'Thinking…',
  conversationLabel: 'Conversation',
  youPrefix: 'You: ',
  assistantPrefix: 'Assistant: ',
  errorPrefix: 'Error: ',
  slashCommandPrefix: 'Command: ',
  slashCommandFailed: 'The command {command} could not be run.',
  proposalLabel: 'Proposal: {title}',
  proposal: 'Proposal',
  writesToTenant: 'writes to the tenant',
  tool: 'Tool',
  runsAfterConfirm: 'runs only after you confirm',
  run: 'Run',
  edit: 'Edit',
  discard: 'Discard',
  runRequested: 'Run requested',
  editRequested: 'Edit requested',
  discarded: 'Discarded',
  proposalExecuting: 'Running…',
  proposalExecuted: 'Done',
  proposalRefused: 'Not done',
  auditRecord: 'Audit record',
  askAgain: 'Ask again',
  askAgainPrompt: 'Please propose this again with the current data: {title}',
  editProposalPrompt: 'Change this proposal before running it: {title}\n{parameters}',
  retry: 'Retry',
  contextTenant: 'Tenant: {tenant}',
  contextPage: 'Page: {page}',
  sessions: 'Chats',
  newChat: 'New chat',
  sessionsLabel: 'Saved chats',
  noSessions: 'No saved chats yet',
  backToChat: 'Back to the chat',
  deleteSession: 'Delete chat {title}',
  deleteSessionConfirm: 'Delete “{title}”?',
  delete: 'Delete',
  cancel: 'Cancel',
  sessionLoadFailed: 'The chat could not be opened.',
  sessionDeleteFailed: 'The chat could not be deleted.',
  attachFile: 'Attach file',
  attachmentsLabel: 'Attached files',
  removeAttachment: 'Remove attachment {name}',
  attachmentWrongType: '{name} is not an accepted file type.',
  attachmentTooLarge: '{name} is larger than {max}.',
  attachmentTooMany: 'At most {max} file(s) per message.',
  startersTitle: 'Try asking',
  resizePanel: 'Resize assistant panel',
  activityLabel: 'Assistant state',
  activityWorking: 'Working…',
  activityWorkingStep: 'Working: {step}…',
  activityAwaiting: 'Waiting for your confirmation ({count})',
  activityDone: 'Done',
  sessionAwaiting: 'Waiting for confirmation',
};

/** App-wide translations of the assistant (partial). */
export const ASSISTANT_MESSAGES = new InjectionToken<Partial<AssistantMessages>>('ASSISTANT_MESSAGES');

/** Merges overrides over {@link DEFAULT_ASSISTANT_MESSAGES}, later sources winning; null/undefined members are ignored. */
export function resolveAssistantMessages(...overrides: (Partial<AssistantMessages> | null | undefined)[]): AssistantMessages {
  const resolved: AssistantMessages = { ...DEFAULT_ASSISTANT_MESSAGES };
  for (const messages of overrides) {
    if (!messages) {
      continue;
    }
    for (const key of Object.keys(messages) as (keyof AssistantMessages)[]) {
      const value = messages[key];
      if (value !== undefined && value !== null) {
        resolved[key] = value;
      }
    }
  }
  return resolved;
}

/** Replaces `{name}` placeholders; unknown placeholders stay as they are. */
export function formatAssistantMessage(message: string, values: Record<string, string | number>): string {
  return message.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
}

/** The settled label of a proposal decision. */
export function proposalDecisionLabel(kind: AssistantProposalDecisionKind, messages: AssistantMessages): string {
  switch (kind) {
    case 'run': return messages.runRequested;
    case 'edit': return messages.editRequested;
    case 'discard': return messages.discarded;
  }
}

/**
 * {@link ASSISTANT_MESSAGES} merged with a component input (the input wins).
 * Call it in an injection context.
 * @internal
 */
export function assistantMessages(input: Signal<Partial<AssistantMessages> | null | undefined>): Signal<AssistantMessages> {
  const injected = inject(ASSISTANT_MESSAGES, { optional: true });
  return computed(() => resolveAssistantMessages(injected, input()));
}

/** A tool name in words for the state line: `deploy_pipeline` → `deploy pipeline`. */
export function assistantStepText(toolName: string): string {
  return toolName.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
}
