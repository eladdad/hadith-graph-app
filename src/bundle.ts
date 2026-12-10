import {
  DEFAULT_MATN_FONT_SIZE,
  DEFAULT_NARRATOR_FONT_SIZE,
  clampFontSize,
  getNarratorNodeIdForReport,
  hasNarratorCycle,
} from './graph';
import { sanitizeHighlightLegend, sanitizeMatnHighlights } from './matnHighlights';
import { DEFAULT_VERTICAL_SPACING, normalizeVerticalSpacing } from './layoutSettings';
import { getCollectorNarrators } from './collectors';
import type {
  HadithBundle,
  HadithFontSizes,
  HadithReport,
  GraphRepresentation,
  HighlightLegendItem,
  MatnHighlight,
  NarratorLocationMap,
  NodePositionMap,
  NodeWidthMap,
} from './types';

const BUNDLE_FORMAT = 'hadith-graph-bundle';
const MATN_NODE_PREFIX = 'm:';
const LEGACY_MATN_NODE_PREFIX = 'r:';

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sanitizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function sanitizeMatn(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function sanitizeNote(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+$/g, ''))
    .join('\n')
    .trim();
}

function sanitizeNarrators(values: string[]): string[] {
  return values
    .map((value) => sanitizeText(value))
    .filter((value) => value.length > 0);
}

function isObjectLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseCollectorOverrides(raw: unknown): { overrides?: Record<string, boolean>; error?: string } {
  if (typeof raw === 'undefined') return {};
  if (!isObjectLike(raw) || Array.isArray(raw)) {
    return { error: 'Bundle field "collectorOverrides" must be an object.' };
  }

  const entries: Array<[string, boolean]> = [];
  for (const [rawName, isCollector] of Object.entries(raw)) {
    const name = sanitizeText(rawName);
    if (!name || typeof isCollector !== 'boolean') {
      return { error: 'Collector overrides must map non-empty narrator names to booleans.' };
    }
    entries.push([name, isCollector]);
  }
  return { overrides: Object.fromEntries(entries) };
}

function parseNarratorLocations(raw: unknown): { locations?: NarratorLocationMap; error?: string } {
  if (typeof raw === 'undefined') return {};
  if (!isObjectLike(raw) || Array.isArray(raw)) {
    return { error: 'Bundle field "narratorLocations" must be an object.' };
  }

  const locationsByName = new Map<string, Set<string>>();
  for (const [rawName, rawLocations] of Object.entries(raw)) {
    const name = sanitizeText(rawName);
    if (!name || !Array.isArray(rawLocations)) {
      return { error: 'Narrator locations must map non-empty narrator names to lists of locations.' };
    }

    const locations = locationsByName.get(name) ?? new Set<string>();
    for (const rawLocation of rawLocations) {
      const location = typeof rawLocation === 'string' ? sanitizeText(rawLocation) : '';
      if (!location) {
        return { error: `Narrator locations for "${name}" must contain non-empty strings.` };
      }
      locations.add(location);
    }
    locationsByName.set(name, locations);
  }
  return {
    locations: Object.fromEntries([...locationsByName].map(([name, locations]) => [name, [...locations]] as const)),
  };
}

function parseNodePositions(raw: unknown, field = 'nodePositions'): { positions?: NodePositionMap; error?: string } {
  if (typeof raw === 'undefined') {
    return { positions: {} };
  }

  if (!isObjectLike(raw) || Array.isArray(raw)) {
    return { error: `Bundle field "${field}" must be an object.` };
  }

  const positions: NodePositionMap = {};
  for (const [nodeId, rawPosition] of Object.entries(raw)) {
    if (!isObjectLike(rawPosition)) {
      return { error: `Node position for "${nodeId}" is invalid.` };
    }

    const x = rawPosition.x;
    const y = rawPosition.y;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) {
      return { error: `Node position for "${nodeId}" must have numeric x and y.` };
    }

    positions[nodeId] = { x, y };
  }

  return { positions };
}

