import { evaluateExpression } from '../expressions/index.js';
import type { StatValue } from '../model/stats.js';
import type { Trigger } from '../model/triggers.js';
import { temporalConditionMatches } from '../time/conditions.js';
import { isNonEmptyString } from '../strings.js';
import type { StatCondition, TriggerCondition } from './conditions.js';
import { getTriggerConditionGroups, getTriggerConditions } from './model.js';

export interface ConditionEvaluationContext {
  visited: ReadonlySet<string>;
  currentLocationId: string | null;
  currentCharacterIds: readonly string[];
  statValues: Readonly<Record<string, StatValue>>;
  currentDateTime: string;
  ownedItemDefinitionIds: readonly string[];
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
}

export function doesTriggerInputMatch(
  trigger: Trigger,
  currentInteractionId: string | null,
): boolean {
  const hasInputs = trigger.inputInteractionIds.length > 0;
  const hasConditions = getTriggerConditions(trigger).length > 0;
  return hasInputs
    ? currentInteractionId !== null && trigger.inputInteractionIds.includes(currentInteractionId)
    : hasConditions || currentInteractionId === null;
}

export function conditionGroupsMatch(
  trigger: Trigger,
  context: ConditionEvaluationContext,
): boolean {
  return getTriggerConditionGroups(trigger).some(({ conditions }) =>
    conditionsMatch(conditions, context),
  );
}

export function conditionsMatch(
  conditions: readonly TriggerCondition[],
  context: ConditionEvaluationContext,
): boolean {
  return conditions.every((condition) => conditionMatches(condition, context));
}

export function conditionMatches(
  condition: TriggerCondition,
  context: ConditionEvaluationContext,
): boolean {
  if ('interactionId' in condition) {
    return condition.hasBeenVisited === context.visited.has(condition.interactionId);
  }
  if ('locationId' in condition) {
    return condition.isCurrentLocation === (context.currentLocationId === condition.locationId);
  }
  if ('characterId' in condition) {
    return condition.isPresent === context.currentCharacterIds.includes(condition.characterId);
  }
  if ('itemDefinitionId' in condition) {
    return (
      condition.isOwned === context.ownedItemDefinitionIds.includes(condition.itemDefinitionId)
    );
  }
  if ('temporal' in condition) {
    return temporalConditionMatches(condition, context.currentDateTime);
  }
  return statConditionMatches(condition, context);
}

function statConditionMatches(
  condition: StatCondition,
  context: ConditionEvaluationContext,
): boolean {
  const currentValue = getStatConditionValue(
    condition.statId,
    condition.itemId,
    context.statValues,
    context.itemStatValues,
  );
  const comparisonValue = getStatComparisonValue(condition, context);
  if (
    currentValue === undefined ||
    comparisonValue === undefined ||
    typeof currentValue !== typeof comparisonValue
  ) {
    return false;
  }
  return compareStatValues(condition.operator, currentValue, comparisonValue);
}

function getStatComparisonValue(
  condition: StatCondition,
  context: ConditionEvaluationContext,
): StatValue | undefined {
  if ('comparisonStatId' in condition && condition.comparisonStatId !== undefined) {
    return getStatConditionValue(
      condition.comparisonStatId,
      condition.comparisonItemId,
      context.statValues,
      context.itemStatValues,
    );
  }
  if ('expression' in condition && condition.expression !== undefined) {
    return evaluateConditionExpression(
      condition.expression,
      context.statValues,
      context.itemStatValues,
    );
  }
  return 'value' in condition ? condition.value : undefined;
}

function compareStatValues(
  operator: StatCondition['operator'],
  left: StatValue,
  right: StatValue,
): boolean {
  if (operator === 'eq') {
    return left === right;
  }
  if (operator === 'neq') {
    return left !== right;
  }
  if (typeof left !== 'number' || typeof right !== 'number') {
    return false;
  }
  switch (operator) {
    case 'lt':
      return left < right;
    case 'lte':
      return left <= right;
    case 'gt':
      return left > right;
    case 'gte':
      return left >= right;
    default:
      return false;
  }
}

function evaluateConditionExpression(
  expression: string,
  statValues: Readonly<Record<string, StatValue>>,
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
): StatValue | undefined {
  const values: Record<string, StatValue> = { ...statValues };
  for (const [itemId, itemValues] of Object.entries(itemStatValues)) {
    for (const [statId, value] of Object.entries(itemValues)) {
      values[`${statId}|${itemId}`] = value;
    }
  }
  const result = evaluateExpression(expression, values);
  return typeof result === 'number' || typeof result === 'boolean' || typeof result === 'string'
    ? result
    : undefined;
}

function getStatConditionValue(
  statId: string,
  itemId: string | undefined,
  statValues: Readonly<Record<string, StatValue>>,
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
): StatValue | undefined {
  return isNonEmptyString(itemId) && Object.hasOwn(itemStatValues, itemId)
    ? itemStatValues[itemId][statId]
    : statValues[statId];
}
