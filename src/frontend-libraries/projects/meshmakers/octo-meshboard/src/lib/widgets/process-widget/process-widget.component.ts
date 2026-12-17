import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, computed, ElementRef, ViewChild, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { DEFAULT_PROCESS_BINDING_NAME, ProcessWidgetConfig } from './process-widget-config.model';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import {
  DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES,
  PROCESS_WIDGET_BINDINGS_I18N_AREA,
  hasNamedProcessBindings,
  mappingBindingName,
  processBindingConfigError,
  resolveProcessBindings,
  validateProcessWidgetBindings
} from './process-widget-bindings';
import {
  DEFAULT_PROCESS_BINDING_EDITOR_MESSAGES,
  PROCESS_BINDING_EDITOR_I18N_AREA,
  applyConnectionDirections,
  connectionDirectionIssues
} from './process-binding-editor';
import {
  DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES,
  PROCESS_DIAGRAM_VALIDATION_I18N_AREA,
  describeProcessDiagramIssues,
  processDiagramIssueMessage,
  processDiagramIssueReason,
  ProcessDiagramIssue,
  ProcessElementPlaceholder,
  sanitizeProcessDiagram
} from './process-diagram-validation';
import { aggregateQueryColumn, isPartialAggregate, isReducingAggregate } from './process-value-aggregation';
import {
  DEFAULT_PROCESS_DATA_SERVICE_MESSAGES,
  PROCESS_DATA_SERVICE_I18N_AREA,
  ProcessDataService,
  BoundDataResult,
  processDataErrorMessage
} from './services/process-data.service';
import type {
  ProcessDiagramConfig,
  ProcessDiagramRuntimeState,
  ProcessElement,
  ProcessConnection,
  ElementRuntimeData,
  TankElementConfig,
  SiloElementConfig,
  VesselElementConfig,
  ValveElementConfig,
  PumpElementConfig,
  MotorElementConfig,
  LabelElementConfig,
  ImageElementConfig,
  ShapeElementConfig,
  CustomSvgElementConfig,
  StatusLightElementConfig,
  DigitalDisplayElementConfig,
  ProcessGaugeElementConfig,
  PrimitiveBase,
  SymbolInstance,
  SymbolDefinition,
  PropertyBinding,
  TransformProperty,
  StyleClass,
  PrimitiveStyle,
  AttributeAnimation,
  GroupPrimitive,
  LinePrimitive,
  RectanglePrimitive,
  PolygonConfig
} from '@meshmakers/octo-process-diagrams';
import {
  SymbolLibraryService,
  ExpressionEvaluatorService,
  renderAnimations,
  AnimationRenderContext,
  renderFlowParticles,
  getFlowParticlesAnimation,
  evaluateTextValue,
  applyTextValueToPrimitive
} from '@meshmakers/octo-process-diagrams';
import { injectMeshBoardFormatLocale } from '../../utils/meshboard-language';
import { WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';
import { DiagramPropertyMapping } from './process-widget-config.model';
import { RuntimeEntityData } from '../../models/meshboard.models';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the Process Widget: keys `MM.OCTO_MESHBOARD.PROCESS_WIDGET.<member>`. */
export const PROCESS_WIDGET_I18N_AREA = 'PROCESS_WIDGET';
/** English defaults of the Process Widget texts (mirrored in i18n/en.json). */
export const DEFAULT_PROCESS_WIDGET_MESSAGES = {
  noDiagramConfigured: 'No process diagram configured',
  loadFailed: 'Failed to load process diagram',
  bindingError: 'Binding {name}: {message}',
  bindingErrorSeparator: '; ',
};

/**
 * Process Widget Component
 *
 * Renders industrial process visualizations (HMI-style diagrams) with:
 * - SVG-based rendering for scalability
 * - Real-time data binding to OctoMesh entities
 * - Flow animations on connections
 * - Threshold-based color changes
 * - Support for custom SVG elements
 *
 * Phase 1 Implementation:
 * - Basic element rendering (Tank, Valve, Pump, Label, CustomSvg)
 * - Static data loading (one-time fetch)
 * - Simple flow animations
 *
 * Future phases will add:
 * - Real-time updates via GraphQL subscriptions
 * - Interactive elements
 * - Process Designer integration
 *
 * @example
 * ```html
 * <mm-process-widget [config]="widgetConfig"></mm-process-widget>
 * ```
 */
@Component({
  selector: 'mm-process-widget',
  standalone: true,
  imports: [CommonModule, WidgetLoadingComponent],
  providers: [ProcessDataService, ExpressionEvaluatorService],
  template: `
    <div class="process-widget"
         [class.loading]="isLoading()"
         [class.error]="error()"
         #containerRef>
      @if (isLoading()) {
        <mm-widget-loading />
      } @else if (error()) {
        <div class="error-container">
          <span class="error-icon">⚠</span>
          <span class="error-message">{{ error() }}</span>
        </div>
      } @else if (diagramConfig()) {
        <div class="diagram-container"
             [style.width.px]="diagramConfig()!.canvas.width"
             [style.height.px]="diagramConfig()!.canvas.height"
             [class.fit-to-bounds]="config.fitToBounds !== false">
          <svg
            [attr.viewBox]="viewBox()"
            [attr.width]="svgWidth()"
            [attr.height]="svgHeight()"
            preserveAspectRatio="xMidYMid meet"
            class="process-svg">

            <!-- Definitions (gradients, patterns, filters) -->
            <defs>
              <!-- Tank gradient -->
              <linearGradient id="tankGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#e0e0e0;stop-opacity:1" />
                <stop offset="50%" style="stop-color:#f5f5f5;stop-opacity:1" />
                <stop offset="100%" style="stop-color:#e0e0e0;stop-opacity:1" />
              </linearGradient>

              <!-- Liquid gradient -->
              <linearGradient id="liquidGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#1976d2;stop-opacity:0.9" />
                <stop offset="50%" style="stop-color:#42a5f5;stop-opacity:0.9" />
                <stop offset="100%" style="stop-color:#1976d2;stop-opacity:0.9" />
              </linearGradient>

              <!-- Flow animation pattern -->
              <pattern id="flowPattern" x="0" y="0" width="20" height="10" patternUnits="userSpaceOnUse">
                <circle cx="5" cy="5" r="3" fill="#42a5f5">
                  <animate attributeName="cx" from="-5" to="25" dur="1s" repeatCount="indefinite"/>
                </circle>
              </pattern>

              <!-- Glow filter for status lights -->
              <filter id="glowFilter" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="blur"/>
                <feMerge>
                  <feMergeNode in="blur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
            </defs>

            <!-- Background - uses CSS class for theming support -->
            <rect
              class="canvas-background"
              x="0" y="0"
              [attr.width]="diagramConfig()!.canvas.width"
              [attr.height]="diagramConfig()!.canvas.height"/>

            <!-- Connections (rendered first, below elements) -->
            @for (connection of diagramConfig()!.connections; track connection.id) {
              <g class="connection" [attr.data-id]="connection.id">
                @if (getConnectionPath(connection); as pathData) {
                  <!-- Connection line -->
                  <path
                    [attr.d]="pathData"
                    [attr.stroke]="connection.style.strokeColor"
                    [attr.stroke-width]="connection.style.strokeWidth"
                    [attr.stroke-dasharray]="connection.style.strokeDash?.join(',') ?? 'none'"
                    [attr.stroke-linecap]="connection.style.lineCap ?? 'round'"
                    fill="none"
                    class="connection-line"/>

                  <!-- Flow animation overlay -->
                  @if (connection.animation?.enabled && isConnectionFlowActive(connection)) {
                    <path
                      [attr.d]="pathData"
                      stroke="url(#flowPattern)"
                      [attr.stroke-width]="connection.style.strokeWidth + 2"
                      fill="none"
                      class="connection-flow"
                      [style.animation-duration]="getFlowAnimationDuration(connection)"/>
                  }
                }
              </g>
            }

            <!-- Elements -->
            @for (element of diagramConfig()!.elements; track element.id) {
              <g class="element"
                 [attr.data-id]="element.id"
                 [attr.data-type]="element.type"
                 [attr.transform]="getElementTransform(element)"
                 [class.interactive]="element.interactive">

                @switch (element.type) {
                  @case ('tank') {
                    <g class="tank-element">
                      @if (asTank(element); as tank) {
                        <!-- Tank body -->
                        <rect
                          x="0" y="0"
                          [attr.width]="tank.size.width"
                          [attr.height]="tank.size.height"
                          [attr.rx]="tank.config.shape === 'cylindrical' ? 10 : 0"
                          fill="url(#tankGradient)"
                          [attr.stroke]="tank.style?.strokeColor ?? '#666'"
                          [attr.stroke-width]="tank.style?.strokeWidth ?? 2"/>

                        <!-- Fill level -->
                        @if (tank.config.showLevel) {
                          <rect
                            x="2"
                            [attr.y]="getTankFillY(tank)"
                            [attr.width]="tank.size.width - 4"
                            [attr.height]="getTankFillHeight(tank)"
                            [attr.rx]="tank.config.shape === 'cylindrical' ? 8 : 0"
                            [attr.fill]="getElementColor(tank)"
                            class="tank-fill"/>
                        }

                        <!-- Percentage label -->
                        @if (tank.config.showPercentage) {
                          <text
                            [attr.x]="tank.size.width / 2"
                            [attr.y]="tank.size.height / 2"
                            text-anchor="middle"
                            dominant-baseline="middle"
                            class="tank-label"
                            fill="#333"
                            font-size="14"
                            font-weight="bold">
                            {{ getElementDisplayValue(tank) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('valve') {
                    <g class="valve-element">
                      @if (asValve(element); as valve) {
                        <!-- Valve body (bowtie shape) -->
                        <polygon
                          [attr.points]="getValvePoints(valve)"
                          [attr.fill]="getElementColor(valve)"
                          [attr.stroke]="valve.style?.strokeColor ?? '#333'"
                          [attr.stroke-width]="valve.style?.strokeWidth ?? 2"/>

                        <!-- Valve state label -->
                        @if (valve.config.showState) {
                          <text
                            [attr.x]="valve.size.width / 2"
                            [attr.y]="valve.size.height + 15"
                            text-anchor="middle"
                            class="valve-label"
                            fill="#333"
                            font-size="10">
                            {{ getElementDisplayValue(valve) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('pump') {
                    <g class="pump-element">
                      @if (asPump(element); as pump) {
                        <!-- Pump circle -->
                        <circle
                          [attr.cx]="pump.size.width / 2"
                          [attr.cy]="pump.size.height / 2"
                          [attr.r]="Math.min(pump.size.width, pump.size.height) / 2 - 2"
                          [attr.fill]="getElementColor(pump)"
                          [attr.stroke]="pump.style?.strokeColor ?? '#333'"
                          [attr.stroke-width]="pump.style?.strokeWidth ?? 2"/>

                        <!-- Pump impeller (rotating) -->
                        <g [attr.transform]="'translate(' + pump.size.width/2 + ',' + pump.size.height/2 + ')'"
                           [class.rotating]="isPumpRunning(pump)">
                          <line x1="-15" y1="0" x2="15" y2="0" stroke="#333" stroke-width="3"/>
                          <line x1="0" y1="-15" x2="0" y2="15" stroke="#333" stroke-width="3"/>
                          <line x1="-10" y1="-10" x2="10" y2="10" stroke="#333" stroke-width="2"/>
                          <line x1="10" y1="-10" x2="-10" y2="10" stroke="#333" stroke-width="2"/>
                        </g>

                        <!-- State label -->
                        @if (pump.config.showState) {
                          <text
                            [attr.x]="pump.size.width / 2"
                            [attr.y]="pump.size.height + 15"
                            text-anchor="middle"
                            class="pump-label"
                            fill="#333"
                            font-size="10">
                            {{ getElementDisplayValue(pump) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('statusLight') {
                    <g class="status-light-element">
                      @if (asStatusLight(element); as light) {
                        @if (light.config.shape === 'circle') {
                          <circle
                            [attr.cx]="light.size.width / 2"
                            [attr.cy]="light.size.height / 2"
                            [attr.r]="Math.min(light.size.width, light.size.height) / 2 - 2"
                            [attr.fill]="getElementColor(light)"
                            [attr.stroke]="light.style?.strokeColor ?? '#333'"
                            [attr.stroke-width]="light.style?.strokeWidth ?? 1"
                            [attr.filter]="isStatusLightOn(light) && light.config.showGlow ? 'url(#glowFilter)' : 'none'"
                            [class.blinking]="isStatusLightOn(light) && light.config.blinkWhenOn"/>
                        } @else {
                          <rect
                            x="2" y="2"
                            [attr.width]="light.size.width - 4"
                            [attr.height]="light.size.height - 4"
                            [attr.rx]="light.config.shape === 'square' ? 2 : 0"
                            [attr.fill]="getElementColor(light)"
                            [attr.stroke]="light.style?.strokeColor ?? '#333'"
                            [attr.stroke-width]="light.style?.strokeWidth ?? 1"
                            [attr.filter]="isStatusLightOn(light) && light.config.showGlow ? 'url(#glowFilter)' : 'none'"
                            [class.blinking]="isStatusLightOn(light) && light.config.blinkWhenOn"/>
                        }
                      }
                    </g>
                  }

                  @case ('digitalDisplay') {
                    <g class="digital-display-element">
                      @if (asDigitalDisplay(element); as display) {
                        <!-- Display background -->
                        <rect
                          x="0" y="0"
                          [attr.width]="display.size.width"
                          [attr.height]="display.size.height"
                          [attr.fill]="display.config.backgroundColor ?? '#1a1a1a'"
                          [attr.stroke]="display.style?.strokeColor ?? '#333'"
                          [attr.stroke-width]="display.style?.strokeWidth ?? 1"
                          rx="3"/>

                        <!-- Display value -->
                        <text
                          [attr.x]="display.size.width / 2"
                          [attr.y]="display.size.height / 2"
                          text-anchor="middle"
                          dominant-baseline="middle"
                          class="digital-display-value"
                          [attr.fill]="display.config.textStyle?.color ?? '#00ff00'"
                          [attr.font-size]="display.config.textStyle?.fontSize ?? 16"
                          font-family="monospace">
                          {{ getElementDisplayValue(display) }}
                        </text>
                      }
                    </g>
                  }

                  @case ('label') {
                    <g class="label-element">
                      @if (asLabel(element); as label) {
                        @if (label.config.backgroundColor || label.config.showBorder) {
                          <rect
                            x="0" y="0"
                            [attr.width]="label.size.width"
                            [attr.height]="label.size.height"
                            [attr.fill]="label.config.backgroundColor ?? 'transparent'"
                            [attr.stroke]="label.config.showBorder ? (label.style?.strokeColor ?? '#999') : 'none'"
                            [attr.stroke-width]="label.style?.strokeWidth ?? 1"
                            rx="2"/>
                        }
                        <text
                          [attr.x]="getLabelX(label)"
                          [attr.y]="label.size.height / 2"
                          [attr.text-anchor]="label.config.textStyle?.textAlign ?? 'left'"
                          dominant-baseline="middle"
                          [attr.fill]="label.config.textStyle?.color ?? '#333'"
                          [attr.font-size]="label.config.textStyle?.fontSize ?? 14"
                          [attr.font-weight]="label.config.textStyle?.fontWeight ?? 'normal'">
                          {{ getElementDisplayValue(label) || label.config.text }}
                        </text>
                      }
                    </g>
                  }

                  @case ('customSvg') {
                    <g class="custom-svg-element"
                       [innerHTML]="getCustomSvgContent(element)">
                    </g>
                  }

                  @case ('silo') {
                    <g class="silo-element">
                      @if (asSilo(element); as silo) {
                        <!-- Silo body (cylindrical with conical bottom) -->
                        <path
                          [attr.d]="getSiloPath(silo)"
                          fill="url(#tankGradient)"
                          [attr.stroke]="silo.style?.strokeColor ?? '#666'"
                          [attr.stroke-width]="silo.style?.strokeWidth ?? 2"/>

                        <!-- Fill level -->
                        @if (silo.config.showLevel) {
                          <clipPath [attr.id]="'silo-clip-' + silo.id">
                            <path [attr.d]="getSiloPath(silo)"/>
                          </clipPath>
                          <rect
                            x="2"
                            [attr.y]="getSiloFillY(silo)"
                            [attr.width]="silo.size.width - 4"
                            [attr.height]="getSiloFillHeight(silo)"
                            [attr.fill]="getElementColor(silo)"
                            [attr.clip-path]="'url(#silo-clip-' + silo.id + ')'"
                            class="silo-fill"/>
                        }

                        <!-- Percentage label -->
                        @if (silo.config.showPercentage) {
                          <text
                            [attr.x]="silo.size.width / 2"
                            [attr.y]="silo.size.height * 0.4"
                            text-anchor="middle"
                            dominant-baseline="middle"
                            class="silo-label"
                            fill="#333"
                            font-size="14"
                            font-weight="bold">
                            {{ getElementDisplayValue(silo) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('vessel') {
                    <g class="vessel-element">
                      @if (asVessel(element); as vessel) {
                        <!-- Vessel body with rounded top -->
                        <path
                          [attr.d]="getVesselPath(vessel)"
                          fill="url(#tankGradient)"
                          [attr.stroke]="vessel.style?.strokeColor ?? '#666'"
                          [attr.stroke-width]="vessel.style?.strokeWidth ?? 2"/>

                        <!-- Fill level -->
                        @if (vessel.config.showLevel) {
                          <clipPath [attr.id]="'vessel-clip-' + vessel.id">
                            <path [attr.d]="getVesselPath(vessel)"/>
                          </clipPath>
                          <rect
                            x="2"
                            [attr.y]="getVesselFillY(vessel)"
                            [attr.width]="vessel.size.width - 4"
                            [attr.height]="getVesselFillHeight(vessel)"
                            [attr.fill]="getElementColor(vessel)"
                            [attr.clip-path]="'url(#vessel-clip-' + vessel.id + ')'"
                            class="vessel-fill"/>
                        }

                        <!-- Percentage label -->
                        @if (vessel.config.showPercentage) {
                          <text
                            [attr.x]="vessel.size.width / 2"
                            [attr.y]="vessel.size.height / 2"
                            text-anchor="middle"
                            dominant-baseline="middle"
                            fill="#333"
                            font-size="14"
                            font-weight="bold">
                            {{ getElementDisplayValue(vessel) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('motor') {
                    <g class="motor-element">
                      @if (asMotor(element); as motor) {
                        <!-- Motor body (rectangle with rounded corners) -->
                        <rect
                          x="0" y="0"
                          [attr.width]="motor.size.width"
                          [attr.height]="motor.size.height"
                          rx="4"
                          [attr.fill]="getElementColor(motor)"
                          [attr.stroke]="motor.style?.strokeColor ?? '#333'"
                          [attr.stroke-width]="motor.style?.strokeWidth ?? 2"/>

                        <!-- Motor shaft indicator -->
                        <circle
                          [attr.cx]="motor.size.width / 2"
                          [attr.cy]="motor.size.height / 2"
                          [attr.r]="Math.min(motor.size.width, motor.size.height) / 4"
                          fill="#fff"
                          stroke="#333"
                          stroke-width="1"/>

                        <!-- Rotating element -->
                        <g [attr.transform]="'translate(' + motor.size.width/2 + ',' + motor.size.height/2 + ')'"
                           [class.rotating]="isMotorRunning(motor)">
                          <line x1="-10" y1="0" x2="10" y2="0" stroke="#333" stroke-width="2"/>
                          <line x1="0" y1="-10" x2="0" y2="10" stroke="#333" stroke-width="2"/>
                        </g>

                        <!-- M label -->
                        <text
                          [attr.x]="motor.size.width - 12"
                          [attr.y]="12"
                          text-anchor="middle"
                          font-size="10"
                          font-weight="bold"
                          fill="#333">M</text>

                        <!-- State label -->
                        @if (motor.config.showState) {
                          <text
                            [attr.x]="motor.size.width / 2"
                            [attr.y]="motor.size.height + 15"
                            text-anchor="middle"
                            fill="#333"
                            font-size="10">
                            {{ getElementDisplayValue(motor) }}
                          </text>
                        }
                      }
                    </g>
                  }

                  @case ('image') {
                    <g class="image-element">
                      @if (asImage(element); as img) {
                        <image
                          x="0" y="0"
                          [attr.width]="img.size.width"
                          [attr.height]="img.size.height"
                          [attr.href]="img.config.src"
                          [attr.preserveAspectRatio]="getImagePreserveAspectRatio(img)"/>
                      }
                    </g>
                  }

                  @case ('shape') {
                    <g class="shape-element">
                      @if (asShape(element); as shape) {
                        @switch (shape.config.shapeType) {
                          @case ('rectangle') {
                            <rect
                              x="0" y="0"
                              [attr.width]="shape.size.width"
                              [attr.height]="shape.size.height"
                              [attr.rx]="shape.config.borderRadius ?? 0"
                              [attr.fill]="shape.style?.fillColor ?? '#e0e0e0'"
                              [attr.stroke]="shape.style?.strokeColor ?? '#666'"
                              [attr.stroke-width]="shape.style?.strokeWidth ?? 1"/>
                          }
                          @case ('circle') {
                            <circle
                              [attr.cx]="shape.size.width / 2"
                              [attr.cy]="shape.size.height / 2"
                              [attr.r]="Math.min(shape.size.width, shape.size.height) / 2"
                              [attr.fill]="shape.style?.fillColor ?? '#e0e0e0'"
                              [attr.stroke]="shape.style?.strokeColor ?? '#666'"
                              [attr.stroke-width]="shape.style?.strokeWidth ?? 1"/>
                          }
                          @case ('ellipse') {
                            <ellipse
                              [attr.cx]="shape.size.width / 2"
                              [attr.cy]="shape.size.height / 2"
                              [attr.rx]="shape.size.width / 2"
                              [attr.ry]="shape.size.height / 2"
                              [attr.fill]="shape.style?.fillColor ?? '#e0e0e0'"
                              [attr.stroke]="shape.style?.strokeColor ?? '#666'"
                              [attr.stroke-width]="shape.style?.strokeWidth ?? 1"/>
                          }
                          @case ('polygon') {
                            <polygon
                              [attr.points]="shape.config.points"
                              [attr.fill]="shape.style?.fillColor ?? '#e0e0e0'"
                              [attr.stroke]="shape.style?.strokeColor ?? '#666'"
                              [attr.stroke-width]="shape.style?.strokeWidth ?? 1"/>
                          }
                          @case ('line') {
                            <line
                              [attr.x1]="shape.config.lineStart?.x ?? 0"
                              [attr.y1]="shape.config.lineStart?.y ?? 0"
                              [attr.x2]="shape.config.lineEnd?.x ?? shape.size.width"
                              [attr.y2]="shape.config.lineEnd?.y ?? shape.size.height"
                              [attr.stroke]="shape.style?.strokeColor ?? '#666'"
                              [attr.stroke-width]="shape.style?.strokeWidth ?? 2"/>
                          }
                        }
                      }
                    </g>
                  }

                  @case ('gauge') {
                    <g class="gauge-element">
                      @if (asGauge(element); as gauge) {
                        @if (gauge.config.gaugeType === 'arc' || gauge.config.gaugeType === 'semicircle') {
                          <!-- Arc/Semicircle gauge background -->
                          <path
                            [attr.d]="getGaugeArcPath(gauge, false)"
                            fill="none"
                            [attr.stroke]="gauge.style?.strokeColor ?? '#e0e0e0'"
                            [attr.stroke-width]="8"
                            stroke-linecap="round"/>

                          <!-- Arc/Semicircle gauge value -->
                          <path
                            [attr.d]="getGaugeArcPath(gauge, true)"
                            fill="none"
                            [attr.stroke]="getElementColor(gauge)"
                            [attr.stroke-width]="8"
                            stroke-linecap="round"/>

                          <!-- Value text -->
                          @if (gauge.config.showValue) {
                            <text
                              [attr.x]="gauge.size.width / 2"
                              [attr.y]="gauge.config.gaugeType === 'semicircle' ? gauge.size.height - 10 : gauge.size.height / 2"
                              text-anchor="middle"
                              dominant-baseline="middle"
                              font-size="14"
                              font-weight="bold"
                              fill="#333">
                              {{ getElementDisplayValue(gauge) }}
                            </text>
                          }
                        } @else {
                          <!-- Linear gauge background -->
                          <rect
                            x="0" y="0"
                            [attr.width]="gauge.size.width"
                            [attr.height]="gauge.size.height"
                            rx="4"
                            [attr.fill]="gauge.style?.fillColor ?? '#e0e0e0'"
                            [attr.stroke]="gauge.style?.strokeColor ?? '#999'"
                            stroke-width="1"/>

                          <!-- Linear gauge fill -->
                          <rect
                            x="2" y="2"
                            [attr.width]="getLinearGaugeFillWidth(gauge)"
                            [attr.height]="gauge.size.height - 4"
                            rx="2"
                            [attr.fill]="getElementColor(gauge)"/>

                          <!-- Value text -->
                          @if (gauge.config.showValue) {
                            <text
                              [attr.x]="gauge.size.width / 2"
                              [attr.y]="gauge.size.height / 2"
                              text-anchor="middle"
                              dominant-baseline="middle"
                              font-size="12"
                              font-weight="bold"
                              fill="#333">
                              {{ getElementDisplayValue(gauge) }}
                            </text>
                          }
                        }
                      }
                    </g>
                  }

                  @default {
                    <!-- Placeholder for unsupported element types -->
                    <rect
                      x="0" y="0"
                      [attr.width]="$any(element).size.width"
                      [attr.height]="$any(element).size.height"
                      fill="#f0f0f0"
                      stroke="#ccc"
                      stroke-width="1"
                      stroke-dasharray="5,5"/>
                    <text
                      [attr.x]="$any(element).size.width / 2"
                      [attr.y]="$any(element).size.height / 2"
                      text-anchor="middle"
                      dominant-baseline="middle"
                      fill="#999"
                      font-size="10">
                      {{ $any(element).type }}
                    </text>
                  }
                }
              </g>
            }

            <!-- Elements that failed validation (AB#8151): visible placeholder naming the element -->
            @for (placeholder of invalidElements(); track placeholder.key) {
              <g class="element element-invalid"
                 [attr.data-id]="placeholder.issue.id"
                 [attr.transform]="'translate(' + placeholder.x + ',' + placeholder.y + ')'">
                <title>{{ placeholderTitle(placeholder) }}</title>
                <rect
                  x="0" y="0"
                  [attr.width]="placeholder.width"
                  [attr.height]="placeholder.height"
                  class="invalid-element-box"
                  fill="rgba(211, 47, 47, 0.08)"
                  stroke="#d32f2f"
                  stroke-width="1"
                  stroke-dasharray="4,3"/>
                <text
                  x="6"
                  [attr.y]="placeholder.height / 2"
                  dominant-baseline="middle"
                  fill="#d32f2f"
                  font-size="10">
                  ⚠ {{ placeholder.issue.label }}: {{ placeholderReason(placeholder) }}
                </text>
              </g>
            }

            <!-- Primitives (from Process Designer, with bindings applied) -->
            @for (primitive of boundPrimitives(); track primitive.id) {
              @if (primitive.visible !== false) {
                <g class="primitive"
                   [attr.data-id]="primitive.id"
                   [attr.data-type]="primitive.type"
                   [attr.transform]="getPrimitiveTransform(primitive)">
                  <!-- Animation elements (injected via innerHTML) -->
                  <g class="animations" [innerHTML]="getPrimitiveAnimationHtml(primitive)"></g>
                  <!-- Shape content -->
                  @switch (primitive.type) {
                    @case ('rectangle') {
                      <rect
                        x="0" y="0"
                        [attr.width]="$any(primitive).config.width"
                        [attr.height]="$any(primitive).config.height"
                        [attr.rx]="$any(primitive).config.cornerRadius ?? 0"
                        [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 0"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                    }
                    @case ('ellipse') {
                      <ellipse
                        cx="0" cy="0"
                        [attr.rx]="$any(primitive).config.radiusX ?? $any(primitive).config.rx ?? 50"
                        [attr.ry]="$any(primitive).config.radiusY ?? $any(primitive).config.ry ?? 50"
                        [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 0"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                    }
                    @case ('line') {
                      <line
                        [attr.x1]="$any(primitive).config.start.x"
                        [attr.y1]="$any(primitive).config.start.y"
                        [attr.x2]="$any(primitive).config.end.x"
                        [attr.y2]="$any(primitive).config.end.y"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 1"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"
                        [attr.marker-start]="$any(primitive).config.startMarker ? 'url(#' + $any(primitive).config.startMarker + ')' : null"
                        [attr.marker-end]="$any(primitive).config.endMarker ? 'url(#' + $any(primitive).config.endMarker + ')' : null"/>
                    }
                    @case ('polyline') {
                      <polyline
                        [attr.points]="getPolylinePoints($any(primitive))"
                        [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 1"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"/>
                    }
                    @case ('polygon') {
                      <polygon
                        [attr.points]="getPolygonPoints($any(primitive))"
                        [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 1"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                    }
                    @case ('path') {
                      <path
                        [attr.d]="$any(primitive).config.d"
                        [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                        [attr.stroke-width]="primitive.style?.stroke?.width ?? 1"
                        [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"
                        [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"/>
                    }
                    @case ('text') {
                      <text
                        [attr.x]="0"
                        [attr.y]="0"
                        [attr.font-family]="$any(primitive).config.textStyle?.fontFamily ?? 'sans-serif'"
                        [attr.font-size]="$any(primitive).config.textStyle?.fontSize ?? 14"
                        [attr.font-weight]="$any(primitive).config.textStyle?.fontWeight ?? 'normal'"
                        [attr.fill]="$any(primitive).config.textStyle?.color ?? primitive.style?.fill?.color ?? '#000'"
                        [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                        [attr.text-anchor]="$any(primitive).config.textStyle?.textAnchor ?? 'start'"
                        [attr.dominant-baseline]="$any(primitive).config.textStyle?.dominantBaseline ?? 'hanging'">
                        {{ $any(primitive).config.content }}
                      </text>
                    }
                    @case ('group') {
                      <!-- Group just renders children, no visual itself unless styled -->
                      @if (primitive.style?.fill?.color || primitive.style?.stroke?.color) {
                        @let groupBounds = getGroupBounds(primitive);
                        <rect
                          [attr.x]="groupBounds.x - primitive.position.x"
                          [attr.y]="groupBounds.y - primitive.position.y"
                          [attr.width]="groupBounds.width"
                          [attr.height]="groupBounds.height"
                          [attr.fill]="primitive.style?.fill?.color ?? 'none'"
                          [attr.fill-opacity]="primitive.style?.fill?.opacity ?? 1"
                          [attr.stroke]="primitive.style?.stroke?.color ?? 'none'"
                          [attr.stroke-width]="primitive.style?.stroke?.width ?? 0"
                          [attr.stroke-opacity]="primitive.style?.stroke?.opacity ?? 1"/>
                      }
                    }
                    @case ('image') {
                      <image
                        x="0" y="0"
                        [attr.width]="$any(primitive).config.width"
                        [attr.height]="$any(primitive).config.height"
                        [attr.href]="$any(primitive).config.src"
                        preserveAspectRatio="xMidYMid meet"/>
                    }
                  }
                </g>
              }
            }

            <!-- Symbol Instances (from Process Designer) -->
            @for (symbolInstance of diagramConfig()!.symbolInstances ?? []; track symbolInstance.id) {
              @let styleClasses = $safeNavigationMigration(getSymbolDefinition(symbolInstance)?.styleClasses);
              <g class="symbol-instance"
                 [attr.data-id]="symbolInstance.id"
                 [attr.transform]="getSymbolTransform(symbolInstance)">
                <!-- Render symbol primitives with bindings applied (top-level only) -->
                @for (primitive of getTopLevelSymbolPrimitives(symbolInstance); track primitive.id) {
                  @if (primitive.visible !== false) {
                    @if (isGroup(primitive)) {
                      <!-- Group: wrapper with ID for animation targeting, contains children -->
                      <g [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                         [attr.transform]="getPrimitiveTransform(primitive)">
                        <!-- Animation elements for the group -->
                        <g class="animations" [innerHTML]="getSymbolPrimitiveAnimationHtml(primitive, symbolInstance)"></g>
                        <!-- Group children (coordinates adjusted relative to group position) -->
                        @for (child of getGroupChildPrimitives(symbolInstance, primitive); track child.id) {
                          @if (child.visible !== false) {
                            <g [attr.transform]="getGroupChildTransform(child, primitive)">
                              <g class="animations" [innerHTML]="getSymbolPrimitiveAnimationHtml(child, symbolInstance)"></g>
                              @switch (child.type) {
                                @case ('rectangle') {
                                  @if (hasFillLevel(child)) {
                                    <!-- Rectangle with fillLevel in group -->
                                    <g [innerHTML]="getRectangleWithFillLevelHtml(child, symbolInstance, styleClasses)"></g>
                                  } @else {
                                    <rect
                                      [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                      x="0" y="0"
                                      [attr.width]="$any(child).config.width"
                                      [attr.height]="$any(child).config.height"
                                      [attr.rx]="$any(child).config.cornerRadius ?? 0"
                                      [attr.fill]="getFillColor(child, styleClasses)"
                                      [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                      [attr.stroke]="getStrokeColor(child, styleClasses)"
                                      [attr.stroke-width]="getStrokeWidth(child, styleClasses, 0)"
                                      [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                      [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(child.style?.stroke?.dashArray))"/>
                                  }
                                }
                                @case ('ellipse') {
                                  <ellipse
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    cx="0" cy="0"
                                    [attr.rx]="$any(child).config.radiusX ?? $any(child).config.rx ?? 50"
                                    [attr.ry]="$any(child).config.radiusY ?? $any(child).config.ry ?? 50"
                                    [attr.fill]="getFillColor(child, styleClasses)"
                                    [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                    [attr.stroke]="getStrokeColor(child, styleClasses)"
                                    [attr.stroke-width]="getStrokeWidth(child, styleClasses, 0)"
                                    [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                    [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(child.style?.stroke?.dashArray))"/>
                                }
                                @case ('line') {
                                  @let lineCoords = getGroupChildLineCoords(child, primitive);
                                  <line
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    [attr.x1]="lineCoords.x1"
                                    [attr.y1]="lineCoords.y1"
                                    [attr.x2]="lineCoords.x2"
                                    [attr.y2]="lineCoords.y2"
                                    [attr.stroke]="getStrokeColor(child, styleClasses)"
                                    [attr.stroke-width]="getStrokeWidth(child, styleClasses)"
                                    [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                    [attr.stroke-dasharray]="getEffectiveStrokeDashArray(child)"/>
                                  <!-- Flow particles for line in group -->
                                  @if (hasFlowParticles(child)) {
                                    <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(child, symbolInstance)"></g>
                                  }
                                }
                                @case ('polyline') {
                                  <polyline
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    [attr.points]="getGroupChildPoints(child, primitive)"
                                    [attr.fill]="getFillColor(child, styleClasses)"
                                    [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                    [attr.stroke]="getStrokeColor(child, styleClasses)"
                                    [attr.stroke-width]="getStrokeWidth(child, styleClasses)"
                                    [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                    [attr.stroke-dasharray]="getEffectiveStrokeDashArray(child)"/>
                                  <!-- Flow particles for polyline in group -->
                                  @if (hasFlowParticles(child)) {
                                    <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(child, symbolInstance)"></g>
                                  }
                                }
                                @case ('polygon') {
                                  <polygon
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    [attr.points]="getGroupChildPoints(child, primitive)"
                                    [attr.fill]="getFillColor(child, styleClasses)"
                                    [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                    [attr.stroke]="getStrokeColor(child, styleClasses)"
                                    [attr.stroke-width]="getStrokeWidth(child, styleClasses)"
                                    [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                    [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(child.style?.stroke?.dashArray))"/>
                                }
                                @case ('path') {
                                  <path
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    [attr.d]="$any(child).config.d"
                                    [attr.fill]="getFillColor(child, styleClasses)"
                                    [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                    [attr.stroke]="getStrokeColor(child, styleClasses)"
                                    [attr.stroke-width]="getStrokeWidth(child, styleClasses)"
                                    [attr.stroke-opacity]="getStrokeOpacity(child, styleClasses)"
                                    [attr.stroke-dasharray]="getEffectiveStrokeDashArray(child)"/>
                                  <!-- Flow particles for path in group -->
                                  @if (hasFlowParticles(child)) {
                                    <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(child, symbolInstance)"></g>
                                  }
                                }
                                @case ('text') {
                                  <text
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    [attr.x]="0"
                                    [attr.y]="0"
                                    [attr.font-family]="$any(child).config.textStyle?.fontFamily ?? 'sans-serif'"
                                    [attr.font-size]="$any(child).config.textStyle?.fontSize ?? 14"
                                    [attr.font-weight]="$any(child).config.textStyle?.fontWeight ?? 'normal'"
                                    [attr.fill]="$any(child).config.textStyle?.color ?? getFillColor(child, styleClasses, '#000')"
                                    [attr.fill-opacity]="getFillOpacity(child, styleClasses)"
                                    [attr.text-anchor]="$any(child).config.textStyle?.textAnchor ?? 'start'"
                                    [attr.dominant-baseline]="$any(child).config.textStyle?.dominantBaseline ?? 'hanging'">
                                    {{ $any(child).config.content }}
                                  </text>
                                }
                                @case ('image') {
                                  <image
                                    [attr.id]="getSymbolShapeId(symbolInstance, child)"
                                    x="0" y="0"
                                    [attr.width]="$any(child).config.width"
                                    [attr.height]="$any(child).config.height"
                                    [attr.href]="$any(child).config.src"
                                    preserveAspectRatio="xMidYMid meet"/>
                                }
                              }
                            </g>
                          }
                        }
                      </g>
                    } @else {
                      <!-- Non-group primitive -->
                      <g [attr.transform]="getPrimitiveTransform(primitive)">
                        <!-- Animation elements -->
                        <g class="animations" [innerHTML]="getSymbolPrimitiveAnimationHtml(primitive, symbolInstance)"></g>
                        <!-- Shape content (with ID for animation targeting via href) -->
                        @switch (primitive.type) {
                          @case ('rectangle') {
                            @if (hasFillLevel(primitive)) {
                              <!-- Rectangle with fillLevel - use clip-path for tank visualization -->
                              <g [innerHTML]="getRectangleWithFillLevelHtml(primitive, symbolInstance, styleClasses)"></g>
                            } @else {
                              <rect
                                [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                                x="0" y="0"
                                [attr.width]="$any(primitive).config.width"
                                [attr.height]="$any(primitive).config.height"
                                [attr.rx]="$any(primitive).config.cornerRadius ?? 0"
                                [attr.fill]="getFillColor(primitive, styleClasses)"
                                [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                                [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                                [attr.stroke-width]="getStrokeWidth(primitive, styleClasses, 0)"
                                [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                                [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                            }
                          }
                          @case ('ellipse') {
                            <ellipse
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              cx="0" cy="0"
                              [attr.rx]="$any(primitive).config.radiusX ?? $any(primitive).config.rx ?? 50"
                              [attr.ry]="$any(primitive).config.radiusY ?? $any(primitive).config.ry ?? 50"
                              [attr.fill]="getFillColor(primitive, styleClasses)"
                              [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                              [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                              [attr.stroke-width]="getStrokeWidth(primitive, styleClasses, 0)"
                              [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                              [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                          }
                          @case ('line') {
                            <line
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              [attr.x1]="$any(primitive).config.start.x"
                              [attr.y1]="$any(primitive).config.start.y"
                              [attr.x2]="$any(primitive).config.end.x"
                              [attr.y2]="$any(primitive).config.end.y"
                              [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                              [attr.stroke-width]="getStrokeWidth(primitive, styleClasses)"
                              [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                              [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"/>
                            <!-- Flow particles for line -->
                            @if (hasFlowParticles(primitive)) {
                              <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(primitive, symbolInstance)"></g>
                            }
                          }
                          @case ('polyline') {
                            <polyline
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              [attr.points]="getPolylinePoints($any(primitive))"
                              [attr.fill]="getFillColor(primitive, styleClasses)"
                              [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                              [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                              [attr.stroke-width]="getStrokeWidth(primitive, styleClasses)"
                              [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                              [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"/>
                            <!-- Flow particles for polyline -->
                            @if (hasFlowParticles(primitive)) {
                              <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(primitive, symbolInstance)"></g>
                            }
                          }
                          @case ('polygon') {
                            <polygon
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              [attr.points]="getPolygonPoints($any(primitive))"
                              [attr.fill]="getFillColor(primitive, styleClasses)"
                              [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                              [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                              [attr.stroke-width]="getStrokeWidth(primitive, styleClasses)"
                              [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                              [attr.stroke-dasharray]="getStrokeDashArray($safeNavigationMigration(primitive.style?.stroke?.dashArray))"/>
                          }
                          @case ('path') {
                            <path
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              [attr.d]="$any(primitive).config.d"
                              [attr.fill]="getFillColor(primitive, styleClasses)"
                              [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                              [attr.stroke]="getStrokeColor(primitive, styleClasses)"
                              [attr.stroke-width]="getStrokeWidth(primitive, styleClasses)"
                              [attr.stroke-opacity]="getStrokeOpacity(primitive, styleClasses)"
                              [attr.stroke-dasharray]="getEffectiveStrokeDashArray(primitive)"/>
                            <!-- Flow particles for path -->
                            @if (hasFlowParticles(primitive)) {
                              <g class="flow-particles" [innerHTML]="getFlowParticlesHtml(primitive, symbolInstance)"></g>
                            }
                          }
                          @case ('text') {
                            <text
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              [attr.x]="0"
                              [attr.y]="0"
                              [attr.font-family]="$any(primitive).config.textStyle?.fontFamily ?? 'sans-serif'"
                              [attr.font-size]="$any(primitive).config.textStyle?.fontSize ?? 14"
                              [attr.font-weight]="$any(primitive).config.textStyle?.fontWeight ?? 'normal'"
                              [attr.fill]="$any(primitive).config.textStyle?.color ?? getFillColor(primitive, styleClasses, '#000')"
                              [attr.fill-opacity]="getFillOpacity(primitive, styleClasses)"
                              [attr.text-anchor]="$any(primitive).config.textStyle?.textAnchor ?? 'start'"
                              [attr.dominant-baseline]="$any(primitive).config.textStyle?.dominantBaseline ?? 'hanging'">
                              {{ $any(primitive).config.content }}
                            </text>
                          }
                          @case ('image') {
                            <image
                              [attr.id]="getSymbolShapeId(symbolInstance, primitive)"
                              x="0" y="0"
                              [attr.width]="$any(primitive).config.width"
                              [attr.height]="$any(primitive).config.height"
                              [attr.href]="$any(primitive).config.src"
                              preserveAspectRatio="xMidYMid meet"/>
                          }
                        }
                      </g>
                    }
                  }
                }
              </g>
            }
          </svg>
        </div>
      } @else {
        <div class="no-config">
          <span>{{ texts().noDiagramConfigured }}</span>
        </div>
      }
      @if (!isLoading() && !error() && diagramIssues().length > 0) {
        <div class="diagram-issue-badge" role="status" [attr.title]="diagramIssueText()">
          <span class="binding-error-icon" aria-hidden="true">⚠</span>
          <span class="binding-error-text">{{ diagramIssueText() }}</span>
        </div>
      }
      @if (!isLoading() && !error() && bindingErrors().length > 0) {
        <div class="binding-error-badge" role="status" [attr.title]="bindingErrorText()">
          <span class="binding-error-icon" aria-hidden="true">⚠</span>
          <span class="binding-error-text">{{ bindingErrorText() }}</span>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .process-widget {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background-color: var(--process-bg, #fafafa);
    }

    .error-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      padding: 1rem;
      color: var(--kendo-color-error, #d32f2f);
    }

    .error-icon {
      font-size: 2rem;
    }

    .error-message {
      font-size: 0.875rem;
      text-align: center;
    }

    .no-config {
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--kendo-color-subtle, #999);
      font-style: italic;
    }

    .diagram-container {
      position: relative;
      overflow: hidden;
    }

    /* Names the bindings that failed (AB#8023); the diagram keeps rendering. */
    .binding-error-badge {
      position: absolute;
      top: 4px;
      right: 4px;
      max-width: calc(100% - 8px);
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 0.75rem;
      color: var(--kendo-color-error, #d32f2f);
      background-color: var(--kendo-color-surface-alt, #ffffff);
      border: 1px solid var(--kendo-color-error, #d32f2f);
      z-index: 1;
    }

    /* Names the diagram elements that were skipped as invalid (AB#8151). */
    .diagram-issue-badge {
      position: absolute;
      bottom: 4px;
      left: 4px;
      max-width: calc(100% - 8px);
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 0.75rem;
      color: var(--kendo-color-error, #d32f2f);
      background-color: var(--kendo-color-surface-alt, #ffffff);
      border: 1px solid var(--kendo-color-error, #d32f2f);
      z-index: 1;
    }

    .binding-error-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .diagram-container.fit-to-bounds {
      width: 100% !important;
      height: 100% !important;
    }

    .process-svg {
      display: block;
    }

    .diagram-container.fit-to-bounds .process-svg {
      width: 100%;
      height: 100%;
    }

    /* Canvas background - themeable via CSS variable */
    .canvas-background {
      fill: var(--process-canvas-bg, #fafafa);
    }

    /* Element styles */
    .element {
      cursor: default;
    }

    .element.interactive {
      cursor: pointer;
    }

    .element.interactive:hover {
      filter: brightness(1.1);
    }

    .tank-fill {
      transition: height 0.5s ease-out, y 0.5s ease-out;
    }

    .tank-label {
      pointer-events: none;
      user-select: none;
    }

    /* Pump rotation animation */
    .pump-element .rotating {
      animation: rotate 1s linear infinite;
      transform-origin: center;
    }

    @keyframes rotate {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* Status light blinking */
    .blinking {
      animation: blink 1s ease-in-out infinite;
    }

    @keyframes blink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }

    /* Connection flow animation */
    .connection-flow {
      animation: flow 2s linear infinite;
    }

    @keyframes flow {
      from { stroke-dashoffset: 0; }
      to { stroke-dashoffset: -40; }
    }

    /* Digital display */
    .digital-display-value {
      font-family: 'Courier New', monospace;
      letter-spacing: 2px;
    }
  `]
})
export class ProcessWidgetComponent implements DashboardWidget<ProcessWidgetConfig>, OnInit, OnChanges {

