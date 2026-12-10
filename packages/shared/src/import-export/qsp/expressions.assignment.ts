import type { StatValueType } from '../../model/stats.js';
import type { QspSourcePosition, QspVariableEffect } from './models.js';
import { parseQspConstantNumberExpression } from './expressions.number.js';
import {
  parseCompleteLiteral,
  qspVariableValueType,
  readQspVariableReference,
  isUnsupportedSystemVariable,
} from './expressions.variables.js';

export type QspAssignmentParseResult =
  | { kind: 'not_assignment' }
  | { kind: 'unsupported'; message: string }
  | { kind: 'parsed'; effect: QspVariableEffect };

export function parseQspAssignment(
  command: string,
  source: QspSourcePosition,
): QspAssignmentParseResult {
  const statement = command.replace(/^\s*(?:set|let)\b\s*/i, '').trim();
  const assignment = readAssignmentParts(statement);
  if (!assignment) {
    return { kind: 'not_assignment' };
  }
  if (assignment.kind === 'unsupported') {
    return assignment;
  }

  return buildAssignmentEffect(assignment, source);
}

type AssignmentParts =
  | { kind: 'unsupported'; message: string }
  | {
      kind: 'parsed';
      variableName: string;
      operation: string;
      valueExpression: string;
    };

function readAssignmentParts(statement: string): AssignmentParts | undefined {
  const variable = readQspVariableReference(statement);
  if (variable.kind === 'not_variable') {
    return undefined;
  }
  const operationMatch = /^\s*(\+=|-=|\*=|\/=|=)\s*(.+)$/.exec(statement.slice(variable.length));
  if (!operationMatch) {
    return undefined;
  }
  if (variable.kind === 'unsupported') {
    return { kind: 'unsupported', message: variable.message };
  }

  const operation = operationMatch.at(1) ?? '=';
  const valueExpression = operationMatch.at(2) ?? '';
  return {
    kind: 'parsed',
    variableName: variable.variableName,
    operation,
    valueExpression,
  };
}

function buildAssignmentEffect(
  assignment: Extract<AssignmentParts, { kind: 'parsed' }>,
  source: QspSourcePosition,
): QspAssignmentParseResult {
  const { variableName, operation, valueExpression } = assignment;
  const unsupportedMessage = getUnsupportedAssignmentMessage(variableName, operation);
  if (unsupportedMessage !== undefined) {
    return { kind: 'unsupported', message: unsupportedMessage };
  }

  const valueType = qspVariableValueType(variableName);
  const value = parseAssignmentValue(valueExpression, valueType);
  if (value === undefined) {
    return {
      kind: 'unsupported',
      message:
        'Only literal strings or constant numeric QSP expressions are currently imported as stat effects.',
    };
  }
  if (typeof value !== valueType) {
    return {
      kind: 'unsupported',
      message: `The literal assigned to "${variableName}" does not match its QSP ${valueType} type.`,
    };
  }
  if (operation !== '=' && valueType !== 'number') {
    return { kind: 'unsupported', message: 'Relative string assignments are not yet imported.' };
  }

  return createAssignmentEffect(variableName, operation, value, source);
}

function getUnsupportedAssignmentMessage(variableName: string, operation: string) {
  if (isUnsupportedSystemVariable(variableName)) {
    return `The QSP system variable "${variableName}" is not imported as authored Story state.`;
  }
  if (operation === '*=' || operation === '/=') {
    return `The QSP ${operation} assignment cannot be represented by a Paralleax stat effect.`;
  }
  return undefined;
}

function parseAssignmentValue(
  expression: string,
  valueType: Extract<StatValueType, 'number' | 'string'>,
) {
  const trimmed = expression.trim();
  return valueType === 'number'
    ? parseQspConstantNumberExpression(trimmed)
    : parseCompleteLiteral(trimmed);
}

function createAssignmentEffect(
  variableName: string,
  operation: string,
  value: number | string,
  source: QspSourcePosition,
): QspAssignmentParseResult {
  if (operation === '=') {
    return {
      kind: 'parsed',
      effect: { variableName, operation: 'set', value, source },
    };
  }
  if (typeof value !== 'number') {
    return { kind: 'unsupported', message: 'Relative string assignments are not yet imported.' };
  }
  return {
    kind: 'parsed',
    effect: {
      variableName,
      operation: 'add',
      value: operation === '-=' ? -value : value,
      source,
    },
  };
}
