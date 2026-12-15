import { Injectable, signal } from '@angular/core';
import { DesignerMode } from './designer-state.service';
import { injectProcessDiagramTexts } from '../../texts/process-diagram-texts';

export const DESIGNER_KEYBOARD_I18N_AREA = 'DESIGNER_KEYBOARD';

/**
 * English defaults of the keyboard shortcut help texts (mirrored in i18n/en.json): the descriptions of the default
 * shortcuts and the category headers of {@link DesignerKeyboardService.getHelpText}.
 */
export const DEFAULT_DESIGNER_KEYBOARD_MESSAGES = {
  helpTitle: 'Keyboard Shortcuts:',
  selectMode: 'Select mode',
  panMode: 'Pan mode',
  connectMode: 'Connect mode',
  deleteSelected: 'Delete selected',
  undo: 'Undo',
  redo: 'Redo',
  selectAll: 'Select all',
  save: 'Save',
  copy: 'Copy',
  paste: 'Paste',
  groupSelected: 'Group selected',
  ungroupSelected: 'Ungroup selected',
  toggleLeftPanel: 'Toggle left panel',
  toggleRightPanel: 'Toggle right panel',
  toggleElementsPanel: 'Toggle Elements panel',
  toggleSymbolsPanel: 'Toggle Symbols panel',
  togglePropertiesPanel: 'Toggle Properties panel',
  toggleExposuresPanel: 'Toggle Exposures panel',
  toggleAnimationsPanel: 'Toggle Animations panel',
  toggleSimulationPanel: 'Toggle Simulation panel',
  resetPanelLayout: 'Reset panel layout',
  clearSelectionCloseMenu: 'Clear selection / Close menu',
  moveUp: 'Move up',
  moveDown: 'Move down',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  moveUpLarge: 'Move up (large)',
  moveDownLarge: 'Move down (large)',
  moveLeftLarge: 'Move left (large)',
  moveRightLarge: 'Move right (large)',
  bringToFront: 'Bring to front',
  bringForward: 'Bring forward',
  sendBackward: 'Send backward',
  sendToBack: 'Send to back',
  categoryMode: 'Mode',
  categoryDelete: 'Delete',
  categoryUndo: 'Undo',
  categoryRedo: 'Redo',
  categorySelect: 'Select',
  categorySave: 'Save',
  categoryCopy: 'Copy',
  categoryPaste: 'Paste',
  categoryGroup: 'Group',
  categoryUngroup: 'Ungroup',
  categoryToggle: 'Toggle',
  categoryReset: 'Reset',
  categoryEscape: 'Escape',
  categoryNudge: 'Nudge',
  categoryBring: 'Bring',
  categorySend: 'Send'
};

type DesignerKeyboardMessages = typeof DEFAULT_DESIGNER_KEYBOARD_MESSAGES;

/** Text member of the description of each default shortcut id (resolved when the shortcut is read). */
const DEFAULT_SHORTCUT_DESCRIPTIONS: Readonly<Record<string, keyof DesignerKeyboardMessages>> = {
  'mode-select': 'selectMode',
  'mode-pan': 'panMode',
  'mode-connect': 'connectMode',
  'delete': 'deleteSelected',
  'delete-backspace': 'deleteSelected',
  'undo': 'undo',
  'redo': 'redo',
  'select-all': 'selectAll',
  'save': 'save',
  'copy': 'copy',
  'paste': 'paste',
  'group': 'groupSelected',
  'ungroup': 'ungroupSelected',
  'toggle-left-panel': 'toggleLeftPanel',
  'toggle-right-panel': 'toggleRightPanel',
  'toggle-panel-elements': 'toggleElementsPanel',
  'toggle-panel-symbols': 'toggleSymbolsPanel',
  'toggle-panel-properties': 'togglePropertiesPanel',
  'toggle-panel-transform': 'toggleExposuresPanel',
  'toggle-panel-animations': 'toggleAnimationsPanel',
  'toggle-panel-simulation': 'toggleSimulationPanel',
  'reset-layout': 'resetPanelLayout',
  'escape': 'clearSelectionCloseMenu',
  'nudge-up': 'moveUp',
  'nudge-down': 'moveDown',
  'nudge-left': 'moveLeft',
  'nudge-right': 'moveRight',
  'nudge-up-large': 'moveUpLarge',
  'nudge-down-large': 'moveDownLarge',
  'nudge-left-large': 'moveLeftLarge',
  'nudge-right-large': 'moveRightLarge',
  'bring-to-front': 'bringToFront',
  'bring-forward': 'bringForward',
  'send-backward': 'sendBackward',
  'send-to-back': 'sendToBack'
};

