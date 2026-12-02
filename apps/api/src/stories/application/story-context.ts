import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  isNonEmptyString,
  deleteItemInstanceFromStory,
  deleteStatAssignmentsFromStory,
  getItemDescendantIds,
  getStoryItemEntries,
  storyHistoryOperations,
  type CharacterItemMutationResult,
  type CharacterItemDeletionResult,
  type CharacterMutationResult,
  type CharacterStatMutationResult,
  type CharacterStatDeletionResult,
  type ItemDefinitionMutationResult,
  type LocationMutationResult,
  type StatDefinitionMutationResult,
  type Story,
} from '@paralleax/shared';
import type {
  CreateCharacterDto,
  CreateCharacterItemDto,
  CreateCharacterStatDto,
  CreateItemDefinitionDto,
  CreateLocationDto,
  CreateStatAssignmentDto,
  CreateStatDefinitionDto,
  MoveItemInstanceDto,
  UpdateCharacterDto,
  UpdateCharacterStatDto,
  UpdateItemDefinitionDto,
  UpdateLocationDto,
  UpdateStatAssignmentDto,
  UpdateStatDefinitionDto,
} from '../dto/stories.dto';
import {
  addCharacter,
  addLocation,
  applyCharacterUpdate,
  applyLocationUpdate,
  findCharacter,
} from './story-context-edits';
import {
  characterItemMutationResult,
  characterMutationResult,
  characterStatMutationResult,
  findCharacterItem,
  findCharacterStat,
  findStoryItemDefinition,
  itemDefinitionMutationResult,
  itemDefinitionStats,
  locationMutationResult,
  statDefinitionMutationResult,
  updateItemDefinitionFields,
  updateItemDefinitionStats,
} from './story-context.helpers';
import { moveStoryItemInstance } from './story-items';
import { storyMutationMetadata } from './story-mutation-results';
import { StoryMutationService } from './story-mutations';
import {
  createStatAssignment,
  createStatDefinition,
  deleteStatAssignment,
  deleteStatDefinition,
  updateStatAssignment,
  updateStatDefinition,
} from './story-stats';

type CharacterStatUpdateArguments = [input: UpdateCharacterStatDto, userId: string];

@Injectable()
export class StoryContextService {
  constructor(private readonly mutations: StoryMutationService) {}

