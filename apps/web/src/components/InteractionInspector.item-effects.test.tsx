import type { Story } from '@paralleax/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { InteractionInspector } from './InteractionInspector';
import type { InteractionInspectorProps } from './interactionInspector.types';
import { registerInteractionInspectorTestHooks } from './InteractionInspector.test-support';

registerInteractionInspectorTestHooks();

function openEffectEditor(summaryPattern: RegExp) {
  const summary = screen.getByText(summaryPattern).closest('summary');
  if (!summary) {
    throw new Error('Expected an effect summary.');
  }
  fireEvent.click(summary);
}

function itemInventoryStory() {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Find the key',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    itemDefinitions: [{ id: 'key-definition', name: 'Key', description: '' }],
    characters: [
      {
        id: 'mira',
        name: 'Mira',
        description: '',
        items: [
          { id: 'key-1', itemDefinitionId: 'key-definition' },
          { id: 'key-2', itemDefinitionId: 'key-definition' },
        ],
      },
      { id: 'luc', name: 'Luc', description: '' },
    ],
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  return { story, interaction };
}

function createInteractionCallbacks() {
  return {
    onChange: vi.fn<InteractionInspectorProps['onChange']>(),
    onPatch: vi.fn<InteractionInspectorProps['onPatch']>().mockResolvedValue(undefined),
  };
}

function chooseInventoryEffect(onPatch: InteractionInspectorProps['onPatch']) {
  fireEvent.click(screen.getByRole('button', { name: 'Add effect' }));
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Effect type' })).getByRole('button', {
      name: 'Item inventory',
    }),
  );
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    itemEffects: [{ itemDefinitionId: 'key-definition', characterId: 'mira', operation: 'obtain' }],
  });
}

function editInventoryEffect(
  rerender: (ui: ReactNode) => void,
  story: Story,
  interaction: Story['interactions'][number],
  callbacks: ReturnType<typeof createInteractionCallbacks>,
) {
  const withEffect = {
    ...interaction,
    itemEffects: [
      {
        itemDefinitionId: 'key-definition',
        characterId: 'mira',
        operation: 'obtain' as const,
      },
    ],
  };
  rerender(
    <InteractionInspector
      story={{ ...story, interactions: [withEffect] }}
      interaction={withEffect}
      onChange={callbacks.onChange}
      onPatch={callbacks.onPatch}
    />,
  );
  openEffectEditor(/Mira: obtain Key/);
  expect(screen.getByText('Inventory change 1')).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Key' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Item effect target'), { target: { value: 'Luc' } });
  expect(callbacks.onPatch).toHaveBeenLastCalledWith('interaction-1', {
    itemEffects: [{ itemDefinitionId: 'key-definition', characterId: 'luc', operation: 'obtain' }],
  });
  fireEvent.change(screen.getByLabelText('Item effect operation'), { target: { value: 'lose' } });
  expect(callbacks.onPatch).toHaveBeenLastCalledWith('interaction-1', {
    itemEffects: [{ itemDefinitionId: 'key-definition', characterId: 'mira', operation: 'lose' }],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Delete item effect' }));
  expect(callbacks.onPatch).toHaveBeenLastCalledWith('interaction-1', { itemEffects: [] });
}

it('adds, changes, and removes an item effect for a distinct item instance', () => {
  const { story, interaction } = itemInventoryStory();
  const callbacks = createInteractionCallbacks();
  const { rerender } = render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={callbacks.onChange}
      onPatch={callbacks.onPatch}
    />,
  );
  chooseInventoryEffect(callbacks.onPatch);
  editInventoryEffect(rerender, story, interaction, callbacks);
});

const itemInstanceStatInteraction: Story['interactions'][number] = {
  id: 'interaction-1',
  title: 'Damage the key',
  body: '',
  position: { x: 0, y: 0 },
  triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
};