function parseNodeWidths(raw: unknown): { widths?: NodeWidthMap; error?: string } {
  if (typeof raw === 'undefined') {
    return { widths: {} };
  }

  if (!isObjectLike(raw)) {
    return { error: 'Bundle field "nodeWidths" must be an object.' };
  }

  const widths: NodeWidthMap = {};
  for (const [nodeId, rawWidth] of Object.entries(raw)) {
    if (typeof rawWidth !== 'number' || !Number.isFinite(rawWidth)) {
      return { error: `Node width for "${nodeId}" must be a number.` };
    }
    widths[nodeId] = rawWidth;
  }

  return { widths };
}

function normalizeLegacyMatnNodeIds<T>(input: Record<string, T>): Record<string, T> {
  const normalized: Record<string, T> = {};

  for (const [nodeId, value] of Object.entries(input)) {
    if (nodeId.startsWith(LEGACY_MATN_NODE_PREFIX)) {
      const currentId = `${MATN_NODE_PREFIX}${nodeId.slice(LEGACY_MATN_NODE_PREFIX.length)}`;
      if (!Object.hasOwn(input, currentId)) normalized[currentId] = value;
      continue;
    }

    normalized[nodeId] = value;
  }

  return normalized;
}

function parseFontSizes(raw: unknown): { fontSizes?: HadithFontSizes; error?: string } {
  if (typeof raw === 'undefined') {
    return {
      fontSizes: {
        narrator: DEFAULT_NARRATOR_FONT_SIZE,
        matn: DEFAULT_MATN_FONT_SIZE,
      },
    };
  }

  if (!isObjectLike(raw)) {
    return { error: 'Bundle field "fontSizes" must be an object.' };
  }

  const narrator = clampFontSize(
    typeof raw.narrator === 'number' ? raw.narrator : DEFAULT_NARRATOR_FONT_SIZE,
    DEFAULT_NARRATOR_FONT_SIZE,
  );
  const matn = clampFontSize(
    typeof raw.matn === 'number' ? raw.matn : DEFAULT_MATN_FONT_SIZE,
    DEFAULT_MATN_FONT_SIZE,
  );

  return {
    fontSizes: { narrator, matn },
  };
}

function parseHighlightLegend(raw: unknown): { legend?: HighlightLegendItem[]; error?: string } {
  if (typeof raw === 'undefined') {
    return { legend: [] };
  }

  if (!Array.isArray(raw)) {
    return { error: 'Bundle field "highlightLegend" must be an array.' };
  }

  const rawEntries = raw.flatMap((entry) => {
    if (!isObjectLike(entry)) {
      return [];
    }

    return [{
      id: typeof entry.id === 'string' ? entry.id : '',
      label: typeof entry.label === 'string' ? entry.label : '',
      color: typeof entry.color === 'string' ? entry.color : '',
    }];
  });

  return {
    legend: sanitizeHighlightLegend(rawEntries),
  };
}

export function getNodeIdsForReport(
  report: HadithReport,
  representation: GraphRepresentation = 'merged',
  collectorNarrators?: ReadonlySet<string>,
): string[] {
  const ids = new Set<string>();
  ids.add(`${MATN_NODE_PREFIX}${report.id}`);
  for (let narratorIndex = 0; narratorIndex < report.isnad.length; narratorIndex += 1) {
    ids.add(getNarratorNodeIdForReport(report, narratorIndex, representation, collectorNarrators));
  }
  return Array.from(ids);
}

export function getEdgeIdsForReport(
  report: HadithReport,
  representation: GraphRepresentation = 'merged',
  collectorNarrators?: ReadonlySet<string>,
): string[] {
  const edgeIds: string[] = [];

  for (let narratorIndex = 0; narratorIndex < report.isnad.length - 1; narratorIndex += 1) {
    const source = getNarratorNodeIdForReport(report, narratorIndex, representation, collectorNarrators);
    const target = getNarratorNodeIdForReport(report, narratorIndex + 1, representation, collectorNarrators);
    edgeIds.push(`${source}->${target}`);
  }

  return edgeIds;
}

