import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import {
  api,
  baseStory,
  cloneStory,
  renderEditor,
  setupStoryEditorTestSuite,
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

it('starts each story context section collapsed and toggles the whole navigation', async () => {
  const user = userEvent.setup();
  await renderEditor();

  for (const section of ['Groups', 'Locations', 'Characters', 'Variables', 'Items']) {
    const toggle = screen.getByRole('button', { name: new RegExp(section) });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  }
  for (const section of ['Groups', 'Locations']) {
    expect(
      screen.getByRole('button', { name: new RegExp(section) }).closest('.editor-context-header'),
    ).toHaveClass('context-section');
  }

  await user.click(screen.getByRole('button', { name: 'Collapse story context' }));
  expect(screen.getByRole('button', { name: 'Expand story context' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Expand story context' }));
  expect(screen.getByRole('button', { name: 'Collapse story context' })).toBeInTheDocument();
});

it('starts an existing Group tree collapsed', async () => {
  const user = userEvent.setup();
  const story = cloneStory();
  story.groups = [{ id: 'group-1', title: 'Opening', interactionIds: [] }];

  await renderEditor(story);
  const groupsToggle = await screen.findByRole('button', { name: /Groups/ });
  expect(groupsToggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('treeitem', { name: /Opening/ })).not.toBeInTheDocument();

  await user.click(groupsToggle);
  expect(await screen.findByRole('treeitem', { name: /Opening/ })).toBeVisible();
  await user.click(screen.getByRole('button', { name: /Groups/ }));
  expect(screen.queryByRole('treeitem', { name: /Opening/ })).not.toBeInTheDocument();
});

it('filters Groups with the shared story context search', async () => {
  const user = userEvent.setup();
  const story = cloneStory();
  story.groups = [
    { id: 'harbor-group', title: 'Harbor notes', interactionIds: [] },
    { id: 'other-group', title: 'Other notes', interactionIds: [] },
  ];

  await renderEditor(story);
  const context = screen.getByRole('navigation', { name: 'Story context' });
  await user.click(within(context).getByRole('button', { name: /Groups/ }));
  const search = within(context).getByRole('searchbox', {
    name: 'Search story context and interactions',
  });
  await user.type(search, 'Harbor');

  expect(await screen.findByRole('treeitem', { name: /Harbor notes/ })).toBeVisible();
  expect(screen.queryByRole('treeitem', { name: /Other notes/ })).not.toBeInTheDocument();
});

it('creates and opens an empty root group from the Groups header', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createGroup).mockResolvedValue({
    revision: 2,
    updatedAt: baseStory.updatedAt,
    group: { id: 'group-1', title: 'New group', interactionIds: [] },
  });

  await renderEditor();
  const groupsToggle = screen.getByRole('button', { name: /Groups/ });
  expect(groupsToggle).toHaveAttribute('aria-expanded', 'false');

  await user.click(screen.getByRole('button', { name: 'Add group' }));

  await waitFor(() => {
    expect(api.createGroup).toHaveBeenCalledWith('story-1', {
      title: 'New group',
      interactionIds: [],
    });
  });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: /Groups/ })).toHaveAttribute('aria-expanded', 'true');
  });
  expect(await screen.findByRole('textbox', { name: 'Group title' })).toHaveValue('New group');
});

it('opens the variable creator from the same context header pattern as other entities', async () => {
  const user = userEvent.setup();
  await renderEditor();

  const variablesToggle = screen.getByRole('button', { name: /Variables/ });
  const addVariable = screen.getByRole('button', { name: 'Add variable' });
  const variablesChevron = variablesToggle.querySelector('.context-heading-label > span');
  expect(addVariable.closest('.editor-context-header')).toContainElement(variablesToggle);
  expect(variablesToggle).toHaveAttribute('aria-expanded', 'false');
  expect(variablesChevron).toHaveTextContent('▸');
  await user.click(addVariable);

  expect(variablesToggle).toHaveAttribute('aria-expanded', 'true');
  expect(variablesChevron).toHaveTextContent('▾');
  expect(
    within(screen.getByRole('complementary', { name: 'Inspector' })).getByLabelText('Name'),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('navigation', { name: 'Story context' })).queryByLabelText('Name'),
  ).not.toBeInTheDocument();
});

