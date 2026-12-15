import { Injectable } from '@angular/core';
import { SerializedDockview } from 'dockview-core';
import { formatProcessDiagramText, injectProcessDiagramTexts } from '../../texts/process-diagram-texts';

export const DESIGNER_LAYOUT_I18N_AREA = 'DESIGNER_LAYOUT';

/** English defaults of the dockview panel titles of the designer (mirrored in i18n/en.json). */
export const DEFAULT_DESIGNER_LAYOUT_MESSAGES = {
  elements: 'Elements',
  primitives: 'Primitives',
  symbols: 'Symbols',
  properties: 'Properties',
  exposures: 'Exposures',
  exposuresWithCount: 'Exposures ({count})',
  animations: 'Animations',
  animationsWithCount: 'Animations ({count})',
  simulation: 'Simulation',
  settings: 'Settings',
  styles: 'Styles'
};

type DesignerLayoutMessages = typeof DEFAULT_DESIGNER_LAYOUT_MESSAGES;

/** Text member of the title of each dockview panel id (the id is stable, the title follows the language). */
const PANEL_TITLE_MEMBERS: Readonly<Record<string, keyof DesignerLayoutMessages>> = {
  elements: 'elements',
  primitives: 'primitives',
  symbols: 'symbols',
  properties: 'properties',
  transform: 'exposures',
  animations: 'animations',
  simulation: 'simulation',
  settings: 'settings',
  styles: 'styles'
};

/**
 * Configuration for a dockable panel in the Process Designer
 */
export interface DesignerPanelConfig {
  /** Unique panel identifier */
  id: string;
  /** Display title shown in tab header */
  title: string;
  /** Component identifier for dockview */
  component: string;
  /** Whether panel is visible by default */
  visible: boolean;
  /** Floating window configuration (if floating) */
  floating?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

/**
 * Available panel types in the Process Designer
 */
export type DesignerPanelType =
  | 'elements'
  | 'symbols'
  | 'properties'
  | 'transform'
  | 'animations'
  | 'simulation'
  | 'canvas';

/**
 * Service for managing Process Designer dockview layouts.
 *
 * Handles:
 * - Default panel configuration
 * - Layout persistence per user (localStorage)
 * - Layout reset functionality
 *
 * @example
 * ```typescript
 * const layoutService = inject(DesignerLayoutService);
 *
 * // Save current layout
 * const layout = dockviewApi.toJSON();
 * layoutService.saveLayout(layout, userId);
 *
 * // Load saved layout
 * const savedLayout = layoutService.loadLayout(userId);
 * if (savedLayout) {
 *   dockviewApi.fromJSON(savedLayout);
 * }
 * ```
 */
@Injectable({ providedIn: 'root' })
export class DesignerLayoutService {
  private readonly LAYOUT_STORAGE_KEY = 'process-designer-layout-v1';
  private readonly SYMBOL_EDITOR_LAYOUT_STORAGE_KEY = 'symbol-editor-layout-v1';

  /** Panel titles in the host language (signal; read it where a title is shown, never store a value of it). */
  readonly texts = injectProcessDiagramTexts(DESIGNER_LAYOUT_I18N_AREA, DEFAULT_DESIGNER_LAYOUT_MESSAGES);

  /**
   * Default panel configuration for the Process Designer (titles in the current host language)
   */
  get defaultPanels(): DesignerPanelConfig[] {
    return [
      { id: 'elements', title: this.panelTitle('elements'), component: 'elements', visible: true },
      { id: 'symbols', title: this.panelTitle('symbols'), component: 'symbols', visible: true },
      { id: 'properties', title: this.panelTitle('properties'), component: 'properties', visible: true },
      { id: 'transform', title: this.panelTitle('transform'), component: 'transform', visible: true },
      { id: 'animations', title: this.panelTitle('animations'), component: 'animations', visible: true },
      { id: 'simulation', title: this.panelTitle('simulation'), component: 'simulation', visible: false }
    ];
  }

  /**
   * Default panel configuration for the Symbol Editor (titles in the current host language)
   */
  get symbolEditorDefaultPanels(): DesignerPanelConfig[] {
    return [
      { id: 'primitives', title: this.panelTitle('primitives'), component: 'elements', visible: true },
      { id: 'properties', title: this.panelTitle('properties'), component: 'properties', visible: true },
      { id: 'animations', title: this.panelTitle('animations'), component: 'animations', visible: true }
    ];
  }

