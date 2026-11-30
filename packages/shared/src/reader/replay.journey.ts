import {
  type Interaction,
  type ReaderProgressState,
  type StatValue,
  type Story,
  getStatValueType,
  isStatValueOfType,
} from '../model/index.js';
import { getJourneyDateTime } from '../time/index.js';
import {
  applyInteractionTimeStatChanges,
  getInitialStatValues,
  hasNonEmptyId,
  resolveEffectValue,
  applyEffect,
} from './replay.stats.js';
import { itemStatExpressionContext } from './replay.common.js';
import {
  getStatDefinitionForAssignment,
  applyInteractionItemEffects,
  applyInteractionItemStatChanges,
  getInitialItemStatValues,
} from './replay.items.js';

function replayJourneyStats(story: Story, journey: string[]) {
  return journey.reduce(
    (state, interactionId, journeyIndex) => {
      const interaction = story.interactions.find(({ id }) => id === interactionId);
      if (!interaction) {
        return state;
      }
      const ownedItemIds = applyInteractionItemEffects(
        story,
        state.ownedItemIds,
        interaction,
        journeyIndex,
      );
      const changes = applyInteractionVariableChanges(
        story,
        state.statValues,
        state.itemStatValues,
        interaction,
        ownedItemIds,
      );
      return {
        ownedItemIds,
        ...changes,
      };
    },
    {
      ownedItemIds: [] as string[],
      statValues: getInitialStatValues(story),
      itemStatValues: getInitialItemStatValues(story),
    },
  );
}

export function getJourneyStatValues(story: Story, journey: string[]): Record<string, StatValue> {
  return replayJourneyStats(story, journey).statValues;
}

export function getJourneyItemStatValues(
  story: Story,
  journey: string[],
): Record<string, Record<string, StatValue>> {
  return replayJourneyStats(story, journey).itemStatValues;
}

type ApplyInteractionVariableChangesArgs = [
  story: Story,
  values: Readonly<Record<string, StatValue>>,
  itemValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
  interaction: Interaction,
  ownedItemIds?: readonly string[],
];

/** Advance time for all variables, then apply effects in their authored order. */
export function applyInteractionVariableChanges(...args: ApplyInteractionVariableChangesArgs) {
  const [story, values, itemValues, interaction, ownedItemIds = []] = args;
  const statValues = applyInteractionTimeStatChanges(story, values, interaction);
  const itemStatValues = applyInteractionItemStatChanges(
    story,
    itemValues,
    { ...interaction, statEffects: [] },
    ownedItemIds,
  );
  for (const effect of interaction.statEffects ?? []) {
    applyInteractionVariableEffect({ story, statValues, itemStatValues }, effect);
  }
  return { statValues, itemStatValues };
}

interface VariableEffectContext {
  story: Story;
  statValues: Record<string, StatValue>;
  itemStatValues: Record<string, Record<string, StatValue>>;
}

function applyInteractionVariableEffect(
  context: VariableEffectContext,
  effect: NonNullable<Interaction['statEffects']>[number],
) {
  const { story, statValues, itemStatValues } = context;
  if (
    hasNonEmptyId(effect.itemId) &&
    !Object.prototype.hasOwnProperty.call(itemStatValues, effect.itemId)
  ) {
    return;
  }
  const target = hasNonEmptyId(effect.itemId) ? itemStatValues[effect.itemId] : statValues;
  const definition = getStatDefinitionForAssignment(story, effect.statId, effect.itemId);
  if (!definition) {
    return;
  }
  const value = resolveEffectValue(effect, itemStatExpressionContext(statValues, itemStatValues));
  if (value === undefined || !isStatValueOfType(value, getStatValueType(definition))) {
    return;
  }
  const changed = applyEffect(target[effect.statId], effect.operation, value);
  if (changed !== undefined) {
    target[effect.statId] = changed;
  }
}

export function getJourneyLocation(story: Story, journey: string[]): string | null {
  for (let index = journey.length - 1; index >= 0; index -= 1) {
    const interaction = story.interactions.find(({ id }) => id === journey[index]);
    const locationId = interaction?.locationId;
    if (locationId !== undefined && locationId !== null && locationId !== '') {
      return locationId;
    }
  }
  return null;
}

type BuildReaderProgressStateArgs = [
  story: Story,
  journeyInteractionIds: string[],
  _ownedItemIds?: string[],
  randomSeed?: string,
  stepStartedAt?: string[],
];

export function buildReaderProgressState(
  ...args: BuildReaderProgressStateArgs
): ReaderProgressState {
  const story = args[0];
  const journeyInteractionIds = args[1];
  const randomSeed = args[3] ?? `legacy-reader:${story.id}`;
  const stepStartedAt = args[4];
  const interactionIds = new Set(story.interactions.map(({ id }) => id));
  const journeyEntries = journeyInteractionIds
    .map((id, index) => ({ id, index }))
    .filter(({ id }) => interactionIds.has(id));
  const journey = journeyEntries.map(({ id }) => id);
  const variables = replayJourneyStats(story, journey);
  return {
    version: 4,
    randomSeed,
    ...(stepStartedAt
      ? {
          stepStartedAt: [
            stepStartedAt[0],
            ...journeyEntries.map(({ index }) => stepStartedAt[index + 1]),
          ].filter((value): value is string => typeof value === 'string'),
        }
      : {}),
    journeyInteractionIds: journey,
    currentInteractionId: journey.at(-1) ?? null,
    visitedInteractionIds: [...new Set(journey)],
    currentDateTime: getJourneyDateTime(story, journey),
    currentLocationId: getJourneyLocation(story, journey),
    statValues: variables.statValues,
    ownedItemIds: variables.ownedItemIds,
    itemStatValues: variables.itemStatValues,
  };
}
