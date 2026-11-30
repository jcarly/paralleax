import { MAX_INTERACTION_BODY_LENGTH } from '../../model/interactions.js';
import { escapeImportedHtml, truncateImportedText } from '../source-utils.js';
import type { AnalyzedQspLocation, QspAnalyzedStatement, QspCodeAnalysis } from './models.js';
import { normalizeQspName } from './parser.js';

type ActionMapping = {
  end: string | undefined;
  ordered: boolean;
  exit: Extract<QspAnalyzedStatement, { kind: 'exit' }> | undefined;
  owner: number;
  action: AnalyzedQspLocation['actions'][number]['action'];
};

export function analyses(entry: AnalyzedQspLocation) {
  return [entry.analysis, ...entry.actions.map((action) => action.analysis)];
}

export function isOrdered(
  owner: number,
  analysis: QspCodeAnalysis,
  returnVariables: Map<number, string>,
) {
  return (
    returnVariables.has(owner) || analysis.statements.some((statement) => statement.kind === 'call')
  );
}

export function actionSource(mapping: ActionMapping) {
  const { end, ordered, exit, owner, action } = mapping;
  if (
    end !== undefined &&
    end !== '' &&
    (!ordered || !exit || exit.source.line >= action.source.line)
  ) {
    return end;
  }
  return ordered ? undefined : 'location:' + owner;
}

export function requiresSharedExit(sourceCount: number, continuationCount: number) {
  return sourceCount * continuationCount > sourceCount + continuationCount + 1;
}

export function hasSharedBaseState(
  locations: AnalyzedQspLocation[],
  baseIndex: number | undefined,
) {
  const base = requireValue(
    baseIndex === undefined ? undefined : locations[baseIndex],
    'QSP base location',
  );
  return (
    base.location.code.some((line) => line.trim()) ||
    base.location.description.length > 0 ||
    base.actions.length > 0
  );
}

export function requireValue<T>(value: T | undefined, description: string): T {
  if (value === undefined) {
    throw new Error('Expected ' + description + ' to exist');
  }
  return value;
}

export function targetKey(name: string, argument?: string) {
  return normalizeQspName(name) + '\u0000' + (argument ?? '');
}
export function renderQspBody(parts: readonly string[]) {
  const body = parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => '<p>' + escapeImportedHtml(part) + '</p>')
    .join('');
  if (body.length <= MAX_INTERACTION_BODY_LENGTH) {
    return body;
  }
  const truncated = truncateImportedText(
    parts.filter(Boolean).join('\n\n'),
    MAX_INTERACTION_BODY_LENGTH - 20,
  );
  return '<p>' + escapeImportedHtml(truncated) + '</p>';
}
