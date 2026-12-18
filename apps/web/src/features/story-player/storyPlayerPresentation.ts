import type { TFunction } from 'i18next';
import {
  isNonEmptyString,
  type Interaction,
  type StatValue,
  type Story,
  type TriggerEvaluationContext,
  getTriggerConditionFailures,
  getTriggerConditionGroups,
  getTriggerConditions,
  getTriggerProbabilityFailures,
  getTriggerTimerFailures,
} from '@paralleax/shared';

import { describeTriggerCondition } from '../../triggerConditionPresentation';
import { getStatTargets, statTargetLabel } from '../../storyStats';
import {
  interactionLabelForAuthoring,
  interactionLabelForReader,
  type InteractionLabelAudience,
} from '../story/interactionTitlePresentation';

function getInteractionTitle(
  story: Story,
  interactionId: string,
  t: TFunction,
  audience: InteractionLabelAudience,
) {
  const interaction = story.interactions.find((item) => item.id === interactionId);
  return interaction
    ? audience === 'reader'
      ? interactionLabelForReader(interaction, t)
      : interactionLabelForAuthoring(interaction)
    : interactionId;
}

export interface UnavailableReasonContext {
  story: Story;
  interaction: Interaction;
  currentId: string | null;
  visited: string[];
  currentLocationId: string | null;
  currentCharacterIds: string[];
  statValues: Readonly<Record<string, StatValue>>;
  currentDateTime: string;
  ownedItemDefinitionIds: readonly string[];
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
  t: TFunction;
  audience?: InteractionLabelAudience;
  evaluationContext?: TriggerEvaluationContext;
}

export function getConditionSummary(
  story: Story,
  interaction: Interaction,
  context: {
    currentId: string | null;
    t: TFunction;
    audience?: InteractionLabelAudience;
  },
) {
  const { currentId, t, audience = 'author' } = context;
  const triggers = interaction.triggers.filter((trigger) =>
    isNonEmptyString(currentId)
      ? trigger.inputInteractionIds.includes(currentId) ||
        (trigger.inputInteractionIds.length === 0 && getTriggerConditions(trigger).length > 0)
      : trigger.inputInteractionIds.length === 0,
  );
  const variants = triggers.flatMap((trigger) =>
    getTriggerConditionGroups(trigger).map(({ conditions }) =>
      conditions.length === 0
        ? t('player.condition.noConditions')
        : conditions
            .map((condition) => describeTriggerCondition(story, condition, t, audience))
            .join(` ${t('player.condition.and')} `),
    ),
  );
  return variants.length > 1
    ? variants.join(` ${t('player.condition.or')} `)
    : (variants[0] ?? t('player.condition.noMatching'));
}

export function getUnavailableReason(context: UnavailableReasonContext) {
  const {
    story,
    interaction,
    currentId,
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
    evaluationContext,
    audience = 'author',
    t,
  } = context;
  const failures = getTriggerConditionFailures(
    interaction,
    currentId,
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  );
  if (failures.length === 0) {
    return evaluationContext ? getGateFailureReason(context, evaluationContext) : undefined;
  }
  return describeConditionFailure(story, failures[0].condition, {
    currentDateTime,
    t,
    audience,
  });
}

function getGateFailureReason(
  context: UnavailableReasonContext,
  evaluationContext: TriggerEvaluationContext,
): string | undefined {
  const probabilityFailures = getTriggerProbabilityFailures(
    context.interaction,
    context.currentId,
    context.visited,
    evaluationContext,
    context.currentLocationId,
    context.currentCharacterIds,
    context.statValues,
    context.currentDateTime,
    context.ownedItemDefinitionIds,
    context.itemStatValues,
  );
  if (probabilityFailures.length > 0) {
    return context.t('player.requirement.probabilityFailed', {
      probability: probabilityFailures[0].appearanceProbability,
      roll: probabilityFailures[0].roll.toFixed(2),
    });
  }
  const timerFailures = getTriggerTimerFailures(
    context.interaction,
    context.currentId,
    context.visited,
    evaluationContext,
    context.currentLocationId,
    context.currentCharacterIds,
    context.statValues,
    context.currentDateTime,
    context.ownedItemDefinitionIds,
    context.itemStatValues,
  );
  return timerFailures.length > 0
    ? context.t('player.requirement.timerExpired', { count: timerFailures[0].timerSeconds })
    : undefined;
}

