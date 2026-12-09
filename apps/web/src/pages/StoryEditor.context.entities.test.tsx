import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { TestDataRouter } from '../test/TestDataRouter';
import { expect, it, vi } from 'vitest';
import type { StoryCommentThread } from '@paralleax/shared';
import {
  api,
  baseStory,
  chooseTriggerConditionType,
  cloneStory,
  interactionMutation,
  renderEditor,
  setupStoryEditorTestSuite,
  StoryEditor,
  triggerMutation,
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

it('redirects a commenter without edit permission to the reader', async () => {
  const reviewStory = cloneStory();
  reviewStory.capabilities = {
    canRead: true,
    canEdit: false,
    canManage: false,
    canComment: true,
  };
  vi.mocked(api.getStory).mockResolvedValue(reviewStory);
  render(
    <TestDataRouter initialEntry="/stories/story-1/edit">
      <Routes>
        <Route path="/stories/:storyId/edit" element={<StoryEditor />} />
        <Route path="/stories/:storyId/play" element={<div>Reader route</div>} />
      </Routes>
    </TestDataRouter>,
  );

  expect(await screen.findByText('Reader route')).toBeInTheDocument();
  expect(api.listCommentThreads).not.toHaveBeenCalled();
  expect(screen.queryByTestId('react-flow')).not.toBeInTheDocument();
});

it('shows a loading error when the story cannot be loaded', async () => {
  vi.mocked(api.getStory).mockRejectedValue(new Error('Story not found'));

  render(
    <TestDataRouter initialEntry="/stories/story-1/edit">
      <Routes>
        <Route path="/stories/:storyId/edit" element={<StoryEditor />} />
      </Routes>
    </TestDataRouter>,
  );

  expect(await screen.findByText('Story not found')).toBeInTheDocument();
});

it('explains when a direct Story route is inaccessible', async () => {
  vi.mocked(api.getStory).mockRejectedValue(
    Object.assign(new Error('Story not found'), { status: 404 }),
  );

  render(
    <TestDataRouter initialEntry="/stories/private-story/edit">
      <Routes>
        <Route path="/" element={<div>Story library route</div>} />
        <Route path="/stories/:storyId/edit" element={<StoryEditor />} />
      </Routes>
    </TestDataRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Story unavailable' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Stories' })).toHaveAttribute('href', '/');
  expect(screen.queryByText('Story not found')).not.toBeInTheDocument();
});

it('renames the story title', async () => {
  const user = userEvent.setup();
  const renamedStory = cloneStory();
  renamedStory.title = 'Renamed story';
  vi.mocked(api.renameStory).mockResolvedValue(renamedStory);

  await renderEditor();

  const storyTitleInput = screen.getByDisplayValue('Test story');
  await user.clear(storyTitleInput);
  await user.type(storyTitleInput, 'Renamed story');
  await user.tab();

  expect(api.renameStory).toHaveBeenCalledWith('story-1', 'Renamed story');
  expect(await screen.findByDisplayValue('Renamed story')).toBeInTheDocument();
});

it('updates the story start date and time', async () => {
  const user = userEvent.setup();
  const updatedStory = cloneStory();
  updatedStory.startDateTime = '2026-07-27T09:30';
  vi.mocked(api.updateStory).mockResolvedValue(updatedStory);

  await renderEditor();

  fireEvent.click(screen.getByRole('button', { name: 'Story settings' }));
  expect(await screen.findByRole('dialog', { name: 'Story settings' })).toBeInTheDocument();
  const start = await screen.findByLabelText('Story start date and time');
  await user.clear(start);
  await user.type(start, '2026-07-27T09:30');
  await user.tab();

  await waitFor(() => {
    expect(api.updateStory).toHaveBeenCalledWith('story-1', {
      startDateTime: '2026-07-27T09:30',
    });
  });
  expect(screen.queryByRole('button', { name: 'Save properties' })).not.toBeInTheDocument();
  expect(await screen.findByDisplayValue('2026-07-27T09:30')).toBeInTheDocument();
});

