import type { WindowRef } from '@progress/kendo-angular-dialog';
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

/**
 * Modal behavior of the settings window, remembering only a size the user dragged.
 * `WindowStateService` saves the size on every close, also one that was merely clamped to a small viewport;
 * the window would then stay small on a large screen. A dimension that still has its opening value therefore
 * goes back to the size stored before (or to the default).
 * Workaround for this one window; remove it once AB#11173 fixes `WindowStateService` for every dialog.
 */
export function applySettingsWindowBehavior(
  windowState: WindowStateService, windowRef: WindowRef, opened: WindowDimensions
): void {
  const stored = windowState.getDimensions(MESHBOARD_SETTINGS_WINDOW_KEY);
  windowState.applyModalBehavior(MESHBOARD_SETTINGS_WINDOW_KEY, windowRef);

  // Subscribed after applyModalBehavior, so this runs after its save.
  const keepDraggedSizeOnly = (): void => {
    const saved = windowState.getDimensions(MESHBOARD_SETTINGS_WINDOW_KEY);
    if (!saved) {
      return;
    }
    const before = stored ?? MESHBOARD_SETTINGS_WINDOW_DEFAULT_SIZE;
    windowState.saveDimensions(MESHBOARD_SETTINGS_WINDOW_KEY, {
      width: saved.width === opened.width ? before.width : saved.width,
      height: saved.height === opened.height ? before.height : saved.height
    });
  };
  windowRef.result.subscribe({ next: keepDraggedSizeOnly, error: keepDraggedSizeOnly });
}