  async createLocation(
    storyId: string,
    input: CreateLocationDto,
    userId: string,
  ): Promise<LocationMutationResult> {
    const locationId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => addLocation(story, locationId, input),
      userId,
      storyHistoryOperations.locationCreated,
    );
    return locationMutationResult(updatedStory, locationId);
  }

  async updateLocation(
    storyId: string,
    locationId: string,
    input: UpdateLocationDto,
    userId: string,
  ): Promise<LocationMutationResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => applyLocationUpdate(story, locationId, input),
      userId,
      storyHistoryOperations.locationUpdated,
    );
    return locationMutationResult(updatedStory, locationId);
  }

  async createCharacter(
    storyId: string,
    input: CreateCharacterDto,
    userId: string,
  ): Promise<CharacterMutationResult> {
    const characterId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => addCharacter(story, characterId, input),
      userId,
      storyHistoryOperations.characterCreated,
    );
    return characterMutationResult(updatedStory, characterId);
  }

  async updateCharacter(
    storyId: string,
    characterId: string,
    input: UpdateCharacterDto,
    userId: string,
  ): Promise<CharacterMutationResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => applyCharacterUpdate(story, characterId, input),
      userId,
      storyHistoryOperations.characterUpdated,
    );
    return characterMutationResult(updatedStory, characterId);
  }

  async createStatDefinition(
    storyId: string,
    input: CreateStatDefinitionDto,
    userId: string,
  ): Promise<StatDefinitionMutationResult> {
    const statDefinitionId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        createStatDefinition(story, statDefinitionId, {
          ...input,
          valueType: input.valueType ?? 'number',
        });
        return story;
      },
      userId,
      storyHistoryOperations.statDefinitionCreated,
    );
    return statDefinitionMutationResult(updatedStory, statDefinitionId);
  }

  async updateStatDefinition(
    storyId: string,
    statDefinitionId: string,
    input: UpdateStatDefinitionDto,
    userId: string,
  ): Promise<StatDefinitionMutationResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        updateStatDefinition(story, statDefinitionId, input);
        return story;
      },
      userId,
      storyHistoryOperations.statDefinitionUpdated,
    );
    return statDefinitionMutationResult(updatedStory, statDefinitionId);
  }

  async deleteStatDefinition(
    storyId: string,
    statDefinitionId: string,
    userId: string,
  ): Promise<Story> {
    return this.mutations.update(
      storyId,
      (story) => {
        deleteStatDefinition(story, statDefinitionId);
        return story;
      },
      userId,
      storyHistoryOperations.statDefinitionDeleted,
    );
  }

  async createStatAssignment(
    storyId: string,
    input: CreateStatAssignmentDto,
    userId: string,
  ): Promise<Story> {
    const statId = randomUUID();
    return this.mutations.update(
      storyId,
      (story) => {
        createStatAssignment(story, statId, input);
        return story;
      },
      userId,
      storyHistoryOperations.statAssignmentCreated,
    );
  }

  async updateStatAssignment(
    storyId: string,
    statId: string,
    input: UpdateStatAssignmentDto,
    userId: string,
  ): Promise<Story> {
    return this.mutations.update(
      storyId,
      (story) => {
        updateStatAssignment(story, statId, input.initialValue);
        return story;
      },
      userId,
      storyHistoryOperations.statAssignmentUpdated,
    );
  }

  async deleteStatAssignment(storyId: string, statId: string, userId: string): Promise<Story> {
    return this.mutations.update(
      storyId,
      (story) => {
        deleteStatAssignment(story, statId);
        return story;
      },
      userId,
      storyHistoryOperations.statAssignmentDeleted,
    );
  }

  async createItemDefinition(
    storyId: string,
    input: CreateItemDefinitionDto,
    userId: string,
  ): Promise<ItemDefinitionMutationResult> {
    const itemDefinitionId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        (story.itemDefinitions ??= []).push({
          id: itemDefinitionId,
          name: input.name.trim(),
          description: input.description ?? '',
          ...(isNonEmptyString(input.category?.trim()) ? { category: input.category.trim() } : {}),
          imageUrl: input.imageUrl?.trim() ?? '',
          stats: itemDefinitionStats(story, input.stats ?? []),
        });
        return story;
      },
      userId,
      storyHistoryOperations.itemDefinitionCreated,
    );
    return itemDefinitionMutationResult(updatedStory, itemDefinitionId);
  }

  async updateItemDefinition(
    storyId: string,
    itemDefinitionId: string,
    input: UpdateItemDefinitionDto,
    userId: string,
  ): Promise<ItemDefinitionMutationResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        const definition = findStoryItemDefinition(story, itemDefinitionId);
        updateItemDefinitionFields(definition, input);
        if (input.stats !== undefined) {
          updateItemDefinitionStats(story, definition, input.stats);
        }
        return story;
      },
      userId,
      storyHistoryOperations.itemDefinitionUpdated,
    );
    return itemDefinitionMutationResult(updatedStory, itemDefinitionId);
  }

  async createCharacterStat(
    storyId: string,
    characterId: string,
    input: CreateCharacterStatDto,
    userId: string,
  ): Promise<CharacterStatMutationResult> {
    const statId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        createStatAssignment(story, statId, {
          ...input,
          ownerType: 'character',
          ownerId: characterId,
        });
        return story;
      },
      userId,
      storyHistoryOperations.statAssignmentCreated,
    );
    return characterStatMutationResult(updatedStory, characterId, statId);
  }

  async updateCharacterStat(
    storyId: string,
    characterId: string,
    statId: string,
    ...args: CharacterStatUpdateArguments
  ): Promise<CharacterStatMutationResult> {
    const [input, userId] = args;
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        const stat = findCharacterStat(story, characterId, statId);
        updateStatAssignment(story, stat.id, input.initialValue);
        return story;
      },
      userId,
      storyHistoryOperations.statAssignmentUpdated,
    );
    return characterStatMutationResult(updatedStory, characterId, statId);
  }

  async deleteCharacterStat(
    storyId: string,
    characterId: string,
    statId: string,
    userId: string,
  ): Promise<CharacterStatDeletionResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        findCharacterStat(story, characterId, statId);
        return deleteStatAssignmentsFromStory(story, new Set([statId]));
      },
      userId,
      storyHistoryOperations.statAssignmentDeleted,
    );
    return { ...storyMutationMetadata(updatedStory), characterId, statId };
  }

  async createCharacterItem(
    storyId: string,
    characterId: string,
    input: CreateCharacterItemDto,
    userId: string,
  ): Promise<CharacterItemMutationResult> {
    const itemId = randomUUID();
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        const character = findCharacter(story, characterId);
        findStoryItemDefinition(story, input.itemDefinitionId);
        (character.items ??= []).push({
          id: itemId,
          itemDefinitionId: input.itemDefinitionId,
        });
        return story;
      },
      userId,
      storyHistoryOperations.itemInstanceCreated,
    );
    return characterItemMutationResult(updatedStory, characterId, itemId);
  }

  async moveItemInstance(
    storyId: string,
    itemId: string,
    input: MoveItemInstanceDto,
    userId: string,
  ): Promise<Story> {
    return this.mutations.update(
      storyId,
      (story) => moveStoryItemInstance(story, itemId, input),
      userId,
      storyHistoryOperations.itemInstanceMoved,
    );
  }

  async deleteCharacterItem(
    storyId: string,
    characterId: string,
    itemId: string,
    userId: string,
  ): Promise<CharacterItemDeletionResult> {
    const updatedStory = await this.mutations.update(
      storyId,
      (story) => {
        findCharacter(story, characterId);
        findCharacterItem(story, characterId, itemId);
        if (
          getItemDescendantIds(
            getStoryItemEntries(story).map(({ item }) => item),
            itemId,
          ).size > 0
        ) {
          throw new BadRequestException(
            'Move or remove contained items before deleting a container',
          );
        }
        return deleteItemInstanceFromStory(story, itemId);
      },
      userId,
      storyHistoryOperations.itemInstanceDeleted,
    );
    return { ...storyMutationMetadata(updatedStory), characterId, itemId };
  }
}
