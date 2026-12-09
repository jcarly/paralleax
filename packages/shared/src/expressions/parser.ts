import type { ExpressionNode, ExpressionOperator } from './types.js';

const NUMBER_PATTERN = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/;

export function parseExpression(expression: string): ExpressionNode | undefined {
  if (typeof expression !== 'string' || expression.length > 4000) {
    return undefined;
  }
  const parser = new ExpressionParser(expression.trim());
  const node = parser.parseComparison();
  if (!node || !parser.isAtEnd()) {
    return undefined;
  }
  return isExpressionDepthAllowed(node) ? node : undefined;
}

function isExpressionDepthAllowed(node: ExpressionNode): boolean {
  const pending = [{ node, depth: 0 }];
  while (pending.length) {
    const entry = pending.pop();
    if (!entry) {
      continue;
    }
    if (entry.depth > 64) {
      return false;
    }
    const children = getExpressionChildren(entry.node);
    pending.push(...children.map((child) => ({ node: child, depth: entry.depth + 1 })));
  }
  return true;
}

function getExpressionChildren(node: ExpressionNode): ExpressionNode[] {
  switch (node.kind) {
    case 'binary':
      return [node.left, node.right];
    case 'unary':
      return [node.operand];
    case 'group':
      return [node.expression];
    case 'literal':
    case 'variable':
      return [];
  }
}
class ExpressionParser {
  private readonly source: string;
  private index = 0;
  private depth = 0;

  constructor(source: string) {
    this.source = source;
  }

  isAtEnd(): boolean {
    return this.index >= this.source.length;
  }

  parseComparison(): ExpressionNode | undefined {
    let left = this.parseAdditive();
    if (!left) {
      return undefined;
    }

    for (;;) {
      this.skipWhitespace();
      if (!this.isComparisonOperator()) {
        return left;
      }
      const operator = this.consumeComparisonOperator();
      const right = this.parseAdditive();
      if (!right) {
        return undefined;
      }
      left = {
        kind: 'binary',
        operator,
        left,
        right,
      };
    }
  }

  private parseAdditive(): ExpressionNode | undefined {
    let left = this.parseMultiplicative();
    if (!left) {
      return undefined;
    }

    for (;;) {
      this.skipWhitespace();
      const current = this.peek();
      if (current !== '+' && current !== '-') {
        return left;
      }
      this.index += 1;
      const right = this.parseMultiplicative();
      if (!right) {
        return undefined;
      }
      left = {
        kind: 'binary',
        operator: current,
        left,
        right,
      };
    }
  }

  private parseMultiplicative(): ExpressionNode | undefined {
    let left = this.parseUnary();
    if (!left) {
      return undefined;
    }

    for (;;) {
      this.skipWhitespace();
      const current = this.peek();
      if (current !== '*' && current !== '/') {
        return left;
      }
      this.index += 1;
      const right = this.parseUnary();
      if (!right) {
        return undefined;
      }
      left = {
        kind: 'binary',
        operator: current,
        left,
        right,
      };
    }
  }

  private parseUnary(): ExpressionNode | undefined {
    if (this.depth >= 64) {
      return undefined;
    }
    this.depth += 1;
    try {
      return this.parseUnaryOperand();
    } finally {
      this.depth -= 1;
    }
  }

