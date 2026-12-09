import { requireValue } from '../test/assertions';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { Story } from '@paralleax/shared';
import { StoryList } from './StoryList';
import { api } from '../api';
import { loadStoryEditor, loadStoryPlayer } from './storyRouteLoaders';
import { changeInterfaceLanguage } from '../i18n';
import {
  administrator,
  filterStorySummaries,
  setupStoryListTestSuite,
  standardUser,
  stories,
  storyPage,
  storyWithOpeningPath,
} from './storyListTestSupport';

vi.mock('../api', () => ({
  api: {
    listStories: vi.fn(),
    listPublicStories: vi.fn(),
    createStory: vi.fn(),
    createDemoStories: vi.fn(),
    importChoiceScript: vi.fn(),
    importReportUrl: vi.fn((importId: string) => `/api/imports/${importId}/report`),
    importQsp: vi.fn(),
    importUnlimitedQsp: vi.fn(),
    deleteStory: vi.fn(),
  },
}));

vi.mock('./storyRouteLoaders', () => ({
  loadStoryEditor: vi.fn(() => Promise.resolve()),
  loadStoryPlayer: vi.fn(() => Promise.resolve()),
}));

function StoryEditorRouteProbe() {
  const location = useLocation();
  const destination = `${location.pathname}${location.search}`;
  return <h1>Story editor {destination}</h1>;
}

setupStoryListTestSuite();

