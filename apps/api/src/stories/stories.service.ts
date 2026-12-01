import { Inject, Injectable } from '@nestjs/common';
import { STORY_LIST_PAGE_SIZE } from '@paralleax/shared';
import type * as Shared from '@paralleax/shared';
import { StoryAccessService } from './application/story-access';
import { StoryContextService } from './application/story-context';
import { StoryGraphService } from './application/story-graph';
import { StoryGroupService } from './application/story-groups';
import { StoryHistoryService } from './application/story-history';
import { StoryMetadataService } from './application/story-metadata';
import { StoryReaderProgressService } from './application/story-reader-progress';
import { StoryRuntimeService } from './application/story-runtime';
import type * as StoryDtos from './dto/stories.dto';

@Injectable()
export class StoriesService {
  @Inject(StoryMetadataService)
  private readonly metadata!: StoryMetadataService;

  @Inject(StoryAccessService)
  private readonly access!: StoryAccessService;

  @Inject(StoryReaderProgressService)
  private readonly readerProgress!: StoryReaderProgressService;

  @Inject(StoryRuntimeService)
  private readonly runtime!: StoryRuntimeService;

  @Inject(StoryGraphService)
  private readonly graph!: StoryGraphService;

  @Inject(StoryGroupService)
  private readonly groups!: StoryGroupService;

  @Inject(StoryContextService)
  private readonly context!: StoryContextService;

  @Inject(StoryHistoryService)
  private readonly history!: StoryHistoryService;

  async list(
    userId: string,
    options: Shared.StoryListOptions = { page: 1, pageSize: STORY_LIST_PAGE_SIZE },
  ) {
    return this.metadata.list(userId, options);
  }

  async listPublic(options: Shared.StoryListOptions = { page: 1, pageSize: STORY_LIST_PAGE_SIZE }) {
    return this.metadata.listPublic(options);
  }

  exportNative(id: string, userId: string) {
    return this.metadata.exportNative(id, userId);
  }

  getEditorBootstrap(id: string, userId: string) {
    return this.metadata.getEditorBootstrap(id, userId);
  }

  getEditorContextPage(id: string, userId: string, page: number, pageSize: number) {
    return this.metadata.getEditorContextPage(id, userId, page, pageSize);
  }

  getEditorInteractionPage(id: string, userId: string, page: number, pageSize: number) {
    return this.metadata.getEditorInteractionPage(id, userId, page, pageSize);
  }

  getEditorTriggerPage(id: string, userId: string, page: number, pageSize: number) {
    return this.metadata.getEditorTriggerPage(id, userId, page, pageSize);
  }

  getEditorInteractionContentPage(id: string, userId: string, page: number, pageSize: number) {
    return this.metadata.getEditorInteractionContentPage(id, userId, page, pageSize);
  }

  getEditorTriggerContentPage(id: string, userId: string, page: number, pageSize: number) {
    return this.metadata.getEditorTriggerContentPage(id, userId, page, pageSize);
  }

  getRuntimeBootstrap(id: string, userId?: string) {
    return this.runtime.getBootstrap(id, userId);
  }

  getRuntimeContextPage(id: string, userId: string | undefined, page: number, pageSize: number) {
    return this.runtime.getContextPage(id, userId, page, pageSize);
  }

  getRuntimeSlice(
    id: string,
    userId: string | undefined,
    request: Shared.StoryRuntimeSliceRequest,
  ) {
    return this.runtime.getSlice(id, userId, request);
  }

  async get(id: string, userId?: string): Promise<Shared.Story> {
    return this.metadata.get(id, userId);
  }

  async stream(id: string, userId: string) {
    return this.metadata.stream(id, userId);
  }

  async getHistory(id: string, userId: string) {
    return this.history.get(id, userId);
  }

  async undo(id: string, userId: string) {
    return this.history.undo(id, userId);
  }

  async redo(id: string, userId: string) {
    return this.history.redo(id, userId);
  }

  async create(input: StoryDtos.CreateStoryDto, userId: string): Promise<Shared.Story> {
    return this.metadata.create(input, userId);
  }

  async createDemo(userId: string, actorRole: Shared.UserRole): Promise<Shared.Story[]> {
    return this.metadata.createDemo(userId, actorRole);
  }

  async updateStory(
    id: string,
    input: StoryDtos.UpdateStoryDto,
    userId: string,
  ): Promise<Shared.Story> {
    return this.metadata.update(id, input, userId);
  }

  async delete(id: string, userId: string): Promise<void> {
    await this.metadata.delete(id, userId);
  }

  async getProgress(
    storyId: string,
    userId: string,
    mode: Shared.ReaderAutosaveMode = 'reader',
  ): Promise<Shared.ReaderProgress | null> {
    return this.readerProgress.get(storyId, userId, mode);
  }

  async getAccess(storyId: string, userId: string) {
    return this.access.get(storyId, userId);
  }

  async updateAccess(storyId: string, input: StoryDtos.UpdateStoryAccessDto, userId: string) {
    return this.access.update(storyId, input, userId);
  }

