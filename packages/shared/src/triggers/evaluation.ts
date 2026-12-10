import type { Interaction } from '../model/interactions.js';
import type { StatValue } from '../model/stats.js';
import type { Story } from '../model/stories.js';
import type { Trigger } from '../model/triggers.js';
import { DEFAULT_STORY_DATE_TIME } from '../time/calendar.js';
import type {
  TriggerCondition,
  TriggerConditionFailure,
  TriggerProbabilityFailure,
} from './conditions.js';
import {
  getTriggerProbabilityResult,
  type TriggerProbabilityContext,
} from './evaluation.probability.js';
import { getTriggerTimerResult } from './evaluation.timers.js';
export { deterministicTriggerRoll, getTriggerProbabilityResult } from './evaluation.probability.js';
export type {
  TriggerProbabilityContext,
  TriggerProbabilityResult,
} from './evaluation.probability.js';
import {
  doesTriggerInputMatch,
  type ConditionEvaluationContext,
  conditionGroupsMatch,
  conditionMatches,
  conditionsMatch,
} from './evaluation.conditions.js';
import { getInteractionTimerState, getTriggerTimerFailures } from './evaluation.timer-state.js';
export { getTriggerTimerResult } from './evaluation.timers.js';
export type { TriggerTimerResult } from './evaluation.timers.js';
import { getTriggerConditionGroups } from './model.js';

export { doesTriggerInputMatch, getInteractionTimerState, getTriggerTimerFailures };

export interface TriggerEvaluationContext extends TriggerProbabilityContext {
  elapsedTimeMs?: number;
}

type EvaluationStateArgs = [
  currentLocationId?: string | null,
  currentCharacterIds?: readonly string[],
  statValues?: Readonly<Record<string, StatValue>>,
  currentDateTime?: string,
  ownedItemDefinitionIds?: readonly string[],
  itemStatValues?: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
];

type TriggerEligibleArgs = [
  trigger: Trigger,
  currentInteractionId: string | null,
  visited: Set<string>,
  ...state: EvaluationStateArgs,
  evaluationContext?: TriggerEvaluationContext,
];

type TriggerConditionGroupArgs = [
  trigger: Trigger,
  visited: ReadonlySet<string>,
  ...state: EvaluationStateArgs,
];

type ConditionsMatchArgs = [
  conditions: readonly TriggerCondition[],
  visited: ReadonlySet<string>,
  ...state: EvaluationStateArgs,
];

type AvailableInteractionsArgs = [
  story: Story,
  currentInteractionId: string | null,
  visitedIds: string[],
  ...state: EvaluationStateArgs,
  evaluationContext?: TriggerEvaluationContext,
];

type TriggerConditionFailuresArgs = [
  interaction: Interaction,
  currentInteractionId: string | null,
  visitedIds: string[],
  ...state: EvaluationStateArgs,
];

type TriggerProbabilityFailuresArgs = [
  interaction: Interaction,
  currentInteractionId: string | null,
  visitedIds: string[],
  probabilityContext: TriggerProbabilityContext,
  ...state: EvaluationStateArgs,
];

export function isTriggerEligible(...args: TriggerEligibleArgs): boolean {
  const [
    trigger,
    currentInteractionId,
    visited,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
    evaluationContext = { randomSeed: 'legacy-reader', step: visited.size },
  ] = args;
  return triggerPassesEligibility({
    trigger,
    currentInteractionId,
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
    evaluationContext,
  });
}

type TriggerEligibilityOptions = {
  trigger: Trigger;
  currentInteractionId: string | null;
  visited: ReadonlySet<string>;
  currentLocationId: string | null;
  currentCharacterIds: readonly string[];
  statValues: Readonly<Record<string, StatValue>>;
  currentDateTime: string;
  ownedItemDefinitionIds: readonly string[];
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
  evaluationContext: TriggerEvaluationContext;
};

