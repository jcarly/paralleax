import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { StoryCommentThread } from '@paralleax/shared';
import * as elkLayout from '../storyGraphElkLayout';
import {
  api,
  cloneStory,
  FakeEventSource,
  renderEditor,
  setupStoryEditorTestSuite,
  storyWithTwoInteractions,
} from '../test/storyEditorTestHarness';
import { reactFlowFitViewMock } from '../test/reactFlowMock';

vi.mock('../api', async () => {
  const { createStoryApiMock } = await import('../test/mockStoryApi');
  return { api: createStoryApiMock() };
});

vi.mock('@xyflow/react', async () => {
  const { createReactFlowMock } = await import('../test/reactFlowMock');
  return createReactFlowMock();
});

// Inspector comment controls follow pointer events (mouse, touch and pen) on the
// innermost commentable field, and keyboard focus.
function hoverTitleCommentMarker(title: string) {
  fireEvent.pointerOver(screen.getByRole('button', { name: `Title: ${title}` }));
}

function hoverCommentField(fieldButton: HTMLElement) {
  fireEvent.pointerOver(fieldButton);
}

/** Keyboard focus on a field control reveals its comment control right after it. */
function focusCommentField(fieldButton: HTMLElement) {
  act(() => {
    fieldButton.focus();
  });
}

setupStoryEditorTestSuite();

const preloadStoryGraphElk = vi.spyOn(elkLayout, 'preloadStoryGraphElk');

beforeEach(() => {
  preloadStoryGraphElk.mockResolvedValue(undefined);
});

it('preloads ELK after the ready graph becomes idle', async () => {
  let runIdleWork: (() => void) | undefined;
  const requestIdleCallback = vi.fn((callback: () => void) => {
    runIdleWork = callback;
    return 1;
  });
  vi.stubGlobal('requestIdleCallback', requestIdleCallback);
  vi.stubGlobal('cancelIdleCallback', vi.fn());

  await renderEditor(storyWithTwoInteractions());

  await waitFor(() => {
    expect(requestIdleCallback).toHaveBeenCalledOnce();
  });
  expect(preloadStoryGraphElk).not.toHaveBeenCalled();

  runIdleWork?.();

  await waitFor(() => {
    expect(preloadStoryGraphElk).toHaveBeenCalledOnce();
  });
});