it('distinguishes an empty variable list from a search with no results', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createStatDefinition).mockResolvedValue({
    statDefinition: { id: 'stat-definition-1', name: 'Courage', valueType: 'number' },
    revision: 2,
    updatedAt: baseStory.updatedAt,
  });
  await renderEditor();

  const context = screen.getByRole('navigation', { name: 'Story context' });
  await user.click(within(context).getByRole('button', { name: /Variables/ }));
  expect(within(context).getByText('No stats yet.')).toBeVisible();
  const search = within(context).getByRole('searchbox', {
    name: 'Search story context and interactions',
  });
  await user.type(search, 'Does not match');
  expect(await within(context).findByText('No results for this search.')).toBeVisible();
  expect(await within(context).findByText('No matching groups or interactions.')).toBeVisible();
  expect(within(context).queryByText('No stats yet.')).not.toBeInTheDocument();
  await user.click(within(context).getByRole('button', { name: 'Add variable' }));

  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  await user.type(within(inspector).getByLabelText('Name'), 'Courage');
  await user.click(within(inspector).getByRole('button', { name: 'Create' }));

  expect(await within(context).findByText('No results for this search.')).toBeVisible();
  expect(search).toHaveValue('Does not match');
  await user.clear(search);
  const createdVariable = await within(context).findByRole('button', { name: 'Courage' });
  expect(createdVariable).toHaveClass('selected');
});

it('selects a variable from the context list and edits it in the inspector', async () => {
  const user = userEvent.setup();
  const story = cloneStory();
  story.statDefinitions = [{ id: 'attribute-definition-1', name: 'Energy', valueType: 'number' }];
  await renderEditor(story);
  await user.click(screen.getByRole('button', { name: /Variables/ }));

  const variableRow = screen.getByRole('button', { name: 'Energy' });
  await user.click(variableRow);

  expect(variableRow).toHaveClass('selected');
  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  expect(within(inspector).getByRole('heading', { name: 'Variable' })).toBeInTheDocument();
  expect(within(inspector).getByLabelText('Variable name')).toHaveValue('Energy');
});