it('loads and displays stories with edit and play links', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage(structuredClone(stories)));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'First story' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Second story' })).toBeInTheDocument();
  expect(api.listStories).toHaveBeenCalledOnce();
  expect(api.listPublicStories).not.toHaveBeenCalled();
  const firstCard = requireValue(
    screen.getByRole('heading', { name: 'First story' }).closest('article'),
    'first story card',
  );
  expect(within(firstCard).queryByRole('img')).not.toBeInTheDocument();
  expect(firstCard.querySelector('dl')).toBeNull();
  expect(within(firstCard).queryByText('Interactions')).not.toBeInTheDocument();
  expect(within(firstCard).getByRole('link', { name: 'Edit' })).toHaveAttribute(
    'href',
    '/stories/story-1/edit',
  );
  expect(within(firstCard).getByRole('link', { name: 'Edit' })).toHaveClass('product-primary');
  expect(within(firstCard).getByRole('link', { name: 'Read' })).toHaveClass('product-secondary');
  expect(within(firstCard).getByRole('link', { name: 'Read' })).toHaveAttribute(
    'href',
    '/stories/story-1/play',
  );
  expect(within(firstCard).getByRole('link', { name: 'Access' })).toHaveAttribute(
    'href',
    '/stories/story-1/edit?settings=access',
  );
  expect(screen.getByRole('button', { name: 'New story' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Generate demos' })).not.toBeInTheDocument();

  const editLink = within(firstCard).getByRole('link', { name: 'Edit' });
  const readLink = within(firstCard).getByRole('link', { name: 'Read' });
  await user.hover(editLink);
  expect(loadStoryEditor).toHaveBeenCalled();
  const editorPreloads = vi.mocked(loadStoryEditor).mock.calls.length;
  fireEvent.focus(editLink);
  expect(loadStoryEditor).toHaveBeenCalledTimes(editorPreloads + 1);
  await user.hover(readLink);
  expect(loadStoryPlayer).toHaveBeenCalled();
  const playerPreloads = vi.mocked(loadStoryPlayer).mock.calls.length;
  fireEvent.focus(readLink);
  expect(loadStoryPlayer).toHaveBeenCalledTimes(playerPreloads + 1);
});

it('shows library actions as icons with focus tooltips', async () => {
  vi.mocked(api.listStories).mockResolvedValue(storyPage(structuredClone(stories)));
  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  const firstCard = requireValue(
    (await screen.findByRole('heading', { name: 'First story' })).closest('article'),
    'first story card',
  );
  const accessLink = within(firstCard).getByRole('link', { name: 'Access' });
  expect(accessLink).toHaveTextContent('');
  fireEvent.focus(accessLink);
  expect(document.getElementById(accessLink.getAttribute('aria-describedby') ?? '')).toHaveClass(
    'is-visible',
  );
});

it('offers native export only for editable stories', async () => {
  vi.mocked(api.listStories).mockResolvedValue(storyPage(structuredClone(stories)));
  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  const editable = (await screen.findByRole('heading', { name: 'First story' })).closest('article');
  const readerOnly = screen.getByRole('heading', { name: 'Second story' }).closest('article');
  if (!editable || !readerOnly) {
    throw new Error('Missing Story cards');
  }
  expect(within(editable).getByRole('link', { name: 'Export' })).toHaveAttribute(
    'href',
    '/api/stories/story-1/export',
  );
  expect(within(readerOnly).queryByRole('link', { name: 'Export' })).not.toBeInTheDocument();
});

it('loads the anonymous catalogue without authoring actions', async () => {
  vi.mocked(api.listPublicStories).mockResolvedValue(
    storyPage([
      {
        ...structuredClone(stories[0]),
        access: { visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' },
        capabilities: { canRead: true, canEdit: false, canManage: false, canComment: false },
      },
    ]),
  );

  render(
    <MemoryRouter>
      <StoryList user={null} />
    </MemoryRouter>,
  );

  const card = requireValue(
    (await screen.findByRole('heading', { name: 'First story' })).closest('article'),
    'first story card',
  );
  expect(screen.getByRole('heading', { name: 'Stories' })).toBeInTheDocument();
  expect(api.listPublicStories).toHaveBeenCalledOnce();
  expect(api.listStories).not.toHaveBeenCalled();
  expect(within(card).getByRole('link', { name: 'Read' })).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'Read' })).toHaveClass('product-primary');
  expect(within(card).queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('link', { name: 'Access' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'New story' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Generate demos' })).not.toBeInTheDocument();
});

it('opens a newly created story in the editor', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([structuredClone(stories[0])]));
  vi.mocked(api.createStory).mockResolvedValue(storyWithOpeningPath());
  const onStoryCreated = vi.fn();

  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={<StoryList user={standardUser} onStoryCreated={onStoryCreated} />}
        />
        <Route path="/stories/story-3/edit" element={<StoryEditorRouteProbe />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'First story' });

  await user.click(screen.getByRole('button', { name: 'New story' }));
  await user.type(screen.getByLabelText('Story title'), 'New story');
  await user.click(screen.getByRole('button', { name: 'Create story' }));
  expect(
    await screen.findByRole('heading', {
      name: 'Story editor /stories/story-3/edit?focusInteractionId=story-3-root',
    }),
  ).toBeInTheDocument();
  expect(api.createStory).toHaveBeenCalledWith('New story');
  expect(onStoryCreated).toHaveBeenCalledWith('story-3');
});

async function openDeleteDialog(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'First story' });
  const firstCard = requireValue(
    screen.getByRole('heading', { name: 'First story' }).closest('article'),
    'first story card',
  );
  const deleteButton = within(firstCard).getByRole('button', { name: 'Delete' });
  fireEvent.focus(deleteButton);
  expect(deleteButton).toHaveAttribute('aria-describedby');
  expect(document.getElementById(deleteButton.getAttribute('aria-describedby') ?? '')).toHaveClass(
    'is-visible',
  );
  await user.click(deleteButton);
  const dialog = await screen.findByRole('dialog', { name: 'Delete this story?' });
  expect(dialog).toHaveAccessibleDescription('Delete “First story”? This cannot be undone.');
  return { deleteButton, dialog };
}

function renderStoryList() {
  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
}

it('story deletion: focuses Cancel and leaves the story untouched on cancel or Escape', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([structuredClone(stories[0])]));
  renderStoryList();
  const { deleteButton, dialog } = await openDeleteDialog(user);
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(deleteButton);
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(api.deleteStory).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: 'First story' })).toBeInTheDocument();
});