function triggerPassesEligibility({
  trigger,
  currentInteractionId,
  visited,
  currentLocationId,
  currentCharacterIds,
  statValues,
  currentDateTime,
  ownedItemDefinitionIds,
  itemStatValues,
  evaluationContext,
}: TriggerEligibilityOptions): boolean {
  const timer = getTriggerTimerResult(trigger, evaluationContext.elapsedTimeMs);
  return (
    doesTriggerInputMatch(trigger, currentInteractionId) &&
    doTriggerConditionGroupsMatch(
      trigger,
      visited,
      currentLocationId,
      currentCharacterIds,
      statValues,
      currentDateTime,
      ownedItemDefinitionIds,
      itemStatValues,
    ) &&
    getTriggerProbabilityResult(trigger, evaluationContext).succeeds &&
    timer?.expired !== true
  );
}

export function doTriggerConditionGroupsMatch(...args: TriggerConditionGroupArgs): boolean {
  const [
    trigger,
    visited,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  return conditionGroupsMatch(trigger, {
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  });
}

/** Evaluates an AND group using the same semantics as Trigger conditions. */
export function doConditionsMatch(...args: ConditionsMatchArgs): boolean {
  const [
    conditions,
    visited,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  return conditionsMatch(conditions, {
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  });
}

export function getAvailableInteractions(...args: AvailableInteractionsArgs): Interaction[] {
  const [
    story,
    currentInteractionId,
    visitedIds,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = story.startDateTime ?? DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
    evaluationContext = { randomSeed: `legacy-reader:${story.id}`, step: visitedIds.length },
  ] = args;
  const visited = new Set(visitedIds);
  return story.interactions.filter((interaction) =>
    interaction.triggers.some((trigger) =>
      isTriggerEligible(
        trigger,
        currentInteractionId,
        visited,
        currentLocationId,
        currentCharacterIds,
        statValues,
        currentDateTime,
        ownedItemDefinitionIds,
        itemStatValues,
        evaluationContext,
      ),
    ),
  );
}

export function getInputReachableInteractions(
  story: Story,
  currentInteractionId: string | null,
): Interaction[] {
  return story.interactions.filter((interaction) =>
    interaction.triggers.some((trigger) => doesTriggerInputMatch(trigger, currentInteractionId)),
  );
}

export function getTriggerConditionFailures(
  ...args: TriggerConditionFailuresArgs
): TriggerConditionFailure[] {
  const [
    interaction,
    currentInteractionId,
    visitedIds,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  const visited = new Set(visitedIds);
  const context: ConditionEvaluationContext = {
    visited,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  };
  const inputMatchingTriggers = interaction.triggers.filter((trigger) =>
    doesTriggerInputMatch(trigger, currentInteractionId),
  );

  if (inputMatchingTriggers.some((trigger) => conditionGroupsMatch(trigger, context))) {
    return [];
  }

  return inputMatchingTriggers.flatMap((trigger) =>
    getTriggerConditionGroups(trigger).flatMap((group) =>
      group.conditions
        .filter((condition) => !conditionMatches(condition, context))
        .map((condition) => ({
          triggerId: trigger.id,
          conditionGroupId: group.id,
          condition,
        })),
    ),
  );
}

export function getTriggerProbabilityFailures(
  ...args: TriggerProbabilityFailuresArgs
): TriggerProbabilityFailure[] {
  const [
    interaction,
    currentInteractionId,
    visitedIds,
    probabilityContext,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  const visited = new Set(visitedIds);
  const results = interaction.triggers.flatMap((trigger) => {
    if (
      !doesTriggerInputMatch(trigger, currentInteractionId) ||
      !doTriggerConditionGroupsMatch(
        trigger,
        visited,
        currentLocationId,
        currentCharacterIds,
        statValues,
        currentDateTime,
        ownedItemDefinitionIds,
        itemStatValues,
      )
    ) {
      return [];
    }
    return [{ trigger, result: getTriggerProbabilityResult(trigger, probabilityContext) }];
  });
  if (results.some(({ result }) => result.succeeds)) {
    return [];
  }
  return results.map(({ trigger, result }) => ({
    triggerId: trigger.id,
    appearanceProbability: result.appearanceProbability,
    roll: result.roll,
  }));
}
