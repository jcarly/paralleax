import type { Trigger } from '../model/triggers.js';
import { getTriggerAppearanceProbability } from './model.js';

export interface TriggerProbabilityContext {
  randomSeed: string;
  step: number;
  forcedTriggerIds?: readonly string[];
}

export interface TriggerProbabilityResult {
  appearanceProbability: number;
  roll: number;
  succeeds: boolean;
}

export function getTriggerProbabilityResult(
  trigger: Trigger,
  context: TriggerProbabilityContext,
): TriggerProbabilityResult {
  const appearanceProbability = getTriggerAppearanceProbability(trigger);
  const forced = context.forcedTriggerIds?.includes(trigger.id) ?? false;
  const roll = deterministicTriggerRoll(
    context.randomSeed,
    context.step,
    trigger.probabilityKey ?? trigger.id,
  );
  return {
    appearanceProbability,
    roll,
    succeeds: forced || appearanceProbability >= 100 || roll < appearanceProbability,
  };
}

export function deterministicTriggerRoll(
  randomSeed: string,
  step: number,
  triggerId: string,
): number {
  const value = `${randomSeed}:${step}:${triggerId}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193);
  }
  return ((hash >>> 0) / 0x1_0000_0000) * 100;
}
