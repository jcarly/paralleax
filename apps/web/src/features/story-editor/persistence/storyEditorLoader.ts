import type {
  Story,
  StoryEditorBootstrap,
  StoryEditorInteractionContentPage,
  StoryEditorInteractionPage,
  StoryEditorLoadingProjection,
  StoryEditorTriggerContentPage,
  StoryEditorTriggerPage,
} from '@paralleax/shared';
import { api } from '../../../api';
import {
  appendStoryContextPage,
  assertStoryProjectionIds,
  assertStoryProjectionPage,
  createStoryContextAccumulator,
  createStoryLoadingProjection,
  projectStoryContext,
  StoryProjectionIntegrityError,
  StoryProjectionRevisionChangedError,
  type StoryContextAccumulator,
} from '../../story/storyProjectionLoading';

const MAX_REVISION_RETRIES = 2;
const STORY_EDITOR_CONTEXT_COUNT_KEYS = [
  'locations',
  'characters',
  'statDefinitions',
  'statAssignments',
  'itemDefinitions',
  'itemInstances',
  'groups',
  'graphDecorations',
] as const satisfies readonly (keyof StoryEditorBootstrap['contextCounts'])[];

export async function loadStoryEditorProjection(
  storyId: string,
  onProgress?: (projection: StoryEditorLoadingProjection) => void,
): Promise<Story> {
  for (let attempt = 0; attempt <= MAX_REVISION_RETRIES; attempt += 1) {
    try {
      return await loadConsistentStoryEditorProjection(storyId, onProgress);
    } catch (error) {
      if (
        !(error instanceof StoryProjectionRevisionChangedError) ||
        attempt === MAX_REVISION_RETRIES
      ) {
        throw error;
      }
    }
  }
  throw new StoryProjectionRevisionChangedError();
}

async function loadConsistentStoryEditorProjection(
  storyId: string,
  onProgress?: (projection: StoryEditorLoadingProjection) => void,
): Promise<Story> {
  const bootstrap = await api.getStoryEditorBootstrap(storyId);
  let story = createStoryLoadingProjection(bootstrap);
  onProgress?.({ story, phase: 'context' });
  const context = await loadContext(storyId, bootstrap);
  assertContextCounts(context, bootstrap);
  story = projectStoryContext(story, context);
  onProgress?.({ story, phase: 'interactions' });
  story = await loadInteractionStructure(storyId, bootstrap, story);
  onProgress?.({ story, phase: 'triggers' });
  story = await loadTriggerStructure(storyId, bootstrap, story);
  onProgress?.({ story, phase: 'content' });
  story = await loadInteractionContent(storyId, bootstrap, story, onProgress);
  story = await loadTriggerContent(storyId, bootstrap, story, onProgress);
  onProgress?.({ story, phase: 'ready' });
  return story;
}

async function loadInteractionStructure(
  storyId: string,
  bootstrap: StoryEditorBootstrap,
  story: Story,
): Promise<Story> {
  if (bootstrap.interactionCount === 0) {
    return story;
  }
  const interactions: StoryEditorInteractionPage['interactions'] = [];
  await readPages(
    (page) => api.getStoryEditorInteractionPage(storyId, page),
    bootstrap,
    (result) => interactions.push(...result.interactions),
    bootstrap.interactionCount,
  );
  assertStoryProjectionIds(
    'interaction structure',
    interactions.map(({ id }) => id),
    bootstrap.interactionCount,
  );
  return {
    ...story,
    interactions: interactions.map((interaction) => ({ ...interaction, body: '', triggers: [] })),
  };
}

async function loadTriggerStructure(
  storyId: string,
  bootstrap: StoryEditorBootstrap,
  story: Story,
): Promise<Story> {
  if (bootstrap.triggerCount === 0) {
    return story;
  }
  const triggers: StoryEditorTriggerPage['triggers'] = [];
  await readPages(
    (page) => api.getStoryEditorTriggerPage(storyId, page),
    bootstrap,
    (result) => triggers.push(...result.triggers),
    bootstrap.triggerCount,
  );
  assertStoryProjectionIds(
    'Trigger structure',
    triggers.map(({ id }) => id),
    bootstrap.triggerCount,
  );
  assertTriggerStructureReferences(triggers, story);
  const byInteraction = groupBy(triggers, ({ outputInteractionId }) => outputInteractionId);
  return {
    ...story,
    interactions: story.interactions.map((interaction) => ({
      ...interaction,
      triggers: (byInteraction.get(interaction.id) ?? []).map(
        ({ outputInteractionId: _outputInteractionId, ...trigger }) => trigger,
      ),
    })),
  };
}

function assertTriggerStructureReferences(
  triggers: StoryEditorTriggerPage['triggers'],
  story: Story,
): void {
  const interactionIds = new Set(story.interactions.map(({ id }) => id));
  const hasInvalidReference = triggers.some(
    ({ outputInteractionId, inputInteractionIds }) =>
      !interactionIds.has(outputInteractionId) ||
      inputInteractionIds.some((inputInteractionId) => !interactionIds.has(inputInteractionId)),
  );
  if (hasInvalidReference) {
    throw new StoryProjectionIntegrityError(
      'Trigger structure references an interaction outside the projection.',
    );
  }
}

