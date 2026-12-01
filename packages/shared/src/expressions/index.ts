import { isNonEmptyString } from '../strings.js';
import { parseExpression } from './parser.js';
import {
  expressionReferencesAny,
  getExpressionReferences,
  variableReference,
} from './references.js';
import type {
  ExpressionLiteral,
  ExpressionValue,
  ExpressionOperator,
  VariableReferenceNode,
  LiteralNode,
  UnaryExpressionNode,
  BinaryExpressionNode,
  GroupExpressionNode,
  ExpressionNode,
  ExpressionEvaluationResult,
  ExpressionValueType,
  ExpressionReference,
} from './types.js';

export type {
  ExpressionLiteral,
  ExpressionValue,
  ExpressionOperator,
  VariableReferenceNode,
  LiteralNode,
  UnaryExpressionNode,
  BinaryExpressionNode,
  GroupExpressionNode,
  ExpressionNode,
  ExpressionEvaluationResult,
  ExpressionValueType,
  ExpressionReference,
};
export { expressionReferencesAny, getExpressionReferences, parseExpression, variableReference };

type NumericComparisonOperator = '<' | '<=' | '>' | '>=';
type NumericArithmeticOperator = '-' | '*' | '/';
type EqualityOperator = '==' | '!=';

export function inferExpressionType(
  expression: string,
  resolveReferenceType: (reference: ExpressionReference) => ExpressionValueType | undefined,
): ExpressionValueType | undefined {
  const parsed = parseExpression(expression);
  return parsed ? inferNodeType(parsed, resolveReferenceType) : undefined;
}

export function serializeExpression(node: ExpressionNode): string {
  switch (node.kind) {
    case 'literal':
      return serializeLiteral(node.value);
    case 'variable': {
      return variableReference(node.id, node.itemId);
    }
    case 'unary':
      return `${node.operator}${serializeExpression(node.operand)}`;
    case 'group':
      return `(${serializeExpression(node.expression)})`;
    case 'binary': {
      const left = serializeExpression(node.left);
      const right = serializeExpression(node.right);
      return `${left} ${node.operator} ${right}`;
    }
    default: {
      return '';
    }
  }
}

export function evaluateExpression(
  expression: string,
  values: Readonly<Record<string, ExpressionValue>> = {},
): ExpressionEvaluationResult {
  const parsed = parseExpression(expression);
  if (!parsed) {
    return { ok: false, error: 'Unable to parse expression' };
  }
  const result = evaluateNode(parsed, values);
  return typeof result === 'number' && !Number.isFinite(result)
    ? { ok: false, error: 'Expression result must be finite' }
    : result;
}

function evaluateNode(
  node: ExpressionNode,
  values: Readonly<Record<string, ExpressionValue>>,
): ExpressionEvaluationResult {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'variable':
      return evaluateVariableNode(node, values);
    case 'unary':
      return evaluateUnaryNode(node, values);
    case 'group':
      return evaluateNode(node.expression, values);
    case 'binary':
      return evaluateBinaryNode(node, values);
    default:
      return { ok: false, error: 'Invalid expression node' };
  }
}

function evaluateVariableNode(
  node: VariableReferenceNode,
  values: Readonly<Record<string, ExpressionValue>>,
): ExpressionEvaluationResult {
  const key = isNonEmptyString(node.itemId) ? `${node.id}|${node.itemId}` : node.id;
  const value = Object.hasOwn(values, key) ? values[key] : undefined;
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
    return { ok: false, error: `Unknown variable reference: ${getReferenceName(node)}` };
  }
  return value;
}

function evaluateUnaryNode(
  node: UnaryExpressionNode,
  values: Readonly<Record<string, ExpressionValue>>,
): ExpressionEvaluationResult {
  const operand = evaluateNode(node.operand, values);
  if (isExpressionFailure(operand)) {
    return operand;
  }
  if (typeof operand !== 'number') {
    return { ok: false, error: `Unary ${node.operator} requires a numeric operand` };
  }
  return node.operator === '-' ? -operand : operand;
}

function evaluateBinaryNode(
  node: BinaryExpressionNode,
  values: Readonly<Record<string, ExpressionValue>>,
): ExpressionEvaluationResult {
  const left = evaluateNode(node.left, values);
  if (isExpressionFailure(left)) {
    return left;
  }
  const right = evaluateNode(node.right, values);
  if (isExpressionFailure(right)) {
    return right;
  }
  const result = applyBinaryOperator(node.operator, left, right);
  return typeof result === 'number' && !Number.isFinite(result)
    ? { ok: false, error: 'Expression result must be finite' }
    : result;
}

function isExpressionFailure(
  value: ExpressionEvaluationResult,
): value is { ok: false; error: string } {
  return typeof value === 'object' && 'ok' in value && !value.ok;
}

