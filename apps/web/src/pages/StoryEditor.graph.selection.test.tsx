import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { GraphDecoration } from '@paralleax/shared';
import { requireValue } from '../test/assertions';
import * as elkLayout from '../storyGraphElkLayout';
import {
  api,
  cloneStory,
  graphDecorationMutation,
  interactionMutation,
  renderEditor,
  setupStoryEditorTestSuite,
  storyWithThreeInteractions,
  storyWithTwoInteractions,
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

const flowPosition = { x: 350, y: 260 };
const framePosition = { x: 140, y: 140 };

function openCanvasContextMenu() {
  fireEvent.contextMenu(screen.getByTestId('flow-pane'), {
    clientX: 400,
    clientY: 300,
  });
}

async function expectCanvasMenuAndDismiss(user: ReturnType<typeof userEvent.setup>) {
  openCanvasContextMenu();
  const menu = screen.getByRole('menu', { name: 'Canvas actions' });
  expect(menu).toHaveStyle({ left: '400px', top: '300px' });
  for (const label of [
    'Add interaction',
    'Add comment',
    'Add frame',
    'Add text',
    'Automatic organization',
  ]) {
    expect(within(menu).getByRole('menuitem', { name: label })).toBeInTheDocument();
  }
  await user.click(within(menu).getByRole('menuitem', { name: 'Automatic organization' }));
  const organizeMenu = screen.getByRole('menu', { name: 'Automatic organization' });
  expect(within(organizeMenu).getByRole('menuitem', { name: 'Whole graph' })).toBeEnabled();
  expect(within(organizeMenu).getByRole('menuitem', { name: 'Current selection' })).toBeDisabled();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('menu', { name: 'Canvas actions' })).not.toBeInTheDocument();
}

async function createInteractionFromCanvasMenu(user: ReturnType<typeof userEvent.setup>) {
  const story = cloneStory();
  story.interactions.push({
    id: 'context-interaction',
    title: 'Context interaction',
    body: '',
    position: flowPosition,
    triggers: [{ id: 'context-trigger', inputInteractionIds: [], conditions: [] }],
  });
  vi.mocked(api.createInteraction).mockResolvedValue(
    interactionMutation(story, 'context-interaction'),
  );
  openCanvasContextMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Add interaction' }));
  expect(api.createInteraction).toHaveBeenCalledWith('story-1', { position: flowPosition });
}

async function createDecorationFromCanvasMenu(
  user: ReturnType<typeof userEvent.setup>,
  decoration: GraphDecoration,
) {
  const story = cloneStory();
  story.graphDecorations = [decoration];
  vi.mocked(api.createGraphDecoration).mockResolvedValueOnce(
    graphDecorationMutation(story, decoration.id),
  );
  openCanvasContextMenu();
  await user.click(screen.getByRole('menuitem', { name: `Add ${decoration.kind}` }));
  expect(api.createGraphDecoration).toHaveBeenCalledWith('story-1', {
    kind: decoration.kind,
    position: decoration.position,
  });
}

async function addCanvasCommentFromMenu(user: ReturnType<typeof userEvent.setup>) {
  openCanvasContextMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Add comment' }));
  expect(await screen.findByTestId('flow-node-comment:draft')).toHaveAttribute(
    'data-node-x',
    String(flowPosition.x),
  );
  expect(screen.getByRole('textbox', { name: 'Comment' })).toBeInTheDocument();
}

it('reserves canvas panning for the middle button or Space plus drag', async () => {
  await renderEditor();

  expect(screen.getByTestId('react-flow')).toHaveAttribute('data-pan-on-drag', '[1]');
  expect(screen.getByTestId('react-flow')).toHaveAttribute('data-pan-activation-key', 'Space');
  expect(screen.getByTestId('react-flow')).toHaveAttribute('data-selection-on-drag', 'true');
  expect(screen.getByTestId('react-flow')).toHaveAttribute('data-selection-mode', 'full');
});

