import type { ProcessConnection, ProcessDiagramConfig, ProcessElement } from '@meshmakers/octo-process-diagrams';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { meshBoardCountText } from '../../texts/meshboard-texts';

/** Translation area of the process diagram validation: keys `MM.OCTO_MESHBOARD.PROCESS_DIAGRAM_VALIDATION.<member>`. */
export const PROCESS_DIAGRAM_VALIDATION_I18N_AREA = 'PROCESS_DIAGRAM_VALIDATION';
/** English defaults of the process diagram validation texts (mirrored in i18n/en.json). */
export const DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES = {
  notObject: 'not an object',
  unknownType: 'unknown type \'{type}\'',
  missingConfig: 'missing config',
  invalidPosition: 'missing or invalid position',
  invalidSize: 'missing or invalid size',
  missingId: 'missing id',
  missingEndpoints: 'missing from/to element',
  missingStyle: 'missing style',
  problemSeparator: ', ',
  elementIssue: '{label}: {reason}',
  connectionIssue: 'Connection {label}: {reason}',
  issueSeparator: '; ',
  issuesSummaryOne: '{count} invalid diagram item skipped: {issues}',
  issuesSummaryOther: '{count} invalid diagram items skipped: {issues}',
};

/** The texts of the process diagram validation (English defaults, or the host language from the caller). */
export type ProcessDiagramValidationTexts = typeof DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES;

/** Code of one problem of an element or connection. */
export type ProcessDiagramProblemCode =
  | 'notObject' | 'unknownType' | 'missingConfig' | 'invalidPosition' | 'invalidSize'
  | 'missingId' | 'missingEndpoints' | 'missingStyle';

/** One problem of an element or connection; `type` is set for `unknownType`. */
export interface ProcessDiagramProblem {
  code: ProcessDiagramProblemCode;
  type?: string;
}

/**
 * Render-time validation of a stored process diagram (AB#8151).
 *
 * A diagram can be written through the API / MCP without the designer, so a single
 * element may lack its `config`, geometry or carry an unknown type. The widget
 * template dereferences those members directly; one bad element would throw during
 * change detection and take the whole MeshBoard down. {@link sanitizeProcessDiagram}
 * returns a copy that is safe to render plus the list of problems. The stored diagram
 * is never modified or written back.
 */

/** Element types the widget can render; every one of them except `pipe` carries a `config` object. */
const KNOWN_ELEMENT_TYPES: readonly string[] = [
  'tank', 'silo', 'vessel', 'pipe', 'valve', 'pump', 'motor', 'gauge',
  'digitalDisplay', 'statusLight', 'label', 'image', 'shape', 'customSvg'
];
const TYPES_WITHOUT_CONFIG: readonly string[] = ['pipe'];

/** One problem found in the diagram. */
export interface ProcessDiagramIssue {
  /** Element (or connection) id; `#<index>` when it has none. */
  id: string;
  /** Name shown to the user: element name, else id. */
  label: string;
  kind: 'element' | 'connection';
  /** English reason, for the console. */
  reason: string;
  /** `<label>: <reason>` in English, for the console; the UI uses {@link processDiagramIssueMessage}. */
  message: string;
  /** The problems behind `reason`, for translated texts. */
  problems?: ProcessDiagramProblem[];
}