export function getMatnNodeIdForReport(reportId: string): string {
  return `${MATN_NODE_PREFIX}${reportId}`;
}

export function getReportIdForMatnNode(nodeId: string): string | null {
  if (!nodeId.startsWith(MATN_NODE_PREFIX)) {
    return null;
  }

  const reportId = nodeId.slice(MATN_NODE_PREFIX.length);
  return reportId.length > 0 ? reportId : null;
}

function filterMapKeys<T>(input: Record<string, T>, validKeys: Set<string>): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (validKeys.has(key)) {
      next[key] = value;
    }
  }
  return next;
}

function finalizeReportsUpdate(
  bundle: HadithBundle,
  nextReports: HadithReport[],
): { bundle?: HadithBundle; error?: string } {
  if (hasNarratorCycle(nextReports)) {
    return {
      error:
        'This report creates a cycle in the narrator chain. The graph must stay acyclic, so the change was not saved.',
    };
  }

  const validNodeIds = new Set<string>();
  const validTrieNodeIds = new Set<string>();
  const collectorNarrators = getCollectorNarrators(nextReports, bundle.collectorOverrides);
  nextReports.forEach((report) => {
    getNodeIdsForReport(report, 'merged', collectorNarrators).forEach((nodeId) => validNodeIds.add(nodeId));
    getNodeIdsForReport(report, 'trie').forEach((nodeId) => validTrieNodeIds.add(nodeId));
  });

  return {
    bundle: {
      ...bundle,
      updatedAt: nowIso(),
      reports: nextReports,
      nodePositions: filterMapKeys(bundle.nodePositions, validNodeIds) as NodePositionMap,
      ...(bundle.trieNodePositions !== undefined
        ? { trieNodePositions: filterMapKeys(bundle.trieNodePositions, validTrieNodeIds) as NodePositionMap }
        : {}),
      nodeWidths: filterMapKeys(bundle.nodeWidths, validNodeIds) as NodeWidthMap,
    },
  };
}

export function setNarratorCollectorInBundle(
  bundle: HadithBundle,
  nameInput: string,
  isCollector: boolean,
): { bundle?: HadithBundle; error?: string } {
  const name = sanitizeText(nameInput);
  if (!bundle.reports.some((report) => report.isnad.includes(name))) {
    return { error: 'Narrator not found.' };
  }

  const previousCollectors = getCollectorNarrators(bundle.reports, bundle.collectorOverrides);
  const collectorOverrides = { ...bundle.collectorOverrides, [name]: isCollector };
  const result = finalizeReportsUpdate({ ...bundle, collectorOverrides }, bundle.reports);
  if (!result.bundle || previousCollectors.has(name) === isCollector) return result;

  // A changed narrator gets fresh positions so splitting a shared node cannot
  // stack every new occurrence at the old shared coordinate. Keep all other
  // saved nodes, including report matns and the independent Trie layout.
  const nextCollectors = getCollectorNarrators(bundle.reports, collectorOverrides);
  const changedNodeIds = new Set([`n:${name}`]);
  bundle.reports.forEach((report) => {
    report.isnad.forEach((narrator, index) => {
      if (narrator !== name) return;
      changedNodeIds.add(getNarratorNodeIdForReport(report, index, 'merged', previousCollectors));
      changedNodeIds.add(getNarratorNodeIdForReport(report, index, 'merged', nextCollectors));
    });
  });
  result.bundle.nodePositions = Object.fromEntries(Object.entries(result.bundle.nodePositions)
    .filter(([nodeId]) => !changedNodeIds.has(nodeId)));
  return result;
}

function validateReportFields(
  narratorsInput: string[],
  matnInput: string,
  rawHighlights: MatnHighlight[] = [],
  highlightLegend: HighlightLegendItem[] = [],
): { isnad?: string[]; matn?: string; matnHighlights?: MatnHighlight[]; error?: string } {
  const isnad = sanitizeNarrators(narratorsInput);
  const matn = sanitizeMatn(matnInput);

  if (isnad.length < 1) {
    return { error: 'Isnad must include at least one narrator.' };
  }

  if (matn.length === 0) {
    return { error: 'Matn cannot be empty.' };
  }

  return {
    isnad,
    matn,
    matnHighlights: sanitizeMatnHighlights(rawHighlights, matn, new Set(highlightLegend.map((entry) => entry.id))),
  };
}

