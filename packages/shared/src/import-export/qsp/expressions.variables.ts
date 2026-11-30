import type { StatValueType } from '../../model/stats.js';
import { consumedLiteralLength, parseQspStringLiteral } from './string-literals.js';

export function qspVariableKey(name: string) {
  const trimmed = name.trim();
  const indexStart = trimmed.indexOf('[');
  return indexStart < 0
    ? trimmed.toLocaleLowerCase()
    : `${trimmed.slice(0, indexStart).toLocaleLowerCase()}${trimmed.slice(indexStart)}`;
}

export function qspVariableValueType(name: string): Extract<StatValueType, 'number' | 'string'> {
  return name.trim().startsWith('$') ? 'string' : 'number';
}

export function qspVariableInitialValue(name: string): number | string {
  return qspVariableValueType(name) === 'string' ? '' : 0;
}

export function parseCompleteLiteral(value: string): number | string | undefined {
  return parseCompleteNumber(value) ?? parseCompleteQuotedString(value);
}

function parseCompleteNumber(value: string): number | undefined {
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function parseCompleteQuotedString(value: string): string | undefined {
  return consumedLiteralLength(value) === value.length ? parseQspStringLiteral(value) : undefined;
}

export type QspVariableReferenceResult =
  | { kind: 'not_variable' }
  | { kind: 'unsupported'; message: string; length: number }
  | { kind: 'parsed'; variableName: string; length: number };

export function readQspVariableReference(value: string): QspVariableReferenceResult {
  const name = /^[$%]?[a-z_][a-z0-9_.]*/i.exec(value)?.[0];
  if (name === undefined) {
    return { kind: 'not_variable' };
  }
  const tupleVariable = name.startsWith('%');
  const cursor = skipWhitespace(value, name.length);
  if (value[cursor] !== '[') {
    return readUnindexedVariable(name, tupleVariable);
  }

  return readIndexedVariable(value, name, cursor, tupleVariable);
}

function skipWhitespace(value: string, start: number): number {
  let cursor = start;
  while (/\s/.test(value[cursor] ?? '')) {
    cursor += 1;
  }
  return cursor;
}

function readUnindexedVariable(name: string, tupleVariable: boolean): QspVariableReferenceResult {
  if (tupleVariable) {
    return unsupportedVariable('QSP tuple variables are not yet imported.', name.length);
  }
  return { kind: 'parsed', variableName: name, length: name.length };
}

function readIndexedVariable(
  value: string,
  name: string,
  openingBracket: number,
  tupleVariable: boolean,
): QspVariableReferenceResult {
  const closingBracket = findClosingBracket(value, openingBracket);
  if (closingBracket === undefined) {
    return unsupportedVariable('The QSP array cell has no closing bracket.', value.length);
  }
  const indexExpression = value.slice(openingBracket + 1, closingBracket).trim();
  return readArrayIndex(name, indexExpression, closingBracket + 1, tupleVariable);
}

function readArrayIndex(
  name: string,
  indexExpression: string,
  length: number,
  tupleVariable: boolean,
): QspVariableReferenceResult {
  if (tupleVariable) {
    return unsupportedVariable('QSP tuple variables are not yet imported.', length);
  }
  if (!indexExpression) {
    return unsupportedVariable(
      'QSP last-cell array access with [] cannot be imported as a stable Story stat.',
      length,
    );
  }
  if (/^-?\d+$/.test(indexExpression)) {
    const index = Number(indexExpression);
    if (!Number.isSafeInteger(index)) {
      return unsupportedVariable(
        'The literal QSP array index is outside the safely representable range.',
        length,
      );
    }
    return {
      kind: 'parsed',
      variableName: index === 0 ? name : `${name}[${index}]`,
      length,
    };
  }
  const stringIndex = readStringToken(indexExpression);
  if (stringIndex?.length === indexExpression.length) {
    return {
      kind: 'parsed',
      variableName: `${name}[${JSON.stringify(stringIndex.value)}]`,
      length,
    };
  }
  return unsupportedVariable(
    'Only literal numeric or string QSP array indices are currently imported.',
    length,
  );
}

function unsupportedVariable(message: string, length: number): QspVariableReferenceResult {
  return { kind: 'unsupported', message, length };
}

function findClosingBracket(value: string, openingBracket: number) {
  let quote = '';
  for (let index = openingBracket + 1; index < value.length; index += 1) {
    const character = value[index];
    if (quote) {
      const quotedCharacter = consumeQuotedCharacter(value, index, quote);
      quote = quotedCharacter.quote;
      index = quotedCharacter.index;
      continue;
    }
    quote = getQuoteCharacter(character);
    if (!quote && character === ']') {
      return index;
    }
  }
  return undefined;
}

function consumeQuotedCharacter(
  value: string,
  index: number,
  quote: string,
): { quote: string; index: number } {
  if (value[index] !== quote) {
    return { quote, index };
  }
  if (value[index + 1] === quote) {
    return { quote, index: index + 1 };
  }
  return { quote: '', index };
}

function getQuoteCharacter(character: string | undefined): string {
  return character === "'" || character === '"' ? character : '';
}

export function readStringToken(value: string): { value: string; length: number } | undefined {
  const quote = value[0];
  if (quote !== "'" && quote !== '"') {
    return undefined;
  }
  let result = '';
  for (let index = 1; index < value.length; index += 1) {
    if (value[index] !== quote) {
      result += value[index];
      continue;
    }
    if (value[index + 1] === quote) {
      result += quote;
      index += 1;
      continue;
    }
    return { value: result, length: index + 1 };
  }
  return undefined;
}



const QSP_SYSTEM_VARIABLES = new Set([
  '$args',
  '$counter',
  '$curacts',
  '$curloc',
  '$fname',
  '$input',
  '$maintxt',
  '$onactsel',
  '$ongload',
  '$ongsave',
  '$onnewloc',
  '$onobjadd',
  '$onobjdel',
  '$onobjsel',
  '$qspver',
  '$result',
  '$selact',
  '$selobj',
  '$stattxt',
  '$user_text',
  'args',
  'bcolor',
  'debug',
  'disablescroll',
  'disablesubex',
  'fcolor',
  'fsize',
  'lcolor',
  'nosave',
  'result',
  'usehtml',
]);

export function isUnsupportedSystemVariable(name: string) {
  const indexStart = name.indexOf('[');
  return QSP_SYSTEM_VARIABLES.has(
    qspVariableKey(indexStart < 0 ? name : name.slice(0, indexStart)),
  );
}
