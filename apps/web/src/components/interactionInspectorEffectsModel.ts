import {
  getStatValueType,
  isNonEmptyString,
  variableReference,
  type StatEffect,
  type StatValue,
} from '@paralleax/shared';
import type { StatTarget } from '../storyStats';

export type EffectType = 'stat' | 'inventory';

export function isSameStatTarget(effect: StatEffect, target: StatTarget): boolean {
  return effect.statId === target.assignment.id && effect.itemId === target.itemId;
}

export function initialEffectValue(target: StatTarget): StatValue {
  return target.definition && getStatValueType(target.definition) === 'number'
    ? 1
    : target.assignment.initialValue;
}

function normalizeEffectValue(value: StatValue, target?: StatTarget): StatValue {
  if (!target) {
    return value;
  }
  const valueType = target.definition ? getStatValueType(target.definition) : 'number';
  return typeof value === valueType ? value : target.assignment.initialValue;
}

export function targetValueType(target?: StatTarget) {
  return target?.definition ? getStatValueType(target.definition) : 'number';
}

export function replaceStatEffect(
  statEffects: StatEffect[],
  index: number,
  nextEffect: StatEffect,
) {
  const nextEffects = [...statEffects];
  nextEffects[index] = nextEffect;
  return nextEffects;
}

export function selectStatEffectTarget({
  statEffects,
  index,
  effect,
  target,
  valueType,
}: {
  statEffects: StatEffect[];
  index: number;
  effect: StatEffect;
  target: StatTarget;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const nextValueType = targetValueType(target);
  const nextEffect: StatEffect = {
    statId: target.assignment.id,
    ...(isNonEmptyString(target.itemId) ? { itemId: target.itemId } : {}),
    operation: nextValueType === 'number' ? effect.operation : 'set',
    value: normalizeEffectValue(effect.value ?? target.assignment.initialValue, target),
  };
  if (effect.expression !== undefined && nextValueType === valueType) {
    delete nextEffect.value;
    nextEffect.expression = effect.expression;
  }
  return replaceStatEffect(statEffects, index, nextEffect);
}

export function toggleStatEffectExpression({
  statEffects,
  index,
  effect,
  target,
  fallbackTarget,
}: {
  statEffects: StatEffect[];
  index: number;
  effect: StatEffect;
  target?: StatTarget;
  fallbackTarget?: StatTarget;
}) {
  const nextEffect = { ...effect };
  if (effect.expression !== undefined) {
    delete nextEffect.expression;
    nextEffect.value = normalizeEffectValue(
      effect.value ?? fallbackTarget?.assignment.initialValue ?? 0,
      fallbackTarget,
    );
  } else {
    nextEffect.expression = target ? variableReference(target.assignment.id, target.itemId) : '@{}';
    delete nextEffect.value;
  }
  return replaceStatEffect(statEffects, index, nextEffect);
}

export function updateStatEffectValue({
  statEffects,
  index,
  effect,
  value,
  valueType,
}: {
  statEffects: StatEffect[];
  index: number;
  effect: StatEffect;
  value: string;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  return replaceStatEffect(statEffects, index, {
    ...effect,
    value:
      valueType === 'number' ? Number(value) : valueType === 'boolean' ? value === 'true' : value,
    ...(valueType === 'boolean' ? { operation: 'set' as const } : {}),
  });
}

export function updateStatEffectOperation(
  statEffects: StatEffect[],
  index: number,
  effect: StatEffect,
  operation: string,
) {
  if (operation !== 'add' && operation !== 'set') {
    return undefined;
  }
  return replaceStatEffect(statEffects, index, { ...effect, operation });
}
