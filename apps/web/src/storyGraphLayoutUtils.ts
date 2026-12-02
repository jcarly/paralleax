import type { Position } from '@paralleax/shared';
import { interactionNodeHeight, interactionNodeWidth } from './storyGraph';
import type { LayoutVertex, Projection, StoryGraphLayoutOptions } from './storyGraphLayoutTypes';
import type { TriggerPositionUpdate } from './features/story-editor/graph/storyGraphTypes';

export function getMinimumOrder(keys: string[], projection: Projection) {
  return Math.min(...keys.map((key) => requireDefined(projection.byKey.get(key)).order));
}

export function compareVertexOrder(left: LayoutVertex, right: LayoutVertex) {
  return left.order - right.order || left.key.localeCompare(right.key);
}

export function getTriggerUpdateKey(update: TriggerPositionUpdate) {
  return `${update.interactionId}:${[...update.triggerIds].sort().join('|')}`;
}

export function positionsEqual(left: Position, right: Position) {
  return left.x === right.x && left.y === right.y;
}

export function getInteractionSize(
  interactionId: string,
  sizes: StoryGraphLayoutOptions['interactionSizes'],
) {
  const measured = sizes?.get(interactionId);
  return {
    width: getFinitePositiveDimension(measured?.width, interactionNodeWidth),
    height: getFinitePositiveDimension(measured?.height, interactionNodeHeight),
  };
}

function getFinitePositiveDimension(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.ceil(value)
    : fallback;
}

export function getInteractionKey(interactionId: string) {
  return `interaction:${interactionId}`;
}

export function getTriggerKey(interactionId: string, triggerId: string) {
  return `trigger:${interactionId}:${triggerId}`;
}

export function requireDefined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('Expected a story graph layout value to exist.');
  }
  return value;
}