/** Visible stand-in of a skipped element, with a geometry that is safe to draw. */
export interface ProcessElementPlaceholder {
  key: string;
  issue: ProcessDiagramIssue;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SanitizedProcessDiagram {
  /** The input itself when nothing was wrong, else a copy without the invalid elements/connections. */
  diagram: ProcessDiagramConfig;
  issues: ProcessDiagramIssue[];
  placeholders: ProcessElementPlaceholder[];
}

const FALLBACK_WIDTH = 160;
const FALLBACK_HEIGHT = 28;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hasPosition(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && isFiniteNumber(value['x']) && isFiniteNumber(value['y']);
}

function hasSize(value: unknown): value is { width: number; height: number } {
  return isRecord(value) && isFiniteNumber(value['width']) && isFiniteNumber(value['height']);
}

function elementProblems(element: unknown): ProcessDiagramProblem[] {
  if (!isRecord(element)) {
    return [{ code: 'notObject' }];
  }
  const problems: ProcessDiagramProblem[] = [];
  const type = element['type'];
  if (typeof type !== 'string' || !KNOWN_ELEMENT_TYPES.includes(type)) {
    problems.push({ code: 'unknownType', type: String(type ?? '') });
  } else if (!TYPES_WITHOUT_CONFIG.includes(type) && !isRecord(element['config'])) {
    problems.push({ code: 'missingConfig' });
  }
  if (!hasPosition(element['position'])) {
    problems.push({ code: 'invalidPosition' });
  }
  if (!hasSize(element['size'])) {
    problems.push({ code: 'invalidSize' });
  }
  return problems;
}

function connectionProblems(connection: unknown): ProcessDiagramProblem[] {
  if (!isRecord(connection)) {
    return [{ code: 'notObject' }];
  }
  const problems: ProcessDiagramProblem[] = [];
  if (typeof connection['id'] !== 'string' || connection['id'] === '') {
    problems.push({ code: 'missingId' });
  }
  const from = connection['from'];
  const to = connection['to'];
  if (!isRecord(from) || typeof from['elementId'] !== 'string' || !isRecord(to) || typeof to['elementId'] !== 'string') {
    problems.push({ code: 'missingEndpoints' });
  }
  if (!isRecord(connection['style'])) {
    problems.push({ code: 'missingStyle' });
  }
  return problems;
}

/** The problems of an issue as one text, e.g. `missing config, missing or invalid size`. */
function problemsText(problems: readonly ProcessDiagramProblem[], texts: ProcessDiagramValidationTexts): string {
  return problems
    .map(p => formatMeshBoardMessage(texts[p.code], { type: p.type ?? '' }))
    .join(texts.problemSeparator);
}

/** The reason of an issue in the given language (the English `reason` when it carries no problem codes). */
export function processDiagramIssueReason(
  issue: ProcessDiagramIssue,
  texts: ProcessDiagramValidationTexts = DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES
): string {
  return issue.problems && issue.problems.length > 0 ? problemsText(issue.problems, texts) : issue.reason;
}

/** `<label>: <reason>` (connections: `Connection <label>: <reason>`) in the given language. */
export function processDiagramIssueMessage(
  issue: ProcessDiagramIssue,
  texts: ProcessDiagramValidationTexts = DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES
): string {
  const template = issue.kind === 'connection' ? texts.connectionIssue : texts.elementIssue;
  return formatMeshBoardMessage(template, { label: issue.label, reason: processDiagramIssueReason(issue, texts) });
}

function newIssue(id: string, label: string, kind: 'element' | 'connection', problems: ProcessDiagramProblem[]): ProcessDiagramIssue {
  const issue: ProcessDiagramIssue = { id, label, kind, reason: problemsText(problems, DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES), message: '', problems };
  issue.message = processDiagramIssueMessage(issue);
  return issue;
}

function labelOf(item: unknown, index: number): { id: string; label: string } {
  if (isRecord(item)) {
    const id = typeof item['id'] === 'string' && item['id'] !== '' ? item['id'] : `#${index}`;
    const name = typeof item['name'] === 'string' && item['name'] !== '' ? item['name'] : id;
    return { id, label: name };
  }
  return { id: `#${index}`, label: `#${index}` };
}

/**
 * Splits the diagram into what can be rendered and what cannot.
 * Never throws, whatever shape `elements` / `connections` have.
 */
export function sanitizeProcessDiagram(diagram: ProcessDiagramConfig): SanitizedProcessDiagram {
  const issues: ProcessDiagramIssue[] = [];
  const placeholders: ProcessElementPlaceholder[] = [];

  const rawElements: unknown[] = Array.isArray(diagram.elements) ? diagram.elements : [];
  const elements: ProcessElement[] = [];
  let fallbackRow = 0;
  rawElements.forEach((element, index) => {
    const problems = elementProblems(element);
    if (problems.length === 0) {
      elements.push(element as ProcessElement);
      return;
    }
    const { id, label } = labelOf(element, index);
    const issue = newIssue(id, label, 'element', problems);
    issues.push(issue);
    const record = isRecord(element) ? element : {};
    const position = hasPosition(record['position']) ? record['position'] : { x: 8, y: 8 + fallbackRow++ * (FALLBACK_HEIGHT + 6) };
    const size = hasSize(record['size']) ? record['size'] : { width: FALLBACK_WIDTH, height: FALLBACK_HEIGHT };
    placeholders.push({
      key: `${id}@${index}`,
      issue,
      x: position.x,
      y: position.y,
      width: Math.max(size.width, 60),
      height: Math.max(size.height, FALLBACK_HEIGHT)
    });
  });

  const rawConnections: unknown[] = Array.isArray(diagram.connections) ? diagram.connections : [];
  const connections: ProcessConnection[] = [];
  rawConnections.forEach((connection, index) => {
    const problems = connectionProblems(connection);
    if (problems.length === 0) {
      connections.push(connection as ProcessConnection);
      return;
    }
    const { id, label } = labelOf(connection, index);
    issues.push(newIssue(id, label, 'connection', problems));
  });

  const clean =
    issues.length === 0 && Array.isArray(diagram.elements) && Array.isArray(diagram.connections);
  return {
    diagram: clean ? diagram : { ...diagram, elements, connections },
    issues,
    placeholders
  };
}

/** One line for the in-widget hint / dialog hint. */
export function describeProcessDiagramIssues(
  issues: readonly ProcessDiagramIssue[],
  texts: ProcessDiagramValidationTexts = DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES
): string {
  if (issues.length === 0) {
    return '';
  }
  return meshBoardCountText(texts, 'issuesSummary', issues.length, {
    issues: issues.map(i => processDiagramIssueMessage(i, texts)).join(texts.issueSeparator)
  });
}
