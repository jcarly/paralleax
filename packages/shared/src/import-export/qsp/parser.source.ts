import type { ParsedQspLocation } from './models.js';
import { addQspImportIssue, touchQspFeature } from './report.js';
import { decodeQspFiles } from './parser.decode.js';
import {
  flattenDecodedLocations,
  parseDecodedLocations,
  putLikelyEntryFirst,
} from './parser.locations.js';
import type { QspImportOptions, QspImportReport, QspImportSource } from './types.js';

export function parseQspSource(
  source: QspImportSource,
  report: QspImportReport,
  onProgress?: QspImportOptions['onProgress'],
): ParsedQspLocation[] {
  const decodedFiles = decodeQspFiles(source, report, onProgress);
  if (decodedFiles.length === 0) {
    return [];
  }
  const decodedLocations = flattenDecodedLocations(decodedFiles);
  if (decodedLocations.length === 0) {
    reportNoLocations(source.name, report);
    return [];
  }

  const orderedLocations =
    source.format === 'locations' ? putLikelyEntryFirst(decodedLocations) : decodedLocations;
  onProgress?.({ phase: 'parsing', completed: 0, total: orderedLocations.length });
  const parsed = parseDecodedLocations(orderedLocations, report, onProgress);
  report.locationCount = orderedLocations.length;
  report.actionCount = parsed.reduce((total, location) => total + location.actions.length, 0);
  touchQspFeature(report, 'locations', orderedLocations.length);
  touchQspFeature(report, 'actions', report.actionCount);
  return parsed;
}

function reportNoLocations(fileName: string, report: QspImportReport) {
  addQspImportIssue(report, {
    severity: 'error',
    code: 'no_locations',
    message: 'The QSP source does not contain any readable location.',
    fileName,
  });
}
