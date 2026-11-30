import type { Story, TriggerCondition } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { getStatTargets, statTargetValueType } from './storyStats';

export type ConditionType = 'interaction' | 'location' | 'character' | 'stat' | 'item' | 'dateTime';
type ConditionFactory = (story: Story, interactionId: string) => TriggerCondition | undefined;

const conditionFactories: Record<ConditionType, ConditionFactory> = {
  interaction: createInteractionCondition,
  location: createLocationCondition,
  character: createCharacterCondition,
  stat: createStatCondition,
  item: createItemCondition,
  dateTime: () => ({ temporal: { weekdays: ['monday'] } }),
};

export function hasNonEmptyItemId(itemId: string | undefined): itemId is string {
  return typeof itemId === 'string' && itemId !== '';
}

export function createTriggerCondition(
  story: Story,
  currentInteractionId: string,
  type: ConditionType,
): TriggerCondition | undefined {
  return conditionFactories[type](story, currentInteractionId);
}

function createInteractionCondition(story: Story, currentInteractionId: string) {
  const candidate = story.interactions.find((item) => item.id !== currentInteractionId);
  return candidate ? { interactionId: candidate.id, hasBeenVisited: true } : undefined;
}

function createLocationCondition(story: Story) {
  const location = story.locations?.[0];
  return location ? { locationId: location.id, isCurrentLocation: true } : undefined;
}

function createCharacterCondition(story: Story) {
  const character = story.characters?.[0];
  return character ? { characterId: character.id, isPresent: true } : undefined;
}

function createStatCondition(story: Story) {
  const targets = getStatTargets(story);
  if (targets.length === 0) {
    return undefined;
  }
  const target = targets[0];
  return {
    statId: target.assignment.id,
    ...(hasNonEmptyItemId(target.itemId) ? { itemId: target.itemId } : {}),
    operator: statTargetValueType(target) === 'number' ? 'gte' : 'eq',
    value: target.assignment.initialValue,
  } satisfies TriggerCondition;
}

function createItemCondition(story: Story) {
  const definition = story.itemDefinitions?.[0];
  return definition ? { itemDefinitionId: definition.id, isOwned: true } : undefined;
}

export function conditionUnavailableReasons(
  story: Story,
  currentInteractionId: string,
  t: TFunction,
): Record<ConditionType, string | undefined> {
  return {
    interaction: unavailableReason(
      story.interactions.some(({ id }) => id !== currentInteractionId),
      t('triggerInspector.conditionUnavailable.interaction'),
    ),
    location: unavailableReason(
      (story.locations?.length ?? 0) > 0,
      t('triggerInspector.conditionUnavailable.location'),
    ),
    character: unavailableReason(
      (story.characters?.length ?? 0) > 0,
      t('triggerInspector.conditionUnavailable.character'),
    ),
    stat: unavailableReason(
      getStatTargets(story).length > 0,
      t('triggerInspector.conditionUnavailable.stat'),
    ),
    item: unavailableReason(
      (story.itemDefinitions?.length ?? 0) > 0,
      t('triggerInspector.conditionUnavailable.item'),
    ),
    dateTime: undefined,
  };
}

function unavailableReason(isAvailable: boolean, reason: string) {
  return isAvailable ? undefined : reason;
}