  @Input() config!: ProcessWidgetConfig;

  @ViewChild('containerRef') containerRef!: ElementRef<HTMLDivElement>;

  private readonly dataService = inject(ProcessDataService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly symbolLibraryService = inject(SymbolLibraryService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);
  /** Host language for `text.value` bindings (AB#8022); no language = de-AT. */
  private readonly formatLocale = injectMeshBoardFormatLocale();

  /** Texts of the widget and of its helpers in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_PROCESS_WIDGET_MESSAGES>;
  private readonly diagramTexts: Signal<typeof DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES>;
  private readonly dataTexts: Signal<typeof DEFAULT_PROCESS_DATA_SERVICE_MESSAGES>;
  private readonly bindingTexts: Signal<typeof DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES>;
  private readonly editorTexts: Signal<typeof DEFAULT_PROCESS_BINDING_EDITOR_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(PROCESS_WIDGET_I18N_AREA, DEFAULT_PROCESS_WIDGET_MESSAGES);
    this.diagramTexts = injectMeshBoardTexts(PROCESS_DIAGRAM_VALIDATION_I18N_AREA, DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES);
    this.dataTexts = injectMeshBoardTexts(PROCESS_DATA_SERVICE_I18N_AREA, DEFAULT_PROCESS_DATA_SERVICE_MESSAGES);
    this.bindingTexts = injectMeshBoardTexts(PROCESS_WIDGET_BINDINGS_I18N_AREA, DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES);
    this.editorTexts = injectMeshBoardTexts(PROCESS_BINDING_EDITOR_I18N_AREA, DEFAULT_PROCESS_BINDING_EDITOR_MESSAGES);
  }

  // Math reference for template
  protected readonly Math = Math;

  // State signals
  private readonly _isLoading = signal(false);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_PROCESS_WIDGET_MESSAGES, string>>>(null);
  private readonly _diagramConfig = signal<ProcessDiagramConfig | null>(null);
  /** Problems found when the diagram was loaded; invalid elements are skipped, not rendered (AB#8151). */
  private readonly _diagramIssues = signal<ProcessDiagramIssue[]>([]);
  private readonly _invalidElements = signal<ProcessElementPlaceholder[]>([]);
  private readonly _runtimeState = signal<ProcessDiagramRuntimeState | null>(null);
  private readonly _symbolDefinitions = signal<Map<string, SymbolDefinition>>(new Map());
  private readonly _boundData = signal<BoundDataResult | null>(null);
  /** Loaded results per binding name (AB#8023); pending bindings are absent. */
  private readonly _boundDataByBinding = signal<ReadonlyMap<string, BoundDataResult>>(new Map());
  /** Console messages already written by this widget instance (each is reported once). */
  private readonly reportedWarnings = new Set<string>();
  /**
   * Generation of the latest `loadDiagram()` call: a slower, older load (e.g. of
   * the previous leader pick) never overwrites the bound data of a newer one.
   */
  private loadGeneration = 0;

  readonly isLoading = this._isLoading.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));
  readonly diagramConfig = this._diagramConfig.asReadonly();
  readonly diagramIssues = this._diagramIssues.asReadonly();
  readonly invalidElements = this._invalidElements.asReadonly();
  readonly diagramIssueText = computed(() => describeProcessDiagramIssues(this._diagramIssues(), this.diagramTexts()));
  readonly data = computed(() => this._runtimeState());

  /**
   * Bound data from widget data binding configuration.
   * Contains entity or query data that can be used for dynamic values in the diagram.
   */
  readonly boundData = this._boundData.asReadonly();

  /** Loaded results per binding name (AB#8023). Pending bindings have no entry. */
  readonly boundDataByBinding = this._boundDataByBinding.asReadonly();

  /**
   * Bindings whose load failed, for the error badge (AB#8023). Only for widgets
   * with named `bindings`: a legacy single-binding widget keeps its previous
   * behaviour (diagram without values, no badge).
   */
  readonly bindingErrors = computed<{ name: string; message: string }[]>(() => {
    const errors: { name: string; message: string }[] = [];
    const results = this._boundDataByBinding();
    if (!hasNamedProcessBindings(this.config)) {
      return errors;
    }
    for (const [name, result] of results) {
      if (result.error) {
        errors.push({ name, message: this.bindingErrorMessage(name, result) });
      }
    }
    return errors;
  });

  /** Text of the error badge: "Binding pv: <message>; Binding netz: …". */
  readonly bindingErrorText = computed(() => {
    const texts = this.texts();
    return this.bindingErrors()
      .map(e => formatMeshBoardMessage(texts.bindingError, { name: e.name, message: e.message }))
      .join(texts.bindingErrorSeparator);
  });

  /** The error of a binding in the host language; server messages as sent. */
  private bindingErrorMessage(name: string, result: BoundDataResult): string {
    const errorText = result.errorText;
    if (errorText?.kind === 'data') {
      return processDataErrorMessage(errorText.code, errorText.values, this.dataTexts());
    }
    if (errorText?.kind === 'bindingConfig') {
      const binding = resolveProcessBindings(this.config).find(b => b.name === name);
      const message = binding ? processBindingConfigError(binding, this.bindingTexts()) : undefined;
      return message ?? result.error ?? '';
    }
    return result.error ?? '';
  }

  /** Tooltip of an invalid-element placeholder in the host language. */
  protected placeholderTitle(placeholder: ProcessElementPlaceholder): string {
    return processDiagramIssueMessage(placeholder.issue, this.diagramTexts());
  }

  /** Reason shown in an invalid-element placeholder in the host language. */
  protected placeholderReason(placeholder: ProcessElementPlaceholder): string {
    return processDiagramIssueReason(placeholder.issue, this.diagramTexts());
  }

  // Computed SVG properties
  readonly viewBox = computed(() => {
    const diagram = this._diagramConfig();
    if (!diagram) return '0 0 800 600';
    return `0 0 ${diagram.canvas.width} ${diagram.canvas.height}`;
  });

  readonly svgWidth = computed(() => {
    if (this.config.fitToBounds !== false) return '100%';
    return this._diagramConfig()?.canvas.width ?? 800;
  });

  readonly svgHeight = computed(() => {
    if (this.config.fitToBounds !== false) return '100%';
    return this._diagramConfig()?.canvas.height ?? 600;
  });

  /**
   * Computed animation enabled states.
   * Evaluates animation bindings to determine which animations should be active.
   */
  readonly animationEnabledStates = computed<Record<string, boolean>>(() => {
    const states: Record<string, boolean> = {};
    const diagram = this._diagramConfig();
    const boundData = this._boundDataByBinding();

    if (!diagram?.propertyBindings || diagram.propertyBindings.length === 0) {
      return states;
    }

    // Filter bindings that control animations
    const animationBindings = diagram.propertyBindings.filter(
      b => b.effectType === 'animation.enabled' && b.animationId
    );

    if (animationBindings.length === 0) {
      return states;
    }

    // Build property values from bound data
    const propertyValues = boundData.size > 0
      ? this.buildPropertyValuesFromBoundData(
        diagram.transformProperties ?? [],
        this.config.propertyMappings ?? [],
        boundData
      )
      : {};

    // Evaluate each animation binding
    for (const binding of animationBindings) {
      const propertyValue = propertyValues[binding.propertyId];

      // Build expression context
      const context: Record<string, number | string | boolean> = {};
      if (typeof propertyValue === 'number' || typeof propertyValue === 'string' || typeof propertyValue === 'boolean') {
        context['value'] = propertyValue;
      } else {
        context['value'] = 0;
      }

      // Evaluate expression to determine if animation is enabled
      const result = this.expressionEvaluator.evaluate(binding.expression, context);
      const key = binding.targetId ? `${binding.targetId}:${binding.animationId}` : binding.animationId!;
      states[key] = result.success && Boolean(result.value);
    }

    return states;
  });

  /**
   * Primitives with runtime bindings applied.
   * Uses property values built from bound data and the diagram's propertyBindings.
   */
  readonly boundPrimitives = computed<PrimitiveBase[]>(() => {
    const diagram = this._diagramConfig();
    const boundData = this._boundDataByBinding();

    if (!diagram?.primitives) {
      return [];
    }

    // If no bindings, return original primitives. Without bound data only a
    // text.value binding changes anything: it shows "–" instead of the static
    // design-time text (AB#8022); every other effect waits for data as before.
    if (!diagram.propertyBindings || diagram.propertyBindings.length === 0) {
      return diagram.primitives;
    }
    if (boundData.size === 0 && !diagram.propertyBindings.some(b => b.effectType === 'text.value')) {
      return diagram.primitives;
    }

    // Build property values from bound data using mappings
    const noValue = new Set<string>();
    const propertyValues = this.buildPropertyValuesFromBoundData(
      diagram.transformProperties ?? [],
      this.config.propertyMappings ?? [],
      boundData,
      noValue
    );

    // Apply bindings to primitives
    return this.applyBindingsToPrimitives(
      diagram.primitives,
      diagram.propertyBindings,
      propertyValues,
      diagram.transformProperties,
      noValue
    );
  });

  ngOnInit(): void {
    this.loadDiagram();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.loadDiagram();
    }
  }

  refresh(): void {
    this.loadDiagram();
  }

  /**
   * Loads the process diagram configuration and data
   */
  private async loadDiagram(): Promise<void> {
    const generation = ++this.loadGeneration;
    this._isLoading.set(true);
    this._error.set(null);
    this._boundData.set(null);
    this._boundDataByBinding.set(new Map());
    // A bound entity-selector scope that is still resolving keeps the widget loading
    // until the refresh that follows the resolution (AB#7721).
    let scopePending = false;

    try {
      // Check for inline config first
      if (this.config.inlineConfig) {
        const inline = this.acceptDiagram(this.config.inlineConfig);
        this._diagramConfig.set(applyConnectionDirections(inline, this.config.connectionDirections));
        await this.loadSymbolDefinitions(inline);
        await this.loadRuntimeData();
        scopePending = await this.loadBoundData(generation);
        return;
      }

      // Load from backend by rtId
      if (this.config.processDiagramRtId) {
        const diagram = this.acceptDiagram(await this.dataService.loadDiagram(this.config.processDiagramRtId));
        // Connection directions picked in the widget (AB#8025) re-point the
        // direction effects of their lines; the stored diagram stays unchanged.
        this._diagramConfig.set(applyConnectionDirections(diagram, this.config.connectionDirections));
        await this.loadSymbolDefinitions(diagram);
        await this.loadRuntimeData();
        scopePending = await this.loadBoundData(generation);
        return;
      }

      // No configuration
      this._error.set({ text: 'noDiagramConfigured' });
    } catch (err) {
      console.error('Error loading process diagram:', err);
      this._error.set({ text: 'loadFailed' });
    } finally {
      if (!scopePending && generation === this.loadGeneration) {
        this._isLoading.set(false);
      }
    }
  }

  /**
   * Validates the loaded diagram (AB#8151): invalid elements are replaced by a visible
   * placeholder and reported once on the console; the stored diagram is not modified.
   */
  private acceptDiagram(diagram: ProcessDiagramConfig): ProcessDiagramConfig {
    const result = sanitizeProcessDiagram(diagram);
    this._diagramIssues.set(result.issues);
    this._invalidElements.set(result.placeholders);
    for (const issue of result.issues) {
      this.warnOnce(`[ProcessWidget] ${this.config.title || this.config.id}: skipped invalid diagram ${issue.kind} ${issue.message}`);
    }
    return result.diagram;
  }

  /**
   * Loads bound data based on widget data binding configuration.
   * Returns `true` when the bound entity-selector scope is still resolving (AB#7721).
   */
  private async loadBoundData(generation: number): Promise<boolean> {
    this.reportBindingIssues();

    try {
      // Every binding loads in parallel (AB#8023): the named `bindings`, or the
      // implicit legacy binding `default`. No binding configured → nothing to load.
      const results = await this.dataService.loadBindings(this.config);
      if (generation !== this.loadGeneration) {
        // A newer load started meanwhile (e.g. leader pick changed): drop this result.
        return false;
      }
      if (results.size === 0) {
        return false;
      }

      // A pending binding (selector scope still resolving) gets no value and does
      // not blank the others. Only when every binding is pending does the widget
      // stay loading until the refresh that follows the resolution (AB#7721) —
      // for a legacy widget that is exactly its single binding.
      const loaded = new Map<string, BoundDataResult>();
      for (const [name, result] of results) {
        if (!result.pending) {
          loaded.set(name, result);
        }
      }
      if (loaded.size === 0) {
        return true;
      }

      this._boundDataByBinding.set(loaded);
      this._boundData.set(loaded.get(DEFAULT_PROCESS_BINDING_NAME) ?? null);
    } catch (err) {
      console.error('Error loading bound data:', err);
      // Don't set error - diagram still displays, just without bound data
    }
    return false;
  }

  /** Writes the config issues of the bindings to the console, each once per widget instance. */
  private reportBindingIssues(): void {
    const selectorIds = (this.stateService.getConfig().entitySelectors ?? []).map(s => s.id);
    const properties = this._diagramConfig()?.transformProperties;
    const propertyTypes = properties ? new Map(properties.map(p => [p.id, p.type as string])) : undefined;
    for (const issue of validateProcessWidgetBindings(this.config, selectorIds, propertyTypes, this.bindingTexts())) {
      this.warnOnce(`[ProcessWidget] ${this.config.title || this.config.id}: ${issue.message}`);
    }
    const diagram = this._diagramConfig();
    if (diagram) {
      for (const message of connectionDirectionIssues(diagram, this.config.connectionDirections, this.editorTexts())) {
        this.warnOnce(`[ProcessWidget] ${this.config.title || this.config.id}: ${message}`);
      }
    }
  }

  private warnOnce(message: string): void {
    if (this.reportedWarnings.has(message)) {
      return;
    }
    this.reportedWarnings.add(message);
    console.warn(message);
  }

  /**
   * Loads symbol definitions for all symbol instances in the diagram
   */
  private async loadSymbolDefinitions(diagram: ProcessDiagramConfig): Promise<void> {
    const symbolInstances = diagram.symbolInstances ?? [];
    if (symbolInstances.length === 0) {
      return;
    }

    // Collect unique symbol rtIds
    const symbolRtIds = new Set<string>();
    for (const instance of symbolInstances) {
      if (instance.symbolRtId) {
        symbolRtIds.add(instance.symbolRtId);
      }
    }

    if (symbolRtIds.size === 0) {
      return;
    }

    // Load each symbol definition
    const definitions = new Map<string, SymbolDefinition>();
    for (const rtId of symbolRtIds) {
      try {
        const definition = await this.symbolLibraryService.loadSymbol(rtId);
        definitions.set(rtId, definition);

        // Also load nested symbol definitions recursively
        await this.loadNestedSymbolDefinitions(definition, definitions);
      } catch (error) {
        console.warn(`Failed to load symbol definition ${rtId}:`, error);
      }
    }

    this._symbolDefinitions.set(definitions);
  }

  /**
   * Recursively load symbol definitions for nested symbol instances.
   */
  private async loadNestedSymbolDefinitions(
    symbolDef: SymbolDefinition,
    cache: Map<string, SymbolDefinition>
  ): Promise<void> {
    const nestedInstances = symbolDef.symbolInstances ?? [];

    for (const nestedInst of nestedInstances) {
      // Skip if already loaded
      if (cache.has(nestedInst.symbolRtId)) {
        continue;
      }

      try {
        const nestedDef = await this.symbolLibraryService.loadSymbol(nestedInst.symbolRtId);
        cache.set(nestedInst.symbolRtId, nestedDef);

        // Recursively load nested symbols
        await this.loadNestedSymbolDefinitions(nestedDef, cache);
      } catch (error) {
        console.warn(`Failed to load nested symbol ${nestedInst.symbolRtId}:`, error);
      }
    }
  }

  /**
   * Loads runtime data for all elements
   */
  private async loadRuntimeData(): Promise<void> {
    const diagram = this._diagramConfig();
    if (!diagram) return;

    try {
      const state = await this.dataService.loadRuntimeData(diagram);
      this._runtimeState.set(state);
    } catch (err) {
      console.error('Error loading runtime data:', err);
      // Don't set error - diagram still displays, just without data
    }
  }

  // ============================================================================
  // Type Guards
  // ============================================================================

  protected asTank(element: ProcessElement): TankElementConfig | null {
    return element.type === 'tank' ? element as TankElementConfig : null;
  }

  protected asValve(element: ProcessElement): ValveElementConfig | null {
    return element.type === 'valve' ? element as ValveElementConfig : null;
  }

  protected asPump(element: ProcessElement): PumpElementConfig | null {
    return element.type === 'pump' ? element as PumpElementConfig : null;
  }

  protected asStatusLight(element: ProcessElement): StatusLightElementConfig | null {
    return element.type === 'statusLight' ? element as StatusLightElementConfig : null;
  }

  protected asDigitalDisplay(element: ProcessElement): DigitalDisplayElementConfig | null {
    return element.type === 'digitalDisplay' ? element as DigitalDisplayElementConfig : null;
  }

  protected asLabel(element: ProcessElement): LabelElementConfig | null {
    return element.type === 'label' ? element as LabelElementConfig : null;
  }

  protected asCustomSvg(element: ProcessElement): CustomSvgElementConfig | null {
    return element.type === 'customSvg' ? element as CustomSvgElementConfig : null;
  }

  protected asSilo(element: ProcessElement): SiloElementConfig | null {
    return element.type === 'silo' ? element as SiloElementConfig : null;
  }

  protected asVessel(element: ProcessElement): VesselElementConfig | null {
    return element.type === 'vessel' ? element as VesselElementConfig : null;
  }

  protected asMotor(element: ProcessElement): MotorElementConfig | null {
    return element.type === 'motor' ? element as MotorElementConfig : null;
  }

  protected asImage(element: ProcessElement): ImageElementConfig | null {
    return element.type === 'image' ? element as ImageElementConfig : null;
  }

  protected asShape(element: ProcessElement): ShapeElementConfig | null {
    return element.type === 'shape' ? element as ShapeElementConfig : null;
  }

  protected asGauge(element: ProcessElement): ProcessGaugeElementConfig | null {
    return element.type === 'gauge' ? element as ProcessGaugeElementConfig : null;
  }

  // ============================================================================
  // Element Rendering Helpers
  // ============================================================================

  protected getElementTransform(element: ProcessElement): string {
    let transform = `translate(${element.position.x}, ${element.position.y})`;
    if (element.rotation) {
      const cx = element.size.width / 2;
      const cy = element.size.height / 2;
      transform += ` rotate(${element.rotation}, ${cx}, ${cy})`;
    }
    return transform;
  }

  protected getElementColor(element: ProcessElement): string {
    const runtimeData = this.getElementRuntimeData(element.id);

    // Check for computed color from thresholds
    if (runtimeData?.computedColor) {
      return runtimeData.computedColor;
    }

    // Default colors based on element type and state
    switch (element.type) {
      case 'tank': {
        const tank = element as TankElementConfig;
        return tank.config.fillColor ?? '#42a5f5';
      }
      case 'silo': {
        const silo = element as SiloElementConfig;
        return silo.config.fillColor ?? '#42a5f5';
      }
      case 'vessel': {
        const vessel = element as VesselElementConfig;
        return vessel.config.fillColor ?? '#42a5f5';
      }
      case 'valve': {
        const valve = element as ValveElementConfig;
        const isOpen = this.getElementValue(element);
        if (isOpen === true || isOpen === 'open' || isOpen === 'OPEN') {
          return valve.config.openColor ?? '#4caf50';
        }
        return valve.config.closedColor ?? '#f44336';
      }
      case 'pump': {
        const pump = element as PumpElementConfig;
        const isRunning = this.isPumpRunning(pump);
        if (isRunning) {
          return pump.config.runningColor ?? '#4caf50';
        }
        return pump.config.stoppedColor ?? '#9e9e9e';
      }
      case 'motor': {
        const motor = element as MotorElementConfig;
        const isRunning = this.isMotorRunning(motor);
        if (isRunning) {
          return motor.config.runningColor ?? '#4caf50';
        }
        return motor.config.stoppedColor ?? '#9e9e9e';
      }
      case 'statusLight': {
        const light = element as StatusLightElementConfig;
        const isOn = this.isStatusLightOn(light);
        if (isOn) {
          return light.config.onColor ?? '#4caf50';
        }
        return light.config.offColor ?? '#9e9e9e';
      }
      case 'gauge': {
        const gauge = element as ProcessGaugeElementConfig;
        return gauge.config.valueColor ?? '#1976d2';
      }
      default:
        return element.style?.fillColor ?? '#e0e0e0';
    }
  }

  protected getElementDisplayValue(element: ProcessElement): string {
    const runtimeData = this.getElementRuntimeData(element.id);
    if (runtimeData?.displayValue) {
      return runtimeData.displayValue;
    }

    // Format based on element type
    const value = this.getElementValue(element);
    if (value === undefined || value === null) {
      return '--';
    }

    const transform = element.dataBinding?.transform;
    if (transform) {
      const prefix = transform.prefix ?? '';
      const suffix = transform.suffix ?? '';
      const decimals = transform.decimals ?? 0;

      if (typeof value === 'number') {
        return `${prefix}${value.toFixed(decimals)}${suffix}`;
      }
      return `${prefix}${value}${suffix}`;
    }

    return String(value);
  }

  protected getElementValue(element: ProcessElement): unknown {
    const runtimeData = this.getElementRuntimeData(element.id);
    return runtimeData?.value;
  }

  protected getElementRuntimeData(elementId: string): ElementRuntimeData | undefined {
    return this._runtimeState()?.elements.get(elementId);
  }

  // ============================================================================
  // Tank Helpers
  // ============================================================================

  protected getTankFillHeight(tank: TankElementConfig): number {
    const value = this.getElementValue(tank);
    if (typeof value !== 'number') return 0;

    const transform = tank.dataBinding?.transform;
    const max = transform?.max ?? 100;
    const percentage = Math.min(100, Math.max(0, (value / max) * 100));

    return ((tank.size.height - 4) * percentage) / 100;
  }

  protected getTankFillY(tank: TankElementConfig): number {
    const fillHeight = this.getTankFillHeight(tank);
    return tank.size.height - fillHeight - 2;
  }

  // ============================================================================
  // Valve Helpers
  // ============================================================================

  protected getValvePoints(valve: ValveElementConfig): string {
    const w = valve.size.width;
    const h = valve.size.height;
    // Bowtie shape
    return `0,0 ${w/2},${h/2} 0,${h} ${w},${h} ${w/2},${h/2} ${w},0`;
  }

  // ============================================================================
  // Pump Helpers
  // ============================================================================

  protected isPumpRunning(pump: PumpElementConfig): boolean {
    const value = this.getElementValue(pump);
    return value === true || value === 'running' || value === 'RUNNING' || value === 'on' || value === 'ON' || (typeof value === 'number' && value > 0);
  }

  // ============================================================================
  // Status Light Helpers
  // ============================================================================

  protected isStatusLightOn(light: StatusLightElementConfig): boolean {
    const value = this.getElementValue(light);
    return value === true || value === 1 || value === 'on' || value === 'ON' || value === 'true';
  }

  // ============================================================================
  // Label Helpers
  // ============================================================================

  protected getLabelX(label: LabelElementConfig): number {
    const align = label.config.textStyle?.textAlign ?? 'left';
    const padding = label.config.padding ?? 4;

    switch (align) {
      case 'center': return label.size.width / 2;
      case 'right': return label.size.width - padding;
      default: return padding;
    }
  }

  // ============================================================================
  // Custom SVG Helpers
  // ============================================================================

  protected getCustomSvgContent(element: ProcessElement): string {
    const customSvg = this.asCustomSvg(element);
    if (!customSvg) return '';

    // Return the SVG content (sanitization should be handled by Angular)
    return customSvg.config.svgContent;
  }

  // ============================================================================
  // Silo Helpers
  // ============================================================================

  /**
   * Creates SVG path for a silo (cylindrical body with conical bottom)
   */
  protected getSiloPath(silo: SiloElementConfig): string {
    const w = silo.size.width;
    const h = silo.size.height;
    const coneHeight = h * (silo.config.coneAngle ?? 30) / 90;
    const bodyHeight = h - coneHeight;
    const cornerRadius = 5;

    // Path: rounded top rectangle + cone bottom
    return `
      M ${cornerRadius},0
      L ${w - cornerRadius},0
      Q ${w},0 ${w},${cornerRadius}
      L ${w},${bodyHeight}
      L ${w / 2},${h}
      L 0,${bodyHeight}
      L 0,${cornerRadius}
      Q 0,0 ${cornerRadius},0
      Z
    `;
  }

  protected getSiloFillHeight(silo: SiloElementConfig): number {
    const value = this.getElementValue(silo);
    if (typeof value !== 'number') return 0;

    const transform = silo.dataBinding?.transform;
    const max = transform?.max ?? 100;
    const percentage = Math.min(100, Math.max(0, (value / max) * 100));

    return ((silo.size.height - 4) * percentage) / 100;
  }

  protected getSiloFillY(silo: SiloElementConfig): number {
    const fillHeight = this.getSiloFillHeight(silo);
    return silo.size.height - fillHeight - 2;
  }

  // ============================================================================
  // Vessel Helpers
  // ============================================================================

  /**
   * Creates SVG path for a vessel (rounded top options: dome, elliptical, flat)
   */
  protected getVesselPath(vessel: VesselElementConfig): string {
    const w = vessel.size.width;
    const h = vessel.size.height;
    const shape = vessel.config.shape ?? 'round';

    if (shape === 'flat') {
      // Simple rounded rectangle
      return `
        M 5,0
        L ${w - 5},0
        Q ${w},0 ${w},5
        L ${w},${h - 5}
        Q ${w},${h} ${w - 5},${h}
        L 5,${h}
        Q 0,${h} 0,${h - 5}
        L 0,5
        Q 0,0 5,0
        Z
      `;
    }

    // round or dished - both have curved top
    const domeHeight = shape === 'round' ? h * 0.2 : h * 0.15;

    // Path with dome/elliptical top
    return `
      M 0,${domeHeight}
      Q 0,0 ${w / 2},0
      Q ${w},0 ${w},${domeHeight}
      L ${w},${h - 5}
      Q ${w},${h} ${w - 5},${h}
      L 5,${h}
      Q 0,${h} 0,${h - 5}
      Z
    `;
  }

  protected getVesselFillHeight(vessel: VesselElementConfig): number {
    const value = this.getElementValue(vessel);
    if (typeof value !== 'number') return 0;

    const transform = vessel.dataBinding?.transform;
    const max = transform?.max ?? 100;
    const percentage = Math.min(100, Math.max(0, (value / max) * 100));

    return ((vessel.size.height - 4) * percentage) / 100;
  }

  protected getVesselFillY(vessel: VesselElementConfig): number {
    const fillHeight = this.getVesselFillHeight(vessel);
    return vessel.size.height - fillHeight - 2;
  }

  // ============================================================================
  // Motor Helpers
  // ============================================================================

  protected isMotorRunning(motor: MotorElementConfig): boolean {
    const value = this.getElementValue(motor);
    return value === true || value === 'running' || value === 'RUNNING' || value === 'on' || value === 'ON' || (typeof value === 'number' && value > 0);
  }

  // ============================================================================
  // Image Helpers
  // ============================================================================

  protected getImagePreserveAspectRatio(img: ImageElementConfig): string {
    const objectFit = img.config.objectFit ?? 'contain';
    const preserveAspectRatio = img.config.preserveAspectRatio ?? true;

    // Default alignment is center
    const align = 'xMidYMid';

    if (!preserveAspectRatio) {
      return 'none';
    }

    switch (objectFit) {
      case 'contain': return `${align} meet`;
      case 'cover': return `${align} slice`;
      case 'fill': return 'none';
      case 'none': return align;
      default: return `${align} meet`;
    }
  }

  // ============================================================================
  // Gauge Helpers
  // ============================================================================

  /**
   * Creates SVG arc path for arc/semicircle gauge
   */
  protected getGaugeArcPath(gauge: ProcessGaugeElementConfig, isValuePath: boolean): string {
    const w = gauge.size.width;
    const h = gauge.size.height;
    const cx = w / 2;
    const cy = gauge.config.gaugeType === 'semicircle' ? h : h / 2;
    const radius = Math.min(w, h) / 2 - 8;

    const startAngle = gauge.config.gaugeType === 'semicircle' ? 180 : 135;
    const totalAngle = gauge.config.gaugeType === 'semicircle' ? 180 : 270;

    let sweepAngle = totalAngle;

    if (isValuePath) {
      const value = this.getElementValue(gauge);
      if (typeof value !== 'number') return '';

      const transform = gauge.dataBinding?.transform;
      const min = transform?.min ?? gauge.config.min ?? 0;
      const max = transform?.max ?? gauge.config.max ?? 100;
      const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
      sweepAngle = (totalAngle * percentage) / 100;
    }

    const startRad = (startAngle * Math.PI) / 180;
    const endRad = ((startAngle - sweepAngle) * Math.PI) / 180;

    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy - radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy - radius * Math.sin(endRad);

    const largeArc = sweepAngle > 180 ? 1 : 0;

    return `M ${x1},${y1} A ${radius},${radius} 0 ${largeArc} 1 ${x2},${y2}`;
  }

  /**
   * Calculates fill width for linear gauge
   */
  protected getLinearGaugeFillWidth(gauge: ProcessGaugeElementConfig): number {
    const value = this.getElementValue(gauge);
    if (typeof value !== 'number') return 0;

    const transform = gauge.dataBinding?.transform;
    const min = transform?.min ?? gauge.config.min ?? 0;
    const max = transform?.max ?? gauge.config.max ?? 100;
    const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

    return ((gauge.size.width - 4) * percentage) / 100;
  }

  // ============================================================================
  // Connection Helpers
  // ============================================================================

  protected getConnectionPath(connection: ProcessConnection): string {
    const diagram = this._diagramConfig();
    if (!diagram) return '';

    const fromElement = diagram.elements.find(e => e.id === connection.from.elementId);
    const toElement = diagram.elements.find(e => e.id === connection.to.elementId);

    if (!fromElement || !toElement) return '';

    const fromPoint = this.getPortPosition(fromElement, connection.from.port);
    const toPoint = this.getPortPosition(toElement, connection.to.port);

    // Simple line or path through intermediate points
    if (connection.pathPoints && connection.pathPoints.length > 0) {
      const points = [fromPoint, ...connection.pathPoints, toPoint];
      return `M ${points.map(p => `${p.x},${p.y}`).join(' L ')}`;
    }

    // Direct line
    return `M ${fromPoint.x},${fromPoint.y} L ${toPoint.x},${toPoint.y}`;
  }

  protected getPortPosition(element: ProcessElement, port: string): { x: number; y: number } {
    const x = element.position.x;
    const y = element.position.y;
    const w = element.size.width;
    const h = element.size.height;

    switch (port) {
      case 'top': return { x: x + w/2, y: y };
      case 'bottom': return { x: x + w/2, y: y + h };
      case 'left': return { x: x, y: y + h/2 };
      case 'right': return { x: x + w, y: y + h/2 };
      case 'center':
      default: return { x: x + w/2, y: y + h/2 };
    }
  }

  protected isConnectionFlowActive(connection: ProcessConnection): boolean {
    if (!connection.animation?.enabled) return false;

    const activeWhen = connection.animation.activeWhen ?? 'always';
    if (activeWhen === 'always') return true;

    const runtimeData = this._runtimeState()?.connections.get(connection.id);
    return runtimeData?.flowActive ?? false;
  }

  protected getFlowAnimationDuration(connection: ProcessConnection): string {
    const speed = connection.animation?.speed ?? 1;
    const duration = 2 / speed;
    return `${duration}s`;
  }

  // ============================================================================
  // Primitive Helpers (for Process Designer diagrams)
  // ============================================================================

  /**
   * Gets the transform string for a primitive
   */
  protected getPrimitiveTransform(primitive: PrimitiveBase): string {
    let transform = `translate(${primitive.position.x}, ${primitive.position.y})`;
    const rotation = (primitive as unknown as Record<string, unknown>)['rotation'];
    if (rotation) {
      transform += ` rotate(${rotation})`;
    }
    return transform;
  }

  /**
   * Gets the transform string for a symbol instance
   */
  protected getSymbolTransform(symbolInstance: SymbolInstance): string {
    const pos = symbolInstance.position;
    let transform = `translate(${pos.x}, ${pos.y})`;
    const scale = symbolInstance.scale as { x?: number; y?: number } | number | undefined;
    if (scale) {
      if (typeof scale === 'number') {
        if (scale !== 1) {
          transform += ` scale(${scale})`;
        }
      } else if (scale.x !== undefined || scale.y !== undefined) {
        const sx = scale.x ?? 1;
        const sy = scale.y ?? 1;
        if (sx !== 1 || sy !== 1) {
          transform += ` scale(${sx}, ${sy})`;
        }
      }
    }
    return transform;
  }

  /**
   * Gets primitives for a symbol instance from its definition,
   * with bindings applied if available.
   */
  protected getSymbolPrimitives(symbolInstance: SymbolInstance): PrimitiveBase[] {
    // Look up the definition in the cache using symbolRtId
    const definitions = this._symbolDefinitions();
    const definition = definitions.get(symbolInstance.symbolRtId);

    if (!definition?.primitives) {
      return [];
    }

    // Get property values for this symbol instance
    const noValue = new Set<string>();
    const propertyValues = this.getSymbolInstancePropertyValues(symbolInstance, definition, noValue);

    // If there are bindings, apply them
    let primitives: PrimitiveBase[];
    if (definition.propertyBindings && definition.propertyBindings.length > 0) {
      primitives = this.applyBindingsToPrimitives(
        definition.primitives,
        definition.propertyBindings,
        propertyValues,
        definition.transformProperties,
        noValue
      );
    } else {
      primitives = [...definition.primitives];
    }

    // Add primitives from nested symbol instances (recursively)
    const nestedInstances = definition.symbolInstances ?? [];
    for (const nestedInst of nestedInstances) {
      const nestedPrimitives = this.getNestedSymbolPrimitives(nestedInst, definition, propertyValues, noValue);
      primitives.push(...nestedPrimitives);
    }

    return primitives;
  }

  /**
   * Gets primitives for a nested symbol instance, with position offset applied.
   */
  private getNestedSymbolPrimitives(
    nestedInst: SymbolInstance,
    parentDef: SymbolDefinition,
    parentPropertyValues: Record<string, unknown>,
    parentNoValue: ReadonlySet<string> = new Set()
  ): PrimitiveBase[] {
    const definitions = this._symbolDefinitions();
    const nestedDef = definitions.get(nestedInst.symbolRtId);

    if (!nestedDef?.primitives) {
      return [];
    }

    // Calculate property values for the nested instance using "Pass to child property" bindings
    const nestedNoValue = new Set<string>();
    const nestedPropertyValues = this.calculateNestedPropertyValues(
      parentDef,
      nestedInst,
      parentPropertyValues,
      parentNoValue,
      nestedNoValue
    );

    // Apply bindings to nested primitives
    let nestedPrimitives: PrimitiveBase[];
    if (nestedDef.propertyBindings && nestedDef.propertyBindings.length > 0) {
      nestedPrimitives = this.applyBindingsToPrimitives(
        nestedDef.primitives,
        nestedDef.propertyBindings,
        nestedPropertyValues,
        nestedDef.transformProperties,
        nestedNoValue
      );
    } else {
      nestedPrimitives = [...nestedDef.primitives];
    }

    // Offset positions by nested instance position
    const offsetX = nestedInst.position?.x ?? 0;
    const offsetY = nestedInst.position?.y ?? 0;

    const offsetPrimitives = nestedPrimitives.map(prim => ({
      ...prim,
      position: {
        x: (prim.position?.x ?? 0) + offsetX,
        y: (prim.position?.y ?? 0) + offsetY
      }
    }));

    // Recursively handle nested instances within the nested symbol
    const deepNestedInstances = nestedDef.symbolInstances ?? [];
    for (const deepNestedInst of deepNestedInstances) {
      const deepPrimitives = this.getNestedSymbolPrimitives(deepNestedInst, nestedDef, nestedPropertyValues, nestedNoValue);
      // Apply the parent offset to deep nested primitives
      const deepOffsetPrimitives = deepPrimitives.map(prim => ({
        ...prim,
        position: {
          x: (prim.position?.x ?? 0) + offsetX,
          y: (prim.position?.y ?? 0) + offsetY
        }
      }));
      offsetPrimitives.push(...deepOffsetPrimitives);
    }

    return offsetPrimitives;
  }

  /**
   * Calculate property values for a nested symbol instance based on "Pass to child property" bindings.
   */
  private calculateNestedPropertyValues(
    parentDef: SymbolDefinition,
    nestedInst: SymbolInstance,
    parentPropertyValues: Record<string, unknown>,
    parentNoValue: ReadonlySet<string> = new Set(),
    nestedNoValue?: Set<string>
  ): Record<string, unknown> {
    const nestedPropertyValues: Record<string, unknown> = {};

    // Get default values from nested symbol definition
    const definitions = this._symbolDefinitions();
    const nestedDef = definitions.get(nestedInst.symbolRtId);
    if (nestedDef?.transformProperties) {
      for (const prop of nestedDef.transformProperties) {
        nestedPropertyValues[prop.id] = prop.defaultValue;
      }
    }

    // Apply property values from nested instance
    if (nestedInst.propertyValues) {
      Object.assign(nestedPropertyValues, nestedInst.propertyValues);
    }

    // Apply "Pass to child property" bindings from parent
    const passThroughBindings = parentDef.propertyBindings?.filter(
      b => b.effectType === 'property' &&
           b.targetType === 'symbolInstance' &&
           b.targetId === nestedInst.id
    ) ?? [];

    for (const binding of passThroughBindings) {
      // A parent property without a value leaves the child property without one (AB#8022)
      if (binding.targetPropertyId && parentNoValue.has(binding.propertyId)) {
        nestedNoValue?.add(binding.targetPropertyId);
      }
      const sourceValue = parentPropertyValues[binding.propertyId];
      if (sourceValue !== undefined && binding.targetPropertyId) {
        // Evaluate expression if present
        if (binding.expression) {
          const context: Record<string, number | string | boolean> = {};
          if (typeof sourceValue === 'number' || typeof sourceValue === 'string' || typeof sourceValue === 'boolean') {
            context['value'] = sourceValue;
          }
          const result = this.expressionEvaluator.evaluate(binding.expression, context);
          nestedPropertyValues[binding.targetPropertyId] = result.success ? result.value : sourceValue;
        } else {
          nestedPropertyValues[binding.targetPropertyId] = sourceValue;
        }
      }
    }

    return nestedPropertyValues;
  }

  /**
   * Gets the symbol definition for a symbol instance.
   */
  protected getSymbolDefinition(symbolInstance: SymbolInstance): SymbolDefinition | undefined {
    const definitions = this._symbolDefinitions();
    return definitions.get(symbolInstance.symbolRtId);
  }

  /**
   * Resolves the effective style for a primitive, checking styleClassId first,
   * then falling back to inline style.
   */
  protected resolveStyle(primitive: PrimitiveBase, styleClasses?: StyleClass[]): PrimitiveStyle {
    let classStyle: PrimitiveStyle = {};

    // Check for style class reference
    if (primitive.styleClassId && styleClasses) {
      const styleClass = styleClasses.find(c => c.id === primitive.styleClassId);
      if (styleClass) {
        classStyle = styleClass.style;
      }
    }

    // Merge with inline style (inline overrides class)
    return {
      fill: { ...classStyle.fill, ...primitive.style?.fill },
      stroke: { ...classStyle.stroke, ...primitive.style?.stroke },
      opacity: primitive.style?.opacity ?? classStyle.opacity
    };
  }

  /**
   * Gets fill color for a primitive, resolving style class if needed.
   */
  protected getFillColor(primitive: PrimitiveBase, styleClasses?: StyleClass[], defaultColor = 'none'): string {
    const style = this.resolveStyle(primitive, styleClasses);
    return style.fill?.color || defaultColor;
  }

  /**
   * Gets fill opacity for a primitive, resolving style class if needed.
   */
  protected getFillOpacity(primitive: PrimitiveBase, styleClasses?: StyleClass[], defaultOpacity = 1): number {
    const style = this.resolveStyle(primitive, styleClasses);
    return style.fill?.opacity ?? defaultOpacity;
  }

  /**
   * Gets stroke color for a primitive, resolving style class if needed.
   */
  protected getStrokeColor(primitive: PrimitiveBase, styleClasses?: StyleClass[], defaultColor = 'none'): string {
    const style = this.resolveStyle(primitive, styleClasses);
    return style.stroke?.color || defaultColor;
  }

  /**
   * Gets stroke width for a primitive, resolving style class if needed.
   */
  protected getStrokeWidth(primitive: PrimitiveBase, styleClasses?: StyleClass[], defaultWidth = 1): number {
    const style = this.resolveStyle(primitive, styleClasses);
    return style.stroke?.width ?? defaultWidth;
  }

  /**
   * Gets stroke opacity for a primitive, resolving style class if needed.
   */
  protected getStrokeOpacity(primitive: PrimitiveBase, styleClasses?: StyleClass[], defaultOpacity = 1): number {
    const style = this.resolveStyle(primitive, styleClasses);
    return style.stroke?.opacity ?? defaultOpacity;
  }

  /**
   * Gets property values for a symbol instance.
   * Combines default values with any values passed from parent bindings.
   */
  private getSymbolInstancePropertyValues(
    symbolInstance: SymbolInstance,
    definition: SymbolDefinition,
    noValue?: Set<string>
  ): Record<string, unknown> {
    const values: Record<string, unknown> = {};

    // Initialize with default values from transform properties
    for (const prop of definition.transformProperties ?? []) {
      values[prop.id] = prop.defaultValue;
    }

    // Override with values from parent diagram bindings (via 'property' effect type)
    const diagram = this._diagramConfig();
    const boundData = this._boundDataByBinding();

    if (diagram?.propertyBindings) {
      // Get parent property values
      const parentNoValue = new Set<string>();
      const parentPropertyValues = this.buildPropertyValuesFromBoundData(
        diagram.transformProperties ?? [],
        this.config.propertyMappings ?? [],
        boundData,
        parentNoValue
      );

      // Find bindings that pass values to this symbol instance
      const propertyBindings = diagram.propertyBindings.filter(
        b => b.targetType === 'symbolInstance' &&
             b.targetId === symbolInstance.id &&
             b.effectType === 'property' &&
             b.targetPropertyId
      );

      for (const binding of propertyBindings) {
        // A parent property without a value leaves the symbol property without one,
        // so a text.value binding inside the symbol shows "–" (AB#8022)
        if (parentNoValue.has(binding.propertyId)) {
          noValue?.add(binding.targetPropertyId!);
        }
        // Without bound data the symbol keeps its defaults, as before
        if (boundData.size === 0) {
          continue;
        }
        const parentValue = parentPropertyValues[binding.propertyId];
        if (parentValue === undefined) {
          continue;
        }

        // Build context and evaluate expression
        const context: Record<string, number | string | boolean> = {};
        if (typeof parentValue === 'number' || typeof parentValue === 'string' || typeof parentValue === 'boolean') {
          context['value'] = parentValue;
        }

        const result = this.expressionEvaluator.evaluate(binding.expression, context);
        if (result.success && binding.targetPropertyId) {
          values[binding.targetPropertyId] = result.value;
        }
      }
    }

    return values;
  }

  /**
   * Renders animation SVG content for a primitive.
   * Returns SafeHtml for use with innerHTML binding.
   */
  protected getPrimitiveAnimationHtml(primitive: PrimitiveBase): SafeHtml {
    if (!primitive.animations || primitive.animations.length === 0) {
      return '';
    }

    const bounds = this.getPrimitiveBounds(primitive);
    const animationStates = this.animationEnabledStates();
    const hasBindings = Object.keys(animationStates).length > 0;

    const context: AnimationRenderContext = {
      bounds: {
        x: 0, // Animations are relative to primitive's local coordinate system
        y: 0,
        width: bounds.width,
        height: bounds.height
      },
      animationsEnabled: true,
      propertyValues: {},
      // Use preview mode only if there are NO animation bindings
      previewMode: !hasBindings,
      primitiveId: primitive.id,
      animationEnabledStates: hasBindings ? animationStates : undefined
    };

    const svg = renderAnimations(primitive.animations, context);
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  /**
   * Gets animation enabled states for a symbol instance.
   */
  private getSymbolAnimationStates(symbolInstance: SymbolInstance): Record<string, boolean> {
    const states: Record<string, boolean> = {};
    const definitions = this._symbolDefinitions();
    const definition = definitions.get(symbolInstance.symbolRtId);

    if (!definition?.propertyBindings) {
      return states;
    }

    // Get property values for this symbol
    const propertyValues = this.getSymbolInstancePropertyValues(symbolInstance, definition);

    // Filter animation bindings
    const animationBindings = definition.propertyBindings.filter(
      b => b.effectType === 'animation.enabled' && b.animationId
    );

    for (const binding of animationBindings) {
      const propertyValue = propertyValues[binding.propertyId];

      const context: Record<string, number | string | boolean> = {};
      if (typeof propertyValue === 'number' || typeof propertyValue === 'string' || typeof propertyValue === 'boolean') {
        context['value'] = propertyValue;
      } else {
        context['value'] = 0;
      }

      const result = this.expressionEvaluator.evaluate(binding.expression, context);
      const key = binding.targetId ? `${binding.targetId}:${binding.animationId}` : binding.animationId!;
      states[key] = result.success && Boolean(result.value);
    }

    return states;
  }

  /**
   * Renders animation SVG content for a symbol instance primitive.
   * Returns SafeHtml for use with innerHTML binding.
   */
  protected getSymbolPrimitiveAnimationHtml(primitive: PrimitiveBase, symbolInstance: SymbolInstance): SafeHtml {
    if (!primitive.animations || primitive.animations.length === 0) {
      return '';
    }

    const bounds = this.getPrimitiveBounds(primitive);
    const animationStates = this.getSymbolAnimationStates(symbolInstance);
    const hasBindings = Object.keys(animationStates).length > 0;

    // Generate unique target ID for shape element (used by animations to target via href)
    const targetElementId = `shape-${symbolInstance.id}-${primitive.id}`;

    const context: AnimationRenderContext = {
      bounds: {
        x: 0,
        y: 0,
        width: bounds.width,
        height: bounds.height
      },
      animationsEnabled: true,
      propertyValues: {},
      previewMode: !hasBindings,
      primitiveId: primitive.id,
      animationEnabledStates: hasBindings ? animationStates : undefined,
      targetElementId
    };

    const svg = renderAnimations(primitive.animations, context);
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  /**
   * Renders flow particles animation for line-based primitives.
   * Returns SafeHtml for use with innerHTML binding.
   */
  protected getFlowParticlesHtml(primitive: PrimitiveBase, symbolInstance: SymbolInstance): SafeHtml {
    if (!primitive.animations || primitive.animations.length === 0) {
      return '';
    }

    const flowParticles = getFlowParticlesAnimation(primitive.animations);
    if (!flowParticles) {
      return '';
    }

    // Check if animation is enabled
    const animationStates = this.getSymbolAnimationStates(symbolInstance);
    const hasBindings = Object.keys(animationStates).length > 0;
    const key = `${primitive.id}:${flowParticles.definition.id}`;
    const isEnabled = hasBindings ? (animationStates[key] ?? animationStates[flowParticles.definition.id] ?? true) : true;

    // Build path data based on primitive type
    let pathData = '';

    switch (primitive.type) {
      case 'line': {
        const lineConfig = (primitive as unknown as LinePrimitive).config;
        pathData = `M ${lineConfig.start.x},${lineConfig.start.y} L ${lineConfig.end.x},${lineConfig.end.y}`;
        break;
      }

      case 'polyline': {
        const polyConfig = (primitive as unknown as { config: PolygonConfig }).config;
        if (polyConfig.points && polyConfig.points.length > 0) {
          const points = polyConfig.points;
          pathData = 'M ' + points.map((p: { x: number; y: number }) =>
            `${p.x + (primitive.position?.x ?? 0)},${p.y + (primitive.position?.y ?? 0)}`
          ).join(' L ');
        }
        break;
      }

      case 'path': {
        const pathConfig = (primitive as unknown as { config: { d: string } }).config;
        pathData = pathConfig.d || '';
        break;
      }

      default:
        return '';
    }

    if (!pathData) {
      return '';
    }

    // Get stroke color for particles
    const stroke = primitive.style?.stroke?.color || '#00ff00';

    const svg = renderFlowParticles(flowParticles.animation, pathData, stroke, isEnabled);
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  /**
   * Checks if a primitive has a flow particles animation.
   */
  protected hasFlowParticles(primitive: PrimitiveBase): boolean {
    if (!primitive.animations || primitive.animations.length === 0) {
      return false;
    }
    return getFlowParticlesAnimation(primitive.animations) !== null;
  }

  /**
   * Checks if a primitive has a fillLevel set (for tank/battery visualization).
   */
  protected hasFillLevel(primitive: PrimitiveBase): boolean {
    return primitive.fillLevel !== undefined && primitive.fillLevel >= 0 && primitive.fillLevel <= 1;
  }

  /**
   * Renders a rectangle with fillLevel clip-path for tank/battery visualization.
   */
  protected getRectangleWithFillLevelHtml(
    primitive: PrimitiveBase,
    symbolInstance: SymbolInstance,
    styleClasses?: StyleClass[]
  ): SafeHtml {
    const rectConfig = (primitive as unknown as RectanglePrimitive).config;
    const fillLevel = primitive.fillLevel ?? 0;
    const width = rectConfig.width ?? 100;
    const height = rectConfig.height ?? 100;
    const cornerRadius = rectConfig.cornerRadius ?? 0;

    const clipId = `fill-clip-${symbolInstance.id}-${primitive.id}`;
    const shapeId = this.getSymbolShapeId(symbolInstance, primitive);

    // Calculate clip rect (fillLevel 0 = empty, 1 = full)
    // Clip from bottom, so clipY starts from (1 - fillLevel) * height
    const clipY = height * (1 - fillLevel);
    const clipHeight = height * fillLevel;

    const fill = this.getFillColor(primitive, styleClasses);
    const fillOpacity = this.getFillOpacity(primitive, styleClasses);
    const stroke = this.getStrokeColor(primitive, styleClasses);
    const strokeWidth = this.getStrokeWidth(primitive, styleClasses, 0);
    const strokeOpacity = this.getStrokeOpacity(primitive, styleClasses);
    const strokeDashArray = this.getStrokeDashArray(primitive.style?.stroke?.dashArray);

    const svg = `
      <defs>
        <clipPath id="${clipId}">
          <rect x="0" y="${clipY}" width="${width}" height="${clipHeight}"/>
        </clipPath>
      </defs>
      <rect
        id="${shapeId}"
        x="0" y="0"
        width="${width}" height="${height}"
        rx="${cornerRadius}"
        fill="${fill}"
        fill-opacity="${fillOpacity}"
        stroke="${stroke}"
        stroke-width="${strokeWidth}"
        stroke-opacity="${strokeOpacity}"
        ${strokeDashArray ? `stroke-dasharray="${strokeDashArray}"` : ''}
        clip-path="url(#${clipId})"/>
    `;

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  /**
   * Gets the unique ID for a shape element within a symbol instance.
   * Used to target the shape via href in animations.
   */
  protected getSymbolShapeId(symbolInstance: SymbolInstance, primitive: PrimitiveBase): string {
    return `shape-${symbolInstance.id}-${primitive.id}`;
  }

  /**
   * Gets top-level primitives for a symbol (excludes children of groups).
   */
  protected getTopLevelSymbolPrimitives(symbolInstance: SymbolInstance): PrimitiveBase[] {
    const allPrimitives = this.getSymbolPrimitives(symbolInstance);

    // Collect all child IDs from groups
    const childIds = new Set<string>();
    for (const prim of allPrimitives) {
      if (prim.type === 'group') {
        const groupConfig = (prim as unknown as GroupPrimitive).config;
        if (groupConfig?.childIds) {
          for (const childId of groupConfig.childIds) {
            childIds.add(childId);
          }
        }
      }
    }

    // Return only primitives that are not children of a group
    return allPrimitives.filter(p => !childIds.has(p.id));
  }

  /**
   * Gets children of a group primitive from the symbol's primitives.
   */
  protected getGroupChildPrimitives(symbolInstance: SymbolInstance, groupPrimitive: PrimitiveBase): PrimitiveBase[] {
    const allPrimitives = this.getSymbolPrimitives(symbolInstance);
    const groupConfig = (groupPrimitive as unknown as GroupPrimitive).config;
    const childIds = groupConfig?.childIds ?? [];

    // Return primitives that match the childIds, preserving order
    const childMap = new Map<string, PrimitiveBase>();
    for (const prim of allPrimitives) {
      if (childIds.includes(prim.id)) {
        childMap.set(prim.id, prim);
      }
    }

    // Return in the order specified by childIds
    return childIds
      .map((id: string) => childMap.get(id))
      .filter((p: PrimitiveBase | undefined): p is PrimitiveBase => p !== undefined);
  }

  /**
   * Checks if a primitive is a group.
   */
  protected isGroup(primitive: PrimitiveBase): boolean {
    return primitive.type === 'group';
  }

  /**
   * Gets line coordinates adjusted for group offset.
   * When a line is inside a group, its absolute coordinates need to be
   * converted to coordinates relative to the group's position.
   */
  protected getGroupChildLineCoords(child: PrimitiveBase, groupPrimitive: PrimitiveBase): { x1: number; y1: number; x2: number; y2: number } {
    const config = (child as unknown as LinePrimitive).config;
    const groupPos = groupPrimitive.position;
    return {
      x1: config.start.x - groupPos.x,
      y1: config.start.y - groupPos.y,
      x2: config.end.x - groupPos.x,
      y2: config.end.y - groupPos.y
    };
  }

  /**
   * Gets polygon/polyline points adjusted for group offset.
   */
  protected getGroupChildPoints(child: PrimitiveBase, groupPrimitive: PrimitiveBase): string {
    const config = (child as unknown as { config: PolygonConfig }).config;
    const groupPos = groupPrimitive.position;
    const childPos = child.position;
    const points = config?.points ?? [];
    return points.map((p: { x: number; y: number }) =>
      `${p.x + childPos.x - groupPos.x},${p.y + childPos.y - groupPos.y}`
    ).join(' ');
  }

  /**
   * Gets the transform for a child element inside a group.
   * Adjusts the position relative to the group's position.
   *
   * For coordinate-based primitives (line, polyline, polygon), coordinates
   * are adjusted directly via getGroupChildLineCoords/getGroupChildPoints,
   * so no additional wrapper transform is needed.
   */
  protected getGroupChildTransform(child: PrimitiveBase, groupPrimitive: PrimitiveBase): string {
    // For primitives that use config coordinates (line, polyline, polygon),
    // we adjust the coordinates directly, so no wrapper transform needed
    if (child.type === 'line' || child.type === 'polyline' || child.type === 'polygon') {
      return '';
    }

    // For position-based primitives (rectangle, ellipse, text, image, path, group)
    const groupPos = groupPrimitive.position;
    const childPos = child.position;
    const relX = childPos.x - groupPos.x;
    const relY = childPos.y - groupPos.y;
    return `translate(${relX}, ${relY})`;
  }

  /**
   * Converts polyline points array to SVG points string
   */
  protected getPolylinePoints(primitive: { config: { points: { x: number; y: number }[] } }): string {
    const points = primitive.config?.points ?? [];
    return points.map(p => `${p.x},${p.y}`).join(' ');
  }

  /**
   * Converts polygon points array to SVG points string
   */
  protected getPolygonPoints(primitive: { config: { points: { x: number; y: number }[] } }): string {
    const points = primitive.config?.points ?? [];
    return points.map(p => `${p.x},${p.y}`).join(' ');
  }

  /**
   * Gets stroke dash array string for SVG
   */
  protected getStrokeDashArray(dashArray: number[] | undefined): string {
    if (!dashArray || dashArray.length === 0) {
      return '';
    }
    return dashArray.join(' ');
  }

  /**
   * Check if a primitive has a stroke-dashoffset animation (flow animation)
   */
  protected hasStrokeDashOffsetAnimation(primitive: PrimitiveBase): boolean {
    if (!primitive.animations || primitive.animations.length === 0) {
      return false;
    }
    return primitive.animations.some(def =>
      def.animation.type === 'animate' &&
      (def.animation as AttributeAnimation).attributeName === 'stroke-dashoffset'
    );
  }

  /**
   * Gets effective stroke dash array for primitives, considering flow animations.
   * For stroke-dashoffset animations to work, the element needs a stroke-dasharray.
   * If none is configured but a flow animation exists, use a default pattern.
   */
  protected getEffectiveStrokeDashArray(primitive: PrimitiveBase): string {
    const configuredDashArray = this.getStrokeDashArray(primitive.style?.stroke?.dashArray);

    // If dashArray is already configured, use it
    if (configuredDashArray) {
      return configuredDashArray;
    }

    // If no dashArray but has stroke-dashoffset animation, use default pattern
    if (this.hasStrokeDashOffsetAnimation(primitive)) {
      return '10 5';
    }

    return '';
  }

  /**
   * Calculate bounding box for a group primitive based on its children
   */
  protected getGroupBounds(prim: PrimitiveBase): { x: number; y: number; width: number; height: number } {
    const children = (prim as unknown as { config?: { children?: PrimitiveBase[] } }).config?.children;
    if (!children || children.length === 0) {
      return { x: prim.position.x, y: prim.position.y, width: 100, height: 100 };
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (const child of children) {
      const childBounds = this.getPrimitiveBounds(child);
      minX = Math.min(minX, childBounds.x);
      minY = Math.min(minY, childBounds.y);
      maxX = Math.max(maxX, childBounds.x + childBounds.width);
      maxY = Math.max(maxY, childBounds.y + childBounds.height);
    }

    if (minX === Infinity) {
      return { x: prim.position.x, y: prim.position.y, width: 100, height: 100 };
    }

    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY
    };
  }

  /**
   * Get bounds for a primitive
   */
  protected getPrimitiveBounds(prim: PrimitiveBase): { x: number; y: number; width: number; height: number } {
    const pos = prim.position;
    const config = (prim as unknown as { config?: Record<string, unknown> }).config ?? {};

    switch (prim.type) {
      case 'rectangle':
        return { x: pos.x, y: pos.y, width: (config['width'] as number) ?? 100, height: (config['height'] as number) ?? 100 };
      case 'ellipse':
        return { x: pos.x, y: pos.y, width: ((config['rx'] as number) ?? 50) * 2, height: ((config['ry'] as number) ?? 50) * 2 };
      case 'line': {
        const start = config['start'] as { x?: number; y?: number } | undefined;
        const end = config['end'] as { x?: number; y?: number } | undefined;
        const lineMinX = Math.min(start?.x ?? 0, end?.x ?? 0);
        const lineMaxX = Math.max(start?.x ?? 0, end?.x ?? 0);
        const lineMinY = Math.min(start?.y ?? 0, end?.y ?? 0);
        const lineMaxY = Math.max(start?.y ?? 0, end?.y ?? 0);
        return { x: pos.x + lineMinX, y: pos.y + lineMinY, width: lineMaxX - lineMinX || 1, height: lineMaxY - lineMinY || 1 };
      }
      case 'text':
        return { x: pos.x, y: pos.y, width: (config['width'] as number) ?? 100, height: (config['fontSize'] as number) ?? 14 };
      case 'group':
        return this.getGroupBounds(prim);
      default:
        return { x: pos.x, y: pos.y, width: 50, height: 50 };
    }
  }

  // ============================================================================
  // Runtime Binding Helpers
  // ============================================================================

  /**
   * Builds property values from bound data using the configured mappings.
   * Maps diagram exposed properties to values from entity attributes or query columns.
   * Applies optional expressions for value transformation/normalization.
   */
  private buildPropertyValuesFromBoundData(
    transformProperties: TransformProperty[],
    mappings: DiagramPropertyMapping[],
    boundDataByBinding: ReadonlyMap<string, BoundDataResult>,
    noValue?: Set<string>
  ): Record<string, unknown> {
    const values: Record<string, unknown> = {};

    // Initialize with default values from transform properties
    for (const prop of transformProperties) {
      values[prop.id] = prop.defaultValue;
    }

    // Apply mappings
    for (const mapping of mappings) {
      const prop = transformProperties.find(p => p.id === mapping.propertyId);
      if (!prop) continue;

      // Each mapping reads from its own binding (AB#8023). A pending binding has
      // no entry and leaves the default; an unknown name is reported once.
      const boundData = boundDataByBinding.get(mappingBindingName(mapping));
      if (!boundData) {
        // No data yet: a text.value binding shows "–", other effects keep the default
        noValue?.add(mapping.propertyId);
        continue;
      }

      let rawValue: unknown = undefined;

      if (mapping.sourceType === 'attribute' && boundData.type === 'entity' && boundData.entity) {
        // Extract value from entity attribute
        rawValue = this.extractAttributeValue(boundData.entity, mapping.sourcePath);
      } else if (mapping.sourceType === 'column' && boundData.type === 'query' && boundData.queryResult) {
        // First row, or the aggregate over all rows of the scope (AB#8024).
        // An aggregate on a non-number property falls back to the first row;
        // the validator has reported it once.
        const aggregate = prop.type === 'number' ? mapping.aggregate : undefined;
        rawValue = aggregateQueryColumn(boundData.queryResult, mapping.sourcePath, aggregate);
        if (isReducingAggregate(aggregate) && isPartialAggregate(boundData.queryResult)) {
          this.warnOnce(
            `[ProcessWidget] ${this.config.title || this.config.id}: aggregate '${aggregate}' of binding ` +
            `'${mappingBindingName(mapping)}' covers ${boundData.queryResult.rows.length} of ` +
            `${boundData.queryResult.totalCount} rows`
          );
        }
        if (isReducingAggregate(aggregate) && rawValue === undefined) {
          // No row / no numeric cell: the property has no value (not 0, not
          // its default), so its effects are skipped and a text shows "–".
          values[mapping.propertyId] = undefined;
          noValue?.add(mapping.propertyId);
          continue;
        }
      }

      if (rawValue === undefined || rawValue === null) {
        // Missing attribute or empty cell (AB#8022). The values map keeps its
        // legacy content (default, or null coerced) for every other effect.
        noValue?.add(mapping.propertyId);
      }

      if (rawValue !== undefined) {
        let finalValue: unknown = rawValue;

        // Apply expression transformation if defined
        if (mapping.expression && mapping.expression.trim()) {
          try {
            // Build expression context with 'value' as the input
            const context: Record<string, number | string | boolean> = {
              value: this.toPrimitiveValue(rawValue)
            };

            // Evaluate expression
            const result = this.expressionEvaluator.evaluate(mapping.expression, context);
            if (result.success) {
              finalValue = result.value;
            } else {
              console.warn(`[ProcessWidget] Expression evaluation failed for ${mapping.propertyId}:`, result.error);
            }
          } catch (err) {
            console.warn(`[ProcessWidget] Expression error for ${mapping.propertyId}:`, err);
          }
        }

        // A number property whose value is not numeric has no value for a text
        // (coerceToType turns it into 0, which a text must never show)
        if (prop.type === 'number' && !isNumericValue(finalValue)) {
          noValue?.add(mapping.propertyId);
        }

        // Convert to expected type
        values[mapping.propertyId] = this.coerceToType(finalValue, prop.type);
      }
    }

    return values;
  }

  /**
   * Converts an unknown value to a primitive type for expression evaluation.
   */
  private toPrimitiveValue(value: unknown): number | string | boolean {
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      // Try to parse as number if it looks numeric
      const parsed = parseFloat(value);
      return isNaN(parsed) ? value : parsed;
    }
    if (typeof value === 'boolean') return value;
    if (value === null || value === undefined) return 0;
    return String(value);
  }

  /**
   * Extracts a value from an entity's attributes by path.
   * Supports nested paths like "properties.temperature"
   */
  private extractAttributeValue(entity: RuntimeEntityData, path: string): unknown {
    if (!entity.attributes) return undefined;

    // First try direct match
    const directMatch = entity.attributes.find(a => a.attributeName === path);
    if (directMatch) return directMatch.value;

    // Try nested path
    const parts = path.split('.');
    const rootAttr = entity.attributes.find(a => a.attributeName === parts[0]);
    if (!rootAttr) return undefined;

    let value: unknown = rootAttr.value;
    for (let i = 1; i < parts.length; i++) {
      if (typeof value === 'object' && value !== null && parts[i] in (value as Record<string, unknown>)) {
        value = (value as Record<string, unknown>)[parts[i]];
      } else {
        return undefined;
      }
    }

    return value;
  }

  /**
   * Coerces a value to the expected type.
   */
  private coerceToType(value: unknown, type: string): unknown {
    switch (type) {
      case 'number':
        if (typeof value === 'number') return value;
        if (typeof value === 'string') {
          const parsed = parseFloat(value);
          return isNaN(parsed) ? 0 : parsed;
        }
        return 0;

      case 'boolean':
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') return value.toLowerCase() === 'true';
        if (typeof value === 'number') return value !== 0;
        return false;

      case 'string':
        return String(value ?? '');

      default:
        return value;
    }
  }

  /**
   * Applies property bindings to primitives.
   * Creates clones of primitives with binding effects applied.
   */
  private applyBindingsToPrimitives(
    primitives: PrimitiveBase[],
    bindings: PropertyBinding[],
    propertyValues: Record<string, unknown>,
    properties?: TransformProperty[],
    noValue?: ReadonlySet<string>
  ): PrimitiveBase[] {
    return primitives.map(primitive => {
      // Find bindings for this primitive
      const primitiveBindings = bindings.filter(
        b => b.targetType === 'primitive' && b.targetId === primitive.id
      );

      if (primitiveBindings.length === 0) {
        return primitive;
      }

      // Clone the primitive to apply bindings
      let modified = this.clonePrimitive(primitive);

      for (const binding of primitiveBindings) {
        const propertyValue = propertyValues[binding.propertyId];

        if (binding.effectType === 'text.value') {
          // Formatted live value; "–" without a value, never 0 or the static text (AB#8022)
          const input = noValue?.has(binding.propertyId) ? undefined : propertyValue;
          const text = evaluateTextValue(input, binding, {
            evaluator: this.expressionEvaluator,
            locale: this.formatLocale() ?? WIDGET_NUMBER_LOCALE,
            property: properties?.find(p => p.id === binding.propertyId)
          });
          modified = applyTextValueToPrimitive(modified, text);
          continue;
        }

        if (propertyValue === undefined) continue;

        // Build expression context
        const context: Record<string, number | string | boolean> = {};
        if (typeof propertyValue === 'number' || typeof propertyValue === 'string' || typeof propertyValue === 'boolean') {
          context['value'] = propertyValue;
        }

        // Evaluate expression
        const result = this.expressionEvaluator.evaluate(
          binding.expression,
          context
        );

        // Apply the effect if evaluation succeeded
        if (result.success && result.value !== undefined) {
          modified = this.applyBindingEffect(modified, binding.effectType, result.value);
        }
      }

      return modified;
    });
  }

  /**
   * Creates a deep clone of a primitive.
   */
  private clonePrimitive(primitive: PrimitiveBase): PrimitiveBase {
    return JSON.parse(JSON.stringify(primitive));
  }

  /**
   * Applies a binding effect to a primitive.
   */
  private applyBindingEffect(
    primitive: PrimitiveBase,
    effectType: string,
    value: unknown
  ): PrimitiveBase {
    // Use Record<string, unknown> for dynamic property access on cloned primitives
    const p = primitive as unknown as Record<string, unknown>;

    switch (effectType) {
      case 'transform.rotation':
        p['rotation'] = typeof value === 'number' ? value : 0;
        break;

      case 'transform.offsetX':
        if (typeof value === 'number') {
          primitive.position = { ...primitive.position, x: primitive.position.x + value };
        }
        break;

      case 'transform.offsetY':
        if (typeof value === 'number') {
          primitive.position = { ...primitive.position, y: primitive.position.y + value };
        }
        break;

      case 'transform.scale':
        if (typeof value === 'number') {
          p['scale'] = value;
        }
        break;

      case 'style.fill.color':
        if (!primitive.style) primitive.style = {};
        if (!primitive.style.fill) primitive.style.fill = {};
        primitive.style.fill.color = String(value);
        break;

      case 'style.fill.opacity':
        if (!primitive.style) primitive.style = {};
        if (!primitive.style.fill) primitive.style.fill = {};
        primitive.style.fill.opacity = typeof value === 'number' ? value : 1;
        break;

      case 'style.stroke.color':
        if (!primitive.style) primitive.style = {};
        if (!primitive.style.stroke) primitive.style.stroke = {};
        primitive.style.stroke.color = String(value);
        break;

      case 'style.stroke.opacity':
        if (!primitive.style) primitive.style = {};
        if (!primitive.style.stroke) primitive.style.stroke = {};
        primitive.style.stroke.opacity = typeof value === 'number' ? value : 1;
        break;

      case 'style.opacity':
        if (!primitive.style) primitive.style = {};
        primitive.style.opacity = typeof value === 'number' ? value : 1;
        break;

      case 'visible':
        primitive.visible = Boolean(value);
        break;

      case 'fillLevel':
        // fillLevel is stored on the primitive base for rendering
        primitive.fillLevel = typeof value === 'number' ? Math.max(0, Math.min(1, value)) : 0;
        break;

      case 'dimension.width': {
        const configW = p['config'] as Record<string, unknown> | undefined;
        if (!configW) p['config'] = {};
        if (typeof value === 'number') {
          (p['config'] as Record<string, unknown>)['width'] = value;
        }
        break;
      }

      case 'dimension.height': {
        const configH = p['config'] as Record<string, unknown> | undefined;
        if (!configH) p['config'] = {};
        if (typeof value === 'number') {
          (p['config'] as Record<string, unknown>)['height'] = value;
        }
        break;
      }
    }

    return primitive;
  }
}

/** Whether a mapped value is a finite number or a numeric string (AB#8022). */
function isNumericValue(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    return Number.isFinite(Number(value.trim()));
  }
  return false;
}