it('reserves one-finger canvas gestures for rectangular selection', async () => {
  await renderEditor();

  const renderer = screen
    .getByTestId('react-flow')
    .querySelector<HTMLElement>('.react-flow__renderer');
  expect(renderer).not.toBeNull();
  const receiveReactFlowTouchPan = vi.fn();
  renderer?.addEventListener('touchstart', receiveReactFlowTouchPan);

  const oneFingerStart = new Event('touchstart', { bubbles: true, cancelable: true });
  Object.defineProperty(oneFingerStart, 'touches', { value: [{ identifier: 1 }] });
  renderer?.dispatchEvent(oneFingerStart);
  expect(receiveReactFlowTouchPan).not.toHaveBeenCalled();

  const twoFingerStart = new Event('touchstart', { bubbles: true, cancelable: true });
  Object.defineProperty(twoFingerStart, 'touches', {
    value: [{ identifier: 1 }, { identifier: 2 }],
  });
  renderer?.dispatchEvent(twoFingerStart);
  expect(receiveReactFlowTouchPan).toHaveBeenCalledOnce();
});

it('selects contained interactions and triggers with a rectangle and summarizes them', async () => {
  const user = userEvent.setup();
  await renderEditor(storyWithThreeInteractions());

  await user.click(screen.getByTestId('box-select-first-branch'));

  expect(screen.getByRole('heading', { name: 'Selected elements' })).toBeInTheDocument();
  expect(screen.getByText('2 interactions selected')).toBeInTheDocument();
  expect(screen.getByText('1 trigger selected')).toBeInTheDocument();
  expect(screen.getByTestId('flow-node-interaction-1')).toHaveAttribute(
    'data-node-selected',
    'true',
  );
  expect(screen.getByTestId('flow-node-interaction-2')).toHaveAttribute(
    'data-node-selected',
    'true',
  );
  expect(screen.getByTestId('flow-node-trigger:interaction-2:trigger-2')).toHaveAttribute(
    'data-node-selected',
    'true',
  );
  expect(screen.getByTestId('flow-node-interaction-3')).toHaveAttribute(
    'data-node-selected',
    'false',
  );

  await user.click(screen.getByTestId('flow-pane'));

  expect(screen.queryByRole('heading', { name: 'Selected elements' })).not.toBeInTheDocument();
  expect(screen.getByTestId('flow-node-interaction-1')).toHaveAttribute(
    'data-node-selected',
    'false',
  );
});

it('moves every selected interaction and trigger when one selected element is dragged', async () => {
  const user = userEvent.setup();
  const story = storyWithThreeInteractions();
  await renderEditor(story);
  await user.click(screen.getByTestId('box-select-first-branch'));
  const triggerNode = screen.getByTestId('flow-node-trigger:interaction-2:trigger-2');
  const triggerPosition = {
    x: Number(triggerNode.getAttribute('data-node-x')) + 25,
    y: Number(triggerNode.getAttribute('data-node-y')) + 15,
  };

  await user.click(screen.getByTestId('drag-node-interaction-1'));

  await waitFor(() => {
    expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
      interactionUpdates: [
        { interactionId: 'interaction-1', position: { x: 105, y: 135 } },
        { interactionId: 'interaction-2', position: { x: 105, y: 285 } },
      ],
      triggerUpdates: [
        {
          interactionId: 'interaction-2',
          triggerIds: ['trigger-2'],
          position: triggerPosition,
        },
      ],
    });
  });
});

