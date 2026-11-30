import type { Story } from '@paralleax/shared';
import {
  constrainInteractionInputHandle,
  constrainInteractionOutputHandle,
  getIndexedStoryInteraction,
  getInteractionCenter,
  getRoutingHandleIds,
  getSavedTriggerNodePosition,
  getTriggerNodePosition,
} from './storyGraphGeometry';
import { getLinkedTriggerGroups, getTriggerNodeId } from './storyGraphNodes';
import {
  triggerNodeSize,
  type LinkedTriggerGroup,
  type StoryFlowNode,
  type TriggerFlowEdge,
  type TriggerPositionUpdate,
} from './storyGraphTypes';

export function applyInteractionDragTriggerPreview(
  nodes: StoryFlowNode[],
  story: Story | undefined,
  interactionId: string,
  position: { x: number; y: number },
): StoryFlowNode[] {
  return applyInteractionMovesTriggerPreview(nodes, story, new Map([[interactionId, position]]));
}

export function applyInteractionMovesTriggerPreview(
  nodes: StoryFlowNode[],
  story: Story | undefined,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
  directlyMovedTriggerNodeIds: ReadonlySet<string> = new Set(),
): StoryFlowNode[] {
  if (
    !story ||
    positionOverrides.size === 0 ||
    !story.interactions.some((interaction) => positionOverrides.has(interaction.id))
  ) {
    return nodes;
  }
  const previewPositions = getTriggerPreviewPositions(
    story,
    positionOverrides,
    directlyMovedTriggerNodeIds,
  );
  return applyTriggerPreviewPositions(nodes, previewPositions);
}

function getTriggerPreviewPositions(
  story: Story,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
  directlyMovedTriggerNodeIds: ReadonlySet<string>,
) {
  const positions = new Map<string, { x: number; y: number }>();
  story.interactions.forEach((target, targetIndex) => {
    collectTargetTriggerPreviewPositions({
      story,
      target,
      targetIndex,
      positionOverrides,
      directlyMovedTriggerNodeIds,
      positions,
    });
  });
  return positions;
}

function collectTargetTriggerPreviewPositions(options: {
  story: Story;
  target: Story['interactions'][number];
  targetIndex: number;
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>;
  directlyMovedTriggerNodeIds: ReadonlySet<string>;
  positions: Map<string, { x: number; y: number }>;
}) {
  const { story, target, targetIndex, positionOverrides, directlyMovedTriggerNodeIds, positions } =
    options;
  if (!isTargetAffectedByMoves(target, positionOverrides)) {
    return;
  }
  getLinkedTriggerGroups(target).forEach((group, triggerIndex) => {
    if (!isTriggerGroupAffectedByMoves(target, group, positionOverrides)) {
      return;
    }
    const triggerNodeId = getTriggerNodeId(target.id, group.primaryTrigger.id);
    if (directlyMovedTriggerNodeIds.has(triggerNodeId)) {
      return;
    }
    positions.set(
      triggerNodeId,
      getTriggerNodePosition({
        story,
        target,
        targetIndex,
        group,
        triggerIndex,
        interactionPositionOverrides: positionOverrides,
      }),
    );
  });
}

function isTargetAffectedByMoves(
  target: Story['interactions'][number],
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
) {
  return (
    positionOverrides.has(target.id) ||
    target.triggers.some((trigger) =>
      trigger.inputInteractionIds.some((inputId) => positionOverrides.has(inputId)),
    )
  );
}

function isTriggerGroupAffectedByMoves(
  target: Story['interactions'][number],
  group: LinkedTriggerGroup,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
) {
  return (
    positionOverrides.has(target.id) ||
    group.inputInteractionIds.some((inputId) => positionOverrides.has(inputId))
  );
}

function applyTriggerPreviewPositions(
  nodes: StoryFlowNode[],
  previewPositions: ReadonlyMap<string, { x: number; y: number }>,
) {
  const nextNodes = nodes.map((node) => {
    const nextPosition = previewPositions.get(node.id);
    if (
      node.type !== 'trigger' ||
      !nextPosition ||
      (node.position.x === nextPosition.x && node.position.y === nextPosition.y)
    ) {
      return node;
    }
    return { ...node, position: nextPosition };
  });
  return nextNodes.some((node, index) => node !== nodes[index]) ? nextNodes : nodes;
}

export function applyInteractionDragEdgePreview(
  edges: TriggerFlowEdge[],
  story: Story | undefined,
  interactionId: string,
  position: { x: number; y: number },
): TriggerFlowEdge[] {
  return applyInteractionMovesEdgePreview(edges, story, new Map([[interactionId, position]]));
}

export function applyInteractionMovesEdgePreview(
  edges: TriggerFlowEdge[],
  story: Story | undefined,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
): TriggerFlowEdge[] {
  if (
    !story ||
    positionOverrides.size === 0 ||
    !story.interactions.some((interaction) => positionOverrides.has(interaction.id))
  ) {
    return edges;
  }
  const previewHandles = collectPreviewEdgeHandles(story, positionOverrides);
  return applyPreviewEdgeHandles(edges, previewHandles);
}

