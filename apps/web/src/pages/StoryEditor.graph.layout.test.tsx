import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Story } from '@paralleax/shared';
import { requireValue } from '../test/assertions';
import { getInteractionDragTriggerPositionUpdates } from '../storyGraph';
import * as elkLayout from '../storyGraphElkLayout';
import type { StoryGraphElkLayoutOptions } from '../storyGraphElkLayout';
import { type StoryGraphLayoutResult } from '../storyGraphLayout';
import {
  api,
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

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

function expectedGraphLayout(): StoryGraphLayoutResult {
  return {
    interactionUpdates: [
      { interactionId: 'interaction-1', position: { x: 100, y: 200 } },
      { interactionId: 'interaction-2', position: { x: 160, y: 620 } },
    ],
    triggerUpdates: [
      {
        interactionId: 'interaction-2',
        triggerIds: ['trigger-2'],
        position: { x: 170, y: 460 },
      },
    ],
    affectedNodeIds: ['interaction-1', 'interaction-2', 'trigger:interaction-2:trigger-2'],
  };
}

async function startPendingOrganization(user: ReturnType<typeof userEvent.setup>, story: Story) {
  await renderEditor(story);
  const organize = screen.getByRole('button', { name: 'Organize graph' });
  const canvas = screen.getByTestId('react-flow').closest('.canvas');
  expect(canvas).toHaveAttribute('aria-busy', 'false');
  await user.click(organize);
  expect(canvas).toHaveAttribute('aria-busy', 'true');
  expect(organize).toBeDisabled();
  fireEvent.click(organize);
  return { canvas, organize };
}

function expectLayoutInput(
  story: ReturnType<typeof storyWithTwoInteractions>,
  input: Parameters<typeof elkLayout.computeStoryGraphElkLayout>[0],
  options: StoryGraphElkLayoutOptions,
) {
  expect(input.id).toBe(story.id);
  expect(input.interactions.map(({ id, position }) => ({ id, position }))).toEqual(
    story.interactions.map(({ id, position }) => ({ id, position })),
  );
  expect(options.interactionSizes).toBeInstanceOf(Map);
  expect(options.scope).toEqual({ kind: 'all' });
}

function expectOrganizedNodePositions(expected: StoryGraphLayoutResult) {
  const positions = [
    ...expected.interactionUpdates.map(({ interactionId, position }) => ({
      id: interactionId,
      position,
    })),
    ...expected.triggerUpdates.flatMap(({ interactionId, triggerIds, position }) =>
      triggerIds.map((triggerId) => ({ id: `trigger:${interactionId}:${triggerId}`, position })),
    ),
  ];
  for (const { id, position } of positions) {
    const node = screen.getByTestId(`flow-node-${id}`);
    expect(node).toHaveAttribute('data-node-x', String(position.x));
    expect(node).toHaveAttribute('data-node-y', String(position.y));
  }
}

it('awaits ELK organization and applies the saved interaction and trigger positions', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  const expected = expectedGraphLayout();
  const layout = createDeferred<StoryGraphLayoutResult>();
  const computeLayout = vi.spyOn(elkLayout, 'computeStoryGraphElkLayout').mockReturnValueOnce(layout.promise);
  const save = createDeferred<{ revision: number; updatedAt: string }>();
  vi.mocked(api.updateStoryGraphPositions).mockReturnValueOnce(save.promise);

  try {
    const { canvas, organize } = await startPendingOrganization(user, story);
    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledTimes(1);
    });
    const [layoutInput, optionalOptions] = requireValue(
      computeLayout.mock.lastCall,
      'graph layout call',
    );
    const options = requireValue(optionalOptions, 'graph layout options');
    expectLayoutInput(story, layoutInput, options);
    expect(api.updateStoryGraphPositions).not.toHaveBeenCalled();
    expect(screen.getByTestId('flow-node-interaction-2')).toHaveAttribute('data-node-y', '270');

    await act(async () => {
      layout.resolve(expected);
    });
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
        interactionUpdates: expected.interactionUpdates,
        triggerUpdates: expected.triggerUpdates,
      });
    });
    expect(canvas).toHaveAttribute('aria-busy', 'true');
    expect(organize).toBeDisabled();
    await waitFor(() => {
      expectOrganizedNodePositions(expected);
    });

    await act(async () => {
      save.resolve({ revision: 2, updatedAt: '2026-09-28T12:00:00.000Z' });
    });
    await waitFor(() => {
      expect(canvas).toHaveAttribute('aria-busy', 'false');
    });
    expect(organize).toBeEnabled();
    expect(api.updateStoryGraphPositions).toHaveBeenCalledTimes(1);
  } finally {
    computeLayout.mockRestore();
  }
});

