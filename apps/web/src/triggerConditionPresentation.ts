import type { Story, TriggerCondition } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import {
  interactionLabelForAuthoring,
  interactionLabelForReader,
  type InteractionLabelAudience,
} from './features/story/interactionTitlePresentation';
import { getStatTargets, statTargetLabel } from './storyStats';

export function describeTriggerCondition(
  story: Story,
  condition: TriggerCondition,
  t: TFunction,
  audience: InteractionLabelAudience = 'author',
): string {
  if ('interactionId' in condition) {
    return describeInteractionCondition(story, condition, t, audience);
  }
  if ('locationId' in condition) {
    return describeLocationCondition(story, condition, t);
  }
  if ('characterId' in condition) {
    return describeCharacterCondition(story, condition, t);
  }
  if ('itemDefinitionId' in condition) {
    return describeItemCondition(story, condition, t);
  }
  if ('statId' in condition) {
    return describeStatCondition(story, condition, t);
  }
  return t('player.condition.temporal');
}

function describeInteractionCondition(
  story: Story,
  condition: Extract<TriggerCondition, { interactionId: string }>,
  t: TFunction,
  audience: InteractionLabelAudience,
) {
  const interaction = story.interactions.find(({ id }) => id === condition.interactionId);
  return t(condition.hasBeenVisited ? 'player.condition.visited' : 'player.condition.notVisited', {
    title: interaction
      ? audience === 'reader'
        ? interactionLabelForReader(interaction, t)
        : interactionLabelForAuthoring(interaction)
      : condition.interactionId,
  });
}

function describeLocationCondition(
  story: Story,
  condition: Extract<TriggerCondition, { locationId: string }>,
  t: TFunction,
) {
  const name = story.locations?.find(({ id }) => id === condition.locationId)?.name;
  return t(
    condition.isCurrentLocation ? 'player.condition.locationIs' : 'player.condition.locationIsNot',
    { name: name ?? condition.locationId },
  );
}

function describeCharacterCondition(
  story: Story,
  condition: Extract<TriggerCondition, { characterId: string }>,
  t: TFunction,
) {
  const name = story.characters?.find(({ id }) => id === condition.characterId)?.name;
  return t(condition.isPresent ? 'player.condition.present' : 'player.condition.absent', {
    name: name ?? condition.characterId,
  });
}

function describeItemCondition(
  story: Story,
  condition: Extract<TriggerCondition, { itemDefinitionId: string }>,
  t: TFunction,
) {
  const name = story.itemDefinitions?.find(({ id }) => id === condition.itemDefinitionId)?.name;
  return t(condition.isOwned ? 'player.condition.owns' : 'player.condition.doesNotOwn', {
    name: name ?? condition.itemDefinitionId,
  });
}

function describeStatCondition(
  story: Story,
  condition: Extract<TriggerCondition, { statId: string }>,
  t: TFunction,
) {
  const targets = getStatTargets(story);
  const target = targets.find(
    (candidate) =>
      candidate.assignment.id === condition.statId && candidate.itemId === condition.itemId,
  );
  const comparisonTarget =
    'comparisonStatId' in condition
      ? targets.find(
          (candidate) =>
            candidate.assignment.id === condition.comparisonStatId &&
            candidate.itemId === condition.comparisonItemId,
        )
      : undefined;
  return t('player.condition.stat', {
    label: target ? statTargetLabel(target, t('attributes.owner.story')) : condition.statId,
    operator: t(`player.condition.operator.${condition.operator}`),
    value: getStatComparisonValue(condition, comparisonTarget, t),
  });
}

function getStatComparisonValue(
  condition: Extract<TriggerCondition, { statId: string }>,
  comparisonTarget: ReturnType<typeof getStatTargets>[number] | undefined,
  t: TFunction,
) {
  if (!('comparisonStatId' in condition)) {
    return condition.value;
  }
  return comparisonTarget
    ? statTargetLabel(comparisonTarget, t('attributes.owner.story'))
    : condition.comparisonStatId;
}
