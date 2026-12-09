import { isNonEmptyString } from '../strings.js';
import { parseExpression } from './parser.js';
import type { ExpressionNode, ExpressionReference } from './types.js';

export function variableReference(id: string, itemId?: string): string {
  return isNonEmptyString(itemId) ? `@{${id}|${itemId}}` : `@{${id}}`;
}
export function getExpressionReferences(expression: string): ExpressionReference[] | undefined {
  const parsed = parseExpression(expression);
  if (!parsed) {
    return undefined;
  }
  const references = new Map<string, ExpressionReference>();
  visitExpression(parsed, (node) => {
    if (node.kind !== 'variable') {
      return;
    }
    references.set(variableReference(node.id, node.itemId), {
      id: node.id,
      ...(isNonEmptyString(node.itemId) ? { itemId: node.itemId } : {}),
    });
  });
  return [...references.values()];
}
export function expressionReferencesAny(
  expression: string | undefined,
  assignmentIds: ReadonlySet<string>,
  itemIds: ReadonlySet<string> = new Set(),
): boolean {
  if (!isNonEmptyString(expression)) {
    return false;
  }
  return (
    getExpressionReferences(expression)?.some(
      ({ id, itemId }) => assignmentIds.has(id) || (itemId !== undefined && itemIds.has(itemId)),
    ) ?? false
  );
}
function visitExpression(node: ExpressionNode, visitor: (node: ExpressionNode) => void): void {
  visitor(node);
  if (node.kind === 'unary') {
    visitExpression(node.operand, visitor);
  }
  if (node.kind === 'group') {
    visitExpression(node.expression, visitor);
  }
  if (node.kind === 'binary') {
    visitExpression(node.left, visitor);
    visitExpression(node.right, visitor);
  }
}
