import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, it, vi } from 'vitest';
import { ItemInstanceTree } from './ItemInstanceTree';

type ItemTreeProps = ComponentProps<typeof ItemInstanceTree>;

const itemDefinitions: ItemTreeProps['itemDefinitions'] = [
  { id: 'bag-definition', name: 'Bag', description: '' },
  { id: 'key-definition', name: 'Key', description: '' },
];
const rootItems: ItemTreeProps['items'] = [
  { id: 'bag', itemDefinitionId: 'bag-definition' },
  { id: 'key', itemDefinitionId: 'key-definition' },
];
const nestedItems: ItemTreeProps['items'] = [
  { id: 'bag', itemDefinitionId: 'bag-definition' },
  {
    id: 'key',
    itemDefinitionId: 'key-definition',
    parentItemId: 'bag',
    relationshipType: 'contained',
  },
];

function renderItemTree(
  items: ItemTreeProps['items'],
  rootPlacement: ItemTreeProps['rootPlacement'],
  onMove: ItemTreeProps['onMove'],
) {
  return (
    <ItemInstanceTree
      items={items}
      itemDefinitions={itemDefinitions}
      rootPlacement={rootPlacement}
      onMove={onMove}
    />
  );
}

it('moves an item under another instance and keeps relationship metadata editable', async () => {
  const user = userEvent.setup();
  const onMove = vi.fn().mockResolvedValue(undefined);

  const rootPlacement = { characterId: 'character-1' };
  const { rerender } = render(renderItemTree(rootItems, rootPlacement, onMove));

  await user.selectOptions(screen.getByLabelText('Parent for Key'), 'bag');
  expect(onMove).toHaveBeenLastCalledWith('key', {
    parentItemId: 'bag',
    relationshipType: 'contained',
  });

  rerender(renderItemTree(nestedItems, rootPlacement, onMove));

  await user.selectOptions(screen.getByLabelText('Relationship for Key'), 'attached');
  expect(onMove).toHaveBeenLastCalledWith('key', {
    parentItemId: 'bag',
    relationshipType: 'attached',
  });

  fireEvent.blur(screen.getByLabelText('Slot for Key'), { target: { value: 'front-loop' } });
  expect(onMove).toHaveBeenLastCalledWith('key', {
    parentItemId: 'bag',
    relationshipType: 'contained',
    slotKey: 'front-loop',
  });

  await user.selectOptions(screen.getByLabelText('Parent for Key'), '');
  expect(onMove).toHaveBeenLastCalledWith('key', { characterId: 'character-1' });
});

it('does not offer descendants as parents', () => {
  const { container } = render(
    <ItemInstanceTree
      items={[
        { id: 'bag', itemDefinitionId: 'bag-definition' },
        {
          id: 'key',
          itemDefinitionId: 'key-definition',
          parentItemId: 'bag',
          relationshipType: 'contained',
        },
      ]}
      itemDefinitions={[
        { id: 'bag-definition', name: 'Bag', description: '' },
        { id: 'key-definition', name: 'Key', description: '' },
      ]}
      rootPlacement={{ locationId: 'location-1' }}
      onMove={vi.fn()}
    />,
  );

  expect(container.querySelector('select[aria-label="Parent for Bag"]')).not.toHaveTextContent(
    'Key',
  );
});
