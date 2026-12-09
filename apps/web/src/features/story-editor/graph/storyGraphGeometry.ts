import { Position } from '@xyflow/react';
import type { Story } from '@paralleax/shared';
import {
  interactionNodeHeight,
  interactionNodeWidth,
  triggerNodeSize,
  type LinkedTriggerGroup,
} from './storyGraphTypes';

const fallbackInteractionX = 80;
const fallbackInteractionY = 120;
const fallbackInteractionVerticalGap = 132;
const minimumSavedTriggerFollowRatio = 0.25;
const savedTriggerFollowRatioRange = 0.5;
const savedTriggerFollowDistanceScale = 240;
const storyInteractionIndexes = new WeakMap<
  Story,
  ReadonlyMap<string, { interaction: Story['interactions'][number]; index: number }>
>();

export function getInteractionPosition(interaction: Story['interactions'][number], index: number) {
  const position: unknown = Reflect.get(interaction, 'position');
  if (
    typeof position === 'object' &&
    position !== null &&
    'x' in position &&
    'y' in position &&
    typeof position.x === 'number' &&
    Number.isFinite(position.x) &&
    typeof position.y === 'number' &&
    Number.isFinite(position.y)
  ) {
    return { x: position.x, y: position.y };
  }

  return {
    x: fallbackInteractionX,
    y: fallbackInteractionY + Math.max(index, 0) * fallbackInteractionVerticalGap,
  };
}

export function getInteractionCenter(
  interaction: Story['interactions'][number],
  index: number,
  positionOverride?: { x: number; y: number },
) {
  const position = positionOverride ?? getInteractionPosition(interaction, index);
  return {
    x: position.x + interactionNodeWidth / 2,
    y: position.y + interactionNodeHeight / 2,
  };
}

export interface TriggerPositionOptions {
  story: Story;
  target: Story['interactions'][number];
  targetIndex: number;
  group: LinkedTriggerGroup;
  triggerIndex: number;
  interactionPositionOverrides?: ReadonlyMap<string, { x: number; y: number }>;
}

export function getTriggerNodePosition(options: TriggerPositionOptions) {
  const { group, interactionPositionOverrides } = options;
  const savedPosition = getSavedTriggerNodePosition(group);
  if (!interactionPositionOverrides || interactionPositionOverrides.size === 0) {
    if (savedPosition) {
      return savedPosition;
    }
  }

  const automaticPosition = getAutomaticTriggerNodePosition(options);
  if (!savedPosition) {
    return automaticPosition;
  }

  const originalAutomaticPosition = getAutomaticTriggerNodePosition({
    ...options,
    interactionPositionOverrides: undefined,
  });
  return followSavedTriggerPosition(savedPosition, automaticPosition, originalAutomaticPosition);
}

function followSavedTriggerPosition(
  savedPosition: { x: number; y: number },
  automaticPosition: { x: number; y: number },
  originalAutomaticPosition: { x: number; y: number },
) {
  const automaticDelta = {
    x: automaticPosition.x - originalAutomaticPosition.x,
    y: automaticPosition.y - originalAutomaticPosition.y,
  };
  if (automaticDelta.x === 0 && automaticDelta.y === 0) {
    return savedPosition;
  }

  const manualOffsetDistance = Math.hypot(
    savedPosition.x - originalAutomaticPosition.x,
    savedPosition.y - originalAutomaticPosition.y,
  );
  const followRatio =
    minimumSavedTriggerFollowRatio +
    savedTriggerFollowRatioRange / (1 + manualOffsetDistance / savedTriggerFollowDistanceScale);

  return {
    x: Math.round(savedPosition.x + automaticDelta.x * followRatio),
    y: Math.round(savedPosition.y + automaticDelta.y * followRatio),
  };
}

export function getSavedTriggerNodePosition(group: LinkedTriggerGroup) {
  return group.triggers.find(
    (trigger) =>
      typeof trigger.position?.x === 'number' &&
      Number.isFinite(trigger.position.x) &&
      typeof trigger.position.y === 'number' &&
      Number.isFinite(trigger.position.y),
  )?.position;
}

export function getAutomaticTriggerNodePosition(options: TriggerPositionOptions) {
  const { story, target, targetIndex, group, triggerIndex, interactionPositionOverrides } = options;
  const inputCenters = group.inputInteractionIds.flatMap((inputId) => {
    const inputEntry = getIndexedStoryInteraction(story, inputId);
    return inputEntry
      ? [
          getInteractionCenter(
            inputEntry.interaction,
            inputEntry.index,
            interactionPositionOverrides?.get(inputEntry.interaction.id),
          ),
        ]
      : [];
  });
  const averageInput = inputCenters.reduce(
    (acc, position) => ({ x: acc.x + position.x, y: acc.y + position.y }),
    { x: 0, y: 0 },
  );
  const inputCount = Math.max(inputCenters.length, 1);
  const targetCenter = getInteractionCenter(
    target,
    targetIndex,
    interactionPositionOverrides?.get(target.id),
  );

  return {
    x: Math.round((averageInput.x / inputCount + targetCenter.x) / 2 - triggerNodeSize / 2),
    y: Math.round(
      (averageInput.y / inputCount + targetCenter.y) / 2 - triggerNodeSize / 2 + triggerIndex * 24,
    ),
  };
}

export function getIndexedStoryInteraction(story: Story, interactionId: string) {
  let index = storyInteractionIndexes.get(story);
  if (!index) {
    index = new Map(
      story.interactions.map((interaction, interactionIndex) => [
        interaction.id,
        { interaction, index: interactionIndex },
      ]),
    );
    storyInteractionIndexes.set(story, index);
  }
  return index.get(interactionId);
}

export function getRoutingHandleIds(
  source: { x: number; y: number },
  target: { x: number; y: number },
) {
  const horizontalDistance = target.x - source.x;
  const verticalDistance = target.y - source.y;
  let sourcePosition: Position;
  let targetPosition: Position;

  if (Math.abs(horizontalDistance) > Math.abs(verticalDistance) * 1.6) {
    sourcePosition = horizontalDistance >= 0 ? Position.Right : Position.Left;
    targetPosition = horizontalDistance >= 0 ? Position.Left : Position.Right;
  } else {
    sourcePosition = verticalDistance >= 0 ? Position.Bottom : Position.Top;
    targetPosition = verticalDistance >= 0 ? Position.Top : Position.Bottom;
  }

  return {
    sourceHandle: `routing-output-${sourcePosition}`,
    targetHandle: `routing-input-${targetPosition}`,
  };
}

export function constrainInteractionOutputHandle(
  handles: ReturnType<typeof getRoutingHandleIds>,
): ReturnType<typeof getRoutingHandleIds> {
  return {
    ...handles,
    sourceHandle: `routing-output-${Position.Bottom}`,
  };
}

export function constrainInteractionInputHandle(
  handles: ReturnType<typeof getRoutingHandleIds>,
): ReturnType<typeof getRoutingHandleIds> {
  return {
    ...handles,
    targetHandle: `routing-input-${Position.Top}`,
  };
}
