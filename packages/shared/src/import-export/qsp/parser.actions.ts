import type { ParsedActBlock, QspSourcePosition } from './models.js';
import { addQspSourceIssue, touchQspFeature } from './report.js';
import { parseActHeader, readActBlock, type ActBlockReadContext } from './parser.action-syntax.js';
import { tryParseConditionalActions } from './parser.conditional-actions.js';
import type { QspImportReport } from './types.js';

interface ActionOutput {
  blocks: ParsedActBlock[];
  remainingCode: string[];
}

interface ActionParseContext {
  lines: string[];
  source: QspSourcePosition;
  report: QspImportReport;
  readContext: ActBlockReadContext;
}

type TopLevelActionResult =
  | { kind: 'skip' }
  | { kind: 'stop' }
  | { kind: 'action'; block: ParsedActBlock; nextIndex: number };

export function extractActBlocks(
  lines: string[],
  source: QspSourcePosition,
  report: QspImportReport,
): ActionOutput {
  const output: ActionOutput = { blocks: [], remainingCode: [] };
  const context: ActionParseContext = {
    lines,
    source,
    report,
    readContext: { lines, limit: lines.length, source },
  };
  let outerBlockDepth = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const step = processActionLine(index, outerBlockDepth, context, output);
    outerBlockDepth = step.outerBlockDepth;
    index = step.nextIndex;
    if (step.stop) {
      break;
    }
  }

  return output;
}

function processActionLine(
  index: number,
  outerBlockDepth: number,
  context: ActionParseContext,
  output: ActionOutput,
) {
  const { lines, source, report } = context;
  const conditional =
    outerBlockDepth === 0 ? tryParseConditionalActions(lines, index, source) : undefined;
  if (conditional) {
    appendConditionalResult(conditional, index, output, report);
    return { outerBlockDepth, nextIndex: conditional.endIndex, stop: false };
  }

  const nextDepth = nextOuterBlockDepth(lines[index].trim(), outerBlockDepth);
  if (nextDepth !== undefined) {
    output.remainingCode.push(lines[index]);
    return { outerBlockDepth: nextDepth, nextIndex: index, stop: false };
  }

  const result = parseTopLevelAction(index, context);
  if (result.kind === 'skip') {
    output.remainingCode.push(lines[index]);
    return { outerBlockDepth, nextIndex: index, stop: false };
  }
  if (result.kind === 'stop') {
    return { outerBlockDepth, nextIndex: index, stop: true };
  }
  output.blocks.push(result.block);
  output.remainingCode.push(...Array<string>(result.nextIndex - index + 1).fill(''));
  report.convertedStatementCount += 1;
  return { outerBlockDepth, nextIndex: result.nextIndex, stop: false };
}

function nextOuterBlockDepth(trimmed: string, depth: number): number | undefined {
  if (depth > 0) {
    return /^end\b/i.test(trimmed) ? depth - 1 : depth + Number(isBlockStart(trimmed));
  }
  return /^(?:if|loop)\b.*:\s*$/i.test(trimmed) ? 1 : undefined;
}

function isBlockStart(trimmed: string) {
  return /^(?:act|if|loop)\b.*:\s*$/i.test(trimmed);
}

function appendConditionalResult(
  conditional: NonNullable<ReturnType<typeof tryParseConditionalActions>>,
  startIndex: number,
  output: ActionOutput,
  report: QspImportReport,
) {
  output.blocks.push(...conditional.blocks);
  output.remainingCode.push(...Array<string>(conditional.endIndex - startIndex + 1).fill(''));
  report.convertedStatementCount += conditional.blocks.length + conditional.controlStatementCount;
  touchQspFeature(report, 'conditions', conditional.conditionCount);
}

function parseTopLevelAction(index: number, context: ActionParseContext): TopLevelActionResult {
  const { lines, source, report, readContext } = context;
  const header = parseActHeader(lines[index]);
  if (!header) {
    return { kind: 'skip' };
  }
  if (header.name === undefined || header.name === '') {
    addQspSourceIssue(
      report,
      { ...source, line: source.line + index },
      'dynamic_action_name',
      'An action with a calculated name could not be converted.',
    );
    report.unsupportedStatementCount += 1;
    touchQspFeature(report, 'actions');
    return { kind: 'skip' };
  }

  const parsed = readActBlock(readContext, index, header);
  if (!parsed) {
    addQspSourceIssue(
      report,
      { ...source, line: source.line + index },
      'unterminated_action',
      `The action "${header.name}" has no matching END.`,
      'error',
    );
    return { kind: 'stop' };
  }
  return { kind: 'action', ...parsed };
}