it('opens the access tab from a Story configuration link', async () => {
  await renderEditor(baseStory, '/stories/story-1/edit?settings=access');

  expect(await screen.findByRole('dialog', { name: 'Story settings' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Access' })).toHaveAttribute('aria-selected', 'true');
  expect(await screen.findByLabelText('Reading')).toHaveValue('private');
});

it('keeps Story properties available to editors who cannot manage access', async () => {
  const user = userEvent.setup();
  const editorStory = cloneStory();
  editorStory.capabilities = {
    canRead: true,
    canEdit: true,
    canManage: false,
    canComment: true,
  };

  await renderEditor(editorStory);
  await user.click(screen.getByRole('button', { name: 'Story settings' }));

  expect(await screen.findByRole('tab', { name: 'Properties' })).toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Access' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Story start date and time')).toBeInTheDocument();
  expect(api.getStoryAccess).not.toHaveBeenCalled();
});

it('explains when a non-manager opens a direct Story access configuration URL', async () => {
  const editorStory = cloneStory();
  editorStory.capabilities = {
    canRead: true,
    canEdit: true,
    canManage: false,
    canComment: true,
  };
  vi.mocked(api.getStory).mockResolvedValue(editorStory);

  render(
    <TestDataRouter initialEntry="/stories/story-1/edit?settings=access">
      <Routes>
        <Route path="/" element={<div>Story library route</div>} />
        <Route path="/stories/:storyId/edit" element={<StoryEditor />} />
      </Routes>
    </TestDataRouter>,
  );

  expect(
    await screen.findByRole('heading', { name: 'Access settings unavailable' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to story' })).toHaveAttribute(
    'href',
    '/stories/story-1/edit',
  );
  expect(api.getStoryAccess).not.toHaveBeenCalled();
});

it('creates and edits a location from the location panel', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createLocation).mockResolvedValue({
    location: { id: 'location-1', name: 'New location', description: '' },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.updateLocation)
    .mockResolvedValueOnce({
      location: { id: 'location-1', name: 'Harbor', description: '' },
      revision: 3,
      updatedAt: baseStory.updatedAt,
    })
    .mockResolvedValueOnce({
      location: { id: 'location-1', name: 'Harbor', description: 'A quiet harbor.' },
      revision: 4,
      updatedAt: baseStory.updatedAt,
    });

  await renderEditor();
  await user.click(screen.getByRole('button', { name: 'Add location' }));
  expect(screen.getByRole('button', { name: /Locations/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  expect(within(inspector).getByRole('heading', { name: 'Items' })).toBeInTheDocument();
  const name = within(inspector).getByLabelText('Name');
  await user.clear(name);
  await user.type(name, 'Harbor');
  fireEvent.blur(name);
  const category = within(inspector).getByLabelText('Category');
  await user.type(category, 'Coastal places');
  fireEvent.blur(category);
  await waitFor(() => {
    expect(api.updateLocation).toHaveBeenCalledWith('story-1', 'location-1', {
      category: 'Coastal places',
    });
  });
  const description = within(inspector).getByLabelText('Description');
  await user.clear(description);
  await user.type(description, 'A quiet harbor.');
  fireEvent.blur(description);

  await waitFor(() => {
    expect(api.updateLocation).toHaveBeenLastCalledWith('story-1', 'location-1', {
      description: 'A quiet harbor.',
    });
  });
  expect(screen.getByRole('button', { name: 'Harbor' })).toBeInTheDocument();
});

it('shows a consistent comment badge on a commented context entity', async () => {
  const user = userEvent.setup();
  const story = cloneStory();
  story.locations = [{ id: 'harbor', name: 'Harbor', description: 'A quiet harbor.' }];
  const thread: StoryCommentThread = {
    id: 'thread-harbor',
    storyId: story.id,
    anchor: { kind: 'entity', targetType: 'location', targetId: 'harbor' },
    anchorLabel: 'Harbor',
    status: 'open',
    createdBy: { id: 'user-1', displayName: 'Author' },
    createdAt: '2026-08-16T09:00:00.000Z',
    updatedAt: '2026-08-16T09:00:00.000Z',
    messages: [
      {
        id: 'message-harbor',
        threadId: 'thread-harbor',
        author: { id: 'user-1', displayName: 'Author' },
        body: 'Clarify the atmosphere here.',
        createdAt: '2026-08-16T09:00:00.000Z',
      },
    ],
  };
  vi.mocked(api.listCommentThreads).mockResolvedValue([thread]);

  await renderEditor(story);
  await user.click(screen.getByRole('button', { name: /Locations/ }));
  await user.click(
    await screen.findByRole('button', { name: 'Open comments for this element: Harbor' }),
  );

  expect(
    screen.getByRole('complementary', { name: 'Comments for the selected element' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Clarify the atmosphere here.')).toBeInTheDocument();
});

it('assigns locations to interactions and trigger conditions', async () => {
  const user = userEvent.setup();
  const locatedStory = cloneStory();
  locatedStory.locations = [{ id: 'location-1', name: 'Harbor', description: '' }];
  const assignedStory = cloneStory(locatedStory);
  assignedStory.interactions[0].locationId = 'location-1';
  vi.mocked(api.updateInteraction).mockResolvedValue(
    interactionMutation(assignedStory, 'interaction-1'),
  );
  const conditionedStory = cloneStory(assignedStory);
  conditionedStory.interactions[0].triggers[0].conditions = [
    { locationId: 'location-1', isCurrentLocation: true },
  ];
  vi.mocked(api.updateTrigger).mockResolvedValue(
    triggerMutation(conditionedStory, 'interaction-1', 'trigger-1'),
  );

  await renderEditor(locatedStory);
  await user.click(screen.getByTestId('flow-node-interaction-1'));
  await user.click(
    await screen.findByRole('button', { name: 'Location: No location change' }, { timeout: 5_000 }),
  );
  await user.selectOptions(screen.getByLabelText('Location'), 'location-1');
  expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'interaction-1', {
    locationId: 'location-1',
  });

  await user.click(screen.getByRole('button', { name: 'Select root trigger' }));
  await user.click(await screen.findByRole('button', { name: 'Add condition' }));
  await chooseTriggerConditionType(user, 'Location');
  expect(api.updateTrigger).toHaveBeenCalledWith('story-1', 'interaction-1', 'trigger-1', {
    conditionGroups: [
      {
        id: 'trigger-1',
        conditions: [{ locationId: 'location-1', isCurrentLocation: true }],
      },
    ],
  });
});

async function createAndEditCharacter(user: ReturnType<typeof userEvent.setup>) {
  vi.mocked(api.createCharacter).mockResolvedValue({
    character: { id: 'character-1', name: 'New character', description: '' },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.updateCharacter).mockResolvedValue({
    character: { id: 'character-1', name: 'Mira', description: '' },
    revision: 3,
    updatedAt: baseStory.updatedAt,
  });

  await renderEditor();
  await user.click(screen.getByRole('button', { name: 'Add character' }));
  expect(screen.getByRole('button', { name: /Characters/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  const name = within(inspector).getByLabelText('Name');
  await user.clear(name);
  await user.type(name, 'Mira');
  fireEvent.blur(name);
  const category = within(inspector).getByLabelText('Category');
  await user.type(category, 'Allies');
  fireEvent.blur(category);
  await waitFor(() => {
    expect(api.updateCharacter).toHaveBeenCalledWith('story-1', 'character-1', {
      category: 'Allies',
    });
  });
  const description = within(inspector).getByLabelText('Description');
  await user.type(description, 'An investigator.');
  fireEvent.blur(description);
  await waitFor(() => {
    expect(api.updateCharacter).toHaveBeenCalledWith('story-1', 'character-1', {
      description: 'An investigator.',
    });
  });
  expect(await screen.findByRole('button', { name: 'Mira' })).toBeInTheDocument();
}

async function assignAndConditionCharacter(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('flow-node-interaction-1'));
  await user.click(
    await screen.findByRole(
      'button',
      { name: 'Characters present: No characters yet.' },
      { timeout: 5_000 },
    ),
  );
  const assignedStory = cloneStory();
  assignedStory.characters = [{ id: 'character-1', name: 'Mira', description: '' }];
  assignedStory.interactions[0].characterIds = ['character-1'];
  vi.mocked(api.updateInteraction).mockResolvedValue(
    interactionMutation(assignedStory, 'interaction-1'),
  );
  await user.click(screen.getByRole('checkbox', { name: 'Mira' }));
  expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'interaction-1', {
    characterIds: ['character-1'],
  });

  const conditionedStory = cloneStory(assignedStory);
  conditionedStory.interactions[0].triggers[0].conditions = [
    { characterId: 'character-1', isPresent: true },
  ];
  vi.mocked(api.updateTrigger).mockResolvedValue(
    triggerMutation(conditionedStory, 'interaction-1', 'trigger-1'),
  );
  await user.click(screen.getByRole('button', { name: 'Select root trigger' }));
  await user.click(await screen.findByRole('button', { name: 'Add condition' }));
  await chooseTriggerConditionType(user, 'Character');
  expect(api.updateTrigger).toHaveBeenCalledWith('story-1', 'interaction-1', 'trigger-1', {
    conditionGroups: [
      {
        id: 'trigger-1',
        conditions: [{ characterId: 'character-1', isPresent: true }],
      },
    ],
  });
  await user.selectOptions(screen.getByLabelText('Character condition operator'), 'absent');
  expect(api.updateTrigger).toHaveBeenLastCalledWith('story-1', 'interaction-1', 'trigger-1', {
    conditionGroups: [
      {
        id: 'trigger-1',
        conditions: [{ characterId: 'character-1', isPresent: false }],
      },
    ],
  });
}

it('creates, edits, assigns, and conditions a character', async () => {
  const user = userEvent.setup();
  await createAndEditCharacter(user);
  await assignAndConditionCharacter(user);
});

async function mockCharacterStatResponses() {
  vi.mocked(api.createStatDefinition).mockResolvedValue({
    statDefinition: {
      id: 'definition-1',
      name: 'Trust',
      valueType: 'number',
    },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.createCharacter).mockResolvedValue({
    character: { id: 'character-1', name: 'Mira', description: '', stats: [] },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.createCharacterStat).mockResolvedValue({
    characterId: 'character-1',
    stat: { id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 0 },
    revision: 4,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.updateCharacterStat).mockResolvedValue({
    characterId: 'character-1',
    stat: { id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 2 },
    revision: 5,
    updatedAt: baseStory.updatedAt,
  });
}

async function createCharacterStatAndAssignment(user: ReturnType<typeof userEvent.setup>) {
  await renderEditor();
  await user.click(screen.getByRole('button', { name: 'Add variable' }));
  await user.type(screen.getByLabelText('Name'), 'Trust');
  await user.click(screen.getByRole('button', { name: 'Create' }));
  expect(api.createStatDefinition).toHaveBeenCalledWith('story-1', {
    name: 'Trust',
    valueType: 'number',
  });
  const category = screen.getByLabelText('Category');
  await user.type(category, 'Relationships');
  fireEvent.blur(category);
  await waitFor(() => {
    expect(api.updateStatDefinition).toHaveBeenCalledWith('story-1', 'definition-1', {
      category: 'Relationships',
    });
  });
  await user.click(screen.getByRole('button', { name: 'Add character' }));
  await user.click(screen.getByRole('button', { name: 'Add stat' }));
  expect(api.createCharacterStat).toHaveBeenCalledWith('story-1', 'character-1', {
    statDefinitionId: 'definition-1',
    initialValue: 0,
  });
  const initialValue = screen.getByLabelText('Initial value');
  await user.clear(initialValue);
  await user.type(initialValue, '2');
  fireEvent.blur(initialValue);
  expect(api.updateCharacterStat).toHaveBeenCalledWith('story-1', 'character-1', 'stat-1', {
    initialValue: 2,
  });
}

async function configureInteractionStatEffect(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('flow-node-interaction-1'));
  const withEffect = cloneStory();
  withEffect.characters = [
    {
      id: 'character-1',
      name: 'Mira',
      description: '',
      stats: [{ id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 0 }],
    },
  ];
  withEffect.statDefinitions = [{ id: 'definition-1', name: 'Trust' }];
  withEffect.interactions[0].statEffects = [{ statId: 'stat-1', operation: 'add', value: 1 }];
  vi.mocked(api.updateInteraction).mockResolvedValue(
    interactionMutation(withEffect, 'interaction-1'),
  );
  await user.click(screen.getByRole('button', { name: 'Add effect' }));
  await user.click(
    within(screen.getByRole('group', { name: 'Effect type' })).getByRole('button', {
      name: 'Variable',
    }),
  );
  expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'interaction-1', {
    statEffects: [{ statId: 'stat-1', operation: 'add', value: 1 }],
  });
  await user.selectOptions(screen.getByLabelText('Variable effect operation'), 'set');
  const effectValue = screen.getByLabelText('Variable effect value');
  await user.clear(effectValue);
  await user.type(effectValue, '4');
  fireEvent.blur(effectValue);
  await user.click(screen.getByRole('button', { name: 'Delete variable effect' }));
}

async function configureVariableCondition(user: ReturnType<typeof userEvent.setup>) {
  const conditioned = cloneStory();
  conditioned.interactions[0].triggers[0].conditions = [
    { statId: 'stat-1', operator: 'gte', value: 2 },
  ];
  vi.mocked(api.updateTrigger).mockResolvedValue(
    triggerMutation(conditioned, 'interaction-1', 'trigger-1'),
  );
  await user.click(screen.getByRole('button', { name: 'Select root trigger' }));
  await user.click(await screen.findByRole('button', { name: 'Add condition' }));
  await chooseTriggerConditionType(user, 'Variable');
  expect(api.updateTrigger).toHaveBeenCalledWith('story-1', 'interaction-1', 'trigger-1', {
    conditionGroups: [
      {
        id: 'trigger-1',
        conditions: [{ statId: 'stat-1', operator: 'gte', value: 2 }],
      },
    ],
  });
  await user.selectOptions(screen.getByLabelText('Variable condition operator'), 'lt');
  const comparisonValue = screen.getByLabelText('Variable condition value');
  await user.clear(comparisonValue);
  await user.type(comparisonValue, '5');
  await user.click(screen.getByRole('button', { name: 'Delete condition 1' }));
}

it('creates a character stat and configures interaction effects and trigger comparisons', async () => {
  const user = userEvent.setup();
  await mockCharacterStatResponses();
  await createCharacterStatAndAssignment(user);
  await configureInteractionStatEffect(user);
  await configureVariableCondition(user);
}, 60_000);

function mockItemDefinitionResponses() {
  vi.mocked(api.createItemDefinition).mockResolvedValue({
    itemDefinition: { id: 'item-definition-1', name: 'Key', description: 'A brass key.' },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.updateItemDefinition).mockResolvedValue({
    itemDefinition: {
      id: 'item-definition-1',
      name: 'Archive key',
      description: 'A brass key.',
    },
    revision: 3,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.createCharacter).mockResolvedValue({
    character: { id: 'character-1', name: 'Mira', description: '', items: [] },
    revision: 4,
    updatedAt: baseStory.updatedAt,
  });
  vi.mocked(api.createCharacterItem)
    .mockResolvedValueOnce({
      characterId: 'character-1',
      item: { id: 'item-1', itemDefinitionId: 'item-definition-1' },
      revision: 5,
      updatedAt: baseStory.updatedAt,
    })
    .mockResolvedValueOnce({
      characterId: 'character-1',
      item: { id: 'item-2', itemDefinitionId: 'item-definition-1' },
      revision: 6,
      updatedAt: baseStory.updatedAt,
    });
}

async function createAndEditItemDefinition(user: ReturnType<typeof userEvent.setup>) {
  await renderEditor();
  await user.click(screen.getByRole('button', { name: 'Add item definition' }));
  expect(screen.getByRole('button', { name: /Items/ })).toHaveAttribute('aria-expanded', 'true');
  const itemName = screen.getByLabelText('Name');
  await user.clear(itemName);
  await user.type(itemName, 'Archive key');
  fireEvent.blur(itemName);
  expect(api.updateItemDefinition).toHaveBeenCalledWith('story-1', 'item-definition-1', {
    name: 'Archive key',
  });
  const category = screen.getByLabelText('Category');
  await user.type(category, 'Quest items');
  fireEvent.blur(category);
  await waitFor(() => {
    expect(api.updateItemDefinition).toHaveBeenCalledWith('story-1', 'item-definition-1', {
      category: 'Quest items',
    });
  });
  const itemDescription = screen.getByLabelText('Description');
  await user.clear(itemDescription);
  await user.type(itemDescription, 'Opens the archive.');
  fireEvent.blur(itemDescription);
  expect(api.updateItemDefinition).toHaveBeenLastCalledWith('story-1', 'item-definition-1', {
    description: 'Opens the archive.',
  });
}

async function addSeparateItemCopies(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Add character' }));
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  await user.click(screen.getByRole('button', { name: 'Add item' }));

  expect(api.createCharacterItem).toHaveBeenCalledTimes(2);
  expect(api.createCharacterItem).toHaveBeenNthCalledWith(1, 'story-1', 'character-1', {
    itemDefinitionId: 'item-definition-1',
  });
  expect(api.createCharacterItem).toHaveBeenNthCalledWith(2, 'story-1', 'character-1', {
    itemDefinitionId: 'item-definition-1',
  });
  expect(
    within(screen.getByRole('complementary', { name: 'Inspector' })).getAllByText('Archive key', {
      selector: 'strong',
    }),
  ).toHaveLength(2);
}

it('creates an item definition and gives separate copies to a character', async () => {
  const user = userEvent.setup();
  mockItemDefinitionResponses();
  await createAndEditItemDefinition(user);
  await addSeparateItemCopies(user);
}, 30_000);