function collectPreviewEdgeHandles(
  story: Story,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
) {
  const previewHandles = new Map<string, Pick<TriggerFlowEdge, 'sourceHandle' | 'targetHandle'>>();
  story.interactions.forEach((target, targetIndex) => {
    if (!isTargetAffectedByMoves(target, positionOverrides)) {
      return;
    }
    getLinkedTriggerGroups(target).forEach((group, triggerIndex) => {
      if (!isTriggerGroupAffectedByMoves(target, group, positionOverrides)) {
        return;
      }
      collectTriggerGroupPreviewHandles({
        story,
        target,
        targetIndex,
        group,
        triggerIndex,
        positionOverrides,
        previewHandles,
      });
    });
  });
  return previewHandles;
}

function collectTriggerGroupPreviewHandles(options: {
  story: Story;
  target: Story['interactions'][number];
  targetIndex: number;
  group: LinkedTriggerGroup;
  triggerIndex: number;
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>;
  previewHandles: Map<string, Pick<TriggerFlowEdge, 'sourceHandle' | 'targetHandle'>>;
}) {
  const { story, target, targetIndex, group, triggerIndex, positionOverrides, previewHandles } =
    options;
  const triggerNodeId = getTriggerNodeId(target.id, group.primaryTrigger.id);
  const triggerPosition = getTriggerNodePosition({
    story,
    target,
    targetIndex,
    group,
    triggerIndex,
    interactionPositionOverrides: positionOverrides,
  });
  const triggerCenter = {
    x: triggerPosition.x + triggerNodeSize / 2,
    y: triggerPosition.y + triggerNodeSize / 2,
  };
  group.inputInteractionIds.forEach((sourceId) => {
    setPreviewInputHandle({
      story,
      sourceId,
      triggerNodeId,
      triggerCenter,
      positionOverrides,
      previewHandles,
    });
  });
  const targetCenter = getInteractionCenter(target, targetIndex, positionOverrides.get(target.id));
  previewHandles.set(
    `${triggerNodeId}-output`,
    constrainInteractionInputHandle(getRoutingHandleIds(triggerCenter, targetCenter)),
  );
}

function setPreviewInputHandle(options: {
  story: Story;
  sourceId: string;
  triggerNodeId: string;
  triggerCenter: { x: number; y: number };
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>;
  previewHandles: Map<string, Pick<TriggerFlowEdge, 'sourceHandle' | 'targetHandle'>>;
}) {
  const { story, sourceId, triggerNodeId, triggerCenter, positionOverrides, previewHandles } =
    options;
  const sourceEntry = getIndexedStoryInteraction(story, sourceId);
  if (!sourceEntry) {
    return;
  }
  const sourceCenter = getInteractionCenter(
    sourceEntry.interaction,
    sourceEntry.index,
    positionOverrides.get(sourceId),
  );
  previewHandles.set(
    `${triggerNodeId}-${sourceId}`,
    constrainInteractionOutputHandle(getRoutingHandleIds(sourceCenter, triggerCenter)),
  );
}

function applyPreviewEdgeHandles(
  edges: TriggerFlowEdge[],
  previewHandles: ReadonlyMap<string, Pick<TriggerFlowEdge, 'sourceHandle' | 'targetHandle'>>,
) {
  const nextEdges = edges.map((edge) => {
    const nextHandles = previewHandles.get(edge.id);
    if (
      !nextHandles ||
      (edge.sourceHandle === nextHandles.sourceHandle &&
        edge.targetHandle === nextHandles.targetHandle)
    ) {
      return edge;
    }
    return { ...edge, ...nextHandles };
  });

  return nextEdges.some((edge, index) => edge !== edges[index]) ? nextEdges : edges;
}

export function getInteractionDragTriggerPositionUpdates(
  story: Story | undefined,
  interactionId: string,
  position: { x: number; y: number },
): TriggerPositionUpdate[] {
  return getInteractionMovesTriggerPositionUpdates(story, new Map([[interactionId, position]]));
}

export function getInteractionMovesTriggerPositionUpdates(
  story: Story | undefined,
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>,
): TriggerPositionUpdate[] {
  if (
    !story ||
    positionOverrides.size === 0 ||
    !story.interactions.some((interaction) => positionOverrides.has(interaction.id))
  ) {
    return [];
  }

  const updates: TriggerPositionUpdate[] = [];
  story.interactions.forEach((target, targetIndex) => {
    collectTargetTriggerPositionUpdates({ story, target, targetIndex, positionOverrides, updates });
  });
  return updates;
}

function collectTargetTriggerPositionUpdates(options: {
  story: Story;
  target: Story['interactions'][number];
  targetIndex: number;
  positionOverrides: ReadonlyMap<string, { x: number; y: number }>;
  updates: TriggerPositionUpdate[];
}) {
  const { story, target, targetIndex, positionOverrides, updates } = options;
  if (!isTargetAffectedByMoves(target, positionOverrides)) {
    return;
  }
  getLinkedTriggerGroups(target).forEach((group, triggerIndex) => {
    if (!isTriggerGroupAffectedByMoves(target, group, positionOverrides)) {
      return;
    }
    const savedPosition = getSavedTriggerNodePosition(group);
    if (!savedPosition) {
      return;
    }
    const nextPosition = getTriggerNodePosition({
      story,
      target,
      targetIndex,
      group,
      triggerIndex,
      interactionPositionOverrides: positionOverrides,
    });
    if (nextPosition.x === savedPosition.x && nextPosition.y === savedPosition.y) {
      return;
    }
    updates.push({
      interactionId: target.id,
      triggerIds: group.triggers.map(({ id }) => id),
      position: nextPosition,
    });
  });
}