/** Text member of the help-text header of each shortcut category (the id prefix of a shortcut). */
const CATEGORY_MEMBERS: Readonly<Record<string, keyof DesignerKeyboardMessages>> = {
  mode: 'categoryMode',
  delete: 'categoryDelete',
  undo: 'categoryUndo',
  redo: 'categoryRedo',
  select: 'categorySelect',
  save: 'categorySave',
  copy: 'categoryCopy',
  paste: 'categoryPaste',
  group: 'categoryGroup',
  ungroup: 'categoryUngroup',
  toggle: 'categoryToggle',
  reset: 'categoryReset',
  escape: 'categoryEscape',
  nudge: 'categoryNudge',
  bring: 'categoryBring',
  send: 'categorySend'
};

/**
 * Modifier keys state
 */
export interface ModifierKeys {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
}

/**
 * Keyboard shortcut definition
 */
export interface KeyboardShortcut {
  /** Unique identifier for the action */
  id: string;
  /** Key code (e.g., 'Delete', 'a', 'g') */
  key: string;
  /** Required modifier keys */
  modifiers?: Partial<ModifierKeys>;
  /**
   * Description for help/documentation. The default shortcuts leave it empty and get the description in the host
   * language when they are read ({@link DesignerKeyboardService.getShortcut}, `getAllShortcuts`, ...).
   */
  description?: string;
  /** Whether the shortcut is currently enabled */
  enabled?: boolean;
  /** Whether to prevent default browser behavior */
  preventDefault?: boolean;
}

/**
 * Result of keyboard event processing
 */
export interface KeyboardActionResult {
  /** ID of the triggered action (or null if none) */
  actionId: string | null;
  /** Whether the event was handled */
  handled: boolean;
  /** Whether default should be prevented */
  preventDefault: boolean;
}

/**
 * Designer Keyboard Service
 *
 * Handles keyboard shortcut registration and event processing.
 *
 * Follows Single Responsibility Principle - only handles keyboard logic.
 *
 * Usage:
 * ```typescript
 * private readonly keyboardService = inject(DesignerKeyboardService);
 *
 * // Register custom shortcuts
 * ngOnInit(): void {
 *   this.keyboardService.registerShortcut({
 *     id: 'customAction',
 *     key: 'k',
 *     modifiers: { ctrl: true },
 *     description: myTexts().customAction // a text of the host, in its language
 *   });
 * }
 *
 * // Process keyboard events
 * onKeyDown(event: KeyboardEvent): void {
 *   const result = this.keyboardService.processKeyEvent(event);
 *   if (result.handled) {
 *     this.executeAction(result.actionId);
 *   }
 * }
 * ```
 */
@Injectable()
export class DesignerKeyboardService {

  // ============================================================================
  // State
  // ============================================================================

  private readonly _shortcuts = signal<Map<string, KeyboardShortcut>>(new Map());
  private readonly _modifierKeys = signal<ModifierKeys>({
    ctrl: false,
    shift: false,
    alt: false,
    meta: false
  });

  /** Current modifier keys state */
  readonly modifierKeys = this._modifierKeys.asReadonly();

  /** Shortcut descriptions and help headers in the host language (signal). */
  readonly texts = injectProcessDiagramTexts(DESIGNER_KEYBOARD_I18N_AREA, DEFAULT_DESIGNER_KEYBOARD_MESSAGES);

  // ============================================================================
  // Initialization
  // ============================================================================

  constructor() {
    this.registerDefaultShortcuts();
  }

