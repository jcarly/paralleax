import {
  readStoryEditorContextPage,
  readStoryEditorInteractionContentPage,
  readStoryEditorInteractionPage,
  readStoryEditorTriggerContentPage,
  readStoryEditorTriggerPage,
} from './story-editor.persistence';
import {
  client,
  query,
  expectedContextPage,
  mockContextQueries,
} from './story-editor.persistence.context-fixtures';
import {
  expectedInteractionStructurePage,
  expectedTriggerStructurePage,
  mockStructureQueries,
  structurePageOptions,
} from './story-editor.persistence.structure-fixtures';
import {
  contentPageOptions,
  expectedInteractionContentPage,
  expectedTriggerContentPage,
  mockContentQueries,
} from './story-editor.persistence.content-fixtures';

beforeEach(() => query.mockReset());

it('maps every context collection and optional field', async () => {
  mockContextQueries();

  const result = await readStoryEditorContextPage(client, {
    storyId: 'story-1',
    revision: 7,
    page: 1,
    pageSize: 4,
  });

  expect(result).toEqual(expectedContextPage());
  expect(query).toHaveBeenCalledTimes(9);
  expect(query).toHaveBeenCalledWith(expect.any(String), ['story-1', 5, 0]);
});

it('can omit graph decorations from a context page', async () => {
  query.mockResolvedValue({ rows: [] });

  const result = await readStoryEditorContextPage(
    client,
    { storyId: 'story-1', revision: 1, page: 1, pageSize: 10 },
    false,
  );

  expect(result.hasMore).toBe(false);
  expect(result.graphDecorations).toEqual([]);
  expect(query).toHaveBeenCalledTimes(7);
  expect(query.mock.calls.some(([sql]) => String(sql).includes('graph_decorations'))).toBe(false);
  expect(query.mock.calls.some(([sql]) => String(sql).includes('story_groups'))).toBe(true);
});

it('maps interaction and trigger structure pages', async () => {
  mockStructureQueries();

  const interactionPage = await readStoryEditorInteractionPage(client, structurePageOptions());
  expect(interactionPage).toEqual(expectedInteractionStructurePage());

  const triggerPage = await readStoryEditorTriggerPage(client, structurePageOptions());
  expect(triggerPage).toEqual(expectedTriggerStructurePage());
});

it('does not announce a seventh page when page six is exactly full', async () => {
  query.mockResolvedValueOnce({
    rows: Array.from({ length: 100 }, (_, index) => ({
      id: `interaction-${index + 501}`,
      title: `Interaction ${index + 501}`,
      position_x: index,
      position_y: index,
      location_id: null,
      sort_order: index + 500,
    })),
  });

  const result = await readStoryEditorInteractionPage(client, {
    storyId: 'story-1',
    revision: 4,
    page: 6,
    pageSize: 100,
  });

  expect(result.interactions).toHaveLength(100);
  expect(result.hasMore).toBe(false);
  expect(query).toHaveBeenCalledWith(expect.any(String), ['story-1', 101, 500]);
});

it('does not query trigger inputs for an empty trigger page', async () => {
  query.mockResolvedValue({ rows: [] });

  const result = await readStoryEditorTriggerPage(client, {
    storyId: 'story-1',
    revision: 1,
    page: 1,
    pageSize: 10,
  });

  expect(result.triggers).toEqual([]);
  expect(query).toHaveBeenCalledTimes(1);
});

it('maps interaction and trigger content pages', async () => {
  mockContentQueries();

  const interactionPage = await readStoryEditorInteractionContentPage(client, contentPageOptions());
  expect(interactionPage).toEqual(expectedInteractionContentPage());

  const triggerPage = await readStoryEditorTriggerContentPage(client, contentPageOptions());
  expect(triggerPage).toEqual(expectedTriggerContentPage());
});

it('does not query related interaction content for an empty page', async () => {
  query.mockResolvedValue({ rows: [] });

  const result = await readStoryEditorInteractionContentPage(client, {
    storyId: 'story-1',
    revision: 2,
    page: 1,
    pageSize: 10,
  });

  expect(result.interactions).toEqual([]);
  expect(query).toHaveBeenCalledTimes(1);
});
