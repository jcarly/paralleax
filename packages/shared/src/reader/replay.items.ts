import {
  type Interaction,
  type StatAssignment,
  type StatDefinition,
  type StatValue,
  type Story,
  getStatValueType,
} from '../model/index.js';
import { getStructurallyPlacedItemInstances } from '../items/index.js';
import {
  getNonItemStatAssignments,
  getStatDefinitions,
  hasNonEmptyId,
  hasUsableDuration,
  initialValuesForAssignments,
  resolveEffectValue,
  applyEffect,
} from './replay.stats.js';
import { itemStatExpressionContext } from './replay.common.js';

export function getItemStatAssignments(story: Story, itemId: string): StatAssignment[] {
  const itemDefinitionId = getItemDefinitionIdForInstance(story, itemId);
  return (
    (story.itemDefinitions ?? []).find((definition) => definition.id === itemDefinitionId)?.stats ??
    []
  );
}

export function getStatDefinitionForAssignment(
  story: Story,
  statId: string,
  itemId?: string,
): StatDefinition | undefined {
  const assignment = hasNonEmptyId(itemId)
    ? getItemStatAssignments(story, itemId).find(({ id }) => id === statId)
    : getNonItemStatAssignments(story).find(({ id }) => id === statId);
  return getStatDefinitions(story).get(assignment?.statDefinitionId ?? '');
}

export function applyInteractionItemEffects(
  story: Story,
  ownedItemIds: readonly string[],
  interaction: Interaction,
  journeyIndex = 0,
): string[] {
  const next = [...ownedItemIds];
  for (const [effectIndex, effect] of (interaction.itemEffects ?? []).entries()) {
    if (hasNonEmptyId(effect.itemDefinitionId)) {
      applyDefinitionItemEffect({ story, next, journeyIndex, effectIndex }, effect);
      continue;
    }
    applyInstanceItemEffect(next, effect);
  }
  return next;
}

interface DefinitionItemEffectContext {
  story: Story;
  next: string[];
  journeyIndex: number;
  effectIndex: number;
}

function applyDefinitionItemEffect(
  context: DefinitionItemEffectContext,
  effect: NonNullable<Interaction['itemEffects']>[number],
) {
  const { story, next, journeyIndex, effectIndex } = context;
  if (!hasNonEmptyId(effect.itemDefinitionId)) {
    return;
  }
  if (effect.operation === 'obtain') {
    next.push(
      `runtime-item:${journeyIndex}:${effectIndex}:${encodeURIComponent(
        effect.characterId ?? '',
      )}:${encodeURIComponent(effect.itemDefinitionId)}`,
    );
    return;
  }
  const index = next.findIndex(
    (itemId) =>
      getItemDefinitionIdForInstance(story, itemId) === effect.itemDefinitionId &&
      (!hasNonEmptyId(effect.characterId) ||
        getItemOwnerIdForInstance(story, itemId) === effect.characterId),
  );
  if (index !== -1) {
    next.splice(index, 1);
  }
}

function applyInstanceItemEffect(
  next: string[],
  effect: NonNullable<Interaction['itemEffects']>[number],
) {
  if (!hasNonEmptyId(effect.itemId)) {
    return;
  }
  const index = next.indexOf(effect.itemId);
  if (effect.operation === 'obtain' && index === -1) {
    next.push(effect.itemId);
  }
  if (effect.operation === 'lose' && index !== -1) {
    next.splice(index, 1);
  }
}

export function getJourneyOwnedItemIds(story: Story, journey: string[]): string[] {
  return journey.reduce((ownedItemIds, interactionId, journeyIndex) => {
    const interaction = story.interactions.find(({ id }) => id === interactionId);
    return interaction
      ? applyInteractionItemEffects(story, ownedItemIds, interaction, journeyIndex)
      : ownedItemIds;
  }, [] as string[]);
}

export function getItemDefinitionIdForInstance(story: Story, itemId: string): string | undefined {
  const authored = getStructurallyPlacedItemInstances(story).find(({ item }) => item.id === itemId);
  if (authored) {
    return authored.item.itemDefinitionId;
  }
  const ownedRuntimeMatch = /^runtime-item:\d+:\d+:[^:]*:(.+)$/.exec(itemId);
  if (ownedRuntimeMatch) {
    return decodeURIComponent(ownedRuntimeMatch[1]);
  }
  const legacyRuntimeMatch = /^runtime-item:\d+:\d+:(.+)$/.exec(itemId);
  return legacyRuntimeMatch ? decodeURIComponent(legacyRuntimeMatch[1]) : undefined;
}