  /**
   * Register default keyboard shortcuts. Their descriptions are not stored: they are resolved in the host language
   * when a shortcut is read (see {@link withDescription}).
   */
  private registerDefaultShortcuts(): void {
    const defaults: KeyboardShortcut[] = [
      // Mode shortcuts
      { id: 'mode-select', key: 'v' },
      { id: 'mode-pan', key: 'h' },
      { id: 'mode-connect', key: 'c' },

      // Delete
      { id: 'delete', key: 'Delete', preventDefault: true },
      { id: 'delete-backspace', key: 'Backspace', preventDefault: true },

      // Undo/Redo
      { id: 'undo', key: 'z', modifiers: { ctrl: true }, preventDefault: true },
      { id: 'redo', key: 'z', modifiers: { ctrl: true, shift: true }, preventDefault: true },

      // Select all
      { id: 'select-all', key: 'a', modifiers: { ctrl: true }, preventDefault: true },

      // Save
      { id: 'save', key: 's', modifiers: { ctrl: true }, preventDefault: true },

      // Copy/Paste
      { id: 'copy', key: 'c', modifiers: { ctrl: true }, preventDefault: true },
      { id: 'paste', key: 'v', modifiers: { ctrl: true }, preventDefault: true },

      // Group/Ungroup
      { id: 'group', key: 'g', modifiers: { ctrl: true }, preventDefault: true },
      { id: 'ungroup', key: 'g', modifiers: { ctrl: true, shift: true }, preventDefault: true },

      // Panel toggles (legacy layout)
      { id: 'toggle-left-panel', key: '1', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-right-panel', key: '2', modifiers: { alt: true }, preventDefault: true },

      // Panel toggles (dockview layout)
      { id: 'toggle-panel-elements', key: '1', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-panel-symbols', key: '2', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-panel-properties', key: '3', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-panel-transform', key: '4', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-panel-animations', key: '5', modifiers: { alt: true }, preventDefault: true },
      { id: 'toggle-panel-simulation', key: '6', modifiers: { alt: true }, preventDefault: true },

      // Reset layout (dockview)
      { id: 'reset-layout', key: '0', modifiers: { alt: true }, preventDefault: true },

      // Escape
      { id: 'escape', key: 'Escape' },

      // Arrow keys for nudging
      { id: 'nudge-up', key: 'ArrowUp' },
      { id: 'nudge-down', key: 'ArrowDown' },
      { id: 'nudge-left', key: 'ArrowLeft' },
      { id: 'nudge-right', key: 'ArrowRight' },

      // Arrow keys with shift for larger nudge
      { id: 'nudge-up-large', key: 'ArrowUp', modifiers: { shift: true } },
      { id: 'nudge-down-large', key: 'ArrowDown', modifiers: { shift: true } },
      { id: 'nudge-left-large', key: 'ArrowLeft', modifiers: { shift: true } },
      { id: 'nudge-right-large', key: 'ArrowRight', modifiers: { shift: true } },

      // Z-Order
      { id: 'bring-to-front', key: ']', modifiers: { ctrl: true, shift: true }, preventDefault: true },
      { id: 'bring-forward', key: ']', modifiers: { ctrl: true }, preventDefault: true },
      { id: 'send-backward', key: '[', modifiers: { ctrl: true }, preventDefault: true },
      { id: 'send-to-back', key: '[', modifiers: { ctrl: true, shift: true }, preventDefault: true }
    ];

    for (const shortcut of defaults) {
      this.registerShortcut(shortcut);
    }
  }

  // ============================================================================
  // Shortcut Registration
  // ============================================================================

  /**
   * Register a keyboard shortcut.
   *
   * @param shortcut Shortcut definition
   */
  registerShortcut(shortcut: KeyboardShortcut): void {
    this._shortcuts.update(map => {
      const newMap = new Map(map);
      newMap.set(shortcut.id, {
        ...shortcut,
        enabled: shortcut.enabled ?? true,
        preventDefault: shortcut.preventDefault ?? false
      });
      return newMap;
    });
  }

  /**
   * Unregister a keyboard shortcut.
   *
   * @param id Shortcut ID to remove
   */
  unregisterShortcut(id: string): void {
    this._shortcuts.update(map => {
      const newMap = new Map(map);
      newMap.delete(id);
      return newMap;
    });
  }

  /**
   * Enable or disable a shortcut.
   *
   * @param id Shortcut ID
   * @param enabled Whether to enable
   */
  setShortcutEnabled(id: string, enabled: boolean): void {
    this._shortcuts.update(map => {
      const shortcut = map.get(id);
      if (shortcut) {
        const newMap = new Map(map);
        newMap.set(id, { ...shortcut, enabled });
        return newMap;
      }
      return map;
    });
  }

  /**
   * Get a registered shortcut by ID.
   *
   * @param id Shortcut ID
   * @returns Shortcut or undefined
   */
  getShortcut(id: string): KeyboardShortcut | undefined {
    const shortcut = this._shortcuts().get(id);
    return shortcut ? this.withDescription(shortcut) : undefined;
  }

  /**
   * Get all registered shortcuts.
   */
  getAllShortcuts(): KeyboardShortcut[] {
    return Array.from(this._shortcuts().values(), shortcut => this.withDescription(shortcut));
  }

  /**
   * A shortcut with its description: a description given at registration wins, a default shortcut gets its
   * description in the current host language.
   */
  private withDescription(shortcut: KeyboardShortcut): KeyboardShortcut {
    if (shortcut.description !== undefined) {
      return shortcut;
    }
    const member = DEFAULT_SHORTCUT_DESCRIPTIONS[shortcut.id];
    return member ? { ...shortcut, description: this.texts()[member] } : shortcut;
  }

  /** The help-text header of a shortcut category in the host language; an unknown category is capitalised. */
  private categoryTitle(category: string): string {
    const member = CATEGORY_MEMBERS[category];
    return member ? this.texts()[member] : category.charAt(0).toUpperCase() + category.slice(1);
  }

  /**
   * Get shortcuts grouped by category (based on ID prefix).
   */
  getShortcutsByCategory(): Map<string, KeyboardShortcut[]> {
    const categories = new Map<string, KeyboardShortcut[]>();

    for (const shortcut of this.getAllShortcuts()) {
      const category = shortcut.id.split('-')[0];
      const list = categories.get(category) ?? [];
      list.push(shortcut);
      categories.set(category, list);
    }

    return categories;
  }

  // ============================================================================
  // Event Processing
  // ============================================================================

  /**
   * Process a keyboard event and return the matching action.
   *
   * @param event Keyboard event
   * @returns Action result
   */
  processKeyEvent(event: KeyboardEvent): KeyboardActionResult {
    // Update modifier state
    this.updateModifierKeys(event);

    // Find matching shortcut
    const shortcut = this.findMatchingShortcut(event);

    if (shortcut && shortcut.enabled) {
      return {
        actionId: shortcut.id,
        handled: true,
        preventDefault: shortcut.preventDefault ?? false
      };
    }

    return {
      actionId: null,
      handled: false,
      preventDefault: false
    };
  }

  /**
   * Find a shortcut matching the keyboard event.
   *
   * @param event Keyboard event
   * @returns Matching shortcut or undefined
   */
  findMatchingShortcut(event: KeyboardEvent): KeyboardShortcut | undefined {
    const modifiers = this.getModifiersFromEvent(event);

    // Sort shortcuts by specificity (more modifiers = more specific)
    const shortcuts = Array.from(this._shortcuts().values())
      .filter(s => s.enabled !== false)
      .sort((a, b) => {
        const aModCount = this.countModifiers(a.modifiers);
        const bModCount = this.countModifiers(b.modifiers);
        return bModCount - aModCount; // More modifiers first
      });

    for (const shortcut of shortcuts) {
      if (this.matchesShortcut(event, shortcut, modifiers)) {
        return shortcut;
      }
    }

    return undefined;
  }

  /**
   * Check if a keyboard event matches a shortcut.
   *
   * @param event Keyboard event
   * @param shortcut Shortcut to check
   * @param modifiers Current modifier state
   * @returns True if matches
   */
  private matchesShortcut(
    event: KeyboardEvent,
    shortcut: KeyboardShortcut,
    modifiers: ModifierKeys
  ): boolean {
    // Check key match (case-insensitive for letters)
    const eventKey = event.key.toLowerCase();
    const shortcutKey = shortcut.key.toLowerCase();

    if (eventKey !== shortcutKey && event.key !== shortcut.key) {
      return false;
    }

    // Check modifiers
    const requiredMods = shortcut.modifiers ?? {};

    const ctrlMatch = (requiredMods.ctrl ?? false) === (modifiers.ctrl || modifiers.meta);
    const shiftMatch = (requiredMods.shift ?? false) === modifiers.shift;
    const altMatch = (requiredMods.alt ?? false) === modifiers.alt;

    return ctrlMatch && shiftMatch && altMatch;
  }

  /**
   * Get modifier keys from event.
   */
  private getModifiersFromEvent(event: KeyboardEvent): ModifierKeys {
    return {
      ctrl: event.ctrlKey,
      shift: event.shiftKey,
      alt: event.altKey,
      meta: event.metaKey
    };
  }

  /**
   * Count the number of required modifiers.
   */
  private countModifiers(modifiers?: Partial<ModifierKeys>): number {
    if (!modifiers) return 0;
    let count = 0;
    if (modifiers.ctrl) count++;
    if (modifiers.shift) count++;
    if (modifiers.alt) count++;
    if (modifiers.meta) count++;
    return count;
  }

  /**
   * Update modifier keys state from event.
   */
  private updateModifierKeys(event: KeyboardEvent): void {
    this._modifierKeys.set(this.getModifiersFromEvent(event));
  }

  // ============================================================================
  // Mode Detection
  // ============================================================================

  /**
   * Get the mode that should be activated based on key.
   *
   * @param event Keyboard event
   * @returns Mode or null if not a mode key
   */
  getModeFromKey(event: KeyboardEvent): DesignerMode | null {
    // Only process mode keys without modifiers
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return null;
    }

    const key = event.key.toLowerCase();

    switch (key) {
      case 'v': return 'select';
      case 'h': return 'pan';
      case 'c': return 'connect';
      default: return null;
    }
  }

