export type ExpressionLiteral = number | boolean | string;

export type ExpressionValue = ExpressionLiteral | undefined;

export type ExpressionOperator = '+' | '-' | '*' | '/' | '==' | '!=' | '<' | '<=' | '>' | '>=';

export interface VariableReferenceNode {
  kind: 'variable';
  id: string;
  itemId?: string;
}

export interface LiteralNode {
  kind: 'literal';
  value: ExpressionLiteral;
}

export interface UnaryExpressionNode {
  kind: 'unary';
  operator: '+' | '-';
  operand: ExpressionNode;
}

export interface BinaryExpressionNode {
  kind: 'binary';
  operator: ExpressionOperator;
  left: ExpressionNode;
  right: ExpressionNode;
}

export interface GroupExpressionNode {
  kind: 'group';
  expression: ExpressionNode;
}

export type ExpressionNode =
  | VariableReferenceNode
  | LiteralNode
  | UnaryExpressionNode
  | BinaryExpressionNode
  | GroupExpressionNode;

export type ExpressionEvaluationResult = ExpressionLiteral | { ok: false; error: string };
export type ExpressionValueType = 'number' | 'boolean' | 'string';

export interface ExpressionReference {
  id: string;
  itemId?: string;
}
