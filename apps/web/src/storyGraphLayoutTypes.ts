import type { Position, StoryGraphInteractionPositionUpdate } from '@paralleax/shared';
import type { TriggerPositionUpdate } from './storyGraph';
import type { TriggerEdgeRoutes } from './triggerEdgeRouting';

export type StoryGraphLayoutTarget =
  | { type: 'interaction'; interactionId: string }
  | { type: 'trigger'; interactionId: string; triggerId: string };

export type StoryGraphLayoutScope =
  { kind: 'all' } | { kind: 'selection'; targets: readonly StoryGraphLayoutTarget[] };

export type InteractionPositionUpdate = StoryGraphInteractionPositionUpdate;

export interface StoryGraphLayoutResult {
  interactionUpdates: InteractionPositionUpdate[];
  triggerUpdates: TriggerPositionUpdate[];
  affectedNodeIds: string[];
  edgeRoutes?: TriggerEdgeRoutes;
}

export interface StoryGraphLayoutOptions {
  interactionSizes?: ReadonlyMap<string, { width: number; height: number }>;
}

export interface LayoutVertex {
  key: string;
  nodeId: string;
  kind: 'interaction' | 'trigger';
  width: number;
  height: number;
  layoutWidth: number;
  currentPosition: Position;
  order: number;
  interactionId: string;
  triggerIds?: string[];
}

export interface Projection {
  vertices: LayoutVertex[];
  byKey: Map<string, LayoutVertex>;
  incoming: Map<string, Set<string>>;
  outgoing: Map<string, Set<string>>;
}

export const triggerNodeSize = 20;
export const triggerLayoutWidth = 80;
export const horizontalGap = 140;
export const verticalGap = 120;
export const componentGap = 260;
export const defaultOrigin = { x: 80, y: 120 };
