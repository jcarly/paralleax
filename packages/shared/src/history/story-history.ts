import type { Story } from '../model/stories.js';
import type { UserDisplayIdentity } from '../user-identity.js';
import { diffStoryGraphPositions, type StoryGraphPositionPatch } from '../graph/positions.js';
import { isStoryGraphPositionDelta } from './story-history.delta.js';
import type { StoryChangeDelta } from './story-history.types.js';

export type StoryHistoryEventKind = 'change' | 'undo' | 'redo';

export const storyHistoryOperations = {
  storyUpdated: 'story.updated',
  storyMetadataUpdated: 'story.metadata.updated',
  interactionCreated: 'interaction.created',
  interactionUpdated: 'interaction.updated',
  interactionDeleted: 'interaction.deleted',
  graphPositionsUpdated: 'graph.positions.updated',
  triggerCreated: 'trigger.created',
  triggerUpdated: 'trigger.updated',
  triggerDeleted: 'trigger.deleted',
  graphDecorationCreated: 'graph-decoration.created',
  graphDecorationUpdated: 'graph-decoration.updated',
  graphDecorationDeleted: 'graph-decoration.deleted',
  groupCreated: 'group.created',
  groupUpdated: 'group.updated',
  groupDeleted: 'group.deleted',
  locationCreated: 'location.created',
  locationUpdated: 'location.updated',
  characterCreated: 'character.created',
  characterUpdated: 'character.updated',
  statDefinitionCreated: 'stat-definition.created',
  statDefinitionUpdated: 'stat-definition.updated',
  statDefinitionDeleted: 'stat-definition.deleted',
  statAssignmentCreated: 'stat-assignment.created',
  statAssignmentUpdated: 'stat-assignment.updated',
  statAssignmentDeleted: 'stat-assignment.deleted',
  itemDefinitionCreated: 'item-definition.created',
  itemDefinitionUpdated: 'item-definition.updated',
  itemInstanceCreated: 'item-instance.created',
  itemInstanceMoved: 'item-instance.moved',
  itemInstanceDeleted: 'item-instance.deleted',
  storyChangesCommitted: 'story.changes.committed',
} as const;

export type StoryHistoryOperation =
  (typeof storyHistoryOperations)[keyof typeof storyHistoryOperations];

export type StoryHistoryActor = UserDisplayIdentity;

export interface StoryHistoryEntry {
  id: string;
  revision: number;
  kind: StoryHistoryEventKind;
  operation: string;
  actor?: StoryHistoryActor;
  createdAt: string;
  reverted: boolean;
}

export interface StoryHistory {
  entries: StoryHistoryEntry[];
  canUndo: boolean;
  canRedo: boolean;
}

export type StoryHistoryMutationResult =
  | {
      story: Story;
      history: StoryHistory;
    }
  | {
      storyId: string;
      graphPositions: StoryGraphPositionPatch;
      revision: number;
      updatedAt: string;
      history: StoryHistory;
    };

/** Uses a compact response for graph-only history mutations and the full Story otherwise. */
export function createStoryHistoryMutationResult(
  before: Story,
  after: Story,
  changes: StoryChangeDelta,
  history: StoryHistory,
): StoryHistoryMutationResult {
  if (isStoryGraphPositionDelta(changes) && after.revision !== undefined) {
    return {
      storyId: after.id,
      graphPositions: diffStoryGraphPositions(before, after),
      revision: after.revision,
      updatedAt: after.updatedAt,
      history,
    };
  }
  return { story: after, history };
}

export {
  createStoryChangeDelta,
  invertStoryChangeDelta,
  isStoryGraphPositionDelta,
} from './story-history.delta.js';
export { applyStoryChangeDelta } from './story-history.apply.js';
export type {
  StoryChangeApplication,
  StoryChangeConflict,
  StoryChangeDelta,
} from './story-history.types.js';
