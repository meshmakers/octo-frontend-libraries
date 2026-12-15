/**
 * Animation Editor Component
 *
 * Provides UI for creating and editing SVG animations on primitives.
 * Supports presets for quick setup and custom configuration.
 */

import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { IconsModule } from '@progress/kendo-angular-icons';
import {
  plusIcon,
  trashIcon,
  pencilIcon,
  arrowRotateCcwIcon
} from '@progress/kendo-svg-icons';

import {
  AnimationDefinition,
  SVGAnimation,
  AttributeAnimation,
  TransformAnimation,
  ANIMATION_PRESETS,
  getPresetsGrouped,
  createAnimationDefinition,
  AnimationAnchor,
  ANIMATION_PRESETS_I18N_AREA,
  DEFAULT_ANIMATION_PRESETS_MESSAGES,
  animationPresetGroupMember,
  animationPresetTextMember
} from '../primitives/models/animation.models';
import { TransformProperty } from '../primitives/models/transform-property.models';
import { formatProcessDiagramText, injectProcessDiagramTexts } from '../texts/process-diagram-texts';

export const ANIMATION_EDITOR_I18N_AREA = 'ANIMATION_EDITOR';

/** English defaults of the animation editor texts (mirrored in i18n/en.json). */
export const DEFAULT_ANIMATION_EDITOR_MESSAGES = {
  add: 'Add',
  addAnimation: 'Add Animation',
  noAnimations: 'No animations defined.',
  addFromPreset: 'Add from Preset',
  editAnimation: 'Edit animation',
  deleteAnimation: 'Delete animation',
  editAnimationOf: 'Edit animation {name}',
  deleteAnimationOf: 'Delete animation {name}',
  name: 'Name',
  type: 'Type',
  attribute: 'Attribute',
  transform: 'Transform',
  path: 'Path',
  usePathFrom: 'Use Path From',
  selectPrimitive: 'Select primitive...',
  rotation: 'Rotation',
  flowParticlesHint: 'Apply this animation to a path, line or polyline',
  particleCount: 'Particle count',
  particleRadius: 'Particle radius',
  particleColor: 'Particle color',
  particleColorHint: '(Empty = stroke color)',
  duration: 'Duration',
  repeat: 'Repeat',
  from: 'From',
  to: 'To',
  pivotPoint: 'Pivot Point',
  bindingTip: 'Tip: Use the data binding dialog of the transform property to control this animation with an expression.',
  choosePreset: 'Choose Preset',
  cancel: 'Cancel',
  typeAttribute: 'Attribute Animation',
  typeTransform: 'Transform Animation',
  typeMotion: 'Motion Path',
  typeFlowParticles: 'Flow Particles',
  transformRotate: 'Rotate',
  transformScale: 'Scale',
  transformTranslate: 'Translate',
  transformSkewX: 'Skew X',
  transformSkewY: 'Skew Y',
  /* Names of a transform animation in the animation list (English keeps the SVG transform type as shown before) */
  transformNameRotate: 'rotate',
  transformNameScale: 'scale',
  transformNameTranslate: 'translate',
  transformNameSkewX: 'skewX',
  transformNameSkewY: 'skewY',
  /* Labels of the SVG values in the Repeat and Rotation dropdowns (the stored value stays the SVG value) */
  repeatIndefinite: 'indefinite',
  rotateAuto: 'auto',
  rotateAutoReverse: 'auto-reverse',
  animateAttribute:'Animate {attribute}',
  animationFallback: 'Animation',
  anchorCenter: 'Center',
  anchorTopLeft: 'Top Left',
  anchorTop: 'Top',
  anchorTopRight: 'Top Right',
  anchorLeft: 'Left',
  anchorRight: 'Right',
  anchorBottomLeft: 'Bottom Left',
  anchorBottom: 'Bottom',
  anchorBottomRight: 'Bottom Right',
  anchorCustom: 'Custom',
};

/**
 * Event emitted when animations change
 */
export interface AnimationChangeEvent {
  primitiveId: string;
  animations: AnimationDefinition[];
}

/**
 * Animation type options for dropdown
 */
interface AnimationTypeOption {
  value: 'animate' | 'animateTransform' | 'animateMotion' | 'flowParticles';
  label: string;
}

/**
 * Transform type options for dropdown
 */