it('clears the busy state after an ELK failure and allows organization to be retried', async () => {
  const user = userEvent.setup();
  const computeLayout = vi
    .spyOn(elkLayout, 'computeStoryGraphElkLayout')
    .mockRejectedValueOnce(new Error('Layout engine failed'))
    .mockResolvedValueOnce({ interactionUpdates: [], triggerUpdates: [], affectedNodeIds: [] });

  try {
    await renderEditor(storyWithTwoInteractions());
    const organize = screen.getByRole('button', { name: 'Organize graph' });
    const canvas = screen.getByTestId('react-flow').closest('.canvas');
    await user.click(organize);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The graph could not be organized.',
    );
    await waitFor(() => {
      expect(canvas).toHaveAttribute('aria-busy', 'false');
    });
    expect(organize).toBeEnabled();
    expect(api.updateStoryGraphPositions).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(canvas).toHaveAttribute('aria-busy', 'false');
    });
    expect(organize).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.updateStoryGraphPositions).not.toHaveBeenCalled();
  } finally {
    computeLayout.mockRestore();
  }
});

it('automatically organizes only the selected interaction', async () => {
  const user = userEvent.setup();
  const story = storyWithThreeInteractions();
  const expected: StoryGraphLayoutResult = {
    interactionUpdates: [{ interactionId: 'interaction-2', position: { x: 360, y: 470 } }],
    triggerUpdates: [
      {
        interactionId: 'interaction-2',
        triggerIds: ['trigger-2'],
        position: { x: 370, y: 340 },
      },
    ],
    affectedNodeIds: ['interaction-2'],
  };
  const computeLayout = vi
    .spyOn(elkLayout, 'computeStoryGraphElkLayout')
    .mockResolvedValue(expected);

  try {
    await renderEditor(story);

    await user.click(screen.getByTestId('flow-node-interaction-2'));
    await user.click(screen.getByRole('button', { name: 'Organize selected element' }));

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          scope: {
            kind: 'selection',
            targets: [{ type: 'interaction', interactionId: 'interaction-2' }],
          },
        }),
      );
    });
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
        interactionUpdates: expected.interactionUpdates,
        triggerUpdates: expected.triggerUpdates,
      });
    });
  } finally {
    computeLayout.mockRestore();
  }
});

it('automatically organizes only the selected linked trigger marker', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  const expected: StoryGraphLayoutResult = {
    interactionUpdates: [],
    triggerUpdates: [
      {
        interactionId: 'interaction-2',
        triggerIds: ['trigger-2'],
        position: { x: 220, y: 390 },
      },
    ],
    affectedNodeIds: ['trigger:interaction-2:trigger-2'],
  };
  const computeLayout = vi
    .spyOn(elkLayout, 'computeStoryGraphElkLayout')
    .mockResolvedValue(expected);

  try {
    await renderEditor(story);

    await user.click(screen.getByTestId('flow-trigger-interaction-2-trigger-2'));
    await user.click(screen.getByRole('button', { name: 'Organize selected element' }));

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          scope: {
            kind: 'selection',
            targets: [
              { type: 'trigger', interactionId: 'interaction-2', triggerId: 'trigger-2' },
            ],
          },
        }),
      );
    });
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
        interactionUpdates: expected.interactionUpdates,
        triggerUpdates: expected.triggerUpdates,
      });
    });
  } finally {
    computeLayout.mockRestore();
  }
});