const itemInstanceStatStory: Story = {
  id: 'story-1',
  title: 'Story',
  statDefinitions: [
    { id: 'durability', name: 'Durability' },
    { id: 'charge', name: 'Charge' },
  ],
  itemDefinitions: [
    {
      id: 'key-definition',
      name: 'Key',
      description: '',
      stats: [
        { id: 'key-durability', statDefinitionId: 'durability', initialValue: 10 },
        { id: 'key-charge', statDefinitionId: 'charge', initialValue: 3 },
      ],
    },
  ],
  characters: [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      items: [
        { id: 'key-1', itemDefinitionId: 'key-definition' },
        { id: 'key-2', itemDefinitionId: 'key-definition' },
      ],
    },
  ],
  locations: [
    {
      id: 'home',
      name: 'Home',
      description: '',
      items: [{ id: 'key-at-home', itemDefinitionId: 'key-definition' }],
    },
  ],
  interactions: [itemInstanceStatInteraction],
  createdAt: '2026-07-26T00:00:00.000Z',
  updatedAt: '2026-07-26T00:00:00.000Z',
};

function chooseItemStatEffect(onPatch: InteractionInspectorProps['onPatch']) {
  fireEvent.click(screen.getByRole('button', { name: 'Add effect' }));
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Effect type' })).getByRole('button', {
      name: 'Variable',
    }),
  );
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [
      { itemId: 'key-1', statId: 'key-durability', operation: 'add', value: 1 },
    ],
  });
}

function editItemStatEffect(
  rerender: (ui: ReactNode) => void,
  onPatch: InteractionInspectorProps['onPatch'],
) {
  const withEffect = {
    ...itemInstanceStatInteraction,
    statEffects: [
      {
        itemId: 'key-1',
        statId: 'key-durability',
        operation: 'add' as const,
        value: 1,
      },
    ],
  };
  rerender(
    <InteractionInspector
      story={{ ...itemInstanceStatStory, interactions: [withEffect] }}
      interaction={withEffect}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );
  openEffectEditor(/Durability: add/);
  expect(screen.getByText('Variable change 1')).toBeInTheDocument();
  const target = screen.getByLabelText('Variable effect target');
  expect(within(target).getAllByRole('combobox')[1]).toHaveValue('item:key-1');
  expect(within(target).getAllByRole('combobox')[2]).toHaveValue('variable:key-1:key-durability');
  updateItemStatTarget(target, 'item:key-2', 'variable:key-2:key-durability');
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...withEffect.statEffects[0], itemId: 'key-2' }],
  });
  updateItemStatTarget(target, 'item:key-1', 'variable:key-1:key-charge');
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...withEffect.statEffects[0], statId: 'key-charge' }],
  });
  editVariableEffectValue(onPatch, withEffect);
}

function updateItemStatTarget(target: HTMLElement, item: string, variable: string) {
  fireEvent.change(within(target).getAllByRole('combobox')[1], { target: { value: item } });
  fireEvent.change(within(target).getAllByRole('combobox')[2], { target: { value: variable } });
}

function editVariableEffectValue(
  onPatch: InteractionInspectorProps['onPatch'],
  withEffect: { statEffects: NonNullable<Story['interactions'][number]['statEffects']> },
) {
  fireEvent.change(screen.getByLabelText('Variable effect operation'), { target: { value: 'set' } });
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...withEffect.statEffects[0], operation: 'set' }],
  });
  fireEvent.change(screen.getByLabelText('Variable effect value'), { target: { value: '-3' } });
  fireEvent.blur(screen.getByLabelText('Variable effect value'), { target: { value: '-3' } });
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...withEffect.statEffects[0], value: -3 }],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Delete variable effect' }));
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', { statEffects: [] });
}

it('adds and edits an effect for one exact item instance stat', () => {
  const onPatch = vi.fn<InteractionInspectorProps['onPatch']>().mockResolvedValue(undefined);
  const { rerender } = render(
    <InteractionInspector
      story={itemInstanceStatStory}
      interaction={itemInstanceStatInteraction}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );
  chooseItemStatEffect(onPatch);
  editItemStatEffect(rerender, onPatch);
});
