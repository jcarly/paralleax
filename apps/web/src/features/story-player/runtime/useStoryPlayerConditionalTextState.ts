import { useMemo } from 'react';
import { doConditionsMatch, type Interaction, type Story } from '@paralleax/shared';
import { getConditionSummary, getUnavailableReason } from '../storyPlayerPresentation';
import { describeTriggerCondition } from '../../../triggerConditionPresentation';
import type {
  useCurrentStoryInteraction,
  useStoryPlayerTriggerContext,
} from './useStoryPlayerContext';
import type { useStoryPlayerBaseState } from './useStoryPlayerBaseState';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type ConditionalTextBlock = NonNullable<Interaction['conditionalTextBlocks']>[number];

export function useStoryPlayerConditionalTextState({
  story,
  current,
  base,
  availableChoiceIds,
  ownedItemDefinitionIds,
  triggerEvaluationContext,
}: {
  story: Story | undefined;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  base: PlayerBaseState;
  availableChoiceIds: ReadonlySet<string>;
  ownedItemDefinitionIds: string[];
  triggerEvaluationContext: ReturnType<
    typeof useStoryPlayerTriggerContext
  >['triggerEvaluationContext'];
}) {
  const conditionalTextState = useMemo(
    () =>
      buildInteractionConditionalTextState({
        story,
        current,
        base,
        availableChoiceIds,
        ownedItemDefinitionIds,
        triggerEvaluationContext,
      }),
    [story, current, base, availableChoiceIds, ownedItemDefinitionIds, triggerEvaluationContext],
  );
  const conditionalTextBlockState = useMemo(
    () => buildConditionalTextBlockState({ story, current, base, ownedItemDefinitionIds }),
    [story, current, base, ownedItemDefinitionIds],
  );
  return { conditionalTextState, conditionalTextBlockState };
}

function buildInteractionConditionalTextState({
  story,
  current,
  base,
  availableChoiceIds,
  ownedItemDefinitionIds,
  triggerEvaluationContext,
}: {
  story: Story | undefined;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  base: PlayerBaseState;
  availableChoiceIds: ReadonlySet<string>;
  ownedItemDefinitionIds: string[];
  triggerEvaluationContext: ReturnType<
    typeof useStoryPlayerTriggerContext
  >['triggerEvaluationContext'];
}) {
  if (!story || !current) {
    return {};
  }
  return Object.fromEntries(
    story.interactions.map((interaction) => [
      interaction.id,
      getInteractionConditionalTextState({
        story,
        interaction,
        current,
        base,
        availableChoiceIds,
        ownedItemDefinitionIds,
        triggerEvaluationContext,
      }),
    ]),
  );
}

function getInteractionConditionalTextState({
  story,
  interaction,
  current,
  base,
  availableChoiceIds,
  ownedItemDefinitionIds,
  triggerEvaluationContext,
}: {
  story: Story;
  interaction: Story['interactions'][number];
  current: NonNullable<ReturnType<typeof useCurrentStoryInteraction>>;
  base: PlayerBaseState;
  availableChoiceIds: ReadonlySet<string>;
  ownedItemDefinitionIds: string[];
  triggerEvaluationContext: ReturnType<
    typeof useStoryPlayerTriggerContext
  >['triggerEvaluationContext'];
}) {
  const connected = interaction.triggers.some((trigger) =>
    trigger.inputInteractionIds.includes(current.id),
  );
  const available = connected && availableChoiceIds.has(interaction.id);
  const reason = getInteractionReason({
    story,
    interaction,
    current,
    connected,
    available,
    base,
    ownedItemDefinitionIds,
    triggerEvaluationContext,
  });
  return { visible: base.isSimulationMode || available, available, reason };
}

function getInteractionReason({
  story,
  interaction,
  current,
  connected,
  available,
  base,
  ownedItemDefinitionIds,
  triggerEvaluationContext,
}: {
  story: Story;
  interaction: Story['interactions'][number];
  current: NonNullable<ReturnType<typeof useCurrentStoryInteraction>>;
  connected: boolean;
  available: boolean;
  base: PlayerBaseState;
  ownedItemDefinitionIds: string[];
  triggerEvaluationContext: ReturnType<
    typeof useStoryPlayerTriggerContext
  >['triggerEvaluationContext'];
}) {
  if (!connected) {
    return base.t('player.disconnectedTarget');
  }
  if (available) {
    return getConditionSummary(story, interaction, {
      currentId: current.id,
      t: base.t,
      audience: base.isSimulationMode ? 'author' : 'reader',
    });
  }
  return getUnavailableReason({
    story,
    interaction,
    currentId: current.id,
    visited: base.visited,
    currentLocationId: base.currentLocationId,
    currentCharacterIds: current.characterIds ?? [],
    statValues: base.statValues,
    currentDateTime: base.currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues: base.itemStatValues,
    t: base.t,
    audience: base.isSimulationMode ? 'author' : 'reader',
    evaluationContext: triggerEvaluationContext,
  });
}

function buildConditionalTextBlockState({
  story,
  current,
  base,
  ownedItemDefinitionIds,
}: {
  story: Story | undefined;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  base: PlayerBaseState;
  ownedItemDefinitionIds: string[];
}) {
  if (!story || !current) {
    return {};
  }
  const visitedIds = new Set(base.visited);
  return Object.fromEntries(
    (current.conditionalTextBlocks ?? []).map((block) => [
      block.id,
      getConditionalTextBlockState({
        story,
        block,
        current,
        base,
        visitedIds,
        ownedItemDefinitionIds,
      }),
    ]),
  );
}

function getConditionalTextBlockState({
  story,
  block,
  current,
  base,
  visitedIds,
  ownedItemDefinitionIds,
}: {
  story: Story;
  block: ConditionalTextBlock;
  current: NonNullable<ReturnType<typeof useCurrentStoryInteraction>>;
  base: PlayerBaseState;
  visitedIds: Set<string>;
  ownedItemDefinitionIds: string[];
}) {
  const available = doConditionsMatch(
    block.conditions,
    visitedIds,
    base.currentLocationId,
    current.characterIds ?? [],
    base.statValues,
    base.currentDateTime,
    ownedItemDefinitionIds,
    base.itemStatValues,
  );
  return {
    visible: base.isSimulationMode || available,
    available,
    reason: block.conditions
      .map((condition) =>
        describeTriggerCondition(
          story,
          condition,
          base.t,
          base.isSimulationMode ? 'author' : 'reader',
        ),
      )
      .join(` ${base.t('player.condition.and')} `),
  };
}
