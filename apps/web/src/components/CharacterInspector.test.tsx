import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Character, ItemDefinition, StatDefinition } from '@paralleax/shared';
import { requireValue } from '../test/assertions';
import { CharacterInspector } from './CharacterInspector';

type CharacterInspectorProps = Parameters<typeof CharacterInspector>[0];
type CharacterCallbacks = Pick<
  CharacterInspectorProps,
  | 'onChange'
  | 'onPatch'
  | 'onCreateStat'
  | 'onPatchStat'
  | 'onDeleteStat'
  | 'onCreateItem'
  | 'onDeleteItem'
  | 'onMoveItem'
>;

const character: Character = {
  id: 'character-1',
  name: 'Mira',
  description: 'An archivist.',
  imageUrl: 'https://images.example/mira.png',
  stats: [{ id: 'stat-1', statDefinitionId: 'stat-definition-1', initialValue: 2 }],
  items: [
    { id: 'item-1', itemDefinitionId: 'item-definition-1' },
    { id: 'item-unknown', itemDefinitionId: 'missing-item-definition' },
  ],
};

const statDefinitions: StatDefinition[] = [
  {
    id: 'stat-definition-1',
    name: 'Trust',
    imageUrl: 'https://images.example/trust.png',
  },
  { id: 'stat-definition-2', name: 'Courage' },
  { id: 'stat-definition-3', name: 'Insight' },
];

const itemDefinitions: ItemDefinition[] = [
  {
    id: 'item-definition-1',
    name: 'Key',
    description: '',
    imageUrl: 'https://images.example/key.png',
    stats: [{ id: 'item-trust', statDefinitionId: 'stat-definition-1', initialValue: 7 }],
  },
  { id: 'item-definition-2', name: 'Map', description: '' },
];

function createCharacterCallbacks(): CharacterCallbacks {
  return {
    onChange: vi.fn<CharacterInspectorProps['onChange']>(),
    onPatch: vi.fn<CharacterInspectorProps['onPatch']>().mockResolvedValue(undefined),
    onCreateStat: vi.fn<CharacterInspectorProps['onCreateStat']>().mockResolvedValue(undefined),
    onPatchStat: vi.fn<CharacterInspectorProps['onPatchStat']>().mockResolvedValue(undefined),
    onDeleteStat: vi.fn<CharacterInspectorProps['onDeleteStat']>().mockResolvedValue(undefined),
    onCreateItem: vi.fn<CharacterInspectorProps['onCreateItem']>().mockResolvedValue(undefined),
    onDeleteItem: vi.fn<CharacterInspectorProps['onDeleteItem']>().mockResolvedValue(undefined),
    onMoveItem: vi.fn<CharacterInspectorProps['onMoveItem']>().mockResolvedValue(undefined),
  };
}

function renderFullCharacterInspector(callbacks: CharacterCallbacks) {
  return render(
    <CharacterInspector
      character={character}
      statDefinitions={statDefinitions}
      itemDefinitions={itemDefinitions}
      {...callbacks}
    />,
  );
}

function updateTextControl(element: HTMLElement, value: string) {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    throw new Error('Expected a text input or textarea.');
  }
  element.value = value;
  fireEvent.blur(element);
}

async function editCharacterBasics(
  user: ReturnType<typeof userEvent.setup>,
  onPatch: CharacterCallbacks['onPatch'],
) {
  const name = screen.getByLabelText('Name');
  fireEvent.change(name, { target: { value: 'Mira Vale' } });
  updateTextControl(name, 'Mira Vale');
  expect(onPatch).toHaveBeenLastCalledWith('character-1', { name: 'Mira Vale' });

  await user.click(screen.getByRole('button', { name: 'Edit image' }));
  const image = screen.getByLabelText('Image URL');
  await user.clear(image);
  await user.type(image, 'https://images.example/mira-new.png');
  await user.click(screen.getByRole('button', { name: 'Save image' }));
  expect(onPatch).toHaveBeenLastCalledWith('character-1', {
    imageUrl: 'https://images.example/mira-new.png',
  });
  await user.click(screen.getByRole('checkbox', { name: 'Playable character' }));
  expect(onPatch).toHaveBeenLastCalledWith('character-1', { isPlayable: true });
}

