import type { Interaction } from '../model/interactions.js';
import type { StatValue } from '../model/stats.js';
import { DEFAULT_STORY_DATE_TIME } from '../time/calendar.js';
import type { TriggerTimerFailure } from './conditions.js';
import {
  conditionGroupsMatch,
  doesTriggerInputMatch,
  type ConditionEvaluationContext,
} from './evaluation.conditions.js';
import {
  getTriggerProbabilityResult,
  type TriggerProbabilityContext,
} from './evaluation.probability.js';
import { getTriggerTimerResult, type TriggerTimerResult } from './evaluation.timers.js';

type TimerEvaluationContext = TriggerProbabilityContext & { elapsedTimeMs?: number };

type TimerStateArgs = [
  currentLocationId?: string | null,
  currentCharacterIds?: readonly string[],
  statValues?: Readonly<Record<string, StatValue>>,
  currentDateTime?: string,
  ownedItemDefinitionIds?: readonly string[],
  itemStatValues?: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
];

type InteractionTimerStateArgs = [
  interaction: Interaction,
  currentInteractionId: string | null,
  visitedIds: string[],
  evaluationContext: TimerEvaluationContext,
  ...state: TimerStateArgs,
];

type TriggerTimerFailuresArgs = [
  interaction: Interaction,
  currentInteractionId: string | null,
  visitedIds: string[],
  evaluationContext: TimerEvaluationContext,
  ...state: TimerStateArgs,
];

interface TimerCandidateOptions {
  interaction: Interaction;
  currentInteractionId: string | null;
  visitedIds: string[];
  evaluationContext: TimerEvaluationContext;
  currentLocationId: string | null;
  currentCharacterIds: readonly string[];
  statValues: Readonly<Record<string, StatValue>>;
  currentDateTime: string;
  ownedItemDefinitionIds: readonly string[];
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
}

export function getInteractionTimerState(
  ...args: InteractionTimerStateArgs
): TriggerTimerResult | null {
  const [
    interaction,
    currentInteractionId,
    visitedIds,
    evaluationContext,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  const candidates = getTimerCandidates({
    interaction,
    currentInteractionId,
    visitedIds,
    evaluationContext,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  });
  const timedCandidates = candidates.filter(
    (candidate): candidate is TriggerTimerResult => candidate !== null,
  );
  if (timedCandidates.length !== candidates.length) {
    return null;
  }
  return timedCandidates.reduce<TriggerTimerResult | null>(
    (longest, candidate) =>
      !longest || candidate.remainingTimeMs > longest.remainingTimeMs ? candidate : longest,
    null,
  );
}

export function getTriggerTimerFailures(...args: TriggerTimerFailuresArgs): TriggerTimerFailure[] {
  const [
    interaction,
    currentInteractionId,
    visitedIds,
    evaluationContext,
    currentLocationId = null,
    currentCharacterIds = [],
    statValues = {},
    currentDateTime = DEFAULT_STORY_DATE_TIME,
    ownedItemDefinitionIds = [],
    itemStatValues = {},
  ] = args;
  const candidates = getTimerCandidates({
    interaction,
    currentInteractionId,
    visitedIds,
    evaluationContext,
    currentLocationId,
    currentCharacterIds,
    statValues,
    currentDateTime,
    ownedItemDefinitionIds,
    itemStatValues,
  });
  const expiredCandidates = candidates.filter(
    (candidate): candidate is TriggerTimerResult => candidate?.expired === true,
  );
  if (expiredCandidates.length !== candidates.length) {
    return [];
  }
  return expiredCandidates.map(({ triggerId, timerSeconds, elapsedTimeMs }) => ({
    triggerId,
    timerSeconds,
    elapsedTimeMs,
  }));
}

function getTimerCandidates({
  interaction,
  currentInteractionId,
  visitedIds,
  evaluationContext,
  currentLocationId,
  currentCharacterIds,
  statValues,
  currentDateTime,
  ownedItemDefinitionIds,
  itemStatValues,
}: TimerCandidateOptions): Array<TriggerTimerResult | null> {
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
  return interaction.triggers.flatMap((trigger) => {
    if (
      !doesTriggerInputMatch(trigger, currentInteractionId) ||
      !conditionGroupsMatch(trigger, context) ||
      !getTriggerProbabilityResult(trigger, evaluationContext).succeeds
    ) {
      return [];
    }
    return [getTriggerTimerResult(trigger, evaluationContext.elapsedTimeMs)];
  });
}
