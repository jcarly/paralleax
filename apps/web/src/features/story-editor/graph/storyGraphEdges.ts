import { MarkerType } from '@xyflow/react';
import type { Story } from '@paralleax/shared';
import {
  constrainInteractionInputHandle,
  constrainInteractionOutputHandle,
  getIndexedStoryInteraction,
  getInteractionCenter,
  getRoutingHandleIds,
  getTriggerNodePosition,
} from './storyGraphGeometry';
import {
  getLinkedTriggerGroups,
  getTotalConditionCount,
  getTriggerNodeId,
} from './storyGraphNodes';
import {
  triggerNodeSize,
  type LinkedTriggerGroup,
  type SelectedTrigger,
  type TriggerEdgeData,
  type TriggerFlowEdge,
} from './storyGraphTypes';
import type { TriggerEdgeRoutes } from '../../../triggerEdgeRouting';

const routingLaneBandSize = 80;
const triggerOutputMarker = { type: MarkerType.ArrowClosed, color: '#8d918f' } as const;

interface TriggerEdgeBuildContext {
  onSelectTrigger?: (trigger: SelectedTrigger) => void;
  onDeleteTriggerInput?: (
    interactionId: string,
    triggerId: string,
    inputInteractionId: string,
  ) => void;
  edgeRoutes?: TriggerEdgeRoutes;
}

interface TriggerTargetEdgeOptions extends TriggerEdgeBuildContext {
  story: Story;
  target: Story['interactions'][number];
  targetIndex: number;
}

interface TriggerGroupEdgeOptions extends TriggerTargetEdgeOptions {
  group: LinkedTriggerGroup;
  triggerIndex: number;
}

export function buildTriggerEdges(
  story: Story | undefined,
  onSelectTrigger?: (trigger: SelectedTrigger) => void,
  onDeleteTriggerInput?: (
    interactionId: string,
    triggerId: string,
    inputInteractionId: string,
  ) => void,
  edgeRoutes?: TriggerEdgeRoutes,
): TriggerFlowEdge[] {
  const actions = { onSelectTrigger, onDeleteTriggerInput, edgeRoutes };
  const edges = story
    ? story.interactions.flatMap((target, targetIndex) =>
        buildTargetTriggerEdges({ story, target, targetIndex, ...actions }),
      )
    : [];
  return assignRoutingLanes(story, edges);
}

function buildTargetTriggerEdges(options: TriggerTargetEdgeOptions) {
  return getLinkedTriggerGroups(options.target).flatMap((group, triggerIndex) =>
    buildTriggerGroupEdges({ ...options, group, triggerIndex }),
  );
}

function buildTriggerGroupEdges(options: TriggerGroupEdgeOptions): TriggerFlowEdge[] {
  const { story, target, targetIndex, group, triggerIndex } = options;
  const triggerNodeId = getTriggerNodeId(target.id, group.primaryTrigger.id);
  const position = getTriggerNodePosition({ story, target, targetIndex, group, triggerIndex });
  const triggerCenter = {
    x: position.x + triggerNodeSize / 2,
    y: position.y + triggerNodeSize / 2,
  };
  const triggerIds = group.triggers.map(({ id }) => id);
  const conditionCount = getTotalConditionCount(group.triggers);
  const inputEdges = group.inputInteractionIds.map((source) =>
    buildTriggerInputEdge({
      ...options,
      source,
      triggerNodeId,
      triggerCenter,
      triggerIds,
      conditionCount,
    }),
  );
  const outputEdge = buildTriggerOutputEdge({
    ...options,
    triggerNodeId,
    triggerCenter,
    triggerIds,
    conditionCount,
  });
  return [...inputEdges, outputEdge];
}

type TriggerInputEdgeOptions = TriggerGroupEdgeOptions & {
  source: string;
  triggerNodeId: string;
  triggerCenter: { x: number; y: number };
  triggerIds: string[];
  conditionCount: number;
};

function buildTriggerInputEdge(options: TriggerInputEdgeOptions): TriggerFlowEdge {
  const { story, source, triggerNodeId, triggerCenter } = options;
  const edgeId = `${triggerNodeId}-${source}`;
  const sourceEntry = getIndexedStoryInteraction(story, source);
  const sourceCenter = sourceEntry
    ? getInteractionCenter(sourceEntry.interaction, sourceEntry.index)
    : triggerCenter;
  const handles = constrainInteractionOutputHandle(
    getRoutingHandleIds(sourceCenter, triggerCenter),
  );
  return {
    id: edgeId,
    type: 'trigger',
    source,
    sourceHandle: handles.sourceHandle,
    target: triggerNodeId,
    targetHandle: handles.targetHandle,
    markerStart: triggerOutputMarker,
    markerEnd: triggerOutputMarker,
    className: 'trigger-edge',
    data: buildTriggerInputEdgeData(options, edgeId),
  };
}

