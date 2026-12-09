import { MAX_EXPRESSION_TOKENS } from './expressions.constants.js';
import { readQspVariableReference, readStringToken } from './expressions.variables.js';

export type Token =
  | { kind: 'identifier'; value: string }
  | { kind: 'literal'; value: number | string }
  | { kind: 'operator'; value: string }
  | { kind: 'leftParen' }
  | { kind: 'rightParen' };

export function tokenize(expression: string): Token[] | undefined {
  const tokens: Token[] = [];
  let index = 0;
  while (index < expression.length) {
    if (tokens.length >= MAX_EXPRESSION_TOKENS) {
      return undefined;
    }
    const remainder = expression.slice(index);
    const whitespace = /^\s+/.exec(remainder);
    if (whitespace) {
      index += whitespace[0].length;
      continue;
    }
    const next = readToken(remainder);
    if (!next) {
      return undefined;
    }
    tokens.push(next.token);
    index += next.length;
  }
  return tokens;
}

type TokenRead = { token: Token; length: number };

function readToken(value: string): TokenRead | undefined {
  const parenthesis = readParenthesis(value);
  if (parenthesis) {
    return parenthesis;
  }
  const literal = readLiteralToken(value);
  if (literal) {
    return literal;
  }
  const operator = readOperatorToken(value);
  if (operator) {
    return operator;
  }
  return readIdentifierToken(value);
}

function readParenthesis(value: string): TokenRead | undefined {
  if (value[0] === '(') {
    return { token: { kind: 'leftParen' }, length: 1 };
  }
  if (value[0] === ')') {
    return { token: { kind: 'rightParen' }, length: 1 };
  }
  return undefined;
}

function readLiteralToken(value: string): TokenRead | undefined {
  const string = readStringToken(value);
  if (string) {
    return { token: { kind: 'literal', value: string.value }, length: string.length };
  }
  const number = /^\d+(?:\.\d+)?/.exec(value);
  if (!number) {
    return undefined;
  }
  const parsed = Number(number[0]);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }
  return { token: { kind: 'literal', value: parsed }, length: number[0].length };
}

function readOperatorToken(value: string): TokenRead | undefined {
  const comparison = /^(<>|<=|>=|=<|=>|=|<|>|!)/.exec(value);
  if (comparison) {
    return { token: { kind: 'operator', value: comparison[0] }, length: comparison[0].length };
  }
  const arithmetic = /^[+\-*/]/.exec(value);
  if (!arithmetic) {
    return undefined;
  }
  return { token: { kind: 'operator', value: arithmetic[0] }, length: arithmetic[0].length };
}

function readIdentifierToken(value: string): TokenRead | undefined {
  const identifier = /^[$%]?[a-z_][a-z0-9_.]*/i.exec(value);
  if (!identifier) {
    return undefined;
  }
  const keyword = identifier[0].toLocaleLowerCase();
  if (isLogicalOperator(keyword) && !hasArraySuffix(value, identifier[0].length)) {
    return { token: { kind: 'operator', value: keyword }, length: identifier[0].length };
  }
  const variable = readQspVariableReference(value);
  if (variable.kind !== 'parsed') {
    return undefined;
  }
  return {
    token: { kind: 'identifier', value: variable.variableName },
    length: variable.length,
  };
}

function isLogicalOperator(value: string): value is 'and' | 'or' | 'no' {
  return value === 'and' || value === 'or' || value === 'no';
}

function hasArraySuffix(value: string, identifierLength: number): boolean {
  return value.slice(identifierLength).trimStart()[0] === '[';
}
