import type {
  ChoiceScriptImportReport,
  ImportIssue,
  QspFeatureId,
  QspFeatureSupport,
  QspImportReport,
} from '@paralleax/shared';
import { isApiErrorLike } from '../../apiErrorMessages';
import type { StoryImportFormat, StoryImportReport } from './storyImportTypes';
import type { TFunction } from 'i18next';

const qspFeatures: QspFeatureId[] = [
  'locations',
  'text_output',
  'actions',
  'navigation',
  'variables',
  'conditions',
  'subroutines',
  'local_jumps',
  'loops',
  'dynamic_code',
  'inventory',
  'media_and_ui',
  'runtime_events',
  'saves_and_input',
  'libraries',
];

export function importSelectionError({
  format,
  files,
  sourceSize,
  isAdministrator,
  t,
}: {
  format: StoryImportFormat;
  files: File[];
  sourceSize: number;
  isAdministrator: boolean;
  t: TFunction;
}) {
  if (format === 'qsp') {
    return qspSelectionError(files, sourceSize, isAdministrator, t);
  }
  return choiceScriptSelectionError(files, sourceSize, t);
}

function qspSelectionError(
  files: File[],
  sourceSize: number,
  isAdministrator: boolean,
  t: TFunction,
) {
  const locationFiles = files.filter(({ name }) => /\.qsrc$/i.test(name));
  if (files.length > 1 && locationFiles.length !== files.length) {
    return t('library.import.qsp.incompatibleFiles');
  }
  if (files.some(({ name }) => !/\.(?:qsp|gam|qsps|qsp-txt|txt-qsp|qsrc)$/i.test(name))) {
    return t('library.import.qsp.invalidFile');
  }
  if (!isAdministrator && sourceSize > 80 * 1024) {
    return t('library.import.qsp.tooLarge');
  }
  return '';
}

function choiceScriptSelectionError(files: File[], sourceSize: number, t: TFunction) {
  if (files.length > 50) {
    return t('library.import.tooManyFiles');
  }
  if (files.some(({ size }) => size > 65_536)) {
    return t('library.import.fileTooLarge');
  }
  if (sourceSize > 96 * 1024) {
    return t('library.import.tooLarge');
  }
  return '';
}

export function storyImportFailureReport(caught: unknown): StoryImportReport | undefined {
  if (!isStoryImportFailure(caught) || !isRecord(caught.details)) {
    return undefined;
  }
  const report: unknown = caught.details.report;
  return isStoryImportReport(report) ? report : undefined;
}

function isStoryImportFailure(
  caught: unknown,
): caught is Error & { status: number; code: string; details?: unknown } {
  return (
    isApiErrorLike(caught) &&
    (caught.code === 'STORY_IMPORT_FAILED' ||
      caught.code === 'STORY_IMPORT_SAVE_FAILED' ||
      caught.code === 'STORY_QUOTA_EXCEEDED')
  );
}

function isStoryImportReport(value: unknown): value is StoryImportReport {
  return isChoiceScriptReport(value) || isQspReport(value);
}

function isChoiceScriptReport(value: unknown): value is ChoiceScriptImportReport {
  return (
    hasImportDiagnostics(value) &&
    value.format === 'choicescript' &&
    isNonNegativeNumber(value.sourceFileCount) &&
    isNonNegativeNumber(value.sceneCount) &&
    isNonNegativeNumber(value.interactionCount) &&
    isNonNegativeNumber(value.convertedCommandCount) &&
    isNonNegativeNumber(value.approximatedCommandCount) &&
    isNonNegativeNumber(value.ignoredCommandCount)
  );
}

function isQspReport(value: unknown): value is QspImportReport {
  if (!hasImportDiagnostics(value) || value.format !== 'qsp') {
    return false;
  }
  return (
    hasQspReportCounts(value) &&
    Array.isArray(value.coverage) &&
    value.coverage.every(isQspCoverage)
  );
}

function hasQspReportCounts(value: Record<string, unknown>) {
  return (
    isNonNegativeNumber(value.sourceFileCount) &&
    isNonNegativeNumber(value.locationCount) &&
    isNonNegativeNumber(value.actionCount) &&
    isNonNegativeNumber(value.interactionCount) &&
    isNonNegativeNumber(value.convertedStatementCount) &&
    isNonNegativeNumber(value.approximatedStatementCount) &&
    isNonNegativeNumber(value.unsupportedStatementCount)
  );
}

function hasImportDiagnostics(value: unknown): value is Record<string, unknown> & {
  warningCount: number;
  errorCount: number;
  issues: ImportIssue[];
} {
  return (
    isRecord(value) &&
    isNonNegativeNumber(value.warningCount) &&
    isNonNegativeNumber(value.errorCount) &&
    Array.isArray(value.issues) &&
    value.issues.every(isImportIssue)
  );
}

function isImportIssue(value: unknown): value is ImportIssue {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isImportIssueSeverity(value.severity) &&
    typeof value.code === 'string' &&
    typeof value.message === 'string' &&
    hasOptionalImportIssueMetadata(value)
  );
}

function isImportIssueSeverity(value: unknown): value is ImportIssue['severity'] {
  return value === 'warning' || value === 'error';
}

function hasOptionalImportIssueMetadata(value: Record<string, unknown>) {
  return (
    optionalString(value.fileName) &&
    optionalString(value.locationName) &&
    optionalNumber(value.line) &&
    (value.lineKind === undefined ||
      value.lineKind === 'text' ||
      value.lineKind === 'location-code')
  );
}

function isQspCoverage(value: unknown): value is QspImportReport['coverage'][number] {
  if (!isRecord(value)) {
    return false;
  }
  const support = value.support;
  return (
    isQspFeatureId(value.feature) && isQspSupport(support) && isNonNegativeNumber(value.occurrences)
  );
}

function isQspFeatureId(value: unknown): value is QspFeatureId {
  return typeof value === 'string' && qspFeatures.some((feature) => feature === value);
}

function isQspSupport(value: unknown): value is QspFeatureSupport {
  return value === 'supported' || value === 'partial' || value === 'unsupported';
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function optionalNumber(value: unknown): boolean {
  return value === undefined || typeof value === 'number';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
