import type { ParsedActBlock, ParsedQspAction, QspSourcePosition } from './models.js';
import { consumedLiteralLength, parseQspStringLiteral } from './string-literals.js';
import { findOutsideQuotes } from './parser.text.js';

export interface ActHeader {
  name?: string;
  image?: string;
  inlineCode?: string;
}

export interface ActBlockReadContext {
  lines: string[];
  limit: number;
  source: QspSourcePosition;
}

export function readActBlock(
  context: ActBlockReadContext,
  startIndex: number,
  header: ActHeader,
): { block: ParsedActBlock; nextIndex: number } | undefined {
  const { lines, limit, source } = context;
  if (header.name === undefined || header.name === '') {
    return undefined;
  }
  if (header.inlineCode !== undefined && header.inlineCode !== '') {
    const line = source.line + startIndex;
    return {
      block: {
        action: {
          name: header.name,
          ...(header.image !== undefined && header.image !== '' ? { image: header.image } : {}),
          code: [header.inlineCode],
        },
        sourceLine: line,
        endLine: line,
      },
      nextIndex: startIndex,
    };
  }
  const endIndex = findMultilineBlockEnd(lines, startIndex, limit);
  if (endIndex === undefined) {
    return undefined;
  }
  return {
    block: {
      action: {
        name: header.name,
        ...(header.image !== undefined && header.image !== '' ? { image: header.image } : {}),
        // Keep the header slot so code diagnostics retain their physical line.
        code: ['', ...lines.slice(startIndex + 1, endIndex)],
      },
      sourceLine: source.line + startIndex,
      endLine: source.line + endIndex,
    },
    nextIndex: endIndex,
  };
}

export function findMultilineBlockEnd(lines: string[], startIndex: number, limit: number) {
  let depth = 1;
  for (let index = startIndex + 1; index < limit; index += 1) {
    const trimmed = lines[index].trim();
    if (/^end\b/i.test(trimmed)) {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
      continue;
    }
    if (/^(?:act|if|loop)\b.*:\s*$/i.test(trimmed)) {
      depth += 1;
    }
  }
  return undefined;
}

export function parseActHeader(line: string): ActHeader | null {
  const match = /^\s*act\b\s*(.*)$/i.exec(line);
  if (!match) {
    return null;
  }
  const colon = findOutsideQuotes(match[1], ':');
  if (colon < 0) {
    return {};
  }
  const argumentsText = match[1].slice(0, colon).trim();
  const inlineCode = match[1].slice(colon + 1).trim();
  const name = parseQspStringLiteral(argumentsText);
  if (name === undefined || name === '') {
    return {};
  }
  const afterName = argumentsText.slice(consumedLiteralLength(argumentsText)).trim();
  const image = afterName.startsWith(',')
    ? parseQspStringLiteral(afterName.slice(1).trim())
    : undefined;
  return {
    name,
    ...(image !== undefined && image !== '' ? { image } : {}),
    ...(inlineCode ? { inlineCode } : {}),
  };
}

export function deduplicateActions(actions: ParsedQspAction[]) {
  const seen = new Set<string>();
  return actions.filter((action) => {
    const signature = JSON.stringify([
      action.name,
      action.image ?? '',
      action.code,
      action.conditionGroups ?? [],
    ]);
    if (seen.has(signature)) {
      return false;
    }
    seen.add(signature);
    return true;
  });
}
