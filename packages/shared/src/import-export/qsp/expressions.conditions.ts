import type { StatComparisonOperator } from '../../triggers/conditions.js';
import type { QspSourceCondition, QspSourcePosition } from './models.js';
import {
  MAX_CONDITION_GROUPS,
  MAX_EXPRESSION_DEPTH,
  MAX_TRIGGER_CONDITIONS,
} from './expressions.constants.js';
import { tokenize, type Token } from './expressions.tokens.js';
import { ConstantNumberParser, tokenAt } from './expressions.number.js';
import {
  isUnsupportedSystemVariable,
  qspVariableInitialValue,
  qspVariableValueType,
} from './expressions.variables.js';

type ExpressionNode =
  | { kind: 'condition'; condition: Omit<QspSourceCondition, 'source'> }
  | { kind: 'and' | 'or'; left: ExpressionNode; right: ExpressionNode }
  | { kind: 'not'; operand: ExpressionNode };

export function parseQspConditionExpression(
  expression: string,
  source: QspSourcePosition,
): QspSourceCondition[][] | undefined {
  const tokens = tokenize(expression);
  if (!tokens) {
    return undefined;
  }
  const parser = new ConditionParser(tokens);
  const tree = parser.parse();
  if (!tree) {
    return undefined;
  }
  const groups = toDisjunctiveNormalForm(tree);
  if (!groups || groups.length === 0 || !hasSupportedConditionSize(groups)) {
    return undefined;
  }
  return groups.map((group) => group.map((condition) => ({ ...condition, source })));
}

export function andQspConditionGroups(
  ...groupSets: QspSourceCondition[][][]
): QspSourceCondition[][] | undefined {
  let result: QspSourceCondition[][] = [[]];
  for (const groups of groupSets) {
    if (groups.length === 0) {
      return [];
    }
    const combined = combineConditionGroups(result, groups);
    if (!combined) {
      return undefined;
    }
    if (!hasSupportedConditionSize(combined)) {
      return undefined;
    }
    result = combined;
  }
  return result;
}

function combineConditionGroups(
  left: QspSourceCondition[][],
  right: QspSourceCondition[][],
): QspSourceCondition[][] | undefined {
  if (left.length * right.length > MAX_CONDITION_GROUPS) {
    return undefined;
  }
  return left.flatMap((current) => right.map((group) => [...current, ...group]));
}

export function negateQspConditionGroups(
  groups: QspSourceCondition[][],
): QspSourceCondition[][] | undefined {
  if (groups.length === 0) {
    return [[]];
  }
  let result: QspSourceCondition[][] = [[]];
  for (const group of groups) {
    if (group.length === 0) {
      return [];
    }
    const negatedGroup = group.map((condition) => [negateCondition(condition)]);
    const combined = andQspConditionGroups(result, negatedGroup);
    if (!combined) {
      return undefined;
    }
    result = combined;
  }
  return result;
}

function hasSupportedConditionSize(groups: ReadonlyArray<ReadonlyArray<unknown>>) {
  return (
    groups.length <= MAX_CONDITION_GROUPS &&
    groups.reduce((total, group) => total + group.length, 0) <= MAX_TRIGGER_CONDITIONS
  );
}

class ConditionParser {
  private index = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parse() {
    const node = this.parseOr();
    return node && this.index === this.tokens.length ? node : undefined;
  }

  private parseOr(): ExpressionNode | undefined {
    let node = this.parseAnd();
    while (node && this.matchOperator('or')) {
      const right = this.parseAnd();
      if (!right) {
        return undefined;
      }
      node = { kind: 'or', left: node, right };
    }
    return node;
  }

  private parseAnd(): ExpressionNode | undefined {
    let node = this.parseUnary();
    while (node && this.matchOperator('and')) {
      const right = this.parseUnary();
      if (!right) {
        return undefined;
      }
      node = { kind: 'and', left: node, right };
    }
    return node;
  }

  private parseUnary(): ExpressionNode | undefined {
    if (this.matchOperator('no')) {
      const operand = this.withDepth(() => this.parseUnary());
      return operand ? { kind: 'not', operand } : undefined;
    }
    if (this.tokens[this.index]?.kind === 'leftParen') {
      this.index += 1;
      const node = this.withDepth(() => this.parseOr());
      if (!node || this.tokens[this.index]?.kind !== 'rightParen') {
        return undefined;
      }
      this.index += 1;
      return node;
    }
    return this.parseCondition();
  }