export function getItemOwnerIdForInstance(story: Story, itemId: string): string | undefined {
  const authored = getStructurallyPlacedItemInstances(story).find(({ item }) => item.id === itemId);
  if (authored) {
    return authored.ownerId;
  }
  const match = /^runtime-item:\d+:\d+:([^:]*):/.exec(itemId);
  const ownerId = match?.[1];
  return hasNonEmptyId(ownerId) ? decodeURIComponent(ownerId) : undefined;
}

export function getJourneyOwnedItemDefinitionIds(story: Story, journey: string[]): string[] {
  return getJourneyOwnedItemIds(story, journey).flatMap((itemId) => {
    const definitionId = getItemDefinitionIdForInstance(story, itemId);
    return hasNonEmptyId(definitionId) ? [definitionId] : [];
  });
}

function cloneItemStatValues(
  values: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
): Record<string, Record<string, StatValue>> {
  return Object.fromEntries(
    Object.entries(values).map(([itemId, stats]) => [itemId, { ...stats }]),
  );
}

export function getInitialItemStatValues(story: Story): Record<string, Record<string, StatValue>> {
  const definitions = getStatDefinitions(story);
  return Object.fromEntries(
    getStructurallyPlacedItemInstances(story).map(({ item }) => [
      item.id,
      initialValuesForAssignments(definitions, getItemStatAssignments(story, item.id)),
    ]),
  );
}

function ensureItemStatValues(
  story: Story,
  definitions: ReadonlyMap<string, StatDefinition>,
  values: Record<string, Record<string, StatValue>>,
  itemId: string,
): void {
  values[itemId] ??= initialValuesForAssignments(
    definitions,
    getItemStatAssignments(story, itemId),
  );
}

function advanceItemStatValuesForDuration(
  story: Story,
  definitions: ReadonlyMap<string, StatDefinition>,
  values: Record<string, Record<string, StatValue>>,
  durationMinutes: number,
): void {
  for (const [itemId, itemValues] of Object.entries(values)) {
    for (const assignment of getItemStatAssignments(story, itemId)) {
      advanceItemStatAssignment(definitions, itemValues, assignment, durationMinutes);
    }
  }
}

function advanceItemStatAssignment(
  definitions: ReadonlyMap<string, StatDefinition>,
  itemValues: Record<string, StatValue>,
  assignment: StatAssignment,
  durationMinutes: number,
): void {
  const definition = definitions.get(assignment.statDefinitionId);
  const currentValue = itemValues[assignment.id];
  if (
    !definition ||
    getStatValueType(definition) !== 'number' ||
    typeof currentValue !== 'number' ||
    definition.changePerHour === undefined ||
    definition.changePerHour === 0 ||
    Number.isNaN(definition.changePerHour)
  ) {
    return;
  }
  itemValues[assignment.id] = currentValue + (definition.changePerHour * durationMinutes) / 60;
}

type ApplyInteractionItemStatChangesArgs = [
  story: Story,
  values: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
  interaction: Interaction,
  ownedItemIds?: readonly string[],
  statValues?: Readonly<Record<string, StatValue | undefined>>,
];

export function applyInteractionItemStatChanges(
  ...args: ApplyInteractionItemStatChangesArgs
): Record<string, Record<string, StatValue>> {
  const [story, values, interaction, ownedItemIds = [], statValues = {}] = args;
  const next = cloneItemStatValues(values);
  const definitions = getStatDefinitions(story);

  for (const itemId of ownedItemIds) {
    ensureItemStatValues(story, definitions, next, itemId);
  }

  if (hasUsableDuration(interaction.durationMinutes)) {
    advanceItemStatValuesForDuration(story, definitions, next, interaction.durationMinutes);
  }

  for (const effect of interaction.statEffects ?? []) {
    if (!hasNonEmptyId(effect.itemId)) {
      continue;
    }
    ensureItemStatValues(story, definitions, next, effect.itemId);
    const expressionContext = itemStatExpressionContext(statValues, next);
    const resolvedValue = resolveEffectValue(effect, expressionContext);
    const changed = applyEffect(
      next[effect.itemId][effect.statId],
      effect.operation,
      resolvedValue,
    );
    if (changed !== undefined) {
      next[effect.itemId][effect.statId] = changed;
    }
  }
  return next;
}