  async setCollaborator(storyId: string, input: StoryDtos.SetStoryCollaboratorDto, userId: string) {
    return this.access.setCollaborator(storyId, input, userId);
  }

  async removeCollaborator(storyId: string, collaboratorId: string, userId: string) {
    await this.access.removeCollaborator(storyId, collaboratorId, userId);
  }

  async saveProgress(
    storyId: string,
    input: StoryDtos.SaveReaderProgressDto,
    userId: string,
    mode: Shared.ReaderAutosaveMode = 'reader',
  ): Promise<Shared.ReaderProgress> {
    return this.readerProgress.save(storyId, input, userId, mode);
  }

  async deleteProgress(
    storyId: string,
    userId: string,
    mode: Shared.ReaderAutosaveMode = 'reader',
  ): Promise<void> {
    await this.readerProgress.delete(storyId, userId, mode);
  }

  async listReaderSaves(storyId: string, userId: string): Promise<Shared.ReaderSaveSummary[]> {
    return this.readerProgress.listSaves(storyId, userId);
  }

  async getReaderSave(storyId: string, saveId: string, userId: string): Promise<Shared.ReaderSave> {
    return this.readerProgress.getSave(storyId, saveId, userId);
  }

  async createReaderSave(
    storyId: string,
    input: StoryDtos.CreateReaderSaveDto,
    userId: string,
  ): Promise<Shared.ReaderSave> {
    return this.readerProgress.createSave(storyId, input, userId);
  }

  async updateReaderSave(
    storyId: string,
    saveId: string,
    input: StoryDtos.UpdateReaderSaveDto,
    userId: string,
  ): Promise<Shared.ReaderSave> {
    return this.readerProgress.updateSave(storyId, saveId, input, userId);
  }

  async deleteReaderSave(storyId: string, saveId: string, userId: string): Promise<void> {
    await this.readerProgress.deleteSave(storyId, saveId, userId);
  }

  async createInteraction(
    storyId: string,
    input: StoryDtos.CreateInteractionDto,
    userId: string,
  ): Promise<Shared.InteractionMutationResult> {
    return this.graph.createInteraction(storyId, input, userId);
  }

  async createGroup(
    storyId: string,
    input: StoryDtos.CreateGroupDto,
    userId: string,
  ): Promise<Shared.GroupMutationResult> {
    return this.groups.create(storyId, input, userId);
  }

  updateGroup(storyId: string, groupId: string, input: StoryDtos.UpdateGroupDto, userId: string) {
    return this.groups.update(storyId, groupId, input, userId);
  }

  deleteGroup(storyId: string, groupId: string, userId: string) {
    return this.groups.delete(storyId, groupId, userId);
  }

  async updateGraphPositions(
    storyId: string,
    input: StoryDtos.UpdateStoryGraphPositionsDto,
    userId: string,
  ) {
    return this.graph.updatePositions(storyId, input, userId);
  }

  async updateInteraction(
    storyId: string,
    interactionId: string,
    input: StoryDtos.UpdateInteractionDto,
    userId: string,
  ): Promise<Shared.InteractionMutationResult> {
    return this.graph.updateInteraction(storyId, interactionId, input, userId);
  }

  async deleteInteraction(
    storyId: string,
    interactionId: string,
    userId: string,
  ): Promise<Shared.InteractionDeletionResult> {
    return this.graph.deleteInteraction(storyId, interactionId, userId);
  }

  async createGraphDecoration(
    storyId: string,
    input: StoryDtos.CreateGraphDecorationDto,
    userId: string,
  ): Promise<Shared.GraphDecorationMutationResult> {
    return this.graph.createGraphDecoration(storyId, input, userId);
  }

  async updateGraphDecoration(
    storyId: string,
    decorationId: string,
    input: StoryDtos.UpdateGraphDecorationDto,
    userId: string,
  ): Promise<Shared.GraphDecorationMutationResult> {
    return this.graph.updateGraphDecoration(storyId, decorationId, input, userId);
  }

  async deleteGraphDecoration(
    storyId: string,
    decorationId: string,
    userId: string,
  ): Promise<Shared.GraphDecorationDeletionResult> {
    return this.graph.deleteGraphDecoration(storyId, decorationId, userId);
  }

  async addTrigger(
    storyId: string,
    interactionId: string,
    input: StoryDtos.CreateTriggerDto,
    userId: string,
  ): Promise<Shared.TriggerMutationResult> {
    return this.graph.addTrigger(storyId, interactionId, input, userId);
  }

  async updateTrigger(
    storyId: string,
    interactionId: string,
    ...update: [triggerId: string, input: StoryDtos.UpdateTriggerDto, userId: string]
  ): Promise<Shared.TriggerMutationResult> {
    const [triggerId, input, userId] = update;
    return this.graph.updateTrigger(storyId, interactionId, triggerId, input, userId);
  }