function inferNodeType(
  node: ExpressionNode,
  resolveReferenceType: (reference: ExpressionReference) => ExpressionValueType | undefined,
): ExpressionValueType | undefined {
  switch (node.kind) {
    case 'literal':
      return inferLiteralType(node.value);
    case 'variable':
      return resolveReferenceType(node);
    case 'unary':
      return inferNodeType(node.operand, resolveReferenceType) === 'number' ? 'number' : undefined;
    case 'group':
      return inferNodeType(node.expression, resolveReferenceType);
    case 'binary':
      return inferBinaryNodeType(node, resolveReferenceType);
  }
}

function inferLiteralType(value: ExpressionLiteral): ExpressionValueType {
  if (typeof value === 'number') {
    return 'number';
  }
  if (typeof value === 'boolean') {
    return 'boolean';
  }
  return 'string';
}

function inferBinaryNodeType(
  node: BinaryExpressionNode,
  resolveReferenceType: (reference: ExpressionReference) => ExpressionValueType | undefined,
): ExpressionValueType | undefined {
  const left = inferNodeType(node.left, resolveReferenceType);
  const right = inferNodeType(node.right, resolveReferenceType);
  if (!left || !right) {
    return undefined;
  }
  return inferBinaryOperatorType(node.operator, left, right);
}

function inferBinaryOperatorType(
  operator: ExpressionOperator,
  left: ExpressionValueType,
  right: ExpressionValueType,
): ExpressionValueType | undefined {
  const numericOperands = left === 'number' && right === 'number';
  if (isEqualityOperator(operator)) {
    return left === right ? 'boolean' : undefined;
  }
  if (isNumericComparisonOperator(operator)) {
    return numericOperands ? 'boolean' : undefined;
  }
  if (operator === '+') {
    return inferAdditionType(left, right, numericOperands);
  }
  return numericOperands ? 'number' : undefined;
}

function inferAdditionType(
  left: ExpressionValueType,
  right: ExpressionValueType,
  numericOperands: boolean,
): ExpressionValueType | undefined {
  if (left === 'string' && right === 'string') {
    return 'string';
  }
  return numericOperands ? 'number' : undefined;
}

function isEqualityOperator(operator: ExpressionOperator): operator is EqualityOperator {
  return operator === '==' || operator === '!=';
}

function isNumericComparisonOperator(
  operator: ExpressionOperator,
): operator is NumericComparisonOperator {
  return operator === '<' || operator === '<=' || operator === '>' || operator === '>=';
}

function applyBinaryOperator(
  operator: ExpressionOperator,
  left: ExpressionLiteral,
  right: ExpressionLiteral,
): ExpressionEvaluationResult {
  if (operator === '+') {
    return applyAddition(left, right);
  }
  if (isEqualityOperator(operator)) {
    return applyEquality(operator, left, right);
  }
  return applyNumericOperator(operator, left, right);
}

function applyAddition(
  left: ExpressionLiteral,
  right: ExpressionLiteral,
): ExpressionEvaluationResult {
  if (typeof left === 'string' && typeof right === 'string') {
    return `${left}${right}`;
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return left + right;
  }
  return { ok: false, error: 'Operator + requires numeric operands' };
}

function applyEquality(
  operator: EqualityOperator,
  left: ExpressionLiteral,
  right: ExpressionLiteral,
): ExpressionEvaluationResult {
  if (typeof left !== typeof right) {
    return { ok: false, error: 'Equality requires matching operand types' };
  }
  return operator === '==' ? left === right : left !== right;
}

function applyNumericOperator(
  operator: NumericComparisonOperator | NumericArithmeticOperator,
  left: ExpressionLiteral,
  right: ExpressionLiteral,
): ExpressionEvaluationResult {
  if (typeof left !== 'number' || typeof right !== 'number') {
    return { ok: false, error: `Operator ${operator} requires numeric operands` };
  }

  if (isNumericComparisonOperator(operator)) {
    return applyNumericComparison(operator, left, right);
  }
  return applyNumericArithmetic(operator, left, right);
}

function applyNumericComparison(
  operator: NumericComparisonOperator,
  left: number,
  right: number,
): boolean {
  switch (operator) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
  }
}

function applyNumericArithmetic(
  operator: NumericArithmeticOperator,
  left: number,
  right: number,
): ExpressionEvaluationResult {
  switch (operator) {
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      if (right === 0) {
        return { ok: false, error: 'Division by zero' };
      }
      return left / right;
  }
}

function getReferenceName(node: VariableReferenceNode): string {
  return isNonEmptyString(node.itemId) ? `${node.id}|${node.itemId}` : node.id;
}

function serializeLiteral(value: ExpressionLiteral): string {
  if (typeof value === 'string') {
    const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `"${escaped}"`;
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  return String(value);
}