it('story deletion: deletes once and removes the card only after success', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories)
    .mockResolvedValueOnce(storyPage([structuredClone(stories[0])]))
    .mockResolvedValueOnce(storyPage([]));
  let finish: () => void = () => undefined;
  vi.mocked(api.deleteStory).mockReturnValue(
    new Promise<undefined>((resolve) => {
      finish = () => {
        resolve(undefined);
      };
    }),
  );
  renderStoryList();
  const { dialog } = await openDeleteDialog(user);

  const confirm = within(dialog).getByRole('button', { name: 'Delete' });
  await user.click(confirm);
  await user.click(confirm);
  expect(confirm).toHaveAttribute('aria-disabled', 'true');
  expect(confirm).toHaveFocus();
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(within(dialog).getByRole('button', { name: 'Close' })).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'First story' })).toBeInTheDocument();

  finish();
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'First story' })).not.toBeInTheDocument();
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(api.deleteStory).toHaveBeenCalledTimes(1);
  expect(api.deleteStory).toHaveBeenCalledWith('story-1');
  expect(api.listStories).toHaveBeenCalledTimes(2);
  expect(document.body).not.toHaveFocus();
});

it('story deletion: stays open with an error after a failure and allows a retry', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories)
    .mockResolvedValueOnce(storyPage([structuredClone(stories[0])]))
    .mockResolvedValueOnce(storyPage([]));
  vi.mocked(api.deleteStory)
    .mockRejectedValueOnce(new Error('network down'))
    .mockResolvedValueOnce(undefined);
  renderStoryList();
  const { dialog } = await openDeleteDialog(user);

  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'First story' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeEnabled();

  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'First story' })).not.toBeInTheDocument();
  });
  expect(api.deleteStory).toHaveBeenCalledTimes(2);
});

it('creates the demo story catalog from the list', async () => {
  const user = userEvent.setup();
  const demoStory: Story = {
    id: 'story-demo',
    title: 'Demo 1: paths only',
    createdAt: '2026-07-14T08:00:00.000Z',
    updatedAt: '2026-07-14T08:00:00.000Z',
    interactions: [
      {
        id: 'demo-root',
        title: 'Root',
        body: '',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'demo-trigger', inputInteractionIds: [], conditions: [] }],
      },
    ],
  };
  vi.mocked(api.listStories).mockResolvedValue(storyPage([structuredClone(stories[0])]));
  const secondDemo = {
    ...demoStory,
    id: 'story-demo-2',
    title: 'Demo 2: visited interaction conditions',
  };
  vi.mocked(api.createDemoStories).mockResolvedValue([demoStory, secondDemo]);

  render(
    <MemoryRouter>
      <StoryList user={administrator} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'First story' });

  await user.click(screen.getByRole('button', { name: 'Generate demos' }));

  await screen.findByRole('heading', { name: 'Demo 1: paths only' });
  expect(
    await screen.findByRole('heading', { name: 'Demo 2: visited interaction conditions' }),
  ).toBeInTheDocument();
  expect(api.createDemoStories).toHaveBeenCalledOnce();
});

it('searches, filters by resolved capabilities and ownership, and switches layout', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockImplementation(async (options) => filterStorySummaries(options));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'First story' });

  await user.type(screen.getByRole('searchbox', { name: 'Search stories' }), 'Second');
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'First story' })).not.toBeInTheDocument();
  });
  expect(await screen.findByRole('heading', { name: 'Second story' })).toBeInTheDocument();

  await user.clear(screen.getByRole('searchbox', { name: 'Search stories' }));
  await user.click(screen.getByRole('button', { name: 'Editable by me' }));
  expect(await screen.findByRole('heading', { name: 'First story' })).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'Second story' })).not.toBeInTheDocument();
  });

  await user.click(screen.getByRole('button', { name: 'Commentable by me' }));
  expect(await screen.findByRole('heading', { name: 'First story' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Second story' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Created by me' }));
  expect(await screen.findByRole('heading', { name: 'First story' })).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'Second story' })).not.toBeInTheDocument();
  });

  await user.click(screen.getByRole('button', { name: 'List view' }));
  expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
});

