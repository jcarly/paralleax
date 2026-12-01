import {
  type Interaction,
  type StatAssignment,
  type StatDefinition,
  type StatValue,
  type Story,
  getStatValueType,
  isStatValueOfType,
} from '../model/index.js';
import { evaluateExpression } from '../expressions/index.js';
import { itemStatExpressionContext } from './replay.common.js';

export function getNonItemStatAssignments(story: Story): StatAssignment[] {
  return [
    ...(story.stats ?? []),
    ...(story.characters ?? []).flatMap((character) => character.stats ?? []),
    ...(story.locations ?? []).flatMap((location) => location.stats ?? []),
  ];
}

export function getStatDefinitions(story: Story): Map<string, StatDefinition> {
  return new Map((story.statDefinitions ?? []).map((definition) => [definition.id, definition]));
}

export function initialValuesForAssignments(
  definitions: ReadonlyMap<string, StatDefinition>,
  assignments: readonly StatAssignment[],
): Record<string, StatValue> {
  return Object.fromEntries(
    assignments.flatMap((assignment) => {
      const definition = definitions.get(assignment.statDefinitionId);
      return definition && isStatValueOfType(assignment.initialValue, getStatValueType(definition))
        ? [[assignment.id, assignment.initialValue]]
        : [];
    }),
  );
}

export function resolveEffectValue(
  effect: { operation: 'add' | 'set'; value?: StatValue; expression?: string },
  values: Readonly<Record<string, StatValue | undefined>>,
): StatValue | undefined {
  if (effect.expression !== undefined) {
    const result = evaluateExpression(effect.expression, values);
    if (typeof result === 'object') {
      return undefined;
    }
    return result;
  }
  return effect.value;
}

export function applyEffect(
  currentValue: StatValue | undefined,
  operation: 'add' | 'set',
  value: StatValue | undefined,
) {
  if (!isCompatibleEffectValue(currentValue, value)) {
    return currentValue;
  }
  if (operation === 'set') {
    return value;
  }
  if (typeof currentValue !== 'number' || typeof value !== 'number') {
    return currentValue;
  }
  const sum = currentValue + value;
  return Number.isFinite(sum) ? sum : currentValue;
}

function isCompatibleEffectValue(
  currentValue: StatValue | undefined,
  value: StatValue | undefined,
): value is StatValue {
  return (
    value !== undefined &&
    (typeof value !== 'number' || Number.isFinite(value)) &&
    (currentValue === undefined || typeof currentValue === typeof value)
  );
}

export function hasNonEmptyId(value: string | undefined): value is string {
  return value !== undefined && value !== '';
}

export function hasUsableDuration(value: number | undefined): value is number {
  return value !== undefined && value !== 0 && !Number.isNaN(value);
}

export function getInitialStatValues(story: Story): Record<string, StatValue> {
  return initialValuesForAssignments(getStatDefinitions(story), getNonItemStatAssignments(story));
}

export function applyInteractionStatEffects(
  values: Readonly<Record<string, StatValue>>,
  interaction: Interaction,
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>> = {},
): Record<string, StatValue> {
  const next = { ...values };
  for (const effect of interaction.statEffects ?? []) {
    if (hasNonEmptyId(effect.itemId)) {
      continue;
    }
    const expressionContext = itemStatExpressionContext(next, itemStatValues);
    const resolvedValue = resolveEffectValue(effect, expressionContext);
    const changed = applyEffect(next[effect.statId], effect.operation, resolvedValue);
    if (changed !== undefined) {
      next[effect.statId] = changed;
    }
  }
  return next;
}

export function applyInteractionTimeStatChanges(
  story: Story,
  values: Readonly<Record<string, StatValue>>,
  interaction: Interaction,
): Record<string, StatValue> {
  if (!hasUsableDuration(interaction.durationMinutes)) {
    return { ...values };
  }
  const definitions = getStatDefinitions(story);
  const next = { ...values };
  for (const assignment of getNonItemStatAssignments(story)) {
    const definition = definitions.get(assignment.statDefinitionId);
    const currentValue = next[assignment.id];
    if (
      definition &&
      getStatValueType(definition) === 'number' &&
      typeof currentValue === 'number' &&
      definition.changePerHour !== undefined &&
      definition.changePerHour !== 0 &&
      !Number.isNaN(definition.changePerHour)
    ) {
      next[assignment.id] =
        currentValue + (definition.changePerHour * interaction.durationMinutes) / 60;
    }
  }
  return next;
}

export function applyInteractionStatChanges(
  story: Story,
  values: Readonly<Record<string, StatValue>>,
  interaction: Interaction,
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>> = {},
): Record<string, StatValue> {
  return applyInteractionStatEffects(
    applyInteractionTimeStatChanges(story, values, interaction),
    interaction,
    itemStatValues,
  );
}
