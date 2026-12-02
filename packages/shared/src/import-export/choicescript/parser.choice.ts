import { readSourceCondition } from './expressions.js';
import type { ChoiceOption, SourceLine, Statement } from './models.js';
import { addChoiceScriptSourceIssue as addIssue } from './report.js';
import type { ChoiceScriptImportReport } from './types.js';
import { isNonEmptyString } from '../../strings.js';

interface ChoiceParseContext {
  lines: SourceLine[];
  report: ChoiceScriptImportReport;
  parseStatements: (
    lines: SourceLine[],
    start: number,
    end: number,
    report: ChoiceScriptImportReport,
  ) => Statement[];
}

interface ChoiceBounds {
  optionStarts: number[];
  choiceEnd: number;
}

export function parseChoice(
  context: ChoiceParseContext,
  choiceIndex: number,
  end: number,
): { options: ChoiceOption[]; endIndex: number } {
  const { lines, report } = context;
  const choiceLine = lines[choiceIndex];
  const start = findChoiceOptionStart(lines, choiceLine, choiceIndex, end);
  if (start.optionIndent === undefined) {
    addIssue(
      report,
      choiceLine,
      'choice_without_options',
      'A ChoiceScript choice has no readable options.',
      'error',
    );
    return { options: [], endIndex: Math.max(start.cursor, choiceIndex + 1) };
  }

  const bounds = findChoiceBounds(lines, choiceLine, start, end);
  return {
    options: bounds.optionStarts.map((optionStart, optionIndex) =>
      parseChoiceOption(
        context,
        optionStart,
        bounds.optionStarts[optionIndex + 1] ?? bounds.choiceEnd,
      ),
    ),
    endIndex: bounds.choiceEnd,
  };
}

function findChoiceOptionStart(
  lines: SourceLine[],
  choiceLine: SourceLine,
  choiceIndex: number,
  end: number,
): { optionIndent: number | undefined; cursor: number } {
  let cursor = choiceIndex + 1;
  while (cursor < end) {
    const candidate = lines[cursor];
    if (!candidate.text) {
      cursor += 1;
      continue;
    }
    if (candidate.indent <= choiceLine.indent || readOptionHeader(candidate.text)) {
      return {
        optionIndent: candidate.indent > choiceLine.indent ? candidate.indent : undefined,
        cursor,
      };
    }
    cursor += 1;
  }
  return { optionIndent: undefined, cursor };
}

function findChoiceBounds(
  lines: SourceLine[],
  choiceLine: SourceLine,
  start: { optionIndent: number | undefined; cursor: number },
  end: number,
): ChoiceBounds {
  const optionStarts: number[] = [];
  let choiceEnd = end;
  for (let index = start.cursor; index < end; index += 1) {
    const candidate = lines[index];
    if (candidate.text && candidate.indent <= choiceLine.indent) {
      choiceEnd = index;
      break;
    }
    if (candidate.indent === start.optionIndent && readOptionHeader(candidate.text)) {
      optionStarts.push(index);
    }
  }
  return { optionStarts, choiceEnd };
}

function parseChoiceOption(
  context: ChoiceParseContext,
  optionStart: number,
  bodyEnd: number,
): ChoiceOption {
  const { lines, report } = context;
  const source = lines[optionStart];
  const header = readOptionHeader(source.text);
  if (!header) {
    throw new Error(`Expected a ChoiceScript option at line ${source.number}`);
  }
  const condition = isNonEmptyString(header.conditionExpression)
    ? readSourceCondition(header.conditionExpression, source)
    : undefined;
  if (header.conditional && !condition) {
    addIssue(
      report,
      source,
      'conditional_option_approximated',
      'A conditional option was imported as always available.',
    );
    report.approximatedCommandCount += 1;
  }
  report.convertedCommandCount += 1;
  return {
    title: header.title || 'Untitled option',
    statements: context.parseStatements(lines, optionStart + 1, bodyEnd, report),
    ...(condition ? { condition } : {}),
    source,
  };
}

function readOptionHeader(
  text: string,
): { title: string; conditional: boolean; conditionExpression?: string } | undefined {
  const direct = text.match(/^#\s*(.*)$/);
  if (direct) {
    return { title: direct[1].trim(), conditional: false };
  }
  const conditional = text.match(/^\*(?:selectable_if|if)\s+(.+?)\s*#\s*(.*)$/i);
  if (conditional) {
    return {
      title: conditional[2].trim(),
      conditional: true,
      conditionExpression: conditional[1].trim(),
    };
  }
  return undefined;
}