it('automatically organizes every element in a rectangular selection and nothing else', async () => {
  const user = userEvent.setup();
  const story = storyWithThreeInteractions();
  const expected: StoryGraphLayoutResult = {
    interactionUpdates: [
      { interactionId: 'interaction-1', position: { x: 140, y: 180 } },
      { interactionId: 'interaction-2', position: { x: 140, y: 580 } },
    ],
    triggerUpdates: [
      {
        interactionId: 'interaction-2',
        triggerIds: ['trigger-2'],
        position: { x: 150, y: 430 },
      },
    ],
    affectedNodeIds: ['interaction-1', 'interaction-2', 'trigger:interaction-2:trigger-2'],
  };
  const computeLayout = vi
    .spyOn(elkLayout, 'computeStoryGraphElkLayout')
    .mockResolvedValue(expected);

  try {
    await renderEditor(story);

    await user.click(screen.getByTestId('box-select-first-branch'));
    await user.click(screen.getByRole('button', { name: 'Organize 3 selected elements' }));

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          scope: {
            kind: 'selection',
            targets: [
              { type: 'interaction', interactionId: 'interaction-1' },
              { type: 'interaction', interactionId: 'interaction-2' },
              { type: 'trigger', interactionId: 'interaction-2', triggerId: 'trigger-2' },
            ],
          },
        }),
      );
    });
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
        interactionUpdates: expected.interactionUpdates,
        triggerUpdates: expected.triggerUpdates,
      });
    });
  } finally {
    computeLayout.mockRestore();
  }
});

it('organizes an isolated selected interaction through ELK without moving its neighbors', async () => {
  const user = userEvent.setup();
  const story = storyWithThreeInteractions();
  const expected: StoryGraphLayoutResult = {
    interactionUpdates: [{ interactionId: 'interaction-3', position: { x: 720, y: 260 } }],
    triggerUpdates: [
      {
        interactionId: 'interaction-3',
        triggerIds: ['trigger-3'],
        position: { x: 730, y: 140 },
      },
    ],
    affectedNodeIds: ['interaction-3'],
  };
  const computeLayout = vi
    .spyOn(elkLayout, 'computeStoryGraphElkLayout')
    .mockResolvedValue(expected);

  try {
    await renderEditor(story);

    await user.click(screen.getByTestId('flow-node-interaction-3'));
    await user.click(screen.getByRole('button', { name: 'Organize selected element' }));

    await waitFor(() => {
      expect(computeLayout).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          scope: {
            kind: 'selection',
            targets: [{ type: 'interaction', interactionId: 'interaction-3' }],
          },
        }),
      );
    });
    await waitFor(() => {
      expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
        interactionUpdates: expected.interactionUpdates,
        triggerUpdates: expected.triggerUpdates,
      });
    });
  } finally {
    computeLayout.mockRestore();
  }
});

it('previews automatic trigger placement while an interaction is moving', async () => {
  const linkedStory = storyWithTwoInteractions();
  await renderEditor(linkedStory);
  const triggerNode = screen.getByTestId('flow-node-trigger:interaction-2:trigger-2');
  const initialX = triggerNode.getAttribute('data-node-x');
  const initialY = triggerNode.getAttribute('data-node-y');

  await userEvent.click(screen.getByTestId('preview-drag-node-interaction-2'));

  await waitFor(() => {
    expect(triggerNode).not.toHaveAttribute('data-node-x', initialX);
    expect(triggerNode).not.toHaveAttribute('data-node-y', initialY);
  });
  expect(api.updateStoryGraphPositions).not.toHaveBeenCalled();
});

it('previews and persists an elastic movement for a positioned trigger', async () => {
  const linkedStory = storyWithTwoInteractions();
  linkedStory.interactions[1].triggers[0].position = { x: 400, y: 300 };
  const finalInteractionPosition = { x: 105, y: 135 };
  const expectedUpdate = getInteractionDragTriggerPositionUpdates(
    linkedStory,
    'interaction-1',
    finalInteractionPosition,
  )[0];
  await renderEditor(linkedStory);
  const triggerNodeId = 'flow-node-trigger:interaction-2:trigger-2';

  await userEvent.click(screen.getByTestId('drag-node-interaction-1'));

  await waitFor(() => {
    expect(api.updateStoryGraphPositions).toHaveBeenCalledWith('story-1', {
      interactionUpdates: [
        { interactionId: 'interaction-1', position: finalInteractionPosition },
      ],
      triggerUpdates: [
        {
          interactionId: 'interaction-2',
          triggerIds: ['trigger-2'],
          position: expectedUpdate.position,
        },
      ],
    });
  });
  expect(screen.getByTestId(triggerNodeId)).toHaveAttribute(
    'data-node-x',
    String(expectedUpdate.position.x),
  );
  expect(screen.getByTestId(triggerNodeId)).toHaveAttribute(
    'data-node-y',
    String(expectedUpdate.position.y),
  );
});
