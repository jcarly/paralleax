import type { Story } from '@paralleax/shared';
import { layoutProjection } from './storyGraphLayoutEngine';
import { buildProjection } from './storyGraphLayoutProjection';
import { projectStoryGraphLayoutScopeFromProjection } from './storyGraphLayoutScope';
import type {
  StoryGraphLayoutOptions,
  StoryGraphLayoutResult,
  StoryGraphLayoutScope,
} from './storyGraphLayoutTypes';

export function computeLegacyStoryGraphLayout(
  story: Story,
  scope: StoryGraphLayoutScope,
  options: StoryGraphLayoutOptions = {},
): StoryGraphLayoutResult {
  const projection = buildProjection(story, options);
  if (projection.vertices.length === 0) {
    return { interactionUpdates: [], triggerUpdates: [], affectedNodeIds: [] };
  }
  const canonicalPositions = layoutProjection(projection);
  return projectStoryGraphLayoutScopeFromProjection(story, projection, scope, canonicalPositions);
}

export { projectStoryGraphLayoutScope } from './storyGraphLayoutScope';
export type {
  InteractionPositionUpdate,
  StoryGraphLayoutOptions,
  StoryGraphLayoutResult,
  StoryGraphLayoutScope,
  StoryGraphLayoutTarget,
} from './storyGraphLayoutTypes';