it('selects, inspects, and centers the interaction requested by the creation route', async () => {
  const story = storyWithTwoInteractions();

  await renderEditor(story, '/stories/story-1/edit?focusInteractionId=interaction-1');

  const inspector = await screen.findByRole('complementary', { name: 'Inspector' });
  expect(
    await within(inspector).findByRole(
      'button',
      { name: 'Title: Original title' },
      { timeout: 10_000 },
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByTestId('flow-node-interaction-1').querySelector('.interaction-node'),
  ).toHaveClass('selected');
  await waitFor(() => {
    expect(reactFlowFitViewMock).toHaveBeenCalledWith(
      expect.objectContaining({ nodes: [{ id: 'interaction-1' }] }),
    );
  });
});

it('opens the global comment list in the inspector and navigates to a contextual thread', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  const thread: StoryCommentThread = {
    id: 'thread-interaction-2',
    storyId: story.id,
    anchor: { kind: 'entity', targetType: 'interaction', targetId: 'interaction-2' },
    anchorLabel: 'Second interaction',
    status: 'open',
    createdBy: { id: 'user-1', displayName: 'Author' },
    createdAt: '2026-08-16T09:00:00.000Z',
    updatedAt: '2026-08-16T09:00:00.000Z',
    messages: [
      {
        id: 'message-1',
        threadId: 'thread-interaction-2',
        author: { id: 'user-1', displayName: 'Author' },
        body: 'Should this choice be clearer?',
        createdAt: '2026-08-16T09:00:00.000Z',
      },
    ],
  };
  vi.mocked(api.listCommentThreads).mockResolvedValue([thread]);

  await renderEditor(story);
  await user.click(await screen.findByRole('button', { name: /^Comments/ }));

  const commentList = screen.getByRole('complementary', { name: 'Story comments' });
  expect(commentList).toHaveClass('inspector-placement');
  const commentsInspector = screen.getByTestId('comments-inspector');
  expect(commentsInspector).toHaveClass('inspector', 'comments-inspector');
  expect(commentsInspector).toContainElement(commentList);
  await user.click(within(commentList).getByRole('button', { name: /Second interaction/ }));

  expect(
    await within(screen.getByRole('complementary', { name: 'Inspector' })).findByRole('button', {
      name: 'Title: Second interaction',
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Should this choice be clearer?')).toBeInTheDocument();
  expect(
    screen.getByTestId('flow-node-interaction-2').querySelector('.interaction-node'),
  ).toHaveClass('selected');
});

it('replaces the global comment list with the selected element inspector', async () => {
  const user = userEvent.setup();
  await renderEditor(storyWithTwoInteractions());

  await user.click(await screen.findByRole('button', { name: /^Comments/ }));
  expect(screen.getByTestId('comments-inspector')).toBeInTheDocument();

  await user.click(screen.getByTestId('flow-node-interaction-2'));

  expect(screen.queryByTestId('comments-inspector')).not.toBeInTheDocument();
  expect(screen.getByRole('complementary', { name: 'Inspector' })).toBeInTheDocument();
  expect(
    within(screen.getByRole('complementary', { name: 'Inspector' })).getByRole('button', {
      name: 'Title: Second interaction',
    }),
  ).toBeInTheDocument();
});

it('persists an authorized canvas post-it move through its existing anchor', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  const thread: StoryCommentThread = {
    id: 'thread-canvas',
    storyId: story.id,
    anchor: { kind: 'canvas', position: { x: 120, y: 180 } },
    anchorLabel: 'Story graph',
    status: 'open',
    createdBy: { id: 'user-1', displayName: 'Author' },
    createdAt: '2026-08-16T09:00:00.000Z',
    updatedAt: '2026-08-16T09:00:00.000Z',
    messages: [
      {
        id: 'message-canvas',
        threadId: 'thread-canvas',
        author: { id: 'user-1', displayName: 'Author' },
        body: 'Move this note.',
        createdAt: '2026-08-16T09:00:00.000Z',
      },
    ],
  };
  vi.mocked(api.listCommentThreads).mockResolvedValue([thread]);
  vi.mocked(api.updateCommentThreadAnchor).mockImplementation(
    async (_storyId, _threadId, anchor) => ({ ...thread, anchor }),
  );

  await renderEditor(story);
  await screen.findByTestId('flow-node-comment:thread-canvas');
  await user.click(screen.getByTestId('drag-node-comment:thread-canvas'));

  await waitFor(() => {
    expect(api.updateCommentThreadAnchor).toHaveBeenCalledWith('story-1', 'thread-canvas', {
      kind: 'canvas',
      position: { x: 145, y: 195 },
    });
  });
});

it('reports a failed canvas post-it move without keeping an unpersisted position', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  const thread: StoryCommentThread = {
    id: 'thread-failed-canvas',
    storyId: story.id,
    anchor: { kind: 'canvas', position: { x: 80, y: 90 } },
    anchorLabel: 'Story graph',
    status: 'open',
    createdBy: { id: 'user-1', displayName: 'Author' },
    createdAt: '2026-08-16T09:00:00.000Z',
    updatedAt: '2026-08-16T09:00:00.000Z',
    messages: [
      {
        id: 'message-failed-canvas',
        threadId: 'thread-failed-canvas',
        author: { id: 'user-1', displayName: 'Author' },
        body: 'This move will fail.',
        createdAt: '2026-08-16T09:00:00.000Z',
      },
    ],
  };
  vi.mocked(api.listCommentThreads).mockResolvedValue([thread]);
  vi.mocked(api.updateCommentThreadAnchor).mockRejectedValue(
    new Error('The connection was interrupted.'),
  );

  await renderEditor(story);
  await user.click(await screen.findByTestId('drag-node-comment:thread-failed-canvas'));

  expect(await screen.findByRole('alert')).toHaveTextContent('The connection was interrupted.');
  expect(screen.getByRole('button', { name: 'Reload comments' })).toBeInTheDocument();
  expect(screen.getByTestId('flow-node-comment:thread-failed-canvas')).toHaveAttribute(
    'data-node-x',
    '80',
  );
  expect(screen.getByTestId('flow-node-comment:thread-failed-canvas')).toHaveAttribute(
    'data-node-y',
    '90',
  );
});

it('keeps contextual comments collapsed until their inspector control is used', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.listCommentThreads).mockResolvedValue([
    {
      id: 'thread-interaction-2',
      storyId: story.id,
      anchor: { kind: 'entity', targetType: 'interaction', targetId: 'interaction-2' },
      anchorLabel: 'Second interaction',
      status: 'open',
      createdBy: { id: 'user-1', displayName: 'Author' },
      createdAt: '2026-08-16T09:00:00.000Z',
      updatedAt: '2026-08-16T09:00:00.000Z',
      messages: [
        {
          id: 'message-1',
          threadId: 'thread-interaction-2',
          author: { id: 'user-1', displayName: 'Author' },
          body: 'Keep this collapsed by default.',
          createdAt: '2026-08-16T09:00:00.000Z',
        },
      ],
    },
  ]);

  await renderEditor(story);
  await user.click(screen.getByTestId('flow-node-interaction-2'));

  expect(
    screen.queryByRole('complementary', { name: 'Comments for the selected element' }),
  ).not.toBeInTheDocument();
  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  await user.click(
    within(inspector).getByRole('button', { name: 'Open comments for this element' }),
  );

  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Collapse comments for this element' }));
  expect(
    screen.queryByRole('complementary', { name: 'Comments for the selected element' }),
  ).not.toBeInTheDocument();
});

