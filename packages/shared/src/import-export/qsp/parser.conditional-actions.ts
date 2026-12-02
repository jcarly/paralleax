import type { ParsedActBlock, QspSourcePosition } from './models.js';
import {
  andQspConditionGroups,
  negateQspConditionGroups,
  parseQspConditionExpression,
} from './expressions.js';
import { findMultilineBlockEnd, parseActHeader, readActBlock } from './parser.action-syntax.js';

type ConditionGroups = NonNullable<ParsedActBlock['conditionGroups']>;

interface ConditionalBranch {
  startIndex: number;
  endIndex: number;
  conditionGroups?: ConditionGroups;
}

interface ConditionalParseContext {
  lines: string[];
  startIndex: number;
  endIndex: number;
  source: QspSourcePosition;
  openingExpression: string;
}

interface BranchScanContext {
  lines: string[];
  source: QspSourcePosition;
  scanStartIndex: number;
  endIndex: number;
  branches: ConditionalBranch[];
  currentBranch: ConditionalBranch;
  depth: number;
  hasElse: boolean;
}

interface BranchActionContext {
  lines: string[];
  startIndex: number;
  endIndex: number;
  source: QspSourcePosition;
  parentGroups: ConditionGroups;
}

interface BranchReadResult {
  blocks: ParsedActBlock[];
  conditionCount: number;
  controlStatementCount: number;
}

interface ConditionalActionsResult extends BranchReadResult {
  endIndex: number;
}

export function tryParseConditionalActions(
  lines: string[],
  startIndex: number,
  source: QspSourcePosition,
  limit = lines.length,
): ConditionalActionsResult | undefined {
  const opening = /^\s*if\b\s*(.+):\s*$/i.exec(lines[startIndex]);
  const openingExpression = opening?.[1];
  if (openingExpression === undefined) {
    return undefined;
  }
  const endIndex = findMultilineBlockEnd(lines, startIndex, limit);
  if (endIndex === undefined) {
    return undefined;
  }
  const branches = parseConditionalBranches({
    lines,
    startIndex,
    endIndex,
    source,
    openingExpression,
  });
  if (!branches) {
    return undefined;
  }
  const result = readConditionalBranches(lines, source, branches);
  return result && result.blocks.length > 0 ? { ...result, endIndex } : undefined;
}

function parseConditionalBranches(context: ConditionalParseContext) {
  const { lines, startIndex, endIndex, source, openingExpression } = context;
  const conditionGroups = parseQspConditionExpression(openingExpression, {
    ...source,
    line: source.line + startIndex,
  });
  if (!conditionGroups) {
    return undefined;
  }
  const firstBranch = { startIndex: startIndex + 1, endIndex, conditionGroups };
  const scanner: BranchScanContext = {
    lines,
    source,
    scanStartIndex: startIndex + 1,
    endIndex,
    branches: [firstBranch],
    currentBranch: firstBranch,
    depth: 1,
    hasElse: false,
  };
  return scanConditionalBranches(scanner);
}

function scanConditionalBranches(context: BranchScanContext) {
  for (let index = context.scanStartIndex; index < context.endIndex; index += 1) {
    const line = context.lines[index];
    if (isBlockEnd(line)) {
      context.depth -= 1;
      continue;
    }
    if (!appendBranchMarker(line, index, context)) {
      return undefined;
    }
    if (isBlockStart(line)) {
      context.depth += 1;
    }
  }
  return context.branches;
}

function appendBranchMarker(line: string, index: number, context: BranchScanContext) {
  const marker = context.depth === 1 ? readBranchMarker(line) : undefined;
  if (!marker) {
    return true;
  }
  const next = createConditionalBranch(marker, index, context);
  if (!next) {
    return false;
  }
  context.currentBranch.endIndex = index;
  context.currentBranch = next.branch;
  context.branches.push(next.branch);
  context.hasElse = next.hasElse;
  return true;
}

type BranchMarker = { kind: 'condition'; expression: string } | { kind: 'else' };

function readBranchMarker(line: string): BranchMarker | undefined {
  const elseif = /^\s*(?:elseif|else\s+if)\b\s*(.+):\s*$/i.exec(line);
  if (elseif?.[1] !== undefined) {
    return { kind: 'condition', expression: elseif[1] };
  }
  return /^\s*else\s*:?\s*$/i.test(line) ? { kind: 'else' } : undefined;
}

function createConditionalBranch(marker: BranchMarker, line: number, context: BranchScanContext) {
  if (context.hasElse) {
    return undefined;
  }
  const conditionGroups = readBranchCondition(marker, line, context.source);
  if (marker.kind === 'condition' && !conditionGroups) {
    return undefined;
  }
  return {
    branch: {
      startIndex: line + 1,
      endIndex: context.endIndex,
      ...(conditionGroups ? { conditionGroups } : {}),
    },
    hasElse: marker.kind === 'else',
  };
}