  private parseCondition(): ExpressionNode | undefined {
    const variableName = this.readConditionVariable();
    if (variableName === undefined) {
      return undefined;
    }
    const sourceOperator = this.readComparisonOperator();
    if (sourceOperator === undefined) {
      return {
        kind: 'condition',
        condition: {
          variableName,
          operator: 'neq',
          value: qspVariableInitialValue(variableName),
        },
      };
    }
    const value = this.readConditionValue(variableName, sourceOperator);
    if (value === undefined) {
      return undefined;
    }
    return {
      kind: 'condition',
      condition: {
        variableName,
        operator: mapComparisonOperator(sourceOperator),
        value,
      },
    };
  }

  private readConditionVariable(): string | undefined {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind !== 'identifier' || isUnsupportedSystemVariable(token.value)) {
      return undefined;
    }
    this.index += 1;
    return token.value;
  }

  private readComparisonOperator(): string | undefined {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind !== 'operator' || !isComparison(token.value)) {
      return undefined;
    }
    this.index += 1;
    return token.value;
  }

  private readConditionValue(
    variableName: string,
    sourceOperator: string,
  ): number | string | undefined {
    const valueType = qspVariableValueType(variableName);
    let value: number | string | undefined;
    if (valueType === 'string') {
      value = this.parseStringLiteral();
    } else {
      const numberParser = new ConstantNumberParser(this.tokens, this.index);
      value = numberParser.parsePrefix();
      this.index = numberParser.position;
    }
    if (typeof value !== valueType) {
      return undefined;
    }
    const mappedOperator = mapComparisonOperator(sourceOperator);
    if (valueType === 'string' && mappedOperator !== 'eq' && mappedOperator !== 'neq') {
      return undefined;
    }
    return value;
  }

  private matchOperator(value: string) {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind !== 'operator' || token.value !== value) {
      return false;
    }
    this.index += 1;
    return true;
  }

  private parseStringLiteral(): string | undefined {
    const token = tokenAt(this.tokens, this.index);
    if (token?.kind !== 'literal' || typeof token.value !== 'string') {
      return undefined;
    }
    this.index += 1;
    return token.value;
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

function toDisjunctiveNormalForm(
  node: ExpressionNode,
  negated = false,
): Array<Array<Omit<QspSourceCondition, 'source'>>> | undefined {
  if (node.kind === 'condition') {
    const condition = negated ? negateCondition(node.condition) : node.condition;
    return [[condition]];
  }
  if (node.kind === 'not') {
    return toDisjunctiveNormalForm(node.operand, !negated);
  }
  return combineLogicalExpression(node, negated);
}

function combineLogicalExpression(
  node: Extract<ExpressionNode, { kind: 'and' | 'or' }>,
  negated: boolean,
): Array<Array<Omit<QspSourceCondition, 'source'>>> | undefined {
  const effectiveKind = reverseLogicalOperator(node.kind, negated);
  const left = toDisjunctiveNormalForm(node.left, negated);
  const right = toDisjunctiveNormalForm(node.right, negated);
  if (!left || !right) {
    return undefined;
  }
  if (effectiveKind === 'or') {
    return [...left, ...right];
  }
  return crossConditionGroups(left, right);
}

function reverseLogicalOperator(operator: 'and' | 'or', negated: boolean): 'and' | 'or' {
  if (!negated) {
    return operator;
  }
  return operator === 'and' ? 'or' : 'and';
}

function crossConditionGroups(
  left: Array<Array<Omit<QspSourceCondition, 'source'>>>,
  right: Array<Array<Omit<QspSourceCondition, 'source'>>>,
): Array<Array<Omit<QspSourceCondition, 'source'>>> | undefined {
  if (left.length * right.length > MAX_CONDITION_GROUPS) {
    return undefined;
  }
  return left.flatMap((leftGroup) => right.map((rightGroup) => [...leftGroup, ...rightGroup]));
}

function negateCondition<T extends Omit<QspSourceCondition, 'source'>>(condition: T): T {
  const operators: Record<StatComparisonOperator, StatComparisonOperator> = {
    eq: 'neq',
    neq: 'eq',
    lt: 'gte',
    lte: 'gt',
    gt: 'lte',
    gte: 'lt',
  };
  return { ...condition, operator: operators[condition.operator] };
}

function isComparison(value: string) {
  return ['=', '!', '<>', '<', '<=', '=<', '>', '>=', '=>'].includes(value);
}

function mapComparisonOperator(value: string): StatComparisonOperator {
  if (value === '=') {
    return 'eq';
  }
  if (value === '<>' || value === '!') {
    return 'neq';
  }
  if (value === '<') {
    return 'lt';
  }
  if (value === '<=' || value === '=<') {
    return 'lte';
  }
  if (value === '>') {
    return 'gt';
  }
  return 'gte';
}
