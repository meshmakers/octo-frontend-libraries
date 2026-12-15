/**
 * Texts of the toast chrome of the {@link NotificationDisplayService} (the icon-only "show details"
 * button of error and warning toasts). A host sets them with `NotificationDisplayService.setMessages`
 * — plain, or with getters over its current translation (`liveMessages(NOTIFICATION_DISPLAY_MESSAGE_KEYS, t)`),
 * which the service reads whenever it builds a toast, so new toasts follow a language switch.
 * Members without a text keep the English default. Translations: `shared-ui/i18n/<lang>.json`
 * under `MM.SHARED_UI.NOTIFICATION_DISPLAY.*`.
 */
export interface NotificationDisplayMessages {
  showDetails: string;
}

export const DEFAULT_NOTIFICATION_DISPLAY_MESSAGES: NotificationDisplayMessages = {
  showDetails: 'Show details',
};

/** Translation keys of {@link NotificationDisplayMessages} (`MM.SHARED_UI.NOTIFICATION_DISPLAY.*`). */
export const NOTIFICATION_DISPLAY_MESSAGE_KEYS: Readonly<Record<keyof NotificationDisplayMessages, string>> = {
  showDetails: 'MM.SHARED_UI.NOTIFICATION_DISPLAY.showDetails',
};