  async deleteTrigger(
    storyId: string,
    interactionId: string,
    triggerId: string,
    userId: string,
  ): Promise<Shared.TriggerDeletionResult> {
    return this.graph.deleteTrigger(storyId, interactionId, triggerId, userId);
  }

  async createLocation(
    storyId: string,
    input: StoryDtos.CreateLocationDto,
    userId: string,
  ): Promise<Shared.LocationMutationResult> {
    return this.context.createLocation(storyId, input, userId);
  }

  async updateLocation(
    storyId: string,
    locationId: string,
    input: StoryDtos.UpdateLocationDto,
    userId: string,
  ): Promise<Shared.LocationMutationResult> {
    return this.context.updateLocation(storyId, locationId, input, userId);
  }

  async createCharacter(
    storyId: string,
    input: StoryDtos.CreateCharacterDto,
    userId: string,
  ): Promise<Shared.CharacterMutationResult> {
    return this.context.createCharacter(storyId, input, userId);
  }

  async updateCharacter(
    storyId: string,
    characterId: string,
    input: StoryDtos.UpdateCharacterDto,
    userId: string,
  ): Promise<Shared.CharacterMutationResult> {
    return this.context.updateCharacter(storyId, characterId, input, userId);
  }

  async createStatDefinition(
    storyId: string,
    input: StoryDtos.CreateStatDefinitionDto,
    userId: string,
  ): Promise<Shared.StatDefinitionMutationResult> {
    return this.context.createStatDefinition(storyId, input, userId);
  }

  async updateStatDefinition(
    storyId: string,
    statDefinitionId: string,
    input: StoryDtos.UpdateStatDefinitionDto,
    userId: string,
  ): Promise<Shared.StatDefinitionMutationResult> {
    return this.context.updateStatDefinition(storyId, statDefinitionId, input, userId);
  }

  async deleteStatDefinition(
    storyId: string,
    statDefinitionId: string,
    userId: string,
  ): Promise<Shared.Story> {
    return this.context.deleteStatDefinition(storyId, statDefinitionId, userId);
  }

  async createStatAssignment(
    storyId: string,
    input: StoryDtos.CreateStatAssignmentDto,
    userId: string,
  ): Promise<Shared.Story> {
    return this.context.createStatAssignment(storyId, input, userId);
  }

  async updateStatAssignment(
    storyId: string,
    statId: string,
    input: StoryDtos.UpdateStatAssignmentDto,
    userId: string,
  ): Promise<Shared.Story> {
    return this.context.updateStatAssignment(storyId, statId, input, userId);
  }

  async deleteStatAssignment(
    storyId: string,
    statId: string,
    userId: string,
  ): Promise<Shared.Story> {
    return this.context.deleteStatAssignment(storyId, statId, userId);
  }

  async createItemDefinition(
    storyId: string,
    input: StoryDtos.CreateItemDefinitionDto,
    userId: string,
  ): Promise<Shared.ItemDefinitionMutationResult> {
    return this.context.createItemDefinition(storyId, input, userId);
  }

  async updateItemDefinition(
    storyId: string,
    itemDefinitionId: string,
    input: StoryDtos.UpdateItemDefinitionDto,
    userId: string,
  ): Promise<Shared.ItemDefinitionMutationResult> {
    return this.context.updateItemDefinition(storyId, itemDefinitionId, input, userId);
  }

  async createCharacterStat(
    storyId: string,
    characterId: string,
    input: StoryDtos.CreateCharacterStatDto,
    userId: string,
  ): Promise<Shared.CharacterStatMutationResult> {
    return this.context.createCharacterStat(storyId, characterId, input, userId);
  }

  async updateCharacterStat(
    storyId: string,
    characterId: string,
    ...update: [statId: string, input: StoryDtos.UpdateCharacterStatDto, userId: string]
  ): Promise<Shared.CharacterStatMutationResult> {
    const [statId, input, userId] = update;
    return this.context.updateCharacterStat(storyId, characterId, statId, input, userId);
  }

  async deleteCharacterStat(
    storyId: string,
    characterId: string,
    statId: string,
    userId: string,
  ): Promise<Shared.CharacterStatDeletionResult> {
    return this.context.deleteCharacterStat(storyId, characterId, statId, userId);
  }

  async createCharacterItem(
    storyId: string,
    characterId: string,
    input: StoryDtos.CreateCharacterItemDto,
    userId: string,
  ): Promise<Shared.CharacterItemMutationResult> {
    return this.context.createCharacterItem(storyId, characterId, input, userId);
  }

  async moveItemInstance(
    storyId: string,
    itemId: string,
    input: StoryDtos.MoveItemInstanceDto,
    userId: string,
  ): Promise<Shared.Story> {
    return this.context.moveItemInstance(storyId, itemId, input, userId);
  }

  async deleteCharacterItem(
    storyId: string,
    characterId: string,
    itemId: string,
    userId: string,
  ): Promise<Shared.CharacterItemDeletionResult> {
    return this.context.deleteCharacterItem(storyId, characterId, itemId, userId);
  }
}
