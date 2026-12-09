import { BadRequestException } from '@nestjs/common';
import {
  isNonEmptyString,
  getStoryItemEntries,
  getStatValueType,
  getStatTargets,
  inferExpressionType,
  statItemTargetIssue,
  type StatComparisonOperator,
  type StatCondition,
  type StatDefinition,
  type StatEffect,
  type StatValueType,
  type Story,
} from '@paralleax/shared';
import {
  assertStatValue,
  findStatDefinition,
  getStatAssignments,
  type StatAssignmentReference,
} from './story-stats.definitions';

type StatEffectInput = {
  statId: string;
  itemId?: string;
  operation: 'add' | 'set';
  value?: unknown;
  expression?: string;
};

type StatConditionInput = {
  statId: string;
  itemId?: string;
  operator: StatComparisonOperator;
  value?: unknown;
  comparisonStatId?: string;
  comparisonItemId?: string;
  expression?: string;
};

export function validateStatEffects(story: Story, effects: StatEffectInput[]): StatEffect[] {
  const targets = new Set<string>();
  return effects.map((effect) => validateStatEffect(story, effect, targets));
}

function validateStatEffect(story: Story, effect: StatEffectInput, targets: Set<string>) {
  if ((effect.value !== undefined) === (effect.expression !== undefined)) {
    throw new BadRequestException('A stat effect requires one literal value or expression');
  }
  const reference = validateStatAssignmentReference(story, effect.statId);
  assertItemTarget(story, reference, effect.itemId);
  const definition = findStatDefinition(story, reference.assignment.statDefinitionId);
  if (effect.expression !== undefined) {
    return validateExpressionStatEffect({ story, effect, reference, definition, targets });
  }
  return validateLiteralStatEffect({ effect, reference, definition, targets });
}

function validateExpressionStatEffect({
  story,
  effect,
  reference,
  definition,
  targets,
}: {
  story: Story;
  effect: StatEffectInput;
  reference: StatAssignmentReference;
  definition: StatDefinition;
  targets: Set<string>;
}) {
  const expression = effect.expression;
  if (expression === undefined) {
    throw new BadRequestException('A stat effect requires one literal value or expression');
  }
  const expressionType = validateExpression(story, expression);
  const targetType = getStatValueType(definition);
  if (expressionType !== targetType) {
    throw new BadRequestException(`Stat expression must evaluate to a ${targetType}`);
  }
  assertAddEffectType(effect.operation, targetType);
  assertUniqueEffectTarget(targets, effect.itemId, reference.assignment.id);
  return {
    statId: reference.assignment.id,
    ...(isNonEmptyString(effect.itemId) ? { itemId: effect.itemId } : {}),
    operation: effect.operation,
    expression,
  };
}

function validateLiteralStatEffect({
  effect,
  reference,
  definition,
  targets,
}: {
  effect: StatEffectInput;
  reference: StatAssignmentReference;
  definition: StatDefinition;
  targets: Set<string>;
}) {
  const value = assertStatValue(effect.value, definition);
  assertAddEffectType(effect.operation, getStatValueType(definition));
  assertUniqueEffectTarget(targets, effect.itemId, reference.assignment.id);
  return {
    statId: reference.assignment.id,
    ...(isNonEmptyString(effect.itemId) ? { itemId: effect.itemId } : {}),
    operation: effect.operation,
    value,
  };
}

function assertAddEffectType(operation: 'add' | 'set', valueType: StatValueType) {
  if (operation === 'add' && valueType !== 'number') {
    throw new BadRequestException('Only numeric stats support add effects');
  }
}

function assertUniqueEffectTarget(
  targets: Set<string>,
  itemId: string | undefined,
  statId: string,
) {
  const target = `${itemId ?? ''}:${statId}`;
  if (targets.has(target)) {
    throw new BadRequestException('An interaction can affect each stat target at most once');
  }
  targets.add(target);
}

type StatConditionContext = {
  story: Story;
  input: StatConditionInput;
  reference: StatAssignmentReference;
  definition: StatDefinition;
};

export function buildStatCondition(story: Story, input: StatConditionInput): StatCondition {
  const reference = validateStatAssignmentReference(story, input.statId);
  assertItemTarget(story, reference, input.itemId);
  const definition = findStatDefinition(story, reference.assignment.statDefinitionId);
  assertStatConditionInput(input);
  const context = { story, input, reference, definition };
  if (input.expression !== undefined) {
    return buildExpressionStatCondition(context, input.expression);
  }
  if (input.comparisonStatId !== undefined) {
    return buildTargetStatCondition(context, input.comparisonStatId);
  }
  return buildLiteralStatCondition(context);
}

