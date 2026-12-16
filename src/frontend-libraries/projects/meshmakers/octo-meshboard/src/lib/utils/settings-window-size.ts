import type { WindowDimensions, WindowStateService } from '@meshmakers/shared-ui';

/** Window state key of the MeshBoard settings window. */
export const MESHBOARD_SETTINGS_WINDOW_KEY = 'meshboard-settings';
/** Opening size of the MeshBoard settings window on a large screen. */
export const MESHBOARD_SETTINGS_WINDOW_DEFAULT_SIZE: WindowDimensions = { width: 1000, height: 750 };
/** Smallest size the user can resize the settings window to while the viewport has room for it. */
export const MESHBOARD_SETTINGS_WINDOW_MIN_SIZE: WindowDimensions = { width: 850, height: 550 };

/** Size and minimum size of the settings window for `WindowService.open`. */
export interface SettingsWindowSize {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
}

/**
 * Size of the MeshBoard settings window: the stored or default size, clamped to the viewport by
 * `WindowStateService.resolveWindowSize`, and a minimum size that never exceeds that clamped size.
 * Kendo's window renders `minWidth` / `minHeight` as CSS `min-width` / `min-height`, so a fixed minimum
 * of 850 px kept the window wider than a 768 px viewport and pushed Save off-screen. The dialog content
 * scrolls inside the window and its action bar stays at the bottom, so Save is always reachable.
 */
export function meshBoardSettingsWindowSize(windowState: WindowStateService): SettingsWindowSize {
  const size = windowState.resolveWindowSize(MESHBOARD_SETTINGS_WINDOW_KEY, MESHBOARD_SETTINGS_WINDOW_DEFAULT_SIZE);
  return {
    width: size.width,
    height: size.height,
    minWidth: Math.min(MESHBOARD_SETTINGS_WINDOW_MIN_SIZE.width, size.width),
    minHeight: Math.min(MESHBOARD_SETTINGS_WINDOW_MIN_SIZE.height, size.height)
  };
}