it('shows a distinct loading error and recovers on retry', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories)
    .mockRejectedValueOnce(new Error('API unavailable'))
    .mockResolvedValueOnce(storyPage([structuredClone(stories[0])]));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );

  const alert = await screen.findByRole('alert');
  expect(within(alert).getByRole('heading', { name: 'Stories could not be loaded' })).toBeVisible();
  expect(within(alert).getByText('API unavailable')).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'No stories found' })).not.toBeInTheDocument();
  expect(screen.queryByText('0 stories')).not.toBeInTheDocument();

  await user.click(within(alert).getByRole('button', { name: 'Retry' }));

  expect(await screen.findByRole('heading', { name: 'First story' })).toBeVisible();
  expect(api.listStories).toHaveBeenCalledTimes(2);
});

it('prevents duplicate story creation while the first request is unresolved', async () => {
  const user = userEvent.setup();
  let finishCreation!: (story: Story) => void;
  const creation = new Promise<Story>((resolve) => {
    finishCreation = resolve;
  });
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.createStory).mockReturnValue(creation);

  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<StoryList user={standardUser} />} />
        <Route path="/stories/story-created-once/edit" element={<h1>Story editor</h1>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  await user.click(screen.getByRole('button', { name: 'New story' }));
  await user.type(screen.getByLabelText('Story title'), 'Only once');
  const createButton = screen.getByRole('button', { name: 'Create story' });

  await user.dblClick(createButton);

  expect(api.createStory).toHaveBeenCalledOnce();
  screen.getByLabelText('Story title').focus();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog', { name: 'Create a story' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled();

  await act(async () => {
    finishCreation({
      id: 'story-created-once',
      title: 'Only once',
      createdAt: '2026-07-14T08:00:00.000Z',
      updatedAt: '2026-07-14T08:00:00.000Z',
      interactions: [],
    });
  });
  expect(await screen.findByRole('heading', { name: 'Story editor' })).toBeVisible();
});

it('closes the creation dialog with Escape and restores its opening control', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  const openingControl = screen.getByRole('button', { name: 'New story' });

  await user.click(openingControl);

  const title = screen.getByLabelText('Story title');
  expect(title).toHaveFocus();

  await user.keyboard('{Escape}');

  expect(screen.queryByRole('dialog', { name: 'Create a story' })).not.toBeInTheDocument();
  await waitFor(() => {
    expect(openingControl).toHaveFocus();
  });
});

it('focuses and closes the import dialog without losing its opening control', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  const openingControl = screen.getByRole('button', { name: 'Import a story' });

  await user.click(openingControl);

  expect(await screen.findByLabelText('ChoiceScript scene files')).toHaveFocus();
  await user.keyboard('{Escape}');

  expect(
    screen.queryByRole('dialog', { name: 'Import a ChoiceScript project' }),
  ).not.toBeInTheDocument();
  await waitFor(() => {
    expect(openingControl).toHaveFocus();
  });
});

it('keeps a non-cancellable import dialog open when Escape is pressed', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.importChoiceScript).mockReturnValue(new Promise(() => undefined));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  await user.click(screen.getByRole('button', { name: 'Import a story' }));
  const dialog = await screen.findByRole('dialog', { name: 'Import a ChoiceScript project' });
  const fileInput = within(dialog).getByLabelText('ChoiceScript scene files');
  await user.upload(
    fileInput,
    new File(['*title Pending import'], 'startup.txt', { type: 'text/plain' }),
  );

  await user.click(within(dialog).getByRole('button', { name: 'Import story' }));
  await waitFor(() => {
    expect(api.importChoiceScript).toHaveBeenCalledOnce();
  });
  fileInput.focus();
  await user.keyboard('{Escape}');

  expect(dialog).toBeVisible();
  expect(within(dialog).getByRole('button', { name: 'Importing…' })).toBeDisabled();
});

