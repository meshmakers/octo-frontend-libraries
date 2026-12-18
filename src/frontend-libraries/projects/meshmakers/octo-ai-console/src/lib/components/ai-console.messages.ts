import { computed, inject, InjectionToken, Signal } from '@angular/core';
import { canonicalMmLocale, injectMmHostFormatLocale, injectMmLanguage, injectMmT, interpolateMm, MmTranslate } from '@meshmakers/shared-ui';

/**
 * The locale of the AI console's dates and numbers (AB#11195) as a signal: the host's
 * `MM_FORMAT_LOCALE` (validated), else the host language of `MM_LANGUAGE` when `Intl` accepts it
 * (`Intl.getCanonicalLocales`), else `'en'`. A malformed language never reaches `Intl` unchecked.
 * Injection context only.
 */
export function injectAiConsoleFormatLocale(): Signal<string> {
  const host = injectMmHostFormatLocale();
  const language = injectMmLanguage();
  return computed(() => host() ?? canonicalMmLocale(language()) ?? 'en');
}

/** Namespace of the component texts in `octo-ai-console/i18n/<lang>.json` (AB#10963). */
export const AI_CONSOLE_I18N_PREFIX = 'MM.AI_CONSOLE';

/**
 * English defaults of the texts of the `octo-ai-console` components, grouped by area. Mirrored in
 * `octo-ai-console/i18n/en.json` under `MM.AI_CONSOLE.<AREA>.<member>` (a spec checks it). Parameters use
 * `{{ name }}`; `CONVERSATION_LIST.continue` keeps the `{title}` form of {@link DEFAULT_AGENT_CONVERSATION_LIST_LABELS}.
 * Agent names, tool names, model ids, session ids, tool arguments and agent output are never translated (D12).
 */
export const DEFAULT_AI_CONSOLE_MESSAGES = {
  CHAT_STREAM: {
    assistant: 'Assistant',
    toolBadge: 'tool',
    toolResult: 'Tool result',
    errorBadge: 'error',
    duration: 'Duration',
    tokens: 'Tokens (in/out)',
    cost: 'Cost',
    status: 'Status',
    empty: 'No events yet — the worker hasn\'t emitted anything.',
    workerInitialised: 'Worker initialised — {{ model }}',
    hookStarted: 'Hook started — {{ name }}',
    hookCompleted: 'Hook completed — {{ name }}',
    systemEvent: 'System event',
    systemEventSubtype: 'System event — {{ subtype }}',
    rateLimitEvent: 'Rate-limit event',
    rateLimitStatus: 'Rate-limit {{ status }} ({{ type }})',
    malformedPayload: 'Malformed event payload',
    errorEvent: 'Error event',
    unhandledKind: 'Unhandled kind: {{ kind }}',
    unrecognisedFrame: 'Unrecognised claude frame type: {{ type }}',
  },
  TOOL_CALL: {
    arguments: 'Arguments',
    result: 'Result',
  },
  TOOL_STATUS: {
    Pending: 'Pending',
    Approved: 'Approved',
    Rejected: 'Rejected',
    Succeeded: 'Succeeded',
    Failed: 'Failed',
  },
  APPROVAL: {
    title: 'Approve tool call',
    dismiss: 'Dismiss',
    tool: 'Tool:',
    reason: 'Reason:',
    session: 'Session:',
    payload: 'Payload',
    comment: 'Comment',
    optional: '(optional)',
    commentPlaceholder: 'Why is this approved or rejected?',
    reject: 'Reject',
    approve: 'Approve',
  },
  QUOTA: {
    daily: 'Daily',
    monthly: 'Monthly',
  },
  SESSION_STATUS: {
    Queued: 'Queued',
    Running: 'Running',
    Paused: 'Paused',
    Completed: 'Completed',
    Failed: 'Failed',
    Cancelled: 'Cancelled',
    QuotaBlocked: 'QuotaBlocked',
    RateLimited: 'RateLimited',
  },
  SESSION_LIST: {
    preview: 'Preview',
    cancel: 'Cancel',
    delete: 'Delete',
    cancelSession: 'Cancel session {{ goal }}',
    deleteSession: 'Delete session {{ goal }}',
    empty: 'No sessions yet.',
    tokens: '{{ count }} tok',
    ageSeconds: '{{ count }}s ago',
    ageMinutes: '{{ count }}m ago',
    ageHours: '{{ count }}h ago',
    ageDays: '{{ count }}d ago',
  },
  NEW_APP: {
    title: 'New App',
    dismiss: 'Dismiss',
    template: 'Template',
    parameters: 'Parameters',
    projectName: 'Project name',
    projectNamePlaceholder: 'e.g. customer-list',
    primaryEntity: 'Primary entity (CK type)',
    primaryEntityPlaceholder: 'e.g. Customer',
    generatedGoal: 'Generated Goal',
    generatedGoalHint: '(this is what Claude will see)',
    goalPreviewEmpty: 'Fill in every field above to preview the Goal that will be sent.',
    cancel: 'Cancel',
    submit: 'Create App Session',
  },
  CONVERSATION_LIST: {
    empty: 'No builder conversations yet.',
    continue: 'Continue “{title}” in the builder chat',
    running: 'Working',
    awaiting: 'Waiting for confirmation',
    done: 'Done',
    untitled: 'Conversation',
  },
  SESSION_PROPOSALS: {
    title: 'Open proposals ({{ count }})',
    openBadge: '{{ count }} open',
    loading: 'Loading the proposals of this session…',
    empty: 'No open proposals for this session',
    noAccess: 'You can only decide proposals of your own sessions',
    loadFailed: 'The proposals could not be loaded.',
    retry: 'Retry',
    confirm: 'Confirm',
    reject: 'Reject',
    risk: 'Risk: {{ risk }}',
    riskLow: 'Low',
    riskMedium: 'Medium',
    riskHigh: 'High',
  },
};