interface TransformTypeOption {
  value: 'rotate' | 'scale' | 'translate' | 'skewX' | 'skewY';
  label: string;
}

/**
 * Option of a dropdown that stores a raw SVG value (`repeatCount`, `rotate`) and shows a label in the host language
 */
interface SvgValueOption {
  value: string;
  label: string;
}

/**
 * Preset group for UI
 */
interface PresetGroup {
  /** Stable group id (the English group name of `getPresetsGrouped`). */
  key: string;
  name: string;
  presets: { key: string; name: string; description: string }[];
}

@Component({
  selector: 'mm-animation-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule,
    IconsModule
  ],
  template: `
    <div class="animation-editor">
      <!-- Toolbar -->
      <div class="editor-toolbar">
        <button class="add-button"
                kendoButton
                look="flat"
                size="small"
                [svgIcon]="plusIcon"
                [title]="texts().addAnimation"
                data-testid="add-animation-button"
                (click)="onAddClick($event)">
          {{ texts().add }}
        </button>
      </div>

      <div class="section-content">
          <!-- No animations message -->
          @if (animations.length === 0) {
            <div class="empty-state">
              <p>{{ texts().noAnimations }}</p>
              <button kendoButton look="outline" size="small" (click)="showPresetPicker()">
                {{ texts().addFromPreset }}
              </button>
            </div>
          }

          <!-- Animation list -->
          @for (anim of animations; track anim.id; let i = $index) {
            <div class="animation-item"
                 [class.expanded]="editingAnimationId() === anim.id"
                 [attr.data-testid]="'animation-item-' + i">
              <div class="item-header" (click)="toggleAnimationExpand(anim.id)">
                <span class="item-icon">{{ getAnimationIcon(anim) }}</span>
                <span class="item-name">{{ anim.name || getAnimationTypeName(anim) }}</span>
                <span class="item-info">{{ getAnimationInfo(anim) }}</span>
                <div class="item-actions">
                  <button kendoButton look="flat" size="small"
                          [svgIcon]="pencilIcon"
                          [title]="texts().editAnimation"
                          [attr.aria-label]="formatText(texts().editAnimationOf, { name: anim.name || getAnimationTypeName(anim) })"
                          (click)="onEditClick($event, anim)">
                  </button>
                  <button kendoButton look="flat" size="small"
                          [svgIcon]="trashIcon"
                          themeColor="error"
                          [title]="texts().deleteAnimation"
                          [attr.aria-label]="formatText(texts().deleteAnimationOf, { name: anim.name || getAnimationTypeName(anim) })"
                          (click)="onDeleteClick($event, i)">
                  </button>
                </div>
              </div>

              <!-- Expanded edit form -->
              @if (editingAnimationId() === anim.id) {
                <div class="item-edit-form">
                  <!-- Name -->
                  <div class="form-row">
                    <label>{{ texts().name }}</label>
                    <input kendoTextBox
                           [value]="anim.name ?? ''"
                           (input)="updateAnimationField(i, 'name', $any($event.target).value)"/>
                  </div>

                  <!-- Animation Type -->
                  <div class="form-row">
                    <label>{{ texts().type }}</label>
                    <kendo-dropdownlist
                      [data]="animationTypes()"
                      [value]="getAnimationType(anim)"
                      textField="label"
                      valueField="value"
                      (valueChange)="onAnimationTypeChange(i, $event)">
                    </kendo-dropdownlist>
                  </div>

                  <!-- Type-specific fields -->
                  @switch (anim.animation.type) {
                    @case ('animate') {
                      <div class="form-row">
                        <label>{{ texts().attribute }}</label>
                        <kendo-dropdownlist
                          [data]="attributeOptions"
                          [value]="$any(anim.animation).attributeName"
                          (valueChange)="updateAnimationProp(i, 'attributeName', $event)">
                        </kendo-dropdownlist>
                      </div>
                    }
                    @case ('animateTransform') {
                      <div class="form-row">
                        <label>{{ texts().transform }}</label>
                        <kendo-dropdownlist
                          [data]="transformTypes()"
                          [value]="getTransformType(anim)"
                          textField="label"
                          valueField="value"
                          (valueChange)="onTransformTypeChange(i, $event)">
                        </kendo-dropdownlist>
                      </div>
                    }
                    @case ('animateMotion') {
                      <div class="form-row">
                        <label>{{ texts().path }}</label>
                        <textarea class="path-textarea"
                               [value]="$any(anim.animation).path ?? ''"
                               rows="3"
                               placeholder="M 0,0 L 100,0"
                               (input)="updateAnimationProp(i, 'path', $any($event.target).value)"></textarea>
                      </div>

                      <!-- Path Preview -->
                      @if ($any(anim.animation).path) {
                        <div class="path-preview">
                          <svg viewBox="-10 -60 220 120" class="motion-path-preview">
                            <path
                              [attr.d]="$any(anim.animation).path"
                              fill="none"
                              stroke="#1976d2"
                              stroke-width="2"
                              stroke-dasharray="4 2"/>
                            <!-- Start marker (green dot at path start) -->
                            <circle cx="0" cy="0" r="4" fill="#4caf50">
                              <animateMotion dur="0.01s" fill="freeze" [attr.path]="$any(anim.animation).path" keyPoints="0;0" keyTimes="0;1"/>
                            </circle>
                            <!-- End marker (red dot at path end) -->
                            <circle cx="0" cy="0" r="4" fill="#f44336">
                              <animateMotion dur="0.01s" fill="freeze" [attr.path]="$any(anim.animation).path" keyPoints="1;1" keyTimes="0;1"/>
                            </circle>
                          </svg>
                        </div>
                      }

                      <!-- Use Existing Path -->
                      @if (availablePaths.length > 0) {
                        <div class="form-row">
                          <label>{{ texts().usePathFrom }}</label>
                          <select class="path-select" (change)="onSelectPathPrimitive(i, $any($event.target).value)">
                            <option value="">{{ texts().selectPrimitive }}</option>
                            @for (prim of availablePaths; track prim.id) {
                              <option [value]="prim.id">{{ prim.name }}</option>
                            }
                          </select>
                        </div>
                      }

                      <div class="form-row">
                        <label>{{ texts().rotation }}</label>
                        <kendo-dropdownlist
                          [data]="optionsWithValue(rotateOptions(), $any(anim.animation).rotate ?? 'auto')"
                          [value]="svgValue($any(anim.animation).rotate ?? 'auto')"
                          textField="label"
                          valueField="value"
                          [valuePrimitive]="true"
                          (valueChange)="updateAnimationProp(i, 'rotate', $event)">
                        </kendo-dropdownlist>
                      </div>
                    }
                    @case ('flowParticles') {
                      <div class="flow-particles-hint">
                        <span class="hint-icon">💡</span>
                        <span>{{ texts().flowParticlesHint }}</span>
                      </div>

                      <div class="form-row-group">
                        <div class="form-row half">
                          <label>{{ texts().particleCount }}</label>
                          <kendo-numerictextbox
                            [value]="$any(anim.animation).particleCount ?? 5"
                            [min]="1"
                            [max]="20"
                            [step]="1"
                            [format]="'n0'"
                            (valueChange)="updateAnimationProp(i, 'particleCount', $event)">
                          </kendo-numerictextbox>
                        </div>
                        <div class="form-row half">
                          <label>{{ texts().particleRadius }}</label>
                          <div class="input-with-unit">
                            <kendo-numerictextbox
                              [value]="$any(anim.animation).particleRadius ?? 4"
                              [min]="1"
                              [max]="20"
                              [step]="1"
                              [format]="'n0'"
                              (valueChange)="updateAnimationProp(i, 'particleRadius', $event)">
                            </kendo-numerictextbox>
                            <span class="unit">px</span>
                          </div>
                        </div>
                      </div>

                      <div class="form-row">
                        <label>{{ texts().particleColor }}</label>
                        <input type="color"
                               class="color-input"
                               [value]="$any(anim.animation).particleColor ?? '#ffffff'"
                               (input)="updateAnimationProp(i, 'particleColor', $any($event.target).value)"/>
                        <span class="color-hint">{{ texts().particleColorHint }}</span>
                      </div>
                    }
                  }

                  <!-- Timing -->
                  <div class="form-row-group">
                    <div class="form-row half">
                      <label>{{ texts().duration }}</label>
                      <div class="input-with-unit">
                        <kendo-numerictextbox
                          [value]="parseDurationValue(anim.animation.dur)"
                          [min]="0.1"
                          [step]="0.1"
                          [format]="'n1'"
                          (valueChange)="updateDuration(i, $event)">
                        </kendo-numerictextbox>
                        <span class="unit">s</span>
                      </div>
                    </div>
                    <div class="form-row half">
                      <label>{{ texts().repeat }}</label>
                      <kendo-dropdownlist
                        [data]="optionsWithValue(repeatOptions(), anim.animation.repeatCount ?? 'indefinite')"
                        [value]="svgValue(anim.animation.repeatCount ?? 'indefinite')"
                        textField="label"
                        valueField="value"
                        [valuePrimitive]="true"
                        (valueChange)="updateAnimationProp(i, 'repeatCount', $event)">
                      </kendo-dropdownlist>
                    </div>
                  </div>

                  <!-- Values (from/to or values) - only for animate and animateTransform -->
                  @if (anim.animation.type === 'animate' || anim.animation.type === 'animateTransform') {
                    <div class="form-row-group">
                      <div class="form-row half">
                        <label>{{ texts().from }}</label>
                        <input kendoTextBox
                               [value]="$any(anim.animation).from ?? ''"
                               (input)="updateAnimationProp(i, 'from', $any($event.target).value)"/>
                      </div>
                      <div class="form-row half">
                        <label>{{ texts().to }}</label>
                        <input kendoTextBox
                               [value]="$any(anim.animation).to ?? ''"
                               (input)="updateAnimationProp(i, 'to', $any($event.target).value)"/>
                      </div>
                    </div>
                  }

                  <!-- Anchor (for rotation) -->
                  @if (anim.animation.type === 'animateTransform' && $any(anim.animation).transformType === 'rotate') {
                    <div class="form-row">
                      <label>{{ texts().pivotPoint }}</label>
                      <div class="anchor-grid">
                        @for (anchor of anchorOptions; track anchor) {
                          <button class="anchor-point"
                                  [class.selected]="(anim.anchor ?? 'center') === anchor"
                                  [title]="getAnchorLabel(anchor)"
                                  [attr.aria-label]="getAnchorLabel(anchor)"
                                  (click)="updateAnimationField(i, 'anchor', anchor)">
                            <span class="anchor-dot"></span>
                          </button>
                        }
                      </div>
                    </div>
                  }

                  <!-- Property Link Hint -->
                  @if (availableProperties.length > 0) {
                    <div class="form-row hint-row">
                      <span class="hint-text">
                        💡 {{ texts().bindingTip }}
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Preset picker -->
          @if (showingPresetPicker()) {
            <div class="preset-picker">
              <div class="preset-header">
                <span>{{ texts().choosePreset }}</span>
                <button kendoButton look="flat" size="small" (click)="hidePresetPicker()">{{ texts().cancel }}</button>
              </div>
              <div class="preset-groups">
                @for (group of presetGroups(); track group.key) {
                  <div class="preset-group">
                    <div class="group-name">{{ group.name }}</div>
                    <div class="group-presets">
                      @for (preset of group.presets; track preset.key) {
                        <button class="preset-button"
                                [title]="preset.description"
                                (click)="addFromPreset(preset.key)">
                          {{ preset.name }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }

    .animation-editor {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      border: 1px solid #e0e0e0;
      border-radius: 4px;
      background: #fafafa;
    }

    .editor-toolbar {
      flex-shrink: 0;
      display: flex;
      justify-content: flex-end;
      padding: 0.5rem;
      border-bottom: 1px solid #e0e0e0;
    }

    .section-content {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 0.5rem;
    }

    .empty-state {
      text-align: center;
      padding: 1rem;
      color: #666;
    }

    .empty-state p {
      margin: 0 0 0.5rem 0;
      font-size: 12px;
    }

    /* Animation Item */
    .animation-item {
      background: #fff;
      border: 1px solid #e0e0e0;
      border-radius: 4px;
      margin-bottom: 0.5rem;
    }

    .animation-item:last-child {
      margin-bottom: 0;
    }

    .item-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
      cursor: pointer;
    }

    .item-header:hover {
      background: #f5f5f5;
    }

    .item-icon {
      font-size: 14px;
    }

    .item-name {
      font-size: 12px;
      font-weight: 500;
      flex: 1;
    }

    .item-info {
      font-size: 11px;
      color: #666;
    }

    .item-actions {
      display: flex;
      gap: 0.25rem;
      opacity: 0;
      transition: opacity 0.15s;
    }

    .item-header:hover .item-actions {
      opacity: 1;
    }

    /* Edit Form */
    .item-edit-form {
      padding: 0.75rem;
      border-top: 1px solid #e0e0e0;
      background: #fafafa;
    }

    .form-row {
      margin-bottom: 0.75rem;
    }

    .form-row:last-child {
      margin-bottom: 0;
    }

    .form-row label {
      display: block;
      font-size: 11px;
      color: #666;
      margin-bottom: 0.25rem;
    }

    .form-row input[type="checkbox"] {
      margin-right: 0.5rem;
    }

    .form-row-group {
      display: flex;
      gap: 0.5rem;
    }

    .form-row.half {
      flex: 1;
    }

    .form-row.hint-row {
      background: #e3f2fd;
      padding: 0.5rem;
      border-radius: 4px;
      margin-top: 0.5rem;
    }

    .hint-text {
      font-size: 11px;
      color: #1565c0;
      line-height: 1.4;
    }

    .input-with-unit {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .input-with-unit .unit {
      font-size: 11px;
      color: #666;
    }

    /* Anchor Grid */
    .anchor-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      width: 72px;
    }

    .anchor-point {
      width: 20px;
      height: 20px;
      border: 1px solid #ccc;
      border-radius: 2px;
      background: #fff;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }

    .anchor-point:hover {
      border-color: #1976d2;
    }

    .anchor-point.selected {
      border-color: #1976d2;
      background: #e3f2fd;
    }

    .anchor-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #666;
    }

    .anchor-point.selected .anchor-dot {
      background: #1976d2;
    }

    /* Preset Picker */
    .preset-picker {
      background: #fff;
      border: 1px solid #1976d2;
      border-radius: 4px;
      margin-top: 0.5rem;
    }

    .preset-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem;
      background: #e3f2fd;
      border-bottom: 1px solid #1976d2;
      font-size: 12px;
      font-weight: 500;
    }

    .preset-groups {
      padding: 0.5rem;
      max-height: 200px;
      overflow-y: auto;
    }

    .preset-group {
      margin-bottom: 0.75rem;
    }

    .preset-group:last-child {
      margin-bottom: 0;
    }

    .group-name {
      font-size: 10px;
      color: #666;
      margin-bottom: 0.25rem;
    }

    .group-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }

    .preset-button {
      font-size: 11px;
      padding: 0.25rem 0.5rem;
      border: 1px solid #e0e0e0;
      border-radius: 3px;
      background: #fff;
      cursor: pointer;
    }

    .preset-button:hover {
      border-color: #1976d2;
      background: #e3f2fd;
    }

    /* Path Preview for Motion */
    .path-textarea {
      width: 100%;
      min-height: 60px;
      font-family: monospace;
      font-size: 11px;
      padding: 0.5rem;
      border: 1px solid #ccc;
      border-radius: 4px;
      resize: vertical;
      line-height: 1.4;
      box-sizing: border-box;
    }

    .path-preview {
      margin: 0.5rem 0;
    }

    .motion-path-preview {
      width: 100%;
      height: 60px;
      background: #f5f5f5;
      border: 1px solid #e0e0e0;
      border-radius: 4px;
    }

    .path-select {
      width: 100%;
      padding: 0.5rem;
      border: 1px solid #ccc;
      border-radius: 4px;
      font-size: 12px;
      background: #fff;
    }

    /* Flow Particles UI */
    .flow-particles-hint {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
      background: #e8f5e9;
      border-radius: 4px;
      margin-bottom: 0.75rem;
      font-size: 11px;
      color: #2e7d32;
    }

    .hint-icon {
      font-size: 14px;
    }

    .color-input {
      width: 40px;
      height: 24px;
      border: 1px solid #ccc;
      border-radius: 4px;
      cursor: pointer;
      padding: 0;
    }

    .color-hint {
      font-size: 10px;
      color: #666;
      margin-left: 0.5rem;
    }

    /* Kendo overrides */
    :host ::ng-deep .k-dropdownlist,
    :host ::ng-deep .k-textbox,
    :host ::ng-deep .k-numerictextbox {
      width: 100%;
    }

    :host ::ng-deep .k-input-sm {
      font-size: 12px;
    }
  `]
})
export class AnimationEditorComponent {
  // Icons
  protected readonly plusIcon = plusIcon;
  protected readonly trashIcon = trashIcon;
  protected readonly pencilIcon = pencilIcon;
  protected readonly resetIcon = arrowRotateCcwIcon;