it('groups icon-only canvas actions in an accessible toolbar with hover labels', async () => {
  await renderEditor();

  const toolbar = screen.getByRole('toolbar', { name: 'Canvas tools' });
  expect(toolbar).toHaveClass('canvas-tools');
  expect(within(toolbar).getAllByRole('button')).toHaveLength(9);

  for (const label of [
    'Collapse story context',
    'Undo last Story change',
    'Redo Story change',
    'Open Story history',
    'Add root',
    'Add frame',
    'Add text',
    'Organize graph',
    'Place a post-it',
  ]) {
    const button = within(toolbar).getByRole('button', { name: label });
    expect(button).toHaveClass('canvas-tool-action');
    expect(button).toHaveAttribute('data-tooltip', label);
    expect(button.querySelector('svg')).toBeInTheDocument();
    expect(button.textContent).toBe('');
  }
  expect(within(toolbar).getAllByRole('separator')).toHaveLength(3);
  expect(
    within(toolbar).getByRole('button', { name: 'Undo last Story change' }).parentElement,
  ).toBe(within(toolbar).getByRole('button', { name: 'Redo Story change' }).parentElement);
});

it('collapses the story context panel from the tool rail without leaving a strip', async () => {
  const user = userEvent.setup();
  await renderEditor();
  const toolbar = screen.getByRole('toolbar', { name: 'Canvas tools' });
  const toggle = within(toolbar).getByRole('button', { name: 'Collapse story context' });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(toggle).toHaveAttribute('aria-controls', 'story-context-panel-content');
  expect(screen.getByRole('navigation', { name: 'Story context' })).toBeInTheDocument();

  await user.click(toggle);

  expect(screen.queryByRole('navigation', { name: 'Story context' })).not.toBeInTheDocument();
  const expand = within(toolbar).getByRole('button', { name: 'Expand story context' });
  expect(expand).toHaveAttribute('aria-expanded', 'false');
  await user.click(expand);
  expect(screen.getByRole('navigation', { name: 'Story context' })).toBeInTheDocument();
});

it('opens a position-aware canvas context menu for creation and comments', async () => {
  const user = userEvent.setup();
  await renderEditor();
  await expectCanvasMenuAndDismiss(user);
  await createInteractionFromCanvasMenu(user);
  await createDecorationFromCanvasMenu(user, {
    id: 'context-frame',
    kind: 'frame',
    position: framePosition,
    color: '#5b6ee1',
    width: 420,
    height: 240,
  });
  await createDecorationFromCanvasMenu(user, {
    id: 'context-text',
    kind: 'text',
    position: flowPosition,
    color: '#273043',
    text: 'Aa',
    fontSize: 32,
    fontFamily: 'sans',
    fontWeight: 'normal',
    fontStyle: 'normal',
  });
  await addCanvasCommentFromMenu(user);
});

it('offers interaction actions from the existing graph context menu', async () => {
  const user = userEvent.setup();
  const computeLayout = vi.spyOn(elkLayout, 'computeStoryGraphElkLayout').mockResolvedValue({
    interactionUpdates: [],
    triggerUpdates: [],
    affectedNodeIds: [],
  });
  const story = storyWithTwoInteractions();
  const withChild = structuredClone(story);
  withChild.interactions.push({
    id: 'interaction-3',
    title: 'Context child',
    body: '',
    position: { x: 80, y: 420 },
    triggers: [{ id: 'trigger-3', inputInteractionIds: ['interaction-1'], conditions: [] }],
  });
  vi.mocked(api.createInteraction).mockResolvedValue(
    interactionMutation(withChild, 'interaction-3'),
  );

  try {
    await renderEditor(story);
    fireEvent.contextMenu(screen.getByTestId('flow-node-interaction-1'), {
      clientX: 320,
      clientY: 240,
    });

    const menu = screen.getByRole('menu', { name: 'Graph element actions' });
    for (const label of [
      'Add comment',
      'Add child interaction',
      'Place automatically',
      'Delete interaction',
    ]) {
      expect(within(menu).getByRole('menuitem', { name: label })).toBeInTheDocument();
    }

    await user.click(within(menu).getByRole('menuitem', { name: 'Add child interaction' }));
    const [storyId, input] = requireValue(
      vi.mocked(api.createInteraction).mock.lastCall,
      'child interaction save',
    );
    expect(storyId).toBe('story-1');
    expect(input.parentId).toBe('interaction-1');
    expect(typeof input.position?.x).toBe('number');
    expect(typeof input.position?.y).toBe('number');
  } finally {
    computeLayout.mockRestore();
  }
});