type Defaults = typeof DEFAULT_AI_CONSOLE_MESSAGES;

/** The texts of the `octo-ai-console` components, per area. */
export type AiConsoleMessages = { [A in keyof Defaults]: { [M in keyof Defaults[A]]: string } };

/** Host overrides: any area, any member. A defined, non-empty member wins over the translation. */
export type AiConsoleMessageOverrides = { [A in keyof AiConsoleMessages]?: Partial<AiConsoleMessages[A]> };

/**
 * App-wide overrides of the component texts. Optional: without it the components show the host's translation of
 * `MM.AI_CONSOLE.*` (through `MM_TRANSLATE` / `MM_LANGUAGE` of `@meshmakers/shared-ui`), else the English defaults.
 * The members are read at every render, so getters that follow the current language work.
 */
export const AI_CONSOLE_MESSAGES = new InjectionToken<AiConsoleMessageOverrides>('AI_CONSOLE_MESSAGES');

/**
 * The texts in the host language: per member the override, then the host translation of
 * `MM.AI_CONSOLE.<AREA>.<member>`, then the English default.
 */
export function resolveAiConsoleMessages(t: MmTranslate | null, overrides?: AiConsoleMessageOverrides | null): AiConsoleMessages {
  const out: Record<string, Record<string, string>> = {};
  for (const [area, members] of Object.entries(DEFAULT_AI_CONSOLE_MESSAGES) as [string, Record<string, string>][]) {
    const areaOverrides = (overrides as Record<string, Record<string, unknown> | undefined> | null | undefined)?.[area];
    const resolved: Record<string, string> = {};
    for (const [member, text] of Object.entries(members)) {
      const override = areaOverrides?.[member];
      resolved[member] = typeof override === 'string' && override !== ''
        ? override
        : t ? t(`${AI_CONSOLE_I18N_PREFIX}.${area}.${member}`, null, text) : text;
    }
    out[area] = resolved;
  }
  return out as AiConsoleMessages;
}

/**
 * The component texts as a signal that follows a language switch (`MM_LANGUAGE`) without a reload.
 * Injection context only.
 */
export function injectAiConsoleMessages(): Signal<AiConsoleMessages> {
  const t = injectMmT();
  const language = injectMmLanguage();
  const overrides = inject(AI_CONSOLE_MESSAGES, { optional: true });
  return computed(() => {
    language();
    return resolveAiConsoleMessages(t, overrides);
  });
}

/** Fills `{{ name }}` placeholders of a component text. */
export function formatAiConsoleMessage(text: string, params: Readonly<Record<string, string | number>>): string {
  return interpolateMm(text, params);
}
