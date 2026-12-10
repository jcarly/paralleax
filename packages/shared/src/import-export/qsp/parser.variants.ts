import { consumedLiteralLength, parseQspStringLiteral } from './string-literals.js';
import { touchQspFeature } from './report.js';
import type { QspImportReport } from './types.js';
import { findMultilineBlockEnd } from './parser.action-syntax.js';

interface LocationArgumentSource {
  fileName: string;
  locationName: string;
  line: number;
  lineKind?: 'text' | 'location-code';
}

interface LocationArgumentVariant {
  argument: string;
  code: string[];
  source: LocationArgumentSource;
}

interface VariantAppendContext {
  variants: LocationArgumentVariant[];
  variantsByArgument: Map<string, LocationArgumentVariant>;
  lines: string[];
  source: LocationArgumentSource;
}

const BLOCK_START = /^(?:act|if|loop)\b.*:\s*$/i;
const BLOCK_END = /^end\b/i;

export function extractLocationArgumentVariants(
  lines: string[],
  source: LocationArgumentSource,
  report: QspImportReport,
) {
  const baseCode = [...lines];
  const variants: LocationArgumentVariant[] = [];
  const variantsByArgument = new Map<string, LocationArgumentVariant>();
  const appendContext: VariantAppendContext = { variants, variantsByArgument, lines, source };
  let outerBlockDepth = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    const step = advanceNestedBlock(trimmed, outerBlockDepth);
    outerBlockDepth = step.depth;
    if (step.skip) {
      continue;
    }

    const argument = readLocationArgumentSelector(trimmed);
    if (argument === undefined) {
      outerBlockDepth = openOuterBlock(trimmed);
      continue;
    }

    const endIndex = findMultilineBlockEnd(lines, index, lines.length);
    if (endIndex === undefined) {
      continue;
    }

    clearBlockLines(baseCode, index, endIndex, argument !== '');
    if (argument !== '') {
      appendVariant(appendContext, argument, index, endIndex);
    }
    index = endIndex;
    report.convertedStatementCount += 1;
    touchQspFeature(report, 'conditions');
  }

  return { baseCode, variants };
}

function advanceNestedBlock(trimmed: string, depth: number) {
  if (depth === 0) {
    return { depth, skip: false };
  }
  if (BLOCK_END.test(trimmed)) {
    return { depth: depth - 1, skip: true };
  }
  return { depth: depth + Number(BLOCK_START.test(trimmed)), skip: true };
}

function openOuterBlock(trimmed: string) {
  return BLOCK_START.test(trimmed) ? 1 : 0;
}

function readLocationArgumentSelector(line: string) {
  const opening = /^if\b\s*(.+):\s*$/i.exec(line);
  const expression = opening?.[1];
  return expression === undefined ? undefined : parseLocationArgumentSelector(expression);
}

function clearBlockLines(
  baseCode: string[],
  startIndex: number,
  endIndex: number,
  clearBody: boolean,
) {
  baseCode[startIndex] = '';
  baseCode[endIndex] = '';
  if (!clearBody) {
    return;
  }
  for (let index = startIndex + 1; index < endIndex; index += 1) {
    baseCode[index] = '';
  }
}

function appendVariant(
  context: VariantAppendContext,
  argument: string,
  startIndex: number,
  endIndex: number,
) {
  const code = context.lines.slice(startIndex + 1, endIndex);
  const sourceLine = context.source.line + startIndex + 1;
  const existing = context.variantsByArgument.get(argument);
  if (existing) {
    appendVariantCode(existing, code, sourceLine);
    return;
  }
  const variant = { argument, code, source: { ...context.source, line: sourceLine } };
  context.variants.push(variant);
  context.variantsByArgument.set(argument, variant);
}

function appendVariantCode(variant: LocationArgumentVariant, code: string[], sourceLine: number) {
  const gap = sourceLine - variant.source.line - variant.code.length;
  if (gap > 0) {
    variant.code.push(...Array<string>(gap).fill(''));
  }
  variant.code.push(...code);
}

function parseLocationArgumentSelector(expression: string): string | undefined {
  const selector = /^\s*\$args\s*\[\s*0\s*\]\s*=\s*/i.exec(expression);
  if (!selector) {
    return undefined;
  }
  const literalExpression = expression.slice(selector[0].length).trim();
  const value = parseQspStringLiteral(literalExpression);
  return value !== undefined &&
    consumedLiteralLength(literalExpression) === literalExpression.length
    ? value
    : undefined;
}