function readBranchCondition(
  marker: BranchMarker,
  line: number,
  source: QspSourcePosition,
): ConditionGroups | undefined {
  if (marker.kind === 'else') {
    return undefined;
  }
  return parseQspConditionExpression(marker.expression, { ...source, line: source.line + line });
}

function isBlockStart(line: string) {
  return /^(?:act|if|loop)\b.*:\s*$/i.test(line.trim());
}

function isBlockEnd(line: string) {
  return /^end\b/i.test(line.trim());
}

function readConditionalBranches(
  lines: string[],
  source: QspSourcePosition,
  branches: ConditionalBranch[],
): BranchReadResult | undefined {
  const output: BranchReadResult = {
    blocks: [],
    conditionCount: 0,
    controlStatementCount: branches.length,
  };
  let excludedGroups: ConditionGroups = [[]];

  for (const branch of branches) {
    const conditions = resolveBranchConditions(branch, excludedGroups);
    if (!conditions) {
      return undefined;
    }
    excludedGroups = conditions.excludedGroups;
    const result = readActionOnlyBranch({
      lines,
      startIndex: branch.startIndex,
      endIndex: branch.endIndex,
      source,
      parentGroups: conditions.effectiveGroups,
    });
    if (!result) {
      return undefined;
    }
    output.blocks.push(...result.blocks);
    output.conditionCount += conditions.conditionCount + result.conditionCount;
    output.controlStatementCount += result.controlStatementCount;
  }
  return output;
}

function resolveBranchConditions(branch: ConditionalBranch, excludedGroups: ConditionGroups) {
  if (!branch.conditionGroups) {
    return { effectiveGroups: excludedGroups, excludedGroups, conditionCount: 0 };
  }
  const combined = andQspConditionGroups(excludedGroups, branch.conditionGroups);
  const negated = negateQspConditionGroups(branch.conditionGroups);
  if (!combined || !negated) {
    return undefined;
  }
  const nextExcluded = andQspConditionGroups(excludedGroups, negated);
  return nextExcluded
    ? {
        effectiveGroups: combined,
        excludedGroups: nextExcluded,
        conditionCount: branch.conditionGroups.reduce((total, group) => total + group.length, 0),
      }
    : undefined;
}

function readActionOnlyBranch(context: BranchActionContext): BranchReadResult | undefined {
  const result: BranchReadResult = { blocks: [], conditionCount: 0, controlStatementCount: 0 };
  for (let index = context.startIndex; index < context.endIndex; index += 1) {
    const step = readBranchAction(index, context);
    if (!step) {
      return undefined;
    }
    if (step.kind === 'skip') {
      continue;
    }
    if (!appendBranchActionStep(result, step, context)) {
      return undefined;
    }
    index = step.nextIndex;
  }
  return result;
}

function appendBranchActionStep(
  result: BranchReadResult,
  step: Exclude<BranchActionStep, { kind: 'skip' }>,
  context: BranchActionContext,
) {
  if (step.kind === 'nested') {
    if (!appendConditionalBlocks(result.blocks, step.conditional.blocks, context.parentGroups)) {
      return false;
    }
    result.conditionCount += step.conditional.conditionCount;
    result.controlStatementCount += step.conditional.controlStatementCount;
    return true;
  }
  result.blocks.push({ ...step.block, conditionGroups: context.parentGroups });
  return true;
}

type BranchActionStep =
  | { kind: 'skip' }
  | {
      kind: 'nested';
      conditional: ConditionalActionsResult;
      nextIndex: number;
    }
  | { kind: 'action'; block: ParsedActBlock; nextIndex: number };

function readBranchAction(
  index: number,
  context: BranchActionContext,
): BranchActionStep | undefined {
  const line = context.lines[index];
  if (!line.trim() || line.trim().startsWith('!')) {
    return { kind: 'skip' };
  }
  const conditional = tryParseConditionalActions(
    context.lines,
    index,
    context.source,
    context.endIndex,
  );
  if (conditional) {
    return { kind: 'nested', conditional, nextIndex: conditional.endIndex };
  }
  const header = parseActHeader(line);
  if (header?.name === undefined || header.name === '') {
    return undefined;
  }
  const readContext = { lines: context.lines, limit: context.endIndex, source: context.source };
  const parsed = readActBlock(readContext, index, header);
  return parsed ? { kind: 'action', block: parsed.block, nextIndex: parsed.nextIndex } : undefined;
}

function appendConditionalBlocks(
  blocks: ParsedActBlock[],
  conditionalBlocks: ParsedActBlock[],
  parentGroups: ConditionGroups,
): boolean {
  for (const block of conditionalBlocks) {
    const conditionGroups = andQspConditionGroups(parentGroups, block.conditionGroups ?? [[]]);
    if (!conditionGroups) {
      return false;
    }
    blocks.push({ ...block, conditionGroups });
  }
  return true;
}
