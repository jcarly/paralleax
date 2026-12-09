import {
  ensureStoryInteractionPositions,
  type Interaction,
  type Position,
  type Story,
  type Trigger,
} from '@paralleax/shared';
import {
  getPositionedStoryGraphFallbackPosition,
  type StoryGraphClickCreation,
} from './storyGraphCreationFallback';
import type { StoryGraphLayoutOptions } from './storyGraphLayout';

export type { StoryGraphClickCreation } from './storyGraphCreationFallback';

const placeholderInteractionIdBase = '__paralleax_new_interaction__';
const placeholderTriggerIdBase = '__paralleax_new_trigger__';

interface StoryCreationContext {
  story: Story;
  interactionId: string;
  triggerId: string;
  source: Story['interactions'][number] | undefined;
  target: Story['interactions'][number] | undefined;
}

interface ProjectedCreation {
  story: Story;
  targets: Array<
    | { type: 'interaction'; interactionId: string }
    | { type: 'trigger'; interactionId: string; triggerId: string }
  >;
}

export async function getStoryGraphClickCreationPosition(
  story: Story,
  creation: StoryGraphClickCreation,
  options: StoryGraphLayoutOptions = {},
): Promise<Position | undefined> {
  const context = prepareCreationContext(story, creation);
  if (!context) {
    return undefined;
  }
  const fallbackPosition = getPositionedStoryGraphFallbackPosition(context.story, creation);
  if (!fallbackPosition) {
    return undefined;
  }
  const projected = projectStoryCreation(context, fallbackPosition);
  try {
    return await getLayoutPosition(projected, options, context.interactionId, fallbackPosition);
  } catch {
    return fallbackPosition;
  }
}

function prepareCreationContext(
  story: Story,
  creation: StoryGraphClickCreation,
): StoryCreationContext | undefined {
  const positionedStory = ensureStoryInteractionPositions(story);
  const interactionId = getUnusedId(
    placeholderInteractionIdBase,
    new Set(positionedStory.interactions.map(({ id }) => id)),
  );
  const triggerIds = new Set(
    positionedStory.interactions.flatMap((interaction) => interaction.triggers.map(({ id }) => id)),
  );
  const source =
    creation.kind === 'child'
      ? positionedStory.interactions.find(({ id }) => id === creation.sourceId)
      : undefined;
  const target =
    creation.kind === 'parent'
      ? positionedStory.interactions.find(({ id }) => id === creation.targetId)
      : undefined;
  if ((creation.kind === 'child' && !source) || (creation.kind === 'parent' && !target)) {
    return undefined;
  }
  return {
    story: positionedStory,
    interactionId,
    triggerId: getUnusedId(placeholderTriggerIdBase, triggerIds),
    source,
    target,
  };
}

function projectStoryCreation(
  context: StoryCreationContext,
  position: Position,
): ProjectedCreation {
  const placeholderTrigger = createPlaceholderTrigger(
    context.triggerId,
    context.source ? [context.source.id] : [],
  );
  const placeholder: Interaction = {
    id: context.interactionId,
    title: 'New interaction',
    body: '',
    position,
    triggers: [placeholderTrigger],
  };
  const linkedParentTrigger = context.target
    ? createPlaceholderTrigger(context.triggerId, [context.interactionId])
    : undefined;
  const targets: ProjectedCreation['targets'] = [
    { type: 'interaction', interactionId: context.interactionId },
  ];
  if (context.source) {
    targets.push({
      type: 'trigger',
      interactionId: context.interactionId,
      triggerId: context.triggerId,
    });
  } else if (context.target) {
    targets.push({
      type: 'trigger',
      interactionId: context.target.id,
      triggerId: context.triggerId,
    });
  }
  return {
    story: {
      ...context.story,
      interactions: [
        ...context.story.interactions.map((interaction) =>
          interaction.id === context.target?.id && linkedParentTrigger
            ? { ...interaction, triggers: [...interaction.triggers, linkedParentTrigger] }
            : interaction,
        ),
        placeholder,
      ],
    },
    targets,
  };
}

function createPlaceholderTrigger(id: string, inputInteractionIds: string[]): Trigger {
  return {
    id,
    inputInteractionIds,
    conditionGroups: [{ id, conditions: [] }],
    appearanceProbability: 100,
    timerSeconds: null,
  };
}

async function getLayoutPosition(
  projected: ProjectedCreation,
  options: StoryGraphLayoutOptions,
  interactionId: string,
  fallbackPosition: Position,
): Promise<Position> {
  const { computeStoryGraphElkLayout } = await import('./storyGraphElkLayout');
  const layout = await computeStoryGraphElkLayout(projected.story, {
    ...options,
    scope: { kind: 'selection', targets: projected.targets },
  });
  return (
    layout.interactionUpdates.find((update) => update.interactionId === interactionId)?.position ??
    fallbackPosition
  );
}

function getUnusedId(base: string, usedIds: ReadonlySet<string>) {
  let id = base;
  let suffix = 1;
  while (usedIds.has(id)) {
    id = `${base}${suffix}`;
    suffix += 1;
  }
  return id;
}
