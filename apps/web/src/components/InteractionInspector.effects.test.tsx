import type { Story } from '@paralleax/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { requireValue } from '../test/assertions';
import { useState } from 'react';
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

it.each(['number', 'boolean', 'string'] as const)(
  'switches a %s effect between a literal and an expression',
  runLiteralExpressionToggle,
);

const initialValueByType = { number: 2, boolean: false, string: 'calm' } as const;
const expressionByType = { number: '@{state} + 1', boolean: 'true', string: '"alert"' } as const;
const literalTextByType = { number: '7', boolean: 'true', string: 'alert' } as const;
const literalValueByType = { number: 7, boolean: true, string: 'alert' } as const;

function typedEffectStory(valueType: keyof typeof initialValueByType): Story {
  const initialValue = initialValueByType[valueType];
  return {
    id: 'story-1',
    title: 'Story',
    createdAt: '2026-10-21T08:00:00Z',
    updatedAt: '2026-10-21T08:00:00Z',
    statDefinitions: [{ id: 'definition', name: 'State', valueType }],
    stats: [{ id: 'state', statDefinitionId: 'definition', initialValue }],
    interactions: [
      {
        id: 'root',
        title: 'Start',
        body: '',
        position: { x: 0, y: 0 },
        triggers: [],
        statEffects: [{ statId: 'state', operation: 'set', value: initialValue }],
      },
    ],
  };
}

function TypedEffectEditor({
  initial,
  onPatch,
}: {
  initial: Story;
  onPatch: InteractionInspectorProps['onPatch'];
}) {
  const [story, setStory] = useState(initial);
  return (
    <InteractionInspector
      story={story}
      interaction={story.interactions[0]}
      onChange={setStory}
      onPatch={onPatch}
    />
  );
}

function runLiteralExpressionToggle(valueType: keyof typeof initialValueByType) {
  const initialValue = initialValueByType[valueType];
  const onPatch = vi.fn().mockResolvedValue(undefined);
  render(<TypedEffectEditor initial={typedEffectStory(valueType)} onPatch={onPatch} />);
  applyExpressionMode(onPatch, expressionByType[valueType]);
  applyLiteralMode(
    onPatch,
    initialValue,
    literalTextByType[valueType],
    literalValueByType[valueType],
  );
}

function applyExpressionMode(onPatch: ReturnType<typeof vi.fn>, expression: string) {
  openEffectEditor(/State: set to/);
  fireEvent.click(screen.getByRole('button', { name: 'Use expression' }));
  expect(onPatch).toHaveBeenLastCalledWith('root', {
    statEffects: [{ statId: 'state', operation: 'set', value: undefined, expression: '@{state}' }],
  });
  fireEvent.change(screen.getByLabelText('Variable effect expression'), {
    target: { value: expression },
  });
  fireEvent.blur(screen.getByLabelText('Variable effect expression'));
  expect(onPatch).toHaveBeenCalledTimes(2);
}

function applyLiteralMode(
  onPatch: ReturnType<typeof vi.fn>,
  initialValue: number | boolean | string,
  literalText: string,
  literalValue: number | boolean | string,
) {
  fireEvent.click(screen.getByRole('button', { name: 'Use literal value' }));
  expect(onPatch).toHaveBeenLastCalledWith('root', {
    statEffects: [{ statId: 'state', operation: 'set', value: initialValue }],
  });
  const field = screen.getByLabelText('Variable effect value');
  fireEvent.change(field, { target: { value: literalText } });
  fireEvent.blur(field);
  expect(onPatch).toHaveBeenLastCalledWith('root', {
    statEffects: [{ statId: 'state', operation: 'set', value: literalValue }],
  });
}

it('adds a typed variable assignment effect', () => {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Score',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    statDefinitions: [{ id: 'score-definition', name: 'Score', valueType: 'number' }],
    stats: [{ id: 'score', statDefinitionId: 'score-definition', initialValue: 0 }],
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  const onPatch = vi.fn().mockResolvedValue(undefined);

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add effect' }));
  fireEvent.click(screen.getByRole('button', { name: 'Variable' }));

  expect(onPatch).toHaveBeenCalledWith('interaction-1', {
    statEffects: [{ statId: 'score', operation: 'add', value: 1 }],
  });
});