it('keeps an entity comment action beside the comment toggle when the entity has discussions', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.listCommentThreads).mockResolvedValue([
    {
      id: 'thread-interaction-2',
      storyId: story.id,
      anchor: { kind: 'entity', targetType: 'interaction', targetId: 'interaction-2' },
      anchorLabel: 'Second interaction',
      status: 'open',
      createdBy: { id: 'user-1', displayName: 'Author' },
      createdAt: '2026-08-16T09:00:00.000Z',
      updatedAt: '2026-08-16T09:00:00.000Z',
      messages: [],
    },
  ]);

  await renderEditor(story);
  await user.click(screen.getByTestId('flow-node-interaction-2'));

  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  expect(
    within(inspector).getByRole('button', { name: 'Open comments for this element' }),
  ).toBeInTheDocument();
  await user.click(within(inspector).getByRole('button', { name: 'Comment on this element' }));

  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Comment' })).toBeInTheDocument();
});

it('opens an anchored text discussion from its inspector field marker', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.listCommentThreads).mockResolvedValue([
    {
      id: 'thread-interaction-title',
      storyId: story.id,
      anchor: {
        kind: 'text',
        targetType: 'interaction',
        targetId: 'interaction-2',
        field: 'title',
        selector: {
          exact: 'Second interaction',
          prefix: '',
          suffix: '',
          start: 0,
          end: 18,
          sourceHash: 'title-hash',
        },
      },
      anchorLabel: 'Second interaction',
      status: 'open',
      createdBy: { id: 'user-1', displayName: 'Author' },
      createdAt: '2026-08-16T09:00:00.000Z',
      updatedAt: '2026-08-16T09:00:00.000Z',
      messages: [
        {
          id: 'message-title',
          threadId: 'thread-interaction-title',
          author: { id: 'user-1', displayName: 'Author' },
          body: 'The title needs more context.',
          createdAt: '2026-08-16T09:00:00.000Z',
        },
      ],
    },
  ]);

  await renderEditor(story);
  await user.click(screen.getByTestId('flow-node-interaction-2'));

  expect(
    screen.queryByRole('complementary', { name: 'Comments for the selected element' }),
  ).not.toBeInTheDocument();
  hoverTitleCommentMarker('Second interaction');
  fireEvent.click(screen.getByRole('button', { name: 'Open comments for Title' }));

  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  expect(screen.getByText('The title needs more context.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Reply' })).toBeInTheDocument();
});