function assertStatConditionInput(input: StatConditionInput) {
  const hasOneComparison =
    [
      input.value !== undefined,
      input.comparisonStatId !== undefined,
      input.expression !== undefined,
    ].filter(Boolean).length === 1;
  if (!hasOneComparison) {
    throw new BadRequestException(
      'A stat condition must compare with one literal value, stat target, or expression',
    );
  }
  if (input.comparisonItemId !== undefined && input.comparisonStatId === undefined) {
    throw new BadRequestException('A comparison item requires a comparison stat target');
  }
}

function buildExpressionStatCondition(context: StatConditionContext, expression: string) {
  const { story, input, reference, definition } = context;
  const expressionType = validateExpression(story, expression);
  const targetType = getStatValueType(definition);
  if (expressionType !== targetType) {
    throw new BadRequestException(`Stat comparison expression must evaluate to a ${targetType}`);
  }
  assertStatComparisonOperator(input.operator, targetType);
  return {
    statId: reference.assignment.id,
    ...(isNonEmptyString(input.itemId) ? { itemId: input.itemId } : {}),
    operator: input.operator,
    expression,
  };
}

function buildTargetStatCondition(context: StatConditionContext, comparisonStatId: string) {
  const { story, input, reference, definition } = context;
  const targetType = getStatValueType(definition);
  assertStatComparisonOperator(input.operator, targetType);
  const comparisonReference = validateStatAssignmentReference(story, comparisonStatId);
  assertItemTarget(story, comparisonReference, input.comparisonItemId);
  const comparisonDefinition = findStatDefinition(
    story,
    comparisonReference.assignment.statDefinitionId,
  );
  if (getStatValueType(comparisonDefinition) !== targetType) {
    throw new BadRequestException('Compared stats must have the same value type');
  }
  return {
    statId: reference.assignment.id,
    ...(isNonEmptyString(input.itemId) ? { itemId: input.itemId } : {}),
    operator: input.operator,
    comparisonStatId: comparisonReference.assignment.id,
    ...(isNonEmptyString(input.comparisonItemId)
      ? { comparisonItemId: input.comparisonItemId }
      : {}),
  };
}

function buildLiteralStatCondition(context: StatConditionContext) {
  const { input, reference, definition } = context;
  assertStatComparisonOperator(input.operator, getStatValueType(definition));
  const value = assertStatValue(input.value, definition);
  return {
    statId: reference.assignment.id,
    ...(isNonEmptyString(input.itemId) ? { itemId: input.itemId } : {}),
    operator: input.operator,
    value,
  };
}

function assertStatComparisonOperator(operator: StatComparisonOperator, valueType: StatValueType) {
  if (valueType !== 'number' && !['eq', 'neq'].includes(operator)) {
    throw new BadRequestException('Boolean and string stats only support equality checks');
  }
}

function validateStatAssignmentReference(story: Story, id: string): StatAssignmentReference {
  const reference = getStatAssignments(story).find(({ assignment }) => assignment.id === id);
  if (!reference) {
    throw new BadRequestException('Stat references must belong to the same story');
  }
  return reference;
}

function assertItemTarget(story: Story, reference: StatAssignmentReference, itemId?: string) {
  const item =
    reference.ownerType === 'itemDefinition' && itemId !== undefined && itemId.length > 0
      ? getStoryItemEntries(story).find(({ item: candidate }) => candidate.id === itemId)?.item
      : undefined;
  const issue = statItemTargetIssue({
    ownerType: reference.ownerType,
    ownerId: reference.ownerId,
    itemId,
    itemDefinitionId: item?.itemDefinitionId,
  });
  switch (issue) {
    case undefined:
      return;
    case 'non_item_with_instance':
      throw new BadRequestException('Only item stats can target an item instance');
    case 'item_without_instance':
      throw new BadRequestException('Item stats require an exact item instance');
    case 'item_definition_mismatch':
      throw new BadRequestException('Item stat target must belong to the same definition');
  }
}

function validateExpression(story: Story, expression: string): StatValueType {
  const targets = getStatTargets(story);
  const type = inferExpressionType(expression, ({ id, itemId }) => {
    const target = targets.find(
      (candidate) => candidate.assignment.id === id && candidate.itemId === itemId,
    );
    return target?.definition ? getStatValueType(target.definition) : undefined;
  });
  if (!type) {
    throw new BadRequestException(
      'Invalid stat expression or expression reference outside the story',
    );
  }
  return type;
}
