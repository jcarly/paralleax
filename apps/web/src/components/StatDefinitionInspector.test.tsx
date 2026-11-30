import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Story } from '@paralleax/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api';
import { StatDefinitionInspector } from './StatDefinitionInspector';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const story: Story = {
  id: 'story-1',
  title: 'Story',
  interactions: [],
  statDefinitions: [{ id: 'energy', name: 'Energy', valueType: 'number' }],
  stats: [{ id: 'story-energy', statDefinitionId: 'energy', initialValue: 4 }],
  characters: [{ id: 'character-1', name: 'Mira', description: '' }],
  locations: [{ id: 'location-1', name: 'Harbor', description: '' }],
  itemDefinitions: [{ id: 'item-1', name: 'Key', description: '' }],
  createdAt: '2026-08-24T00:00:00.000Z',
  updatedAt: '2026-08-24T00:00:00.000Z',
};

it('edits and persists a positive or negative hourly change', () => {
    const onChange = vi.fn();
    const onPatch = vi.fn().mockResolvedValue(undefined);
    render(
      <StatDefinitionInspector
        story={story}
        statDefinition={{ id: 'energy', name: 'Energy', changePerHour: -1 }}
        onChange={onChange}
        onPatch={onPatch}
        onCreate={vi.fn().mockResolvedValue(undefined)}
        onStory={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const rate = screen.getByLabelText('Change per story hour');
    fireEvent.change(rate, { target: { value: '2.5' } });
    expect(onChange).toHaveBeenLastCalledWith({
      id: 'energy',
      name: 'Energy',
      changePerHour: 2.5,
    });
    fireEvent.blur(rate, { target: { value: '-1.5' } });
    expect(onPatch).toHaveBeenLastCalledWith('energy', { changePerHour: -1.5 });
});

function mockAssignmentApi() {
  const nextStory = { ...story, updatedAt: '2026-08-24T01:00:00.000Z' };
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  return {
    nextStory,
    updateAssignment: vi.spyOn(api, 'updateStatAssignment').mockResolvedValue(nextStory),
    deleteAssignment: vi.spyOn(api, 'deleteStatAssignment').mockResolvedValue(nextStory),
    createAssignment: vi.spyOn(api, 'createStatAssignment').mockResolvedValue(nextStory),
    deleteDefinition: vi.spyOn(api, 'deleteStatDefinition').mockResolvedValue(nextStory),
  };
}

it('edits the definition and manages assignments from each owner type', async () => {
  const apiMocks = mockAssignmentApi();
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onPatch = vi.fn().mockResolvedValue(undefined);
  const onStory = vi.fn();
  const onClose = vi.fn();
  render(
    <StatDefinitionInspector
      story={story}
      statDefinition={{ id: 'energy', name: 'Energy', valueType: 'number', category: 'Resources' }}
      categorySuggestions={['Resources', 'Relationships']}
      onChange={onChange}
      onPatch={onPatch}
      onCreate={vi.fn().mockResolvedValue(undefined)}
      onStory={onStory}
      onClose={onClose}
    />,
  );

  editDefinitionFields(onPatch);
  await saveDefinitionImage(user, onPatch);
  await updateStoryAssignment(apiMocks.updateAssignment);
  await removeStoryAssignment(user, apiMocks.deleteAssignment);
  await createLocationAssignment(user, apiMocks.createAssignment);
  await deleteVariable(user, apiMocks.deleteDefinition);
  expect(onStory).toHaveBeenCalledWith(apiMocks.nextStory);
  expect(onClose).toHaveBeenCalledOnce();
});

function editDefinitionFields(onPatch: ReturnType<typeof vi.fn>) {
  const name = screen.getByLabelText('Variable name');
  fireEvent.change(name, { target: { value: 'Stamina' } });
  fireEvent.blur(name, { target: { value: 'Stamina' } });
  expect(onPatch).toHaveBeenCalledWith('energy', { name: 'Stamina' });
  const category = screen.getByLabelText('Category');
  fireEvent.change(category, { target: { value: ' Relationships ' } });
  fireEvent.blur(category, { target: { value: ' Relationships ' } });
  expect(onPatch).toHaveBeenCalledWith('energy', { category: 'Relationships' });
}

async function saveDefinitionImage(user: ReturnType<typeof userEvent.setup>, onPatch: ReturnType<typeof vi.fn>) {
  await user.click(screen.getByRole('button', { name: 'Add image' }));
  await user.type(screen.getByLabelText('Image URL'), 'https://images.example/energy.svg');
  await user.click(screen.getByRole('button', { name: 'Save image' }));
  expect(onPatch).toHaveBeenCalledWith('energy', { imageUrl: 'https://images.example/energy.svg' });
}

async function updateStoryAssignment(updateAssignment: ReturnType<typeof vi.spyOn>) {
  const assignedValue = screen.getByLabelText('Initial value for Story');
  fireEvent.change(assignedValue, { target: { value: '6' } });
  fireEvent.blur(assignedValue, { target: { value: '6' } });
  await waitFor(() => {
    expect(updateAssignment).toHaveBeenCalledWith('story-1', 'story-energy', { initialValue: 6 });
  });
}

async function removeStoryAssignment(
  user: ReturnType<typeof userEvent.setup>,
  deleteAssignment: ReturnType<typeof vi.spyOn>,
) {
  await user.click(screen.getByRole('button', { name: 'Remove variable from Story' }));
  await waitFor(() => {
    expect(deleteAssignment).toHaveBeenCalledWith('story-1', 'story-energy');
  });
}

async function createLocationAssignment(
  user: ReturnType<typeof userEvent.setup>,
  createAssignment: ReturnType<typeof vi.spyOn>,
) {
  await user.selectOptions(screen.getByLabelText('Attach to'), 'location:location-1');
  fireEvent.change(screen.getByLabelText('Initial value'), { target: { value: '8' } });
  await user.click(screen.getByRole('button', { name: 'Assign' }));
  await waitFor(() => {
    expect(createAssignment).toHaveBeenCalledWith('story-1', {
      statDefinitionId: 'energy',
      ownerType: 'location',
      ownerId: 'location-1',
      initialValue: 8,
    });
  });
}

async function deleteVariable(
  user: ReturnType<typeof userEvent.setup>,
  deleteDefinition: ReturnType<typeof vi.spyOn>,
) {
  await user.click(screen.getByRole('button', { name: 'Delete variable' }));
  await waitFor(() => {
    expect(deleteDefinition).toHaveBeenCalledWith('story-1', 'energy');
  });
}
