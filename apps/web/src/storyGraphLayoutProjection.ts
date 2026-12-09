import type { Story } from '@paralleax/shared';
import { getLinkedTriggerGroups, getTriggerNodeId, getTriggerNodePosition } from './storyGraph';
import {
  triggerLayoutWidth,
  triggerNodeSize,
  type LayoutVertex,
  type Projection,
  type StoryGraphLayoutOptions,
} from './storyGraphLayoutTypes';
import { getInteractionKey, getInteractionSize, getTriggerKey } from './storyGraphLayoutUtils';

export function buildProjection(story: Story, options: StoryGraphLayoutOptions): Projection {
  const vertices: LayoutVertex[] = story.interactions.map((interaction, index) => {
    const size = getInteractionSize(interaction.id, options.interactionSizes);
    return {
      key: getInteractionKey(interaction.id),
      nodeId: interaction.id,
      kind: 'interaction',
      width: size.width,
      height: size.height,
      layoutWidth: size.width,
      currentPosition: interaction.position,
      order: index * 10_000,
      interactionId: interaction.id,
    };
  });
  const knownInteractionIds = new Set(story.interactions.map(({ id }) => id));
  const incoming = new Map(vertices.map(({ key }) => [key, new Set<string>()]));
  const outgoing = new Map(vertices.map(({ key }) => [key, new Set<string>()]));
  addTriggerVertices(story, knownInteractionIds, { vertices, incoming, outgoing });
  return {
    vertices,
    byKey: new Map(vertices.map((vertex) => [vertex.key, vertex])),
    incoming,
    outgoing,
  };
}

interface ProjectionBuilderState {
  vertices: LayoutVertex[];
  incoming: Map<string, Set<string>>;
  outgoing: Map<string, Set<string>>;
}

function addTriggerVertices(
  story: Story,
  knownInteractionIds: Set<string>,
  state: ProjectionBuilderState,
): void {
  story.interactions.forEach((target, targetIndex) => {
    getLinkedTriggerGroups(target).forEach((group, groupIndex) => {
      const key = getTriggerKey(target.id, group.primaryTrigger.id);
      const triggerVertex: LayoutVertex = {
        key,
        nodeId: getTriggerNodeId(target.id, group.primaryTrigger.id),
        kind: 'trigger',
        width: triggerNodeSize,
        height: triggerNodeSize,
        layoutWidth: triggerLayoutWidth,
        currentPosition: getTriggerNodePosition({
          story,
          target,
          targetIndex,
          group,
          triggerIndex: groupIndex,
        }),
        order: targetIndex * 10_000 + groupIndex + 1,
        interactionId: target.id,
        triggerIds: group.triggers.map(({ id }) => id),
      };
      state.vertices.push(triggerVertex);
      state.incoming.set(key, new Set());
      state.outgoing.set(key, new Set());

      for (const inputId of group.inputInteractionIds) {
        if (!knownInteractionIds.has(inputId)) {
          continue;
        }
        addEdge(getInteractionKey(inputId), key, state.incoming, state.outgoing);
      }
      addEdge(key, getInteractionKey(target.id), state.incoming, state.outgoing);
    });
  });
}

function addEdge(
  source: string,
  target: string,
  incoming: Map<string, Set<string>>,
  outgoing: Map<string, Set<string>>,
) {
  outgoing.get(source)?.add(target);
  incoming.get(target)?.add(source);
}