it('opens one effect type picker and explains unavailable choices', () => {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Empty interaction',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  const onPatch = vi.fn().mockResolvedValue(undefined);

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Add effect' }));

  const picker = screen.getByRole('group', { name: 'Effect type' });
  const unavailableVariable = within(picker).getByRole('button', { name: 'Variable' });
  expect(unavailableVariable).toHaveAttribute('aria-disabled', 'true');
  expect(unavailableVariable).not.toBeDisabled();
  unavailableVariable.focus();
  expect(unavailableVariable).toHaveFocus();
  fireEvent.click(unavailableVariable);
  expect(onPatch).not.toHaveBeenCalled();
  expect(within(picker).getByRole('button', { name: 'Item inventory' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByText('Create and attach a variable first.')).toHaveAttribute(
    'role',
    'tooltip',
  );
  expect(within(picker).getByRole('button', { name: 'Variable' })).toHaveAttribute(
    'title',
    'Create and attach a variable first.',
  );
});

function assignedVariableStory(): {
  story: Story;
  interaction: Story['interactions'][number];
} {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Build trust',
    body: '',
    position: { x: 0, y: 0 },
    statEffects: [{ statId: 'mira-trust', operation: 'add', value: 1 }],
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    statDefinitions: [
      { id: 'trust', name: 'Trust' },
      { id: 'health', name: 'Health' },
    ],
    characters: [
      {
        id: 'mira',
        name: 'Mira',
        description: '',
        stats: [
          { id: 'mira-trust', statDefinitionId: 'trust', initialValue: 2 },
          { id: 'mira-health', statDefinitionId: 'health', initialValue: 10 },
        ],
      },
      {
        id: 'luc',
        name: 'Luc',
        description: '',
        stats: [{ id: 'luc-trust', statDefinitionId: 'trust', initialValue: 0 }],
      },
    ],
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  return { story, interaction };
}

function selectVariableTarget(target: HTMLElement, ownerValue: string, variableValue: string) {
  fireEvent.change(within(target).getAllByRole('combobox')[0], { target: { value: ownerValue } });
  fireEvent.change(within(target).getAllByRole('combobox')[1], {
    target: { value: variableValue },
  });
}

it('selects an assigned variable target from the shared hierarchy', () => {
  const { story, interaction } = assignedVariableStory();
  const onPatch = vi.fn().mockResolvedValue(undefined);
  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );

  openEffectEditor(/Trust: add 1/);
  const target = screen.getByLabelText('Variable effect target');
  expect(screen.getByRole('heading', { name: 'Variable effects' })).toBeInTheDocument();
  expect(within(target).getAllByRole('combobox')[0]).toHaveValue('owner:character:mira');
  expect(within(target).getAllByRole('combobox')[1]).toHaveValue('variable:character:mira-trust');

  const effect = requireValue(interaction.statEffects?.[0], 'first stat effect');
  selectVariableTarget(target, 'owner:character:luc', 'variable:character:luc-trust');
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...effect, statId: 'luc-trust' }],
  });

  selectVariableTarget(target, 'owner:character:mira', 'variable:character:mira-health');
  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [{ ...effect, statId: 'mira-health' }],
  });
});

it('edits an expression-based variable effect', () => {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Complicate the score',
    body: '',
    position: { x: 0, y: 0 },
    statEffects: [{ statId: 'score', operation: 'add', expression: '@{score} + 2' }],
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    statDefinitions: [{ id: 'score-definition', name: 'Score', valueType: 'number' }],
    stats: [{ id: 'score', statDefinitionId: 'score-definition', initialValue: 1 }],
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  const onPatch = vi.fn().mockResolvedValue(undefined);

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
    />,
  );

  openEffectEditor(/Score: add/);
  const expressionField = screen.getByLabelText('Variable effect expression');
  expect(expressionField).toHaveValue('@{score} + 2');

  fireEvent.change(expressionField, { target: { value: '@{score} * 3' } });
  fireEvent.blur(expressionField);

  expect(onPatch).toHaveBeenLastCalledWith('interaction-1', {
    statEffects: [
      {
        ...requireValue(interaction.statEffects?.[0], 'first stat effect'),
        expression: '@{score} * 3',
      },
    ],
  });
});