function describeConditionFailure(
  story: Story,
  firstFailure: ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
  context: {
    currentDateTime: string;
    t: TFunction;
    audience: InteractionLabelAudience;
  },
): string {
  const { currentDateTime, t, audience } = context;
  if ('locationId' in firstFailure) {
    return describeLocationFailure(story, firstFailure, t);
  }
  if ('interactionId' in firstFailure) {
    return describeInteractionFailure(story, firstFailure, t, audience);
  }
  if ('statId' in firstFailure) {
    return describeStatFailure(story, firstFailure, t);
  }
  if ('itemDefinitionId' in firstFailure) {
    return describeItemFailure(story, firstFailure, t);
  }
  if ('temporal' in firstFailure) {
    return t('player.requirement.temporal', {
      time: currentDateTime.replace('T', ' '),
    });
  }
  const name =
    story.characters?.find((character) => character.id === firstFailure.characterId)?.name ??
    firstFailure.characterId;
  return t(firstFailure.isPresent ? 'player.requirement.present' : 'player.requirement.absent', {
    name,
  });
}

function describeLocationFailure(
  story: Story,
  condition: Extract<
    ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
    { locationId: string }
  >,
  t: TFunction,
): string {
  const name =
    story.locations?.find((location) => location.id === condition.locationId)?.name ??
    condition.locationId;
  return t(
    condition.isCurrentLocation
      ? 'player.requirement.locationIs'
      : 'player.requirement.locationIsNot',
    { name },
  );
}

function describeInteractionFailure(
  story: Story,
  condition: Extract<
    ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
    { interactionId: string }
  >,
  t: TFunction,
  audience: InteractionLabelAudience,
): string {
  const title = getInteractionTitle(story, condition.interactionId, t, audience);
  return t(
    condition.hasBeenVisited ? 'player.requirement.visited' : 'player.requirement.notVisited',
    { title },
  );
}

function describeStatFailure(
  story: Story,
  condition: Extract<
    ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
    { statId: string }
  >,
  t: TFunction,
): string {
  const target = getStatTargets(story).find(
    (candidate) =>
      candidate.assignment.id === condition.statId && candidate.itemId === condition.itemId,
  );
  return t('player.requirement.stat', {
    label: target ? statTargetLabel(target, t('attributes.owner.story')) : condition.statId,
    operator: t(`player.requirement.operator.${condition.operator}`),
    value: getStatComparisonValue(story, condition, t),
  });
}

function getStatComparisonValue(
  story: Story,
  condition: Extract<
    ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
    { statId: string }
  >,
  t: TFunction,
): string | StatValue | undefined {
  if (!('comparisonStatId' in condition)) {
    return condition.value;
  }
  const comparisonTarget = getStatTargets(story).find(
    (candidate) =>
      candidate.assignment.id === condition.comparisonStatId &&
      candidate.itemId === condition.comparisonItemId,
  );
  return comparisonTarget
    ? statTargetLabel(comparisonTarget, t('attributes.owner.story'))
    : condition.comparisonStatId;
}

function describeItemFailure(
  story: Story,
  condition: Extract<
    ReturnType<typeof getTriggerConditionFailures>[number]['condition'],
    { itemDefinitionId: string }
  >,
  t: TFunction,
): string {
  const name =
    story.itemDefinitions?.find(({ id }) => id === condition.itemDefinitionId)?.name ??
    condition.itemDefinitionId;
  return t(condition.isOwned ? 'player.requirement.owns' : 'player.requirement.doesNotOwn', {
    name,
  });
}