it('remembers the collapsed story context navigation across editor mounts', async () => {
  const user = userEvent.setup();
  await renderEditor();

  await user.click(screen.getByRole('button', { name: 'Collapse story context' }));
  await waitFor(() => {
    expect(window.localStorage.getItem('paralleax-story-context-panel')).toBe('collapsed');
  });

  cleanup();
  await renderEditor();

  expect(screen.getByRole('button', { name: 'Expand story context' })).toBeInTheDocument();
  expect(
    screen.queryByRole('searchbox', { name: 'Search story context and interactions' }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Expand story context' }));
  await waitFor(() => {
    expect(window.localStorage.getItem('paralleax-story-context-panel')).toBe('open');
  });
});

function storyWithContextReferences() {
  const story = cloneStory();
  story.locations = [
    {
      id: 'harbor',
      name: 'Harbor',
      description: '',
      category: 'Coast',
      items: [{ id: 'harbor-key', itemDefinitionId: 'key' }],
    },
    { id: 'crossroads', name: 'Crossroads', description: '' },
  ];
  story.statDefinitions = [{ id: 'trust', name: 'Trust', category: 'Relationships' }];
  story.itemDefinitions = [
    { id: 'key', name: 'Archive key', description: '', category: 'Quest items' },
  ];
  story.characters = [
    {
      id: 'mira',
      name: 'Mira Vale',
      description: '',
      category: 'Allies',
      isPlayable: true,
      stats: [{ id: 'mira-trust', statDefinitionId: 'trust', initialValue: 3 }],
      items: [{ id: 'mira-key', itemDefinitionId: 'key' }],
    },
  ];
  story.interactions[0].locationId = 'harbor';
  story.interactions[0].characterIds = ['mira'];
  return story;
}

function expectContextReferenceSummaries(context: HTMLElement) {
  for (const category of ['Coast', 'Allies', 'Relationships', 'Quest items', 'Uncategorized']) {
    expect(within(context).getByText(category)).toBeInTheDocument();
  }
  expect(
    within(within(context).getByRole('button', { name: 'Harbor' })).getByText('1 interaction'),
  ).toBeInTheDocument();
  expect(
    within(within(context).getByRole('button', { name: 'Mira Vale' })).getByText(
      'Playable · 1 interaction',
    ),
  ).toBeInTheDocument();
  expect(within(context).getByRole('button', { name: 'Trust' })).toHaveTextContent('1 assignment');
  expect(
    within(within(context).getByRole('button', { name: 'Archive key' })).getByText('2 instances'),
  ).toBeInTheDocument();
}

it('summarizes real story references in compact context entity rows', async () => {
  const user = userEvent.setup();
  await renderEditor(storyWithContextReferences());
  const context = screen.getByRole('navigation', { name: 'Story context' });
  for (const section of ['Locations', 'Characters', 'Variables', 'Items']) {
    await user.click(within(context).getByRole('button', { name: new RegExp(section) }));
  }
  expectContextReferenceSummaries(context);

  const interactionCard = within(screen.getByTestId('flow-node-interaction-1')).getByTestId(
    'interaction-node',
  );
  expect(within(interactionCard).getByText('Harbor')).toBeInTheDocument();
  expect(
    within(interactionCard).getByLabelText('Characters present: Mira Vale'),
  ).toBeInTheDocument();
  expect(
    interactionCard.querySelector('[data-interaction-metadata-icon="location"]'),
  ).toBeInTheDocument();
  expect(
    interactionCard.querySelector('[data-interaction-metadata-icon="characters"]'),
  ).toBeInTheDocument();
});

it('filters context lists, counts text matches, navigates interaction results, and allows deeper zoom', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  story.locations = [
    { id: 'original-hall', name: 'Original Hall', description: '' },
    { id: 'harbor', name: 'Harbor', description: '', category: 'Coastal places' },
  ];
  story.characters = [
    { id: 'original-guide', name: 'Original Guide', description: '' },
    { id: 'mira', name: 'Mira', description: '' },
  ];

  await renderEditor(story);
  const context = screen.getByRole('navigation', { name: 'Story context' });
  await user.click(within(context).getByRole('button', { name: /Locations/ }));
  await user.click(within(context).getByRole('button', { name: /Characters/ }));
  expect(screen.getByTestId('react-flow')).toHaveAttribute('data-min-zoom', '0.05');

  const search = screen.getByRole('searchbox', {
    name: 'Search story context and interactions',
  });
  await user.type(search, 'Original');

  expect(screen.getByRole('button', { name: 'Original Hall' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Harbor' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Original Guide' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mira' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('2 occurrences')).toBeInTheDocument();
  expect(screen.getByText('0 / 2')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Next interaction result' }));
  expect(screen.getByText('1 / 2')).toBeInTheDocument();
  expect(screen.getByRole('complementary', { name: 'Inspector' })).toBeInTheDocument();

  await user.clear(search);
  await user.type(search, 'Coastal');
  expect(screen.getByRole('button', { name: 'Harbor' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Original Hall' })).not.toBeInTheDocument();
});

it('dims unrelated interactions and navigates references for a selected context entity', async () => {
  const user = userEvent.setup();
  const story = storyWithTwoInteractions();
  story.locations = [
    { id: 'harbor', name: 'Harbor', description: '' },
    { id: 'library', name: 'Library', description: '' },
  ];
  story.interactions[0].locationId = 'harbor';

  await renderEditor(story);
  await user.click(screen.getByRole('button', { name: /Locations/ }));
  await user.click(screen.getByRole('button', { name: 'Harbor' }));

  expect(
    within(screen.getByTestId('flow-node-interaction-1')).getByTestId('interaction-node'),
  ).not.toHaveClass('dimmed');
  expect(
    within(screen.getByTestId('flow-node-interaction-2')).getByTestId('interaction-node'),
  ).toHaveClass('dimmed');
  expect(screen.getByText('0 / 1')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Next interaction result' }));
  expect(screen.getByText('1 / 1')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Harbor' })).toHaveClass('selected');
});