it('targets linked and root triggers from their contextual actions', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.deleteTrigger)
    .mockResolvedValueOnce({
      interactionId: 'interaction-2',
      triggerId: 'trigger-2',
      triggerRemoved: false,
      revision: 2,
      updatedAt: story.updatedAt,
    })
    .mockResolvedValueOnce({
      interactionId: 'interaction-1',
      triggerId: 'trigger-1',
      triggerRemoved: false,
      revision: 3,
      updatedAt: story.updatedAt,
    });

  await renderEditor(story);
  fireEvent.contextMenu(screen.getByTestId('flow-node-trigger:interaction-2:trigger-2'), {
    clientX: 440,
    clientY: 260,
  });

  let menu = screen.getByRole('menu', { name: 'Graph element actions' });
  expect(within(menu).getByRole('menuitem', { name: 'Add comment' })).toBeInTheDocument();
  expect(within(menu).getByRole('menuitem', { name: 'Place automatically' })).toBeInTheDocument();
  expect(within(menu).queryByRole('menuitem', { name: 'Add child interaction' })).toBeNull();
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete trigger' }));
  expect(api.deleteTrigger).toHaveBeenCalledWith('story-1', 'interaction-2', 'trigger-2');

  const rootTrigger = within(screen.getByTestId('flow-node-interaction-1')).getByRole('button', {
    name: 'Select root trigger',
  });
  fireEvent.contextMenu(rootTrigger, { clientX: 320, clientY: 160 });
  menu = screen.getByRole('menu', { name: 'Graph element actions' });
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete trigger' }));
  expect(api.deleteTrigger).toHaveBeenLastCalledWith('story-1', 'interaction-1', 'trigger-1');
});

it('deletes the selected graph element with Delete only outside editable fields', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  vi.mocked(api.deleteInteraction).mockResolvedValue({
    interactionId: 'interaction-1',
    revision: 2,
    updatedAt: story.updatedAt,
  });

  await renderEditor(story);
  await user.click(screen.getByTestId('flow-node-interaction-1'));

  await user.click(screen.getByRole('button', { name: 'Title: Original title' }));
  const title = screen.getByLabelText('Title');
  title.focus();
  fireEvent.keyDown(title, { key: 'Delete' });
  expect(api.deleteInteraction).not.toHaveBeenCalled();

  fireEvent.keyDown(document, { key: 'Delete' });
  expect(api.deleteInteraction).toHaveBeenCalledWith('story-1', 'interaction-1');
});

it('organizes the current graph selection from the canvas context submenu', async () => {
  const user = userEvent.setup();
  const computeLayout = vi.spyOn(elkLayout, 'computeStoryGraphElkLayout').mockResolvedValue({
    interactionUpdates: [{ interactionId: 'interaction-1', position: { x: 160, y: 180 } }],
    triggerUpdates: [],
    affectedNodeIds: ['interaction-1'],
  });

  try {
    await renderEditor(storyWithThreeInteractions());
    await user.click(screen.getByTestId('box-select-first-branch'));

    fireEvent.contextMenu(screen.getByTestId('flow-pane'), { clientX: 400, clientY: 300 });
    await user.click(screen.getByRole('menuitem', { name: 'Automatic organization' }));
    const organizeMenu = screen.getByRole('menu', { name: 'Automatic organization' });
    const organizeSelection = within(organizeMenu).getByRole('menuitem', {
      name: 'Current selection',
    });
    expect(organizeSelection).toBeEnabled();
    await user.click(organizeSelection);

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalled();
    });
    const [, optionalLayoutOptions] = requireValue(
      computeLayout.mock.lastCall,
      'selection layout request',
    );
    const layoutOptions = requireValue(optionalLayoutOptions, 'selection layout options');
    const scope = requireValue(layoutOptions.scope, 'selection layout scope');
    expect(scope.kind).toBe('selection');
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalled();
    });
  } finally {
    computeLayout.mockRestore();
  }
});