  /**
   * Check if the event is a nudge action.
   *
   * @param event Keyboard event
   * @returns Nudge direction or null
   */
  getNudgeDirection(event: KeyboardEvent): 'up' | 'down' | 'left' | 'right' | null {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return null;
    }

    switch (event.key) {
      case 'ArrowUp': return 'up';
      case 'ArrowDown': return 'down';
      case 'ArrowLeft': return 'left';
      case 'ArrowRight': return 'right';
      default: return null;
    }
  }

  /**
   * Get nudge amount based on shift key.
   *
   * @param event Keyboard event
   * @param gridSize Current grid size
   * @returns Nudge amount in pixels
   */
  getNudgeAmount(event: KeyboardEvent, gridSize = 1): number {
    // Large nudge with shift (10x or grid size)
    if (event.shiftKey) {
      return Math.max(gridSize, 10);
    }
    // Small nudge (1px or 1 grid unit)
    return Math.max(1, gridSize / 10);
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Format a shortcut for display.
   *
   * @param shortcut Shortcut to format
   * @returns Formatted string (e.g., "Ctrl+G")
   */
  formatShortcut(shortcut: KeyboardShortcut): string {
    const parts: string[] = [];

    if (shortcut.modifiers?.ctrl) parts.push('Ctrl');
    if (shortcut.modifiers?.shift) parts.push('Shift');
    if (shortcut.modifiers?.alt) parts.push('Alt');
    if (shortcut.modifiers?.meta) parts.push('⌘');

    // Format key name
    let keyName = shortcut.key;
    if (keyName.length === 1) {
      keyName = keyName.toUpperCase();
    } else if (keyName.startsWith('Arrow')) {
      keyName = keyName.replace('Arrow', '');
    }

    parts.push(keyName);

    return parts.join('+');
  }

  /**
   * Check if an event should be ignored (e.g., when typing in input).
   *
   * @param event Keyboard event
   * @returns True if event should be ignored
   */
  shouldIgnoreEvent(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement;

    // Ignore events from input elements
    if (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable) {
      // Allow escape and some Ctrl shortcuts in inputs
      if (event.key === 'Escape') return false;
      if ((event.ctrlKey || event.metaKey) && ['s', 'z'].includes(event.key.toLowerCase())) {
        return false;
      }
      return true;
    }

    return false;
  }

  /**
   * Get help text for all shortcuts.
   */
  getHelpText(): string {
    const lines: string[] = [this.texts().helpTitle, ''];

    const categories = this.getShortcutsByCategory();
    for (const [category, shortcuts] of categories) {
      lines.push(`${this.categoryTitle(category)}:`);
      for (const shortcut of shortcuts) {
        if (shortcut.enabled !== false) {
          lines.push(`  ${this.formatShortcut(shortcut).padEnd(20)} ${shortcut.description ?? ''}`);
        }
      }
      lines.push('');
    }

    return lines.join('\n');
  }
}