  /**
   * The title of a dockview panel in the current host language. In the symbol editor the `elements` panel is
   * titled "Primitives". With `count` > 0 the Exposures (`transform`) and Animations panels show the count,
   * e.g. "Animations (3)". An unknown panel id is returned unchanged.
   *
   * Dockview stores a title when a panel is added; the designer therefore re-applies these titles to every open
   * panel (`panel.api.setTitle`) after a language switch and after a layout was created or restored.
   *
   * @param panelId - Panel identifier
   * @param isSymbolEditor - Whether the panel belongs to the symbol editor
   * @param count - Optional item count shown in the Exposures and Animations titles
   */
  panelTitle(panelId: string, isSymbolEditor = false, count = 0): string {
    const t = this.texts();
    if (panelId === 'transform' && count > 0) {
      return formatProcessDiagramText(t.exposuresWithCount, { count });
    }
    if (panelId === 'animations' && count > 0) {
      return formatProcessDiagramText(t.animationsWithCount, { count });
    }
    const member = panelId === 'elements' && isSymbolEditor ? 'primitives' : PANEL_TITLE_MEMBERS[panelId];
    return member ? t[member] : panelId;
  }

  /**
   * Whether {@link panelTitle} knows a translated title for a panel id (the designer's own panels). The designer
   * re-applies titles only to these panels; a panel with another id (e.g. one a host added) keeps its title.
   *
   * @param panelId - Panel identifier
   */
  hasPanelTitle(panelId: string): boolean {
    return Object.prototype.hasOwnProperty.call(PANEL_TITLE_MEMBERS, panelId);
  }

  /**
   * Get the storage key for a specific user and editor mode
   */
  private getStorageKey(userId: string, isSymbolEditor = false): string {
    const baseKey = isSymbolEditor
      ? this.SYMBOL_EDITOR_LAYOUT_STORAGE_KEY
      : this.LAYOUT_STORAGE_KEY;
    return `${baseKey}-${userId}`;
  }

  /**
   * Save the current dockview layout to localStorage
   *
   * @param layout - Serialized dockview layout from api.toJSON()
   * @param userId - User identifier for per-user persistence
   * @param isSymbolEditor - Whether this is the symbol editor layout
   */
  saveLayout(layout: SerializedDockview, userId: string, isSymbolEditor = false): void {
    const key = this.getStorageKey(userId, isSymbolEditor);
    try {
      localStorage.setItem(key, JSON.stringify(layout));
    } catch (error) {
      console.warn('Failed to save layout to localStorage:', error);
    }
  }

  /**
   * Load a saved dockview layout from localStorage
   *
   * @param userId - User identifier
   * @param isSymbolEditor - Whether to load symbol editor layout
   * @returns Saved layout or null if not found/invalid
   */
  loadLayout(userId: string, isSymbolEditor = false): SerializedDockview | null {
    const key = this.getStorageKey(userId, isSymbolEditor);
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        return JSON.parse(saved) as SerializedDockview;
      }
    } catch (error) {
      console.warn('Failed to load layout from localStorage:', error);
    }
    return null;
  }

  /**
   * Clear saved layout from localStorage
   *
   * @param userId - User identifier
   * @param isSymbolEditor - Whether to clear symbol editor layout
   */
  clearLayout(userId: string, isSymbolEditor = false): void {
    const key = this.getStorageKey(userId, isSymbolEditor);
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn('Failed to clear layout from localStorage:', error);
    }
  }

  /**
   * Check if a saved layout exists for the user
   *
   * @param userId - User identifier
   * @param isSymbolEditor - Whether to check symbol editor layout
   */
  hasLayout(userId: string, isSymbolEditor = false): boolean {
    const key = this.getStorageKey(userId, isSymbolEditor);
    return localStorage.getItem(key) !== null;
  }

  /**
   * Get panel configuration by ID
   *
   * @param panelId - Panel identifier
   * @param isSymbolEditor - Whether to use symbol editor panels
   */
  getPanelConfig(panelId: string, isSymbolEditor = false): DesignerPanelConfig | undefined {
    const panels = isSymbolEditor ? this.symbolEditorDefaultPanels : this.defaultPanels;
    return panels.find(p => p.id === panelId);
  }
}
