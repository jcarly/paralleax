import { MAX_EXPRESSION_DEPTH } from './expressions.constants.js';
import { tokenize, type Token } from './expressions.tokens.js';

export function parseQspConstantNumberExpression(expression: string): number | undefined {
  const tokens = tokenize(expression);
  if (!tokens) {
    return undefined;
  }
  return new ConstantNumberParser(tokens).parseComplete();
}

export function tokenAt(tokens: readonly Token[], index: number): Token | undefined {
  return Object.hasOwn(tokens, index) ? tokens[index] : undefined;
}

export class ConstantNumberParser {
  private index: number;
  private depth = 0;

  constructor(
    private readonly tokens: Token[],
    startIndex = 0,
  ) {
    this.index = startIndex;
  }

  get position() {
    return this.index;
  }

  parseComplete(): number | undefined {
    const value = this.parseAdditive();
    return value !== undefined && this.index === this.tokens.length ? value : undefined;
  }

  parsePrefix(): number | undefined {
    return this.parseAdditive();
  }

  private parseAdditive(): number | undefined {
    let value = this.parseMultiplicative();
    while (value !== undefined) {
      const operation = this.matchAdditiveOperator();
      if (!operation) {
        return Number.isFinite(value) ? value : undefined;
      }
      value = this.applyAdditiveOperation(value, operation);
    }
    return undefined;
  }

  private parseMultiplicative(): number | undefined {
    let value = this.parseUnary();
    while (value !== undefined) {
      const operation = this.matchMultiplicativeOperator();
      if (!operation) {
        return Number.isFinite(value) ? value : undefined;
      }
      value = this.applyMultiplicativeOperation(value, operation);
    }
    return undefined;
  }

  private parseUnary(): number | undefined {
    if (this.matchOperator('+')) {
      return this.withDepth(() => this.parseUnary());
    }
    if (this.matchOperator('-')) {
      return this.parseNegatedUnary();
    }
    return this.parsePrimary();
  }

  private parseNegatedUnary(): number | undefined {
    const value = this.withDepth(() => this.parseUnary());
    return value === undefined ? undefined : -value;
  }

  private parsePrimary(): number | undefined {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind === 'literal' && typeof token.value === 'number') {
      this.index += 1;
      return token.value;
    }
    if (token?.kind !== 'leftParen') {
      return undefined;
    }
    return this.parseParenthesizedExpression();
  }

  private parseParenthesizedExpression(): number | undefined {
    this.index += 1;
    const value = this.withDepth(() => this.parseAdditive());
    if (value === undefined || this.tokens[this.index]?.kind !== 'rightParen') {
      return undefined;
    }
    this.index += 1;
    return value;
  }

  private matchAdditiveOperator(): '+' | '-' | undefined {
    if (this.matchOperator('+')) {
      return '+';
    }
    return this.matchOperator('-') ? '-' : undefined;
  }

  private matchMultiplicativeOperator(): '*' | '/' | undefined {
    if (this.matchOperator('*')) {
      return '*';
    }
    return this.matchOperator('/') ? '/' : undefined;
  }

  private applyAdditiveOperation(value: number, operation: '+' | '-'): number | undefined {
    const right = this.parseMultiplicative();
    if (right === undefined) {
      return undefined;
    }
    const result = operation === '+' ? value + right : value - right;
    return Number.isFinite(result) ? result : undefined;
  }

  private applyMultiplicativeOperation(value: number, operation: '*' | '/'): number | undefined {
    const right = this.parseUnary();
    if (right === undefined || (operation === '/' && right === 0)) {
      return undefined;
    }
    const result = operation === '*' ? value * right : Math.trunc(value / right);
    return Number.isFinite(result) ? result : undefined;
  }

  private matchOperator(value: string) {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind !== 'operator' || token.value !== value) {
      return false;
    }
    this.index += 1;
    return true;
  }

  private withDepth<T>(parse: () => T): T | undefined {
    if (this.depth >= MAX_EXPRESSION_DEPTH) {
      return undefined;
    }
    this.depth += 1;
    try {
      return parse();
    } finally {
      this.depth -= 1;
    }
  }
}
