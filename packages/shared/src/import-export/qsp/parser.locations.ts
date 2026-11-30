import type {
  ParsedActBlock,
  ParsedQspLocation,
  QspSourceLocation,
  QspSourcePosition,
} from './models.js';
import { lexQspLines } from './lexer.js';
import { extractActBlocks } from './parser.actions.js';
import { extractLocationArgumentVariants } from './parser.variants.js';
import { addQspImportIssue, addQspSourceIssue, touchQspFeature } from './report.js';
import { normalizeQspName } from './parser.text.js';
import { deduplicateActions } from './parser.action-syntax.js';
import type { DecodedQspFile } from './parser.decode.js';
import type { QspImportOptions, QspImportReport } from './types.js';

interface DecodedLocationEntry {
  location: QspSourceLocation;
  fileName: string;
  codeLine: number | undefined;
}

interface LocationNameAndSource {
  name: string;
  source: QspSourcePosition;
}

interface LocationParseContext {
  names: Set<string>;
  report: QspImportReport;
}

interface BaseLocationInput {
  location: QspSourceLocation;
  name: string;
  source: QspSourcePosition;
  blocks: ParsedActBlock[];
  remainingCode: string[];
}

export function flattenDecodedLocations(decodedFiles: DecodedQspFile[]): DecodedLocationEntry[] {
  return decodedFiles.flatMap((file) =>
    file.locations.map((location, locationIndex) => ({
      location,
      fileName: file.name,
      codeLine: file.codeLines.at(locationIndex),
    })),
  );
}

export function putLikelyEntryFirst<T extends { location: QspSourceLocation }>(locations: T[]) {
  const index = locations.findIndex(({ location }) => normalizeQspName(location.name) === 'start');
  if (index <= 0) {
    return locations;
  }
  return [locations[index], ...locations.slice(0, index), ...locations.slice(index + 1)];
}

export function parseDecodedLocations(
  entries: DecodedLocationEntry[],
  report: QspImportReport,
  onProgress?: QspImportOptions['onProgress'],
): ParsedQspLocation[] {
  const context: LocationParseContext = { names: new Set(), report };
  return entries.flatMap((entry, index) => {
    try {
      return parseDecodedLocation(entry, index, context);
    } finally {
      reportParsingProgress(entry.fileName, index, entries.length, onProgress);
    }
  });
}

function parseDecodedLocation(
  entry: DecodedLocationEntry,
  index: number,
  context: LocationParseContext,
) {
  const namedLocation = readLocationNameAndSource(entry, context);
  if (!namedLocation) {
    return [];
  }
  const { name, source } = namedLocation;
  const variants = extractLocationArgumentVariants(
    lexQspLines(entry.location.code),
    source,
    context.report,
  );
  const extracted = extractActBlocks(variants.baseCode, source, context.report);
  const locations = [
    createBaseLocation({
      location: entry.location,
      name,
      source,
      blocks: extracted.blocks,
      remainingCode: extracted.remainingCode,
    }),
  ];
  locations.push(...parseArgumentVariants(variants.variants, name, context.report));
  reportServiceLocation(name, index, source, context.report);
  return locations;
}

function readLocationNameAndSource(
  entry: DecodedLocationEntry,
  context: LocationParseContext,
): LocationNameAndSource | undefined {
  const name = entry.location.name.trim();
  if (!name) {
    addQspImportIssue(context.report, {
      severity: 'error',
      code: 'empty_location_name',
      message: 'A QSP location has no name.',
      fileName: entry.fileName,
    });
    return undefined;
  }
  const normalizedName = normalizeQspName(name);
  if (context.names.has(normalizedName)) {
    addQspImportIssue(context.report, {
      severity: 'error',
      code: 'duplicate_location',
      message: `The QSP location "${name}" is defined more than once.`,
      fileName: entry.fileName,
      locationName: name,
    });
    return undefined;
  }
  context.names.add(normalizedName);
  return {
    name,
    source: {
      fileName: entry.fileName,
      locationName: name,
      line: entry.codeLine ?? 1,
      lineKind: entry.codeLine === undefined ? 'location-code' : 'text',
    },
  };
}

function createBaseLocation({
  location,
  name,
  source,
  blocks,
  remainingCode,
}: BaseLocationInput): ParsedQspLocation {
  const compiledActions = location.actions.map((action) => ({
    ...action,
    code: lexQspLines(action.code),
    source,
  }));
  const sourceActions = blocks.map(({ action, sourceLine, conditionGroups }) => ({
    ...action,
    source: { ...source, line: sourceLine },
    ...(conditionGroups ? { conditionGroups } : {}),
  }));
  return {
    name,
    description: location.description,
    code: remainingCode,
    actions: deduplicateActions([...compiledActions, ...sourceActions]),
    source,
  };
}

function parseArgumentVariants(
  variants: Array<{ argument: string; code: string[]; source: QspSourcePosition }>,
  name: string,
  report: QspImportReport,
): ParsedQspLocation[] {
  return variants.map((variant) => {
    const extracted = extractActBlocks(variant.code, variant.source, report);
    return {
      name,
      entryArgument: variant.argument,
      description: [],
      code: extracted.remainingCode,
      actions: extracted.blocks.map(({ action, sourceLine, conditionGroups }) => ({
        ...action,
        source: { ...variant.source, line: sourceLine },
        ...(conditionGroups ? { conditionGroups } : {}),
      })),
      source: variant.source,
    };
  });
}

function reportServiceLocation(
  name: string,
  index: number,
  source: QspSourcePosition,
  report: QspImportReport,
) {
  if (!/^\$/.test(name)) {
    return;
  }
  addQspSourceIssue(
    report,
    source,
    index === 0 ? 'service_location_as_entry' : 'service_location_semantics',
    index === 0
      ? 'The first QSP location looks like a service location but is imported as the Story entry.'
      : `The service-like location "${name}" is imported without its QSP runtime event semantics.`,
  );
  report.approximatedStatementCount += 1;
  touchQspFeature(report, 'runtime_events');
}

function reportParsingProgress(
  currentFile: string,
  index: number,
  total: number,
  onProgress?: QspImportOptions['onProgress'],
) {
  const completed = index + 1;
  if (completed !== 1 && completed % 25 !== 0 && completed !== total) {
    return;
  }
  onProgress?.({ phase: 'parsing', completed, total, currentFile });
}