export function parseIsnadText(input: string): string[] {
  return input
    .split(/\r?\n|->|→|،|,/)
    .map((item) => sanitizeText(item))
    .filter((item) => item.length > 0);
}

export function createEmptyBundle(title = 'Untitled Bundle'): HadithBundle {
  const timestamp = nowIso();
  return {
    format: BUNDLE_FORMAT,
    version: 1,
    title: sanitizeText(title) || 'Untitled Bundle',
    createdAt: timestamp,
    updatedAt: timestamp,
    reports: [],
    highlightLegend: [],
    nodePositions: {},
    nodeWidths: {},
    verticalSpacing: DEFAULT_VERTICAL_SPACING,
    fontSizes: {
      narrator: DEFAULT_NARRATOR_FONT_SIZE,
      matn: DEFAULT_MATN_FONT_SIZE,
    },
  };
}

export function addReportToBundle(
  bundle: HadithBundle,
  isnadInput: string,
  matnInput: string,
): { bundle?: HadithBundle; addedNodeIds?: string[]; error?: string } {
  return addReportToBundleFromFields(bundle, parseIsnadText(isnadInput), matnInput);
}

export function addReportToBundleFromFields(
  bundle: HadithBundle,
  narratorsInput: string[],
  matnInput: string,
  rawHighlights: MatnHighlight[] = [],
): { bundle?: HadithBundle; addedNodeIds?: string[]; error?: string } {
  const validated = validateReportFields(narratorsInput, matnInput, rawHighlights, bundle.highlightLegend);
  if (!validated.isnad || typeof validated.matn !== 'string' || !validated.matnHighlights) {
    return { error: validated.error ?? 'Could not add this report.' };
  }

  const report: HadithReport = {
    id: makeId(),
    isnad: validated.isnad,
    matn: validated.matn,
    matnHighlights: validated.matnHighlights,
    note: '',
    createdAt: nowIso(),
  };

  const nextReports = [...bundle.reports, report];
  const result = finalizeReportsUpdate(bundle, nextReports);
  if (!result.bundle) {
    return {
      error: result.error?.replace('change was not saved', 'report was not added') ?? 'Could not add this report.',
    };
  }

  return {
    bundle: result.bundle,
    addedNodeIds: getNodeIdsForReport(report, 'merged', getCollectorNarrators(nextReports, bundle.collectorOverrides)),
  };
}

export function updateReportInBundle(
  bundle: HadithBundle,
  reportId: string,
  narratorsInput: string[],
  matnInput: string,
  rawHighlights: MatnHighlight[] = [],
): { bundle?: HadithBundle; updatedNodeIds?: string[]; error?: string } {
  const existingReport = bundle.reports.find((report) => report.id === reportId);
  if (!existingReport) {
    return { error: 'Report not found.' };
  }

  const validated = validateReportFields(narratorsInput, matnInput, rawHighlights, bundle.highlightLegend);
  if (!validated.isnad || typeof validated.matn !== 'string' || !validated.matnHighlights) {
    return { error: validated.error ?? 'Could not save this report.' };
  }

  const updatedReport: HadithReport = {
    ...existingReport,
    isnad: validated.isnad,
    matn: validated.matn,
    matnHighlights: validated.matnHighlights,
  };

  const nextReports = bundle.reports.map((report) => (report.id === reportId ? updatedReport : report));
  const result = finalizeReportsUpdate(bundle, nextReports);
  if (!result.bundle) {
    return { error: result.error ?? 'Could not save this report.' };
  }

  return {
    bundle: result.bundle,
    updatedNodeIds: getNodeIdsForReport(updatedReport, 'merged', getCollectorNarrators(nextReports, bundle.collectorOverrides)),
  };
}

