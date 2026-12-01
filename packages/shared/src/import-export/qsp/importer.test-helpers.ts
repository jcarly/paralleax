import { importQsp } from './importer.js';
import type { QspImportSource } from './types.js';
import { expect } from 'vitest';
import type { Story } from '../../model/stories.js';
import { getTriggerConditionGroups } from '../../triggers/index.js';

export function requireValue<T>(value: T | null | undefined, description: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${description} to exist`);
  }
  return value;
}

export function importSource(source: QspImportSource) {
  let id = 0;
  return importQsp(source, {
    storyId: 'story-qsp',
    timestamp: '2026-09-02T10:00:00.000Z',
    createId: () => `generated-${++id}`,
  });
}

type TriggerGroups = ReturnType<typeof getTriggerConditionGroups>;

export function expectConditionGroups(
  actual: TriggerGroups,
  expected: TriggerGroups[number]['conditions'][],
) {
  expect(actual.every(({ id }) => id.length > 0)).toBe(true);
  expect(actual.map(({ conditions }) => conditions)).toEqual(expected);
}

export function storyStatByDefinitionName(story: Story, name: string) {
  const definitionId = story.statDefinitions?.find((definition) => definition.name === name)?.id;
  if (definitionId === undefined) {
    throw new Error(`Expected ${name} stat definition to exist`);
  }
  return requireValue(
    story.stats?.find((stat) => stat.statDefinitionId === definitionId),
    `${name} stat`,
  );
}

export function expectNoDanglingGraphReferences(story: Story | undefined) {
  if (!story) {
    return;
  }
  const interactionIds = new Set(story.interactions.map(({ id }) => id));
  const references = story.interactions.flatMap(({ triggers }) =>
    triggers.flatMap((trigger) => [
      ...trigger.inputInteractionIds,
      ...getTriggerConditionGroups(trigger).flatMap(({ conditions }) =>
        conditions.flatMap((condition) =>
          'interactionId' in condition ? [condition.interactionId] : [],
        ),
      ),
    ]),
  );
  expect(interactionIds.size).toBe(story.interactions.length);
  expect(references.every((id) => interactionIds.has(id))).toBe(true);
}
