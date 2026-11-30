import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { updateGraphDecorationInStory } from '@paralleax/shared';
import {
  api,
  cloneStory,
  graphDecorationMutation,
  renderEditor,
  setupStoryEditorTestSuite,
} from '../test/storyEditorTestHarness';

vi.mock('../api', async () => {
  const { createStoryApiMock } = await import('../test/mockStoryApi');
  return { api: createStoryApiMock() };
});

vi.mock('@xyflow/react', async () => {
  const { createReactFlowMock } = await import('../test/reactFlowMock');
  return createReactFlowMock();
});


setupStoryEditorTestSuite();

function createTextDecorationStory() {
  const story = cloneStory();
  story.graphDecorations = [
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 30, y: 40 },
      color: '#273043',
      text: 'Act one',
      fontSize: 32,
      fontFamily: 'sans',
      fontWeight: 'normal',
      fontStyle: 'normal',
    },
  ];
  return story;
}

function mockTextDecorationApi(story: ReturnType<typeof createTextDecorationStory>) {
  vi.mocked(api.updateGraphDecoration).mockImplementation(
    async (_storyId, decorationId, patch) => {
      const updated = updateGraphDecorationInStory(story, decorationId, patch);
      story.graphDecorations = updated.graphDecorations;
      return graphDecorationMutation(story, decorationId);
    },
  );
  vi.mocked(api.deleteGraphDecoration).mockImplementation(async () => {
    story.graphDecorations = [];
    return {
      decorationId: 'text-1',
      revision: 4,
      updatedAt: story.updatedAt,
    };
  });
}

async function editTextDecorationTypography(user: ReturnType<typeof userEvent.setup>) {
  const content = screen.getByRole('textbox', { name: 'Content' });
  await user.clear(content);
  await user.type(content, 'Opening act');
  fireEvent.blur(content);
  fireEvent.change(screen.getByLabelText('Text size'), { target: { value: '48' } });
  fireEvent.blur(screen.getByLabelText('Text size'));
  await user.selectOptions(screen.getByLabelText('Font'), 'serif');
  await user.click(screen.getByRole('checkbox', { name: 'Bold' }));
  await user.click(screen.getByRole('checkbox', { name: 'Italic' }));
}

async function expectTextDecorationTypographySaved() {
  await waitFor(() => {
    expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1', {
      text: 'Opening act',
    });
    expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1', {
      fontSize: 48,
    });
    expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1', {
      fontFamily: 'serif',
    });
    expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1', {
      fontWeight: 'bold',
    });
    expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1', {
      fontStyle: 'italic',
    });
  });
}

async function deleteTextDecoration(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Delete decoration' }));
  expect(api.deleteGraphDecoration).toHaveBeenCalledWith('story-1', 'text-1');
  await waitFor(() => {
    expect(screen.queryByTestId('flow-node-text-1')).not.toBeInTheDocument();
  });
}

it('adds, moves, and resizes a frame behind narrative nodes', async () => {
  const user = userEvent.setup();
  const saved = cloneStory();
  saved.graphDecorations = [
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: -260, y: -160 },
      color: '#5b6ee1',
      width: 420,
      height: 240,
    },
  ];
  vi.mocked(api.createGraphDecoration).mockResolvedValue(
    graphDecorationMutation(saved, 'frame-1'),
  );
  vi.mocked(api.updateGraphDecoration).mockImplementation(
    async (_storyId, decorationId, patch) => {
      const updated = updateGraphDecorationInStory(saved, decorationId, patch);
      saved.graphDecorations = updated.graphDecorations;
      return graphDecorationMutation(saved, decorationId);
    },
  );

  await renderEditor();
  await user.click(screen.getByRole('button', { name: 'Add frame' }));

  const frame = await screen.findByTestId('flow-node-frame-1');
  expect(frame).toHaveAttribute('data-z-index', '-1000');
  expect(frame).toHaveStyle({ width: '420px', height: '240px' });

  await user.click(frame);
  await user.click(screen.getByTestId('resize-decoration'));
  expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'frame-1', {
    position: { x: -260, y: -160 },
    width: 500,
    height: 320,
  });
  expect(frame).toHaveAttribute('data-node-x', '-260');
  expect(frame).toHaveAttribute('data-node-y', '-160');

  await user.click(screen.getByTestId('drag-node-frame-1'));
  expect(api.updateGraphDecoration).toHaveBeenCalledWith('story-1', 'frame-1', {
    position: { x: -235, y: -145 },
  });
});

it('edits text decoration typography and deletes the decoration', async () => {
  const user = userEvent.setup();
  const decoratedStory = createTextDecorationStory();
  mockTextDecorationApi(decoratedStory);
  await renderEditor(decoratedStory);
  await user.click(screen.getByTestId('flow-node-text-1'));
  await editTextDecorationTypography(user);
  await expectTextDecorationTypographySaved();
  await deleteTextDecoration(user);
});

it('deletes a graph decoration from its contextual actions', async () => {
  const user = userEvent.setup();
  const story = cloneStory();
  story.graphDecorations = [
    {
      id: 'frame-context',
      kind: 'frame',
      position: { x: 20, y: 30 },
      color: '#5b6ee1',
      width: 420,
      height: 240,
    },
  ];
  vi.mocked(api.deleteGraphDecoration).mockResolvedValue({
    decorationId: 'frame-context',
    revision: 2,
    updatedAt: story.updatedAt,
  });

  await renderEditor(story);
  fireEvent.contextMenu(screen.getByTestId('flow-node-frame-context'), {
    clientX: 300,
    clientY: 200,
  });

  const menu = screen.getByRole('menu', { name: 'Graph element actions' });
  expect(within(menu).queryByRole('menuitem', { name: 'Add comment' })).toBeNull();
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete decoration' }));

  expect(api.deleteGraphDecoration).toHaveBeenCalledWith('story-1', 'frame-context');
  expect(window.confirm).toHaveBeenCalledWith('Delete this graph decoration?');
});