it('creates a semantic field discussion from an inspector control', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.createCommentThread).mockImplementation(async (_storyId, anchor, body) => ({
    id: 'thread-interaction-duration',
    storyId: story.id,
    anchor,
    anchorLabel: 'Second interaction: Duration',
    status: 'open',
    createdBy: { id: 'user-1', displayName: 'Author' },
    createdAt: '2026-08-16T09:00:00.000Z',
    updatedAt: '2026-08-16T09:00:00.000Z',
    messages: [
      {
        id: 'message-duration',
        threadId: 'thread-interaction-duration',
        author: { id: 'user-1', displayName: 'Author' },
        body,
        createdAt: '2026-08-16T09:00:00.000Z',
      },
    ],
  }));

  await renderEditor(story);
  await user.click(screen.getByTestId('flow-node-interaction-2'));
  focusCommentField(screen.getByRole('button', { name: 'Duration: No time change' }));
  expect(screen.getByRole('button', { name: 'Comment on Duration' })).toBeInTheDocument();
  hoverCommentField(screen.getByRole('button', { name: 'Duration: No time change' }));
  fireEvent.click(screen.getByRole('button', { name: 'Comment on Duration' }));

  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Interaction: Duration')).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: 'Comment' }), 'Check the pacing.');
  await user.click(screen.getByRole('button', { name: 'Send' }));

  await waitFor(() => {
    expect(api.createCommentThread).toHaveBeenCalledWith(
      'story-1',
      {
        kind: 'field',
        targetType: 'interaction',
        targetId: 'interaction-2',
        field: 'duration',
      },
      'Check the pacing.',
    );
  });
  expect(screen.getByRole('button', { name: 'Open comments for Duration' })).toHaveTextContent('1');
});

it('applies remote story content, positions, context, and decorations without reloading', async () => {
  vi.stubGlobal('EventSource', FakeEventSource);
  await renderEditor();
  fireEvent.click(screen.getByRole('button', { name: /Locations/ }));

  const remote = cloneStory();
  remote.revision = 2;
  remote.title = 'Remote story title';
  remote.interactions[0].title = 'Remote interaction';
  remote.interactions[0].position = { x: 420, y: 260 };
  remote.locations = [
    { id: 'remote-location', name: 'Remote location', description: 'Created elsewhere' },
  ];
  remote.graphDecorations = [
    {
      id: 'remote-decoration',
      kind: 'text',
      position: { x: 30, y: 40 },
      text: 'Remote note',
      color: '#123456',
      fontSize: 24,
      fontFamily: 'sans',
      fontWeight: 'normal',
      fontStyle: 'normal',
    },
  ];
  vi.mocked(api.getStory).mockResolvedValue(cloneStory(remote));

  const source = FakeEventSource.instances.find(({ url }) => url === '/api/stories/story-1/events');
  expect(source).toBeDefined();
  act(() => source?.emit('story-changed'));

  expect(await screen.findByDisplayValue('Remote story title')).toBeInTheDocument();
  expect(await screen.findByText('Remote interaction')).toBeInTheDocument();
  expect(await screen.findByText('Remote location')).toBeInTheDocument();
  expect(await screen.findByText('Remote note')).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByTestId('flow-node-interaction-1')).toHaveAttribute('data-node-x', '420');
    expect(screen.getByTestId('flow-node-interaction-1')).toHaveAttribute('data-node-y', '260');
  });
});

it('keeps an active local draft until it is saved before applying a remote refresh', async () => {
  vi.stubGlobal('EventSource', FakeEventSource);
  await renderEditor();
  fireEvent.click(screen.getByRole('button', { name: /Locations/ }));

  const combined = cloneStory();
  combined.revision = 3;
  combined.title = 'Local draft';
  combined.locations = [
    { id: 'remote-location', name: 'Remote location', description: 'Created elsewhere' },
  ];
  vi.mocked(api.renameStory).mockResolvedValue(cloneStory(combined));
  vi.mocked(api.getStory).mockResolvedValue(cloneStory(combined));

  const titleInput = screen.getByDisplayValue('Test story');
  fireEvent.focus(titleInput);
  fireEvent.change(titleInput, { target: { value: 'Local draft' } });
  const source = FakeEventSource.instances.find(({ url }) => url === '/api/stories/story-1/events');
  act(() => source?.emit('story-changed'));
  await act(() => new Promise((resolve) => setTimeout(resolve, 120)));

  expect(titleInput).toHaveValue('Local draft');
  expect(api.getStory).toHaveBeenCalledOnce();

  fireEvent.blur(titleInput);
  expect(await screen.findByText('Remote location')).toBeInTheDocument();
  expect(screen.getByDisplayValue('Local draft')).toBeInTheDocument();
  expect(api.renameStory).toHaveBeenCalledWith('story-1', 'Local draft');
  expect(api.getStory).toHaveBeenCalledTimes(2);
});