async function loadInteractionContent(
  storyId: string,
  bootstrap: StoryEditorBootstrap,
  story: Story,
  onProgress?: (projection: StoryEditorLoadingProjection) => void,
): Promise<Story> {
  if (bootstrap.interactionCount === 0) {
    return story;
  }
  const content = new Map<string, StoryEditorInteractionContentPage['interactions'][number]>();
  const contentIds: string[] = [];
  await readPages(
    (page) => api.getStoryEditorInteractionContentPage(storyId, page),
    bootstrap,
    (result) => {
      for (const entry of result.interactions) {
        contentIds.push(entry.interactionId);
        content.set(entry.interactionId, entry);
      }
    },
    bootstrap.interactionCount,
  );
  assertStoryProjectionIds(
    'interaction content',
    contentIds,
    bootstrap.interactionCount,
    new Set(story.interactions.map(({ id }) => id)),
  );
  const nextStory = {
    ...story,
    interactions: story.interactions.map((interaction) => {
      const next = content.get(interaction.id);
      return next
        ? {
            ...interaction,
            body: next.body,
            durationMinutes: next.durationMinutes,
            characterIds: next.characterIds,
            statEffects: next.statEffects,
            itemEffects: next.itemEffects,
            conditionalTextBlocks: next.conditionalTextBlocks,
          }
        : interaction;
    }),
  };
  onProgress?.({ story: nextStory, phase: 'content' });
  return nextStory;
}

async function loadTriggerContent(
  storyId: string,
  bootstrap: StoryEditorBootstrap,
  story: Story,
  onProgress?: (projection: StoryEditorLoadingProjection) => void,
): Promise<Story> {
  if (bootstrap.triggerCount === 0) {
    return story;
  }
  const content = new Map<string, StoryEditorTriggerContentPage['triggers'][number]>();
  const contentIds: string[] = [];
  await readPages(
    (page) => api.getStoryEditorTriggerContentPage(storyId, page),
    bootstrap,
    (result) => {
      for (const entry of result.triggers) {
        contentIds.push(entry.triggerId);
        content.set(entry.triggerId, entry);
      }
    },
    bootstrap.triggerCount,
  );
  assertStoryProjectionIds(
    'Trigger content',
    contentIds,
    bootstrap.triggerCount,
    new Set(story.interactions.flatMap(({ triggers }) => triggers.map(({ id }) => id))),
  );
  const nextStory = {
    ...story,
    interactions: story.interactions.map((interaction) => ({
      ...interaction,
      triggers: interaction.triggers.map((trigger) => {
        const next = content.get(trigger.id);
        return next
          ? {
              ...trigger,
              conditionGroups: next.conditionGroups,
              ...(next.probabilityKey === undefined ? {} : { probabilityKey: next.probabilityKey }),
              appearanceProbability: next.appearanceProbability,
              timerSeconds: next.timerSeconds,
            }
          : trigger;
      }),
    })),
  };
  onProgress?.({ story: nextStory, phase: 'content' });
  return nextStory;
}

async function loadContext(
  storyId: string,
  bootstrap: StoryEditorBootstrap,
): Promise<StoryContextAccumulator> {
  const context = createStoryContextAccumulator();
  const totalCount = STORY_EDITOR_CONTEXT_COUNT_KEYS.reduce(
    (maximum, key) => Math.max(maximum, bootstrap.contextCounts[key]),
    0,
  );
  if (totalCount === 0) {
    return context;
  }
  await readPages(
    (page) => api.getStoryEditorContextPage(storyId, page),
    bootstrap,
    (result) => {
      appendStoryContextPage(context, result);
    },
    totalCount,
  );
  return context;
}

async function readPages<
  T extends { revision: number; page: number; pageSize: number; hasMore: boolean },
>(
  readPage: (page: number) => Promise<T>,
  bootstrap: StoryEditorBootstrap,
  onPage: (page: T) => void,
  totalCount?: number,
): Promise<void> {
  let pageNumber = 1;
  for (;;) {
    const page = await readPage(pageNumber);
    assertStoryProjectionPage(bootstrap.revision, pageNumber, page);
    onPage(page);
    if (totalCount !== undefined) {
      const expectedHasMore = page.page * page.pageSize < totalCount;
      if (page.hasMore !== expectedHasMore) {
        throw new StoryProjectionIntegrityError(
          `page ${page.page} has inconsistent continuation metadata.`,
        );
      }
    }
    if (!page.hasMore) {
      return;
    }
    pageNumber += 1;
  }
}

function assertContextCounts(
  context: StoryContextAccumulator,
  bootstrap: StoryEditorBootstrap,
): void {
  for (const key of STORY_EDITOR_CONTEXT_COUNT_KEYS) {
    assertStoryProjectionIds(
      `${key} context`,
      context[key].map(({ id }) => id),
      bootstrap.contextCounts[key],
    );
  }
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    grouped.set(keyOf(item), [...(grouped.get(keyOf(item)) ?? []), item]);
  }
  return grouped;
}