it('keeps the creation form recoverable after a temporary failure', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.createStory)
    .mockRejectedValueOnce(new Error('Creation temporarily unavailable'))
    .mockResolvedValueOnce({
      id: 'story-recovered',
      title: 'Recovered story',
      createdAt: '2026-07-14T08:00:00.000Z',
      updatedAt: '2026-07-14T08:00:00.000Z',
      interactions: [],
    });

  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<StoryList user={standardUser} />} />
        <Route path="/stories/story-recovered/edit" element={<h1>Story editor</h1>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  await user.click(screen.getByRole('button', { name: 'New story' }));
  await user.type(screen.getByLabelText('Story title'), 'Recovered story');
  await user.click(screen.getByRole('button', { name: 'Create story' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Creation temporarily unavailable');
  expect(screen.getByRole('dialog', { name: 'Create a story' })).toBeVisible();
  expect(screen.getByLabelText('Story title')).toHaveValue('Recovered story');

  await user.click(screen.getByRole('button', { name: 'Create story' }));

  expect(await screen.findByRole('heading', { name: 'Story editor' })).toBeVisible();
  expect(api.createStory).toHaveBeenCalledTimes(2);
});

it('retries a failed next page without losing or duplicating loaded stories', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories)
    .mockResolvedValueOnce(
      storyPage([structuredClone(stories[0])], { totalCount: 2, hasMore: true }),
    )
    .mockRejectedValueOnce(new Error('Next page unavailable'))
    .mockResolvedValueOnce(
      storyPage(structuredClone(stories), { page: 2, totalCount: 2, hasMore: false }),
    );

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', { name: 'First story' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Load more stories' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Next page unavailable');
  expect(screen.getByRole('heading', { name: 'First story' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Load more stories' })).toBeEnabled();

  await user.click(screen.getByRole('button', { name: 'Load more stories' }));

  expect(await screen.findByRole('heading', { name: 'Second story' })).toBeVisible();
  expect(screen.getAllByRole('heading', { name: 'First story' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Load more stories' })).not.toBeInTheDocument();
  expect(api.listStories).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({ page: 2, pageSize: 24 }),
  );
  expect(api.listStories).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({ page: 2, pageSize: 24 }),
  );
});

it('only shows actions allowed by resolved story capabilities', async () => {
  vi.mocked(api.listStories).mockResolvedValue(
    storyPage([
      {
        ...stories[0],
        access: { visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' },
        capabilities: { canRead: true, canEdit: false, canManage: false, canComment: false },
      },
    ]),
  );

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  const card = requireValue(
    (await screen.findByRole('heading', { name: 'First story' })).closest('article'),
    'first story card',
  );
  expect(within(card).getByText('Public')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'Read' })).toBeInTheDocument();
  expect(within(card).queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('link', { name: 'Access' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
});

it('keeps commenter-only readers on the player surface', async () => {
  vi.mocked(api.listStories).mockResolvedValue(
    storyPage([
      {
        ...stories[0],
        access: { visibility: 'authenticated', editPolicy: 'owner', commentPolicy: 'readers' },
        capabilities: { canRead: true, canEdit: false, canManage: false, canComment: true },
      },
    ]),
  );

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  const card = requireValue(
    (await screen.findByRole('heading', { name: 'First story' })).closest('article'),
    'first story card',
  );
  expect(within(card).getByRole('link', { name: 'Read' })).toHaveAttribute(
    'href',
    '/stories/story-1/play',
  );
  expect(within(card).queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('link', { name: 'Review' })).not.toBeInTheDocument();
});

it('translates product copy without changing authored story titles', async () => {
  await changeInterfaceLanguage('fr');
  vi.mocked(api.listStories).mockResolvedValue(storyPage([structuredClone(stories[0])]));

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'First story' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Histoires' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Nouvelle histoire' })).toBeInTheDocument();
});