  /** Texts in the host language (live, read where rendered). */
  protected readonly texts = injectProcessDiagramTexts(ANIMATION_EDITOR_I18N_AREA, DEFAULT_ANIMATION_EDITOR_MESSAGES);
  /** Preset names, descriptions and group names in the host language. */
  protected readonly presetTexts = injectProcessDiagramTexts(ANIMATION_PRESETS_I18N_AREA, DEFAULT_ANIMATION_PRESETS_MESSAGES);
  protected readonly formatText = formatProcessDiagramText;

  /** The primitive ID being edited */
  @Input() primitiveId = '';

  /** Current animations on the primitive */
  @Input() animations: AnimationDefinition[] = [];

  /** Available transform properties for linking */
  @Input() availableProperties: TransformProperty[] = [];

  /** Available path primitives for motion path animation */
  @Input() availablePaths: { id: string; name: string; pathData: string }[] = [];

  /** Emitted when animations change */
  @Output() animationsChange = new EventEmitter<AnimationChangeEvent>();

  // State
  private _editingAnimationId = signal<string | null>(null);
  private _showingPresetPicker = signal(false);

  // Computed
  editingAnimationId = computed(() => this._editingAnimationId());
  showingPresetPicker = computed(() => this._showingPresetPicker());

  // Options (values are stable, labels follow the host language)
  readonly animationTypes = computed<AnimationTypeOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'animate', label: t.typeAttribute },
      { value: 'animateTransform', label: t.typeTransform },
      { value: 'animateMotion', label: t.typeMotion },
      { value: 'flowParticles', label: t.typeFlowParticles }
    ];
  });

  readonly transformTypes = computed<TransformTypeOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'rotate', label: t.transformRotate },
      { value: 'scale', label: t.transformScale },
      { value: 'translate', label: t.transformTranslate },
      { value: 'skewX', label: t.transformSkewX },
      { value: 'skewY', label: t.transformSkewY }
    ];
  });

  attributeOptions = [
    'opacity',
    'fill',
    'fill-opacity',
    'stroke',
    'stroke-opacity',
    'stroke-width',
    'stroke-dashoffset',
    'r', 'rx', 'ry',
    'width', 'height',
    'x', 'y'
  ];

  /** Repeat dropdown: the value is the SVG `repeatCount`, the label follows the host language. */
  readonly repeatOptions = computed<SvgValueOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'indefinite', label: t.repeatIndefinite },
      ...['1', '2', '3', '5', '10'].map(value => ({ value, label: value }))
    ];
  });

  /** Rotation dropdown of motion paths: the value is the SVG `rotate`, the label follows the host language. */
  readonly rotateOptions = computed<SvgValueOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'auto', label: t.rotateAuto },
      { value: 'auto-reverse', label: t.rotateAutoReverse },
      { value: '0', label: '0' }
    ];
  });

  /**
   * The options of a dropdown that holds raw SVG values, with the current value added (labelled as stored) when
   * it is not one of them, so a value set elsewhere is still shown.
   */
  optionsWithValue(options: SvgValueOption[], value: unknown): SvgValueOption[] {
    if (value === undefined || value === null || options.some(option => option.value === String(value))) {
      return options;
    }
    return [...options, { value: String(value), label: String(value) }];
  }

  /** A stored SVG value as the string value of its dropdown option (e.g. a numeric `rotate` of 0 -> '0'). */
  svgValue(value: unknown): string {
    return String(value);
  }

  anchorOptions: AnimationAnchor[] = [
    'top-left', 'top', 'top-right',
    'left', 'center', 'right',
    'bottom-left', 'bottom', 'bottom-right'
  ];

  /** Preset groups of the picker; names and descriptions are resolved by preset id in the host language. */
  readonly presetGroups = computed<PresetGroup[]>(() => {
    const texts = this.presetTexts();
    return Object.entries(getPresetsGrouped()).map(([groupName, presets]) => ({
      key: groupName,
      name: this.presetText(texts, animationPresetGroupMember(groupName), groupName),
      presets: presets.map(preset => ({
        key: preset.key,
        name: this.presetText(texts, animationPresetTextMember(preset.key, 'Name'), preset.name),
        description: this.presetText(texts, animationPresetTextMember(preset.key, 'Description'), preset.description)
      }))
    }));
  });

  /** A member of the preset text table, or `fallback` for a preset without an entry. */
  private presetText(texts: typeof DEFAULT_ANIMATION_PRESETS_MESSAGES, member: string, fallback: string): string {
    const value = (texts as Record<string, string | undefined>)[member];
    return value ?? fallback;
  }

  toggleAnimationExpand(animId: string): void {
    if (this._editingAnimationId() === animId) {
      this._editingAnimationId.set(null);
    } else {
      this._editingAnimationId.set(animId);
    }
  }

  onAddClick(event: Event): void {
    event.stopPropagation();
    this.showPresetPicker();
  }

  onEditClick(event: Event, anim: AnimationDefinition): void {
    event.stopPropagation();
    this._editingAnimationId.set(anim.id);
  }

  onDeleteClick(event: Event, index: number): void {
    event.stopPropagation();
    const newAnimations = [...this.animations];
    newAnimations.splice(index, 1);
    this.emitChange(newAnimations);
  }

  showPresetPicker(): void {
    this._showingPresetPicker.set(true);
  }

  hidePresetPicker(): void {
    this._showingPresetPicker.set(false);
  }

  addFromPreset(presetKey: string): void {
    const preset = ANIMATION_PRESETS[presetKey];
    if (!preset) return;

    const id = `anim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    // Seed name of the new animation in the current language; stored as typed afterwards
    const name = this.presetText(this.presetTexts(), animationPresetTextMember(presetKey, 'Name'), preset.name);
    const newAnim = createAnimationDefinition(id, { ...preset.animation }, { name });

    const newAnimations = [...this.animations, newAnim];
    this.emitChange(newAnimations);
    this._showingPresetPicker.set(false);
    this._editingAnimationId.set(id);
  }

  getAnimationType(anim: AnimationDefinition): AnimationTypeOption {
    const types = this.animationTypes();
    return types.find(t => t.value === anim.animation.type) ?? types[0];
  }

  getTransformType(anim: AnimationDefinition): TransformTypeOption {
    const types = this.transformTypes();
    if (anim.animation.type === 'animateTransform') {
      const tt = (anim.animation as TransformAnimation).transformType;
      return types.find(t => t.value === tt) ?? types[0];
    }
    return types[0];
  }

  onAnimationTypeChange(index: number, option: AnimationTypeOption): void {
    const anim = this.animations[index];
    let newAnimation: SVGAnimation;

    switch (option.value) {
      case 'animate':
        newAnimation = {
          type: 'animate',
          attributeName: 'opacity',
          from: '1',
          to: '0',
          dur: anim.animation.dur,
          repeatCount: anim.animation.repeatCount
        };
        break;
      case 'animateTransform':
        newAnimation = {
          type: 'animateTransform',
          transformType: 'rotate',
          from: '0',
          to: '360',
          dur: anim.animation.dur,
          repeatCount: anim.animation.repeatCount
        };
        break;
      case 'animateMotion':
        newAnimation = {
          type: 'animateMotion',
          path: 'M 0 0 L 100 0',
          dur: anim.animation.dur,
          repeatCount: anim.animation.repeatCount
        };
        break;
      case 'flowParticles':
        newAnimation = {
          type: 'flowParticles',
          particleCount: 5,
          particleRadius: 4,
          dur: anim.animation.dur,
          repeatCount: anim.animation.repeatCount
        };
        break;
      default:
        return;
    }

    this.updateAnimation(index, { ...anim, animation: newAnimation });
  }

  onTransformTypeChange(index: number, option: TransformTypeOption): void {
    const anim = this.animations[index];
    if (anim.animation.type !== 'animateTransform') return;

    const updated: TransformAnimation = {
      ...anim.animation as TransformAnimation,
      transformType: option.value
    };

    // Reset from/to values based on transform type
    switch (option.value) {
      case 'rotate':
        updated.from = '0';
        updated.to = '360';
        break;
      case 'scale':
        updated.from = '1';
        updated.to = '1.2';
        break;
      case 'translate':
        updated.from = '0,0';
        updated.to = '10,0';
        break;
      case 'skewX':
      case 'skewY':
        updated.from = '0';
        updated.to = '10';
        break;
    }

    this.updateAnimation(index, { ...anim, animation: updated });
  }

  updateAnimationField(index: number, field: string, value: unknown): void {
    const anim = this.animations[index];
    this.updateAnimation(index, { ...anim, [field]: value });
  }

  updateAnimationProp(index: number, prop: string, value: unknown): void {
    const anim = this.animations[index];
    const updatedAnimation = { ...anim.animation, [prop]: value };
    this.updateAnimation(index, { ...anim, animation: updatedAnimation as SVGAnimation });
  }

  updateDuration(index: number, seconds: number): void {
    this.updateAnimationProp(index, 'dur', `${seconds}s`);
  }

  /**
   * Handle selection of a path primitive for motion animation
   */
  onSelectPathPrimitive(index: number, primitiveId: string): void {
    if (!primitiveId) return;

    const pathPrimitive = this.availablePaths.find(p => p.id === primitiveId);
    if (pathPrimitive?.pathData) {
      this.updateAnimationProp(index, 'path', pathPrimitive.pathData);
    }
  }

  togglePropertyLink(index: number, enabled: boolean): void {
    const anim = this.animations[index];
    if (enabled && this.availableProperties.length > 0) {
      this.updateAnimation(index, {
        ...anim,
        enabledByProperty: this.availableProperties[0].id,
        enableCondition: true
      });
    } else {
      const { enabledByProperty, enableCondition, ...rest } = anim;
      this.updateAnimation(index, rest as AnimationDefinition);
    }
  }

  private updateAnimation(index: number, anim: AnimationDefinition): void {
    const newAnimations = [...this.animations];
    newAnimations[index] = anim;
    this.emitChange(newAnimations);
  }

  private emitChange(animations: AnimationDefinition[]): void {
    this.animationsChange.emit({
      primitiveId: this.primitiveId,
      animations
    });
  }

  // Helper methods for display
  getAnimationIcon(anim: AnimationDefinition): string {
    switch (anim.animation.type) {
      case 'animate': return '◐';
      case 'animateTransform': return '↻';
      case 'animateMotion': return '→';
      case 'flowParticles': return '●';
      default: return '?';
    }
  }

  getAnimationTypeName(anim: AnimationDefinition): string {
    switch (anim.animation.type) {
      case 'animate':
        return formatProcessDiagramText(this.texts().animateAttribute, { attribute: (anim.animation as AttributeAnimation).attributeName });
      case 'animateTransform':
        return this.transformTypeName((anim.animation as TransformAnimation).transformType);
      case 'animateMotion':
        return this.texts().typeMotion;
      case 'flowParticles':
        return this.texts().typeFlowParticles;
      default:
        return this.texts().animationFallback;
    }
  }

  /** The name of a transform type in the animation list in the host language; an unknown type is shown as stored. */
  private transformTypeName(transformType: string): string {
    const t = this.texts();
    const names: Record<string, string> = {
      rotate: t.transformNameRotate,
      scale: t.transformNameScale,
      translate: t.transformNameTranslate,
      skewX: t.transformNameSkewX,
      skewY: t.transformNameSkewY
    };
    return Object.prototype.hasOwnProperty.call(names, transformType) ? names[transformType] : `${transformType}`;
  }

  getAnimationInfo(anim: AnimationDefinition): string {
    const dur = anim.animation.dur;
    const repeat = anim.animation.repeatCount === 'indefinite' ? '∞' : `×${anim.animation.repeatCount ?? 1}`;
    return `${dur} ${repeat}`;
  }

  getAnchorLabel(anchor: AnimationAnchor): string {
    const t = this.texts();
    const labels: Record<AnimationAnchor, string> = {
      'center': t.anchorCenter,
      'top-left': t.anchorTopLeft,
      'top': t.anchorTop,
      'top-right': t.anchorTopRight,
      'left': t.anchorLeft,
      'right': t.anchorRight,
      'bottom-left': t.anchorBottomLeft,
      'bottom': t.anchorBottom,
      'bottom-right': t.anchorBottomRight,
      'custom': t.anchorCustom
    };
    return labels[anchor] ?? anchor;
  }

  parseDurationValue(dur: string): number {
    const match = dur.match(/^([\d.]+)(ms|s)?$/);
    if (!match) return 1;
    const value = parseFloat(match[1]);
    const unit = match[2] || 's';
    return unit === 'ms' ? value / 1000 : value;
  }
}