export function updateReportNoteInBundle(
  bundle: HadithBundle,
  reportId: string,
  noteInput: string,
): { bundle?: HadithBundle; error?: string } {
  const existingReport = bundle.reports.find((report) => report.id === reportId);
  if (!existingReport) {
    return { error: 'Report not found.' };
  }

  const nextNote = sanitizeNote(noteInput);
  if (existingReport.note === nextNote) {
    return { bundle };
  }

  return {
    bundle: {
      ...bundle,
      updatedAt: nowIso(),
      reports: bundle.reports.map((report) => (
        report.id === reportId
          ? {
            ...report,
            note: nextNote,
          }
          : report
      )),
    },
  };
}

export function deleteReportFromBundle(
  bundle: HadithBundle,
  reportId: string,
): { bundle?: HadithBundle; error?: string } {
  const reportExists = bundle.reports.some((report) => report.id === reportId);
  if (!reportExists) {
    return { error: 'Report not found.' };
  }

  const nextReports = bundle.reports.filter((report) => report.id !== reportId);
  const result = finalizeReportsUpdate(bundle, nextReports);
  if (!result.bundle) {
    return { error: result.error ?? 'Could not delete this report.' };
  }

  return {
    bundle: result.bundle,
  };
}

export function removeHighlightLegendItemFromBundle(
  bundle: HadithBundle,
  legendId: string,
): { bundle?: HadithBundle; removedHighlights?: number; error?: string } {
  const legendExists = bundle.highlightLegend.some((entry) => entry.id === legendId);
  if (!legendExists) {
    return { error: 'Highlight legend item not found.' };
  }

  let removedHighlights = 0;
  const nextReports = bundle.reports.map((report) => {
    const nextHighlights = report.matnHighlights.filter((highlight) => {
      const shouldKeep = highlight.legendId !== legendId;
      if (!shouldKeep) {
        removedHighlights += 1;
      }
      return shouldKeep;
    });

    return nextHighlights.length === report.matnHighlights.length
      ? report
      : {
        ...report,
        matnHighlights: nextHighlights,
      };
  });

  return {
    bundle: {
      ...bundle,
      updatedAt: nowIso(),
      reports: nextReports,
      highlightLegend: bundle.highlightLegend.filter((entry) => entry.id !== legendId),
    },
    removedHighlights,
  };
}

