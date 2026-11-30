import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  getStatValueType,
  isStatValueOfType,
  type CharacterItemMutationResult,
  type CharacterMutationResult,
  type CharacterStatMutationResult,
  type ItemDefinitionMutationResult,
  type LocationMutationResult,
  type StatDefinitionMutationResult,
  type Story,
} from '@paralleax/shared';
import type { UpdateItemDefinitionDto } from '../dto/stories.dto';
import { findCharacter, findLocation } from './story-context-edits';
import { storyMutationMetadata } from './story-mutation-results';
import { deleteStatAssignment, findStatDefinition } from './story-stats';

export function findCharacterStat(story: Story, characterId: string, statId: string) {
  const stat = findCharacter(story, characterId).stats?.find(({ id }) => id === statId);
  if (!stat) {
    throw new NotFoundException('Character stat not found');
  }
  return stat;
}

export function findStoryItemDefinition(story: Story, id: string) {
  const definition = (story.itemDefinitions ?? []).find((item) => item.id === id);
  if (!definition) {
    throw new NotFoundException('Item definition not found');
  }
  return definition;
}

export function findCharacterItem(story: Story, characterId: string, itemId: string) {
  const item = findCharacter(story, characterId).items?.find(({ id }) => id === itemId);
  if (!item) {
    throw new NotFoundException('Character item not found');
  }
  return item;
}

export function updateItemDefinitionFields(
  definition: NonNullable<Story['itemDefinitions']>[number],
  input: UpdateItemDefinitionDto,
): void {
  if (input.name !== undefined) {
    definition.name = input.name.trim();
  }
  if (input.description !== undefined) {
    definition.description = input.description;
  }
  if (input.category !== undefined) {
    const category = input.category.trim();
    if (category) {
      definition.category = category;
    } else {
      delete definition.category;
    }
  }
  if (input.imageUrl !== undefined) {
    definition.imageUrl = input.imageUrl.trim();
  }
}

export function updateItemDefinitionStats(
  story: Story,
  definition: NonNullable<Story['itemDefinitions']>[number],
  stats: NonNullable<UpdateItemDefinitionDto['stats']>,
): void {
  const nextStats = itemDefinitionStats(story, stats, definition.stats ?? []);
  const nextIds = new Set(nextStats.map(({ id }) => id));
  for (const current of definition.stats ?? []) {
    if (!nextIds.has(current.id)) {
      deleteStatAssignment(story, current.id);
    }
  }
  definition.stats = nextStats;
}

export function itemDefinitionStats(
  story: Story,
  stats: Array<{ id?: string; statDefinitionId: string; initialValue: unknown }>,
  existing: Array<{ id: string; statDefinitionId: string; initialValue: unknown }> = [],
) {
  const definitions = new Map(
    (story.statDefinitions ?? []).map((definition) => [definition.id, definition]),
  );
  if (stats.some(({ statDefinitionId }) => !definitions.has(statDefinitionId))) {
    throw new BadRequestException('Item stats must belong to the same story');
  }
  if (new Set(stats.map(({ statDefinitionId }) => statDefinitionId)).size !== stats.length) {
    throw new BadRequestException('An item definition can only assign a stat once');
  }
  return stats.map((stat) => {
    const definition = requireStatDefinition(definitions, stat.statDefinitionId);
    const existingAssignment = existing.find(
      ({ statDefinitionId }) => statDefinitionId === stat.statDefinitionId,
    );
    if (
      (typeof stat.initialValue !== 'number' &&
        typeof stat.initialValue !== 'boolean' &&
        typeof stat.initialValue !== 'string') ||
      !isStatValueOfType(stat.initialValue, getStatValueType(definition))
    ) {
      throw new BadRequestException(`Stat value must be a ${getStatValueType(definition)}`);
    }
    return {
      id: existingAssignment?.id ?? randomUUID(),
      statDefinitionId: stat.statDefinitionId,
      initialValue: stat.initialValue,
    };
  });
}

export function locationMutationResult(story: Story, locationId: string): LocationMutationResult {
  return {
    location: structuredClone(findLocation(story, locationId)),
    ...storyMutationMetadata(story),
  };
}

export function characterMutationResult(
  story: Story,
  characterId: string,
): CharacterMutationResult {
  return {
    character: structuredClone(findCharacter(story, characterId)),
    ...storyMutationMetadata(story),
  };
}

export function statDefinitionMutationResult(
  story: Story,
  statDefinitionId: string,
): StatDefinitionMutationResult {
  return {
    statDefinition: structuredClone(findStatDefinition(story, statDefinitionId)),
    ...storyMutationMetadata(story),
  };
}

export function itemDefinitionMutationResult(
  story: Story,
  itemDefinitionId: string,
): ItemDefinitionMutationResult {
  return {
    itemDefinition: structuredClone(findStoryItemDefinition(story, itemDefinitionId)),
    ...storyMutationMetadata(story),
  };
}

export function characterItemMutationResult(
  story: Story,
  characterId: string,
  itemId: string,
): CharacterItemMutationResult {
  return {
    characterId,
    item: structuredClone(findCharacterItem(story, characterId, itemId)),
    ...storyMutationMetadata(story),
  };
}

export function characterStatMutationResult(
  story: Story,
  characterId: string,
  statId: string,
): CharacterStatMutationResult {
  return {
    characterId,
    stat: structuredClone(findCharacterStat(story, characterId, statId)),
    ...storyMutationMetadata(story),
  };
}

function requireStatDefinition(
  definitions: ReadonlyMap<string, NonNullable<Story['statDefinitions']>[number]>,
  statDefinitionId: string,
) {
  const definition = definitions.get(statDefinitionId);
  if (definition === undefined) {
    throw new BadRequestException('Item stats must belong to the same story');
  }
  return definition;
}