  private parseUnaryOperand(): ExpressionNode | undefined {
    this.skipWhitespace();
    const current = this.peek();
    if (current === '+' || current === '-') {
      this.index += 1;
      const operand = this.parseUnary();
      if (!operand) {
        return undefined;
      }
      return { kind: 'unary', operator: current, operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExpressionNode | undefined {
    this.skipWhitespace();
    const current = this.peek();
    if (current === undefined) {
      return undefined;
    }
    if (current === '(') {
      return this.parseGroupedExpression();
    }
    if (current === '@') {
      return this.parseVariableReference();
    }
    if (current === '"' || current === "'") {
      return this.parseStringLiteral(current);
    }
    if (this.matchesKeyword('true')) {
      return { kind: 'literal', value: true };
    }
    if (this.matchesKeyword('false')) {
      return { kind: 'literal', value: false };
    }
    if (this.isDigit() || current === '.') {
      return this.parseNumberLiteral();
    }
    return this.parseIdentifier();
  }

  private parseGroupedExpression(): ExpressionNode | undefined {
    this.index += 1;
    const expression = this.parseComparison();
    this.skipWhitespace();
    if (!expression || this.peek() !== ')') {
      return undefined;
    }
    this.index += 1;
    return { kind: 'group', expression };
  }

  private parseVariableReference(): ExpressionNode | undefined {
    this.index += 1;
    if (this.peek() !== '{') {
      return undefined;
    }
    this.index += 1;
    const rawReference = this.readUntil('}');
    if (!rawReference) {
      return undefined;
    }
    const parts = rawReference.split('|');
    const [id, itemId] = parts;
    if (parts.length > 2 || !id || (parts.length === 2 && !itemId)) {
      return undefined;
    }
    if (parts.some((part) => /[\s{}]/.test(part))) {
      return undefined;
    }
    this.index += 1;
    return { kind: 'variable', id, ...(itemId ? { itemId } : {}) };
  }

  private parseStringLiteral(quote: string): ExpressionNode | undefined {
    this.index += 1;
    let value = '';
    while (!this.isAtEnd()) {
      const char = this.source[this.index];
      if (char === quote) {
        this.index += 1;
        return { kind: 'literal', value };
      }
      this.index += 1;
      if (char === '\\') {
        const next = this.peek();
        if (next === undefined) {
          return undefined;
        }
        value += next;
        this.index += 1;
        continue;
      }
      value += char;
    }
    return undefined;
  }

  private parseNumberLiteral(): ExpressionNode | undefined {
    const start = this.index;
    if (this.peek() === '.') {
      this.index += 1;
    }
    while (this.isDigit()) {
      this.index += 1;
    }
    if (this.peek() === '.') {
      this.index += 1;
      while (this.isDigit()) {
        this.index += 1;
      }
    }
    const raw = this.source.slice(start, this.index);
    if (!NUMBER_PATTERN.test(raw) || !Number.isFinite(Number(raw))) {
      return undefined;
    }
    return { kind: 'literal', value: Number(raw) };
  }

  private parseIdentifier(): ExpressionNode | undefined {
    const start = this.index;
    while (!this.isAtEnd() && /[A-Za-z0-9_-]/.test(this.source[this.index])) {
      this.index += 1;
    }
    const id = this.source.slice(start, this.index);
    if (id) {
      return { kind: 'variable', id };
    }
    return undefined;
  }

  private skipWhitespace(): void {
    while (!this.isAtEnd() && /\s/.test(this.source[this.index])) {
      this.index += 1;
    }
  }

  private peek(): string | undefined {
    if (this.isAtEnd()) {
      return undefined;
    }
    return this.source[this.index];
  }

  private readUntil(endCharacter: string): string {
    const start = this.index;
    while (!this.isAtEnd()) {
      const char = this.source[this.index];
      if (char === endCharacter) {
        return this.source.slice(start, this.index);
      }
      this.index += 1;
    }
    return '';
  }

  private isDigit(): boolean {
    return /\d/.test(this.peek() ?? '');
  }

  private isComparisonOperator(): boolean {
    const start = this.index;
    if (this.source.startsWith('==', start)) {
      return true;
    }
    if (this.source.startsWith('!=', start)) {
      return true;
    }
    if (this.source.startsWith('<=', start)) {
      return true;
    }
    if (this.source.startsWith('>=', start)) {
      return true;
    }
    return this.source[start] === '<' || this.source[start] === '>';
  }

  private consumeComparisonOperator(): ExpressionOperator {
    const start = this.index;
    if (this.source.startsWith('==', start)) {
      this.index += 2;
      return '==';
    }
    if (this.source.startsWith('!=', start)) {
      this.index += 2;
      return '!=';
    }
    if (this.source.startsWith('<=', start)) {
      this.index += 2;
      return '<=';
    }
    if (this.source.startsWith('>=', start)) {
      this.index += 2;
      return '>=';
    }
    if (this.source[start] === '<') {
      this.index += 1;
      return '<';
    }
    this.index += 1;
    return '>';
  }

  private matchesKeyword(keyword: string): boolean {
    const start = this.index;
    if (!this.source.startsWith(keyword, start)) {
      return false;
    }
    const next = this.source.at(start + keyword.length);
    if (next !== undefined && /[A-Za-z0-9_-]/.test(next)) {
      return false;
    }
    this.index += keyword.length;
    return true;
  }
}