function editCharacterDescription(onPatch: CharacterCallbacks['onPatch']) {
  const description = screen.getByLabelText('Description');
  fireEvent.change(description, { target: { value: 'Keeper of the archive.' } });
  updateTextControl(description, 'Keeper of the archive.');
  expect(onPatch).toHaveBeenLastCalledWith('character-1', {
    description: 'Keeper of the archive.',
  });
}

async function editCharacterStats(
  user: ReturnType<typeof userEvent.setup>,
  callbacks: CharacterCallbacks,
) {
  await user.selectOptions(screen.getByLabelText('Stat to add'), 'stat-definition-3');
  await user.click(screen.getByRole('button', { name: 'Add stat' }));
  expect(callbacks.onCreateStat).toHaveBeenCalledWith('character-1', 'stat-definition-3');

  const initialValue = screen.getByLabelText('Initial value');
  fireEvent.change(initialValue, { target: { value: '5' } });
  updateTextControl(initialValue, '5');
  expect(callbacks.onChange).toHaveBeenCalledWith({
    stats: [{ id: 'stat-1', statDefinitionId: 'stat-definition-1', initialValue: 5 }],
  });
  expect(callbacks.onPatchStat).toHaveBeenLastCalledWith('character-1', 'stat-1', {
    initialValue: 5,
  });
  await user.click(screen.getByRole('button', { name: 'Delete character stat' }));
  expect(callbacks.onDeleteStat).toHaveBeenCalledWith('character-1', 'stat-1');
}

async function editCharacterItems(
  user: ReturnType<typeof userEvent.setup>,
  callbacks: CharacterCallbacks,
) {
  await user.selectOptions(screen.getByLabelText('Item to add'), 'item-definition-2');
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  expect(callbacks.onCreateItem).toHaveBeenCalledWith('character-1', 'item-definition-2');
  expect(screen.getByText('Key', { selector: 'strong' })).toBeInTheDocument();
  expect(screen.getByLabelText('Item to add')).toHaveDisplayValue('Map');
  expect(screen.getByText(/Trust: 7/)).toBeInTheDocument();
  expect(screen.getByText('Unknown item', { selector: 'strong' })).toBeInTheDocument();
  const deleteButton = requireValue(
    screen.getAllByRole('button', { name: 'Delete item instance' })[0],
    'first item delete button',
  );
  await user.click(deleteButton);
  expect(callbacks.onDeleteItem).toHaveBeenCalledWith('character-1', 'item-1');
}

it('CharacterInspector edits character fields, stats, and inventory', async () => {
  const user = userEvent.setup();
  const callbacks = createCharacterCallbacks();
  const { container } = renderFullCharacterInspector(callbacks);
  expect(container.querySelectorAll('img')).toHaveLength(3);

  await editCharacterBasics(user, callbacks.onPatch);
  await editCharacterStats(user, callbacks);
  await editCharacterItems(user, callbacks);
  editCharacterDescription(callbacks.onPatch);
});

it('CharacterInspector explains empty definitions and inventory', () => {
  const callbacks = createCharacterCallbacks();
  render(
    <CharacterInspector
      character={{ id: 'character-1', name: 'Mira', description: '' }}
      statDefinitions={[]}
      itemDefinitions={[]}
      {...callbacks}
    />,
  );

  expect(screen.getByText('Create a stat in the story context first.')).toBeInTheDocument();
  expect(screen.getByText('Create an item in the story context first.')).toBeInTheDocument();
  expect(screen.getByText('No items owned yet.')).toBeInTheDocument();
});
