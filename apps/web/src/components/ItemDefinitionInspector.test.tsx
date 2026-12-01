import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { ItemDefinition, StatDefinition } from '@paralleax/shared';
import { requireValue } from '../test/assertions';
import { ItemDefinitionInspector } from './ItemDefinitionInspector';

afterEach(cleanup);

const statDefinitions: StatDefinition[] = [
  { id: 'durability', name: 'Durability' },
  { id: 'quality', name: 'Quality' },
];

const itemDefinition: ItemDefinition = {
  id: 'item-definition-1',
  name: 'Key',
  description: '',
};

type ItemDefinitionPatch = (
  id: string,
  patch: Partial<Pick<ItemDefinition, 'name' | 'description' | 'category' | 'imageUrl' | 'stats'>>,
) => Promise<void>;

function renderItemDefinition(
  definition: ItemDefinition,
  onChange: (next: ItemDefinition) => void,
  onPatch: ItemDefinitionPatch,
) {
  return (
    <ItemDefinitionInspector
      statDefinitions={statDefinitions}
      itemDefinition={definition}
      onChange={onChange}
      onPatch={onPatch}
    />
  );
}

function updateTextControl(element: HTMLElement, value: string) {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    throw new Error('Expected a text input or textarea.');
  }
  element.value = value;
  fireEvent.blur(element);
}

async function saveItemImage(
  user: ReturnType<typeof userEvent.setup>,
  onChange: ReturnType<typeof vi.fn>,
  onPatch: ReturnType<typeof vi.fn<ItemDefinitionPatch>>,
) {
  await user.click(screen.getByRole('button', { name: 'Add image' }));
  const image = screen.getByLabelText('Image URL');
  await user.type(image, 'https://images.example/key.png');
  await user.click(screen.getByRole('button', { name: 'Save image' }));
  expect(onChange).toHaveBeenLastCalledWith({
    id: 'item-definition-1',
    name: 'Key',
    description: 'A brass key.',
    imageUrl: 'https://images.example/key.png',
  });
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', {
    imageUrl: 'https://images.example/key.png',
  });
}

function createFirstStat(onPatch: ReturnType<typeof vi.fn<ItemDefinitionPatch>>) {
  fireEvent.click(screen.getByRole('button', { name: 'Add stat' }));
  const [storyId, patch] = requireValue(onPatch.mock.lastCall, 'created item stat patch');
  const stat = requireValue(patch.stats?.[0], 'created item stat');
  expect(storyId).toBe('item-definition-1');
  expect(typeof stat.id).toBe('string');
  expect(stat.statDefinitionId).toBe('durability');
  expect(stat.initialValue).toBe(0);
}

function changeItemStatDefinition(onPatch: ReturnType<typeof vi.fn<ItemDefinitionPatch>>) {
  fireEvent.change(screen.getByLabelText('Item stat'), { target: { value: 'quality' } });
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', {
    stats: [{ id: 'item-durability', statDefinitionId: 'quality', initialValue: 0 }],
  });
}

function changeItemStatValue(onPatch: ReturnType<typeof vi.fn<ItemDefinitionPatch>>) {
  const value = screen.getByLabelText('Item stat initial value');
  fireEvent.change(value, { target: { value: '12' } });
  fireEvent.blur(value, { target: { value: '12' } });
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', {
    stats: [{ id: 'item-durability', statDefinitionId: 'durability', initialValue: 12 }],
  });
}

function expectAvailableDefinitionsDisabled() {
  expect(screen.getAllByRole('option', { name: 'Quality' })[0]).toBeDisabled();
  expect(screen.getAllByRole('option', { name: 'Durability' })[1]).toBeDisabled();
}

it('ItemDefinitionInspector locally edits and persists item fields', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(next: ItemDefinition) => void>();
  const onPatch = vi.fn<ItemDefinitionPatch>().mockResolvedValue(undefined);
  const definition = { ...itemDefinition, description: 'A brass key.' };
  render(renderItemDefinition(definition, onChange, onPatch));

  const name = screen.getByLabelText('Name');
  fireEvent.change(name, { target: { value: 'Archive key' } });
  expect(onChange).toHaveBeenLastCalledWith({
    id: 'item-definition-1',
    name: 'Archive key',
    description: 'A brass key.',
  });
  updateTextControl(name, 'Archive key');
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', { name: 'Archive key' });

  await saveItemImage(user, onChange, onPatch);

  const description = screen.getByLabelText('Description');
  fireEvent.change(description, { target: { value: 'Opens the archive.' } });
  expect(onChange).toHaveBeenLastCalledWith({
    id: 'item-definition-1',
    name: 'Key',
    description: 'Opens the archive.',
  });
  updateTextControl(description, 'Opens the archive.');
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', {
    description: 'Opens the archive.',
  });
});

it('ItemDefinitionInspector assigns and edits reusable stats', () => {
  const onChange = vi.fn<(next: ItemDefinition) => void>();
  const onPatch = vi.fn<ItemDefinitionPatch>().mockResolvedValue(undefined);
  const { rerender } = render(renderItemDefinition(itemDefinition, onChange, onPatch));

  createFirstStat(onPatch);
  const withStat: ItemDefinition = {
    ...itemDefinition,
    stats: [{ id: 'item-durability', statDefinitionId: 'durability', initialValue: 0 }],
  };
  rerender(renderItemDefinition(withStat, onChange, onPatch));
  changeItemStatDefinition(onPatch);
  changeItemStatValue(onPatch);

  fireEvent.click(screen.getByRole('button', { name: 'Delete item stat' }));
  expect(onPatch).toHaveBeenLastCalledWith('item-definition-1', { stats: [] });

  rerender(
    renderItemDefinition(
      {
        ...itemDefinition,
        stats: [
          { id: 'item-durability', statDefinitionId: 'durability', initialValue: 10 },
          { id: 'item-quality', statDefinitionId: 'quality', initialValue: 5 },
        ],
      },
      onChange,
      onPatch,
    ),
  );
  expectAvailableDefinitionsDisabled();
});