function buildTriggerInputEdgeData(
  options: TriggerInputEdgeOptions,
  edgeId: string,
): TriggerEdgeData {
  const { target, group, source, triggerIds, conditionCount } = options;
  const { edgeRoutes, onSelectTrigger, onDeleteTriggerInput } = options;
  return {
    interactionId: target.id,
    triggerId: group.primaryTrigger.id,
    triggerIds,
    inputInteractionId: source,
    selected: false,
    conditionCount,
    ...(edgeRoutes?.get(edgeId) ? { elkRoute: edgeRoutes.get(edgeId) } : {}),
    ...(onSelectTrigger ? { onSelectTrigger } : {}),
    ...(onDeleteTriggerInput ? { onDeleteTriggerInput } : {}),
  };
}

function buildTriggerOutputEdge(
  options: TriggerGroupEdgeOptions & {
    triggerNodeId: string;
    triggerCenter: { x: number; y: number };
    triggerIds: string[];
    conditionCount: number;
  },
): TriggerFlowEdge {
  const {
    target,
    targetIndex,
    group,
    triggerNodeId,
    triggerCenter,
    triggerIds,
    conditionCount,
    edgeRoutes,
    onSelectTrigger,
  } = options;
  const edgeId = `${triggerNodeId}-output`;
  const targetCenter = getInteractionCenter(target, targetIndex);
  const handles = constrainInteractionInputHandle(getRoutingHandleIds(triggerCenter, targetCenter));
  return {
    id: edgeId,
    type: 'trigger',
    source: triggerNodeId,
    sourceHandle: handles.sourceHandle,
    target: target.id,
    targetHandle: handles.targetHandle,
    markerStart: triggerOutputMarker,
    markerEnd: triggerOutputMarker,
    className: 'trigger-edge',
    data: {
      interactionId: target.id,
      triggerId: group.primaryTrigger.id,
      triggerIds,
      selected: false,
      conditionCount,
      ...(edgeRoutes?.get(edgeId) ? { elkRoute: edgeRoutes.get(edgeId) } : {}),
      ...(onSelectTrigger ? { onSelectTrigger } : {}),
    },
  };
}

function assignRoutingLanes(story: Story | undefined, edges: TriggerFlowEdge[]) {
  if (!story || edges.length < 2) {
    return edges;
  }
  const centers = getRoutingCenters(story);
  const groups = groupEdgesByRoutingLane(edges, centers);
  const lanes = getRoutingLaneAssignments(groups);
  return lanes.size === 0 ? edges : applyRoutingLaneAssignments(edges, lanes);
}

function getRoutingCenters(story: Story) {
  const centers = new Map<string, { x: number; y: number }>();
  story.interactions.forEach((interaction, index) => {
    centers.set(interaction.id, getInteractionCenter(interaction, index));
    getLinkedTriggerGroups(interaction).forEach((group, triggerIndex) => {
      const position = getTriggerNodePosition({
        story,
        target: interaction,
        targetIndex: index,
        group,
        triggerIndex,
      });
      centers.set(getTriggerNodeId(interaction.id, group.primaryTrigger.id), {
        x: position.x + triggerNodeSize / 2,
        y: position.y + triggerNodeSize / 2,
      });
    });
  });
  return centers;
}

type RoutingLaneEdge = {
  edge: TriggerFlowEdge;
  source: { x: number; y: number };
  target: { x: number; y: number };
};

function groupEdgesByRoutingLane(
  edges: TriggerFlowEdge[],
  centers: ReadonlyMap<string, { x: number; y: number }>,
) {
  const groups = new Map<string, RoutingLaneEdge[]>();
  for (const edge of edges) {
    const source = centers.get(edge.source);
    const target = centers.get(edge.target);
    if (!source || !target) {
      continue;
    }
    const key = [
      Math.round(source.y / routingLaneBandSize),
      Math.round(target.y / routingLaneBandSize),
      edge.sourceHandle,
      edge.targetHandle,
    ].join(':');
    const group = groups.get(key);
    if (group) {
      group.push({ edge, source, target });
    } else {
      groups.set(key, [{ edge, source, target }]);
    }
  }
  return groups;
}

function getRoutingLaneAssignments(groups: ReadonlyMap<string, RoutingLaneEdge[]>) {
  const lanes = new Map<string, { index: number; count: number }>();
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    group.sort(
      (left, right) =>
        Math.min(left.source.x, left.target.x) - Math.min(right.source.x, right.target.x) ||
        Math.max(left.source.x, left.target.x) - Math.max(right.source.x, right.target.x) ||
        left.edge.id.localeCompare(right.edge.id),
    );
    group.forEach(({ edge }, index) => lanes.set(edge.id, { index, count: group.length }));
  }
  return lanes;
}

function applyRoutingLaneAssignments(
  edges: TriggerFlowEdge[],
  lanes: ReadonlyMap<string, { index: number; count: number }>,
) {
  return edges.map((edge) => {
    const lane = lanes.get(edge.id);
    return lane && edge.data
      ? {
          ...edge,
          data: {
            ...edge.data,
            routingLaneIndex: lane.index,
            routingLaneCount: lane.count,
          },
        }
      : edge;
  });
}
