import type { QspSourceLocation } from './models.js';
import { readQsp, readQsps } from './converter.js';
import { addQspImportIssue } from './report.js';
import type {
  QspImportOptions,
  QspImportReport,
  QspImportSource,
  QspLocationSourceFile,
} from './types.js';

export interface DecodedQspFile {
  name: string;
  locations: QspSourceLocation[];
  codeLines: number[];
}

const PROGRESS_REPORT_INTERVAL = 25;

export function decodeQspFiles(
  source: QspImportSource,
  report: QspImportReport,
  onProgress?: QspImportOptions['onProgress'],
): DecodedQspFile[] {
  if (source.format === 'locations') {
    return decodeLocationFiles(source.content, report, onProgress);
  }
  return decodeSingleQspFile(source, report, onProgress);
}

function decodeLocationFiles(
  files: QspLocationSourceFile[],
  report: QspImportReport,
  onProgress?: QspImportOptions['onProgress'],
) {
  return files.flatMap((file, index) => {
    try {
      const decoded = decodeTextQspFile(file.name, file.content, report);
      return hasNoLocations(decoded) ? reportEmptyLocationFile(file.name, report) : decoded;
    } finally {
      const completed = index + 1;
      if (shouldReportProgress(completed, files.length)) {
        onProgress?.({ phase: 'decoding', completed, total: files.length, currentFile: file.name });
      }
    }
  });
}

function hasNoLocations(decoded: DecodedQspFile[]) {
  return decoded[0]?.locations.length === 0;
}

function reportEmptyLocationFile(fileName: string, report: QspImportReport): DecodedQspFile[] {
  addQspImportIssue(report, {
    severity: 'error',
    code: 'no_locations_in_source_file',
    message: 'The selected .qsrc file does not contain a readable QSP location.',
    fileName,
  });
  return [];
}

function decodeSingleQspFile(
  source: Exclude<QspImportSource, { format: 'locations' }>,
  report: QspImportReport,
  onProgress?: QspImportOptions['onProgress'],
): DecodedQspFile[] {
  try {
    return source.format === 'binary'
      ? decodeBinaryQspFile(source.name, source.content)
      : decodeTextQspFile(source.name, source.content, report);
  } catch (caught) {
    reportInvalidQspFile(source.name, caught, report);
    return [];
  } finally {
    onProgress?.({ phase: 'decoding', completed: 1, total: 1, currentFile: source.name });
  }
}

function decodeBinaryQspFile(fileName: string, content: ArrayBuffer): DecodedQspFile[] {
  if (!(content instanceof ArrayBuffer)) {
    throw new Error('Expected binary content.');
  }
  return [{ name: fileName, locations: readQsp(content), codeLines: [] }];
}

function decodeTextQspFile(
  fileName: string,
  sourceContent: string,
  report: QspImportReport,
): DecodedQspFile[] {
  const content = sourceContent.replace(/^\uFEFF/, '');
  try {
    return [
      {
        name: fileName,
        locations: readQsps(content),
        codeLines: findTextLocationCodeLines(content),
      },
    ];
  } catch (caught) {
    reportInvalidQspFile(fileName, caught, report);
    return [];
  }
}

function reportInvalidQspFile(fileName: string, caught: unknown, report: QspImportReport) {
  addQspImportIssue(report, {
    severity: 'error',
    code: 'invalid_qsp_file',
    message: caught instanceof Error ? caught.message : 'The QSP file could not be decoded.',
    fileName,
  });
}

function shouldReportProgress(completed: number, total: number) {
  return completed === 1 || completed % PROGRESS_REPORT_INTERVAL === 0 || completed === total;
}

function findTextLocationCodeLines(content: string) {
  const result: number[] = [];
  let inLocation = false;
  content.split(/\r?\n/).forEach((line, index) => {
    if (!inLocation && line.startsWith('#')) {
      result.push(index + 2);
      inLocation = true;
    } else if (inLocation && line.startsWith('-')) {
      inLocation = false;
    }
  });
  return result;
}
