import type { Edge, Node } from '@xyflow/react';
import type { Story, StoryGraphTriggerPositionUpdate, Trigger } from '@paralleax/shared';
import type { InteractionNodeData } from '../../../components/InteractionNode';
import type { TriggerNodeData } from '../../../components/TriggerNode';
import type { CommentPinFlowNode } from '../../comments/CommentPinNode';
import type { GraphDecorationFlowNode } from '../../graph-decorations/GraphDecorationNode';
import type { TriggerEdgeRoutePoint } from '../../../triggerEdgeRouting';

export type InteractionFlowNode = Node<InteractionNodeData, 'interaction'>;
export type TriggerFlowNode = Node<TriggerNodeData, 'trigger'>;
export type StoryFlowNode =
  InteractionFlowNode | TriggerFlowNode | GraphDecorationFlowNode | CommentPinFlowNode;

export interface SelectedTrigger extends Record<string, unknown> {
  interactionId: string;
  triggerId: string;
  inputInteractionId?: string;
}

export interface TriggerEdgeData extends SelectedTrigger {
  selected: boolean;
  conditionCount: number;
  elkRoute?: readonly TriggerEdgeRoutePoint[];
  routingLaneIndex?: number;
  routingLaneCount?: number;
  triggerIds?: string[];
  onSelectTrigger?: (trigger: SelectedTrigger) => void;
  onDeleteTriggerInput?: (
    interactionId: string,
    triggerId: string,
    inputInteractionId: string,
  ) => void;
}

export type TriggerFlowEdge = Edge<TriggerEdgeData>;

export interface InteractionNodeActions {
  onCreateChild?: (interactionId: string) => void;
  onCreateParent?: (interactionId: string) => void;
  onSelectRootTrigger?: (interactionId: string, triggerId: string) => void;
  onboardingBranchSourceId?: string;
  occurrenceCounts?: ReadonlyMap<string, number>;
  emphasizedInteractionIds?: ReadonlySet<string>;
  commentCounts?: ReadonlyMap<string, number>;
  onOpenComments?: (targetType: 'interaction' | 'trigger', targetId: string) => void;
}

export interface TriggerNodeActions {
  onSelectTrigger?: (interactionId: string, triggerId: string) => void;
  conditionSummary?: (triggers: readonly Trigger[]) => string;
  commentCounts?: ReadonlyMap<string, number>;
  onOpenComments?: (targetType: 'trigger', targetId: string) => void;
}

export interface LinkedTriggerGroup {
  inputInteractionIds: string[];
  primaryTrigger: Story['interactions'][number]['triggers'][number];
  triggers: Story['interactions'][number]['triggers'];
}

export type TriggerPositionUpdate = StoryGraphTriggerPositionUpdate;

export const interactionNodeWidth = 210;
export const interactionNodeHeight = 116;
export const triggerNodeSize = 20;
