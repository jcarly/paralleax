import type { Trigger } from '../model/triggers.js';
import { getTriggerTimerSeconds } from './model.js';

export interface TriggerTimerResult {
  triggerId: string;
  timerSeconds: number;
  durationMs: number;
  elapsedTimeMs: number;
  remainingTimeMs: number;
  remainingRatio: number;
  expired: boolean;
}

export function getTriggerTimerResult(
  trigger: Trigger,
  elapsedTimeMs = 0,
): TriggerTimerResult | null {
  const timerSeconds = getTriggerTimerSeconds(trigger);
  if (timerSeconds === null) {
    return null;
  }
  const durationMs = timerSeconds * 1_000;
  const elapsed = Number.isFinite(elapsedTimeMs) ? Math.max(0, elapsedTimeMs) : 0;
  const remainingTimeMs = Math.max(0, durationMs - elapsed);
  return {
    triggerId: trigger.id,
    timerSeconds,
    durationMs,
    elapsedTimeMs: elapsed,
    remainingTimeMs,
    remainingRatio: durationMs === 0 ? 0 : remainingTimeMs / durationMs,
    expired: durationMs === 0 || elapsed >= durationMs,
  };
}