export function parseBundleJson(text: string): { bundle?: HadithBundle; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'Invalid JSON file.' };
  }

  if (!isObjectLike(parsed)) {
    return { error: 'Bundle must be a JSON object.' };
  }

  if (parsed.format !== BUNDLE_FORMAT) {
    return { error: `Unsupported format. Expected "${BUNDLE_FORMAT}".` };
  }

  if (parsed.version !== 1) {
    return { error: 'Unsupported version. This app currently supports version 1 only.' };
  }

  if (!Array.isArray(parsed.reports)) {
    return { error: 'Bundle field "reports" must be an array.' };
  }

  const parsedCollectors = parseCollectorOverrides(parsed.collectorOverrides);
  if (parsedCollectors.error) return { error: parsedCollectors.error };

  const parsedLocations = parseNarratorLocations(parsed.narratorLocations);
  if (parsedLocations.error) return { error: parsedLocations.error };

  const parsedHighlightLegend = parseHighlightLegend(parsed.highlightLegend);
  if (!parsedHighlightLegend.legend) {
    return { error: parsedHighlightLegend.error ?? 'Invalid highlight legend.' };
  }

  const legendIds = new Set(parsedHighlightLegend.legend.map((entry) => entry.id));
  const reports: HadithReport[] = [];
  for (let index = 0; index < parsed.reports.length; index += 1) {
    const raw = parsed.reports[index];
    if (!isObjectLike(raw)) {
      return { error: `Report ${index + 1} is invalid.` };
    }

    const rawIsnad = raw.isnad;
    const rawMatn = raw.matn;

    if (!Array.isArray(rawIsnad)) {
      return { error: `Report ${index + 1} has an invalid isnad.` };
    }

    const isnad = rawIsnad
      .filter((item): item is string => typeof item === 'string')
      .map((item) => sanitizeText(item))
      .filter((item) => item.length > 0);

    if (isnad.length < 1) {
      return { error: `Report ${index + 1} must have at least one narrator in isnad.` };
    }

    if (typeof rawMatn !== 'string' || sanitizeMatn(rawMatn).length === 0) {
      return { error: `Report ${index + 1} has an empty matn.` };
    }

    const matn = sanitizeMatn(rawMatn);
    const rawHighlights = Array.isArray(raw.matnHighlights)
      ? raw.matnHighlights.flatMap((entry) => {
        if (!isObjectLike(entry)) {
          return [];
        }

        return [{
          id: typeof entry.id === 'string' ? entry.id : '',
          legendId: typeof entry.legendId === 'string' ? entry.legendId : '',
          start: typeof entry.start === 'number' ? entry.start : -1,
          end: typeof entry.end === 'number' ? entry.end : -1,
        }];
      })
      : [];

    const report: HadithReport = {
      id: typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id : makeId(),
      isnad,
      matn,
      matnHighlights: sanitizeMatnHighlights(rawHighlights, matn, legendIds),
      note: typeof raw.note === 'string' ? sanitizeNote(raw.note) : '',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso(),
    };
    reports.push(report);
  }

  if (hasNarratorCycle(reports)) {
    return { error: 'Imported bundle contains a narrator cycle, so it cannot be loaded.' };
  }

  const parsedNodePositions = parseNodePositions(parsed.nodePositions);
  if (!parsedNodePositions.positions) {
    return { error: parsedNodePositions.error ?? 'Invalid node positions.' };
  }

  const parsedTriePositions = parsed.trieNodePositions === undefined
    ? undefined : parseNodePositions(parsed.trieNodePositions, 'trieNodePositions');
  if (parsedTriePositions && !parsedTriePositions.positions) {
    return { error: parsedTriePositions.error ?? 'Invalid trie node positions.' };
  }

  const parsedNodeWidths = parseNodeWidths(parsed.nodeWidths);
  if (!parsedNodeWidths.widths) {
    return { error: parsedNodeWidths.error ?? 'Invalid node widths.' };
  }

  const parsedFontSizes = parseFontSizes(parsed.fontSizes);
  if (!parsedFontSizes.fontSizes) {
    return { error: parsedFontSizes.error ?? 'Invalid font sizes.' };
  }

  const createdAt = typeof parsed.createdAt === 'string' ? parsed.createdAt : nowIso();
  const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso();
  const title = typeof parsed.title === 'string' ? sanitizeText(parsed.title) : 'Untitled Bundle';

  return {
    bundle: {
      format: BUNDLE_FORMAT,
      version: 1,
      title: title.length > 0 ? title : 'Untitled Bundle',
      createdAt,
      updatedAt,
      reports,
      ...(parsedCollectors.overrides !== undefined ? { collectorOverrides: parsedCollectors.overrides } : {}),
      ...(parsedLocations.locations !== undefined ? { narratorLocations: parsedLocations.locations } : {}),
      highlightLegend: parsedHighlightLegend.legend,
      nodePositions: normalizeLegacyMatnNodeIds(parsedNodePositions.positions) as NodePositionMap,
      ...(parsedTriePositions?.positions
        ? { trieNodePositions: normalizeLegacyMatnNodeIds(parsedTriePositions.positions) as NodePositionMap }
        : {}),
      nodeWidths: normalizeLegacyMatnNodeIds(parsedNodeWidths.widths) as NodeWidthMap,
      fontSizes: parsedFontSizes.fontSizes,
      verticalSpacing: normalizeVerticalSpacing(parsed.verticalSpacing),
    },
  };
}

export function bundleToJson(bundle: HadithBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function makeExportFilename(bundle: HadithBundle): string {
  const cleanTitle = bundle.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = cleanTitle.length > 0 ? cleanTitle : 'hadith-graph';
  return `${base}.hadith-graph.json`;
}
