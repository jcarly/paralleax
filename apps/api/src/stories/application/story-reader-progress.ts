import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  isNonEmptyString,
  MAX_MANUAL_READER_SAVES,
  MAX_READER_SAVE_NAME_LENGTH,
  autosaveId,
  buildReaderProgressState,
  getStoryItemEntries,
  readerSaveKind,
  type ReaderAutosaveMode,
  type ReaderProgress,
  type ReaderSave,
  type ReaderSaveSummary,
  type Story,
} from '@paralleax/shared';
import type {
  CreateReaderSaveDto,
  SaveReaderProgressDto,
  UpdateReaderSaveDto,
} from '../dto/stories.dto';
import { StoriesRepository } from '../stories.repository';
import { StoryRuntimeService } from './story-runtime';

type ReaderProgressPersistence = {
  story: Story;
  input: SaveReaderProgressDto;
  userId: string;
  slotId: string;
  createdAt?: string;
};

type NamedReaderProgressPersistence = ReaderProgressPersistence & {
  name: string;
};

@Injectable()
export class StoryReaderProgressService {
  constructor(
    private readonly repository: StoriesRepository,
    private readonly runtime: StoryRuntimeService,
  ) {}

  async get(
    storyId: string,
    userId: string,
    mode: ReaderAutosaveMode = 'reader',
  ): Promise<ReaderProgress | null> {
    const story = await this.runtime.getAccess(storyId, userId);
    this.assertModeAccess(story, mode);
    const progress = await this.repository.findProgress(storyId, userId, autosaveId(mode));
    return progress ? { state: progress.state, updatedAt: progress.updatedAt } : null;
  }

  async save(
    storyId: string,
    input: SaveReaderProgressDto,
    userId: string,
    mode: ReaderAutosaveMode = 'reader',
  ): Promise<ReaderProgress> {
    const story = await this.runtime.getStoryForJourney(
      storyId,
      userId,
      input.journeyInteractionIds,
    );
    this.assertModeAccess(story, mode);
    return this.persist({ story, input, userId, slotId: autosaveId(mode) });
  }

  async delete(
    storyId: string,
    userId: string,
    mode: ReaderAutosaveMode = 'reader',
  ): Promise<void> {
    const story = await this.runtime.getAccess(storyId, userId);
    this.assertModeAccess(story, mode);
    await this.repository.deleteProgress(storyId, userId, autosaveId(mode));
  }

  async listSaves(storyId: string, userId: string): Promise<ReaderSaveSummary[]> {
    await this.runtime.getAccess(storyId, userId);
    const saves = await this.repository.findProgressSaves(storyId, userId);
    return saves.map(
      ({ id, kind, name, state, currentInteractionTitle, createdAt, updatedAt }) => ({
        id,
        kind,
        ...(isNonEmptyString(name) ? { name } : {}),
        currentInteractionId: state.currentInteractionId,
        ...(isNonEmptyString(currentInteractionTitle) ? { currentInteractionTitle } : {}),
        journeyLength: state.journeyInteractionIds.length,
        createdAt,
        updatedAt,
      }),
    );
  }

  async getSave(storyId: string, saveId: string, userId: string): Promise<ReaderSave> {
    await this.runtime.getAccess(storyId, userId);
    const save = await this.repository.findProgress(storyId, userId, saveId);
    if (!save) {
      throw new NotFoundException('Reader save not found');
    }
    return save;
  }

  async createSave(
    storyId: string,
    input: CreateReaderSaveDto,
    userId: string,
  ): Promise<ReaderSave> {
    const story = await this.runtime.getStoryForJourney(
      storyId,
      userId,
      input.journeyInteractionIds,
    );
    const saves = await this.repository.findProgressSaves(storyId, userId);
    if (saves.filter(({ kind }) => kind === 'manual').length >= MAX_MANUAL_READER_SAVES) {
      throw new ConflictException(
        `A story can have at most ${MAX_MANUAL_READER_SAVES} manual saves per user`,
      );
    }
    const saveId = randomUUID();
    return this.persist({ story, input, userId, slotId: saveId, name: this.name(input.name) });
  }

  async updateSave(
    storyId: string,
    saveId: string,
    input: UpdateReaderSaveDto,
    userId: string,
  ): Promise<ReaderSave> {
    const story = await this.runtime.getStoryForJourney(
      storyId,
      userId,
      input.journeyInteractionIds,
    );
    if (readerSaveKind(saveId) !== 'manual') {
      throw new BadRequestException('Autosaves are updated by their reader mode');
    }
    const existing = await this.repository.findProgress(storyId, userId, saveId);
    if (!existing) {
      throw new NotFoundException('Reader save not found');
    }
    return this.persist({
      story,
      input,
      userId,
      slotId: saveId,
      name: this.name(input.name),
      createdAt: existing.createdAt,
    });
  }

  async deleteSave(storyId: string, saveId: string, userId: string): Promise<void> {
    await this.runtime.getAccess(storyId, userId);
    if (readerSaveKind(saveId) !== 'manual') {
      throw new BadRequestException('Autosaves are reset by their reader mode');
    }
    const existing = await this.repository.findProgress(storyId, userId, saveId);
    if (!existing) {
      throw new NotFoundException('Reader save not found');
    }
    await this.repository.deleteProgress(storyId, userId, saveId);
  }

  private persist(options: NamedReaderProgressPersistence): Promise<ReaderSave>;
  private persist(
    options: ReaderProgressPersistence & { name?: undefined },
  ): Promise<ReaderProgress>;
  private async persist(
    options: ReaderProgressPersistence & { name?: string },
  ): Promise<ReaderProgress | ReaderSave> {
    const { story, input, slotId, name, createdAt } = options;
    const updatedAt = new Date().toISOString();
    const existing = await this.existingProgress(options);
    const stepStartedAt = this.stepStartedAt(input, existing, updatedAt);
    const state = this.buildState(
      story,
      input,
      input.randomSeed ?? existing?.state.randomSeed ?? randomUUID(),
      stepStartedAt,
    );
    await this.saveProgress(options, state, updatedAt);
    return readerSaveKind(slotId) === 'manual'
      ? {
          id: slotId,
          kind: 'manual',
          name,
          state,
          createdAt: createdAt ?? updatedAt,
          updatedAt,
        }
      : { state, updatedAt };
  }

  private existingProgress(
    options: ReaderProgressPersistence,
  ): Promise<ReaderSave | ReaderProgress | undefined> {
    const { story, input, userId, slotId } = options;
    if (isNonEmptyString(input.randomSeed) && input.stepStartedAt) {
      return Promise.resolve(undefined);
    }
    return this.repository.findProgress(story.id, userId, slotId);
  }

  private stepStartedAt(
    input: SaveReaderProgressDto,
    existing: ReaderSave | ReaderProgress | undefined,
    updatedAt: string,
  ): string[] {
    const sameJourney =
      JSON.stringify(existing?.state.journeyInteractionIds) ===
      JSON.stringify(input.journeyInteractionIds);
    return (
      input.stepStartedAt ??
      (sameJourney ? existing?.state.stepStartedAt : undefined) ??
      Array.from({ length: input.journeyInteractionIds.length + 1 }, () => updatedAt)
    );
  }

  private async saveProgress(
    options: ReaderProgressPersistence & { name?: string },
    state: ReaderProgress['state'],
    updatedAt: string,
  ): Promise<void> {
    const { story, userId, slotId, name, createdAt } = options;
    const saved = await this.repository.saveProgress(
      story.id,
      userId,
      state,
      updatedAt,
      slotId,
      name,
      createdAt ?? updatedAt,
    );
    if (!saved) {
      throw new NotFoundException('Story not found');
    }
  }

  private buildState(
    story: Story,
    input: SaveReaderProgressDto,
    randomSeed: string,
    stepStartedAt: string[],
  ) {
    const interactionIds = new Set(story.interactions.map(({ id }) => id));
    if (input.journeyInteractionIds.some((id) => !interactionIds.has(id))) {
      throw new BadRequestException('Reader journey interactions must belong to the same story');
    }
    if (stepStartedAt.length !== input.journeyInteractionIds.length + 1) {
      throw new BadRequestException(
        'Reader timer steps must contain one timestamp before the journey and one per interaction',
      );
    }
    const state = buildReaderProgressState(
      story,
      input.journeyInteractionIds,
      input.ownedItemIds,
      randomSeed,
      stepStartedAt,
    );
    const itemIds = new Set([
      ...getStoryItemEntries(story).map(({ item }) => item.id),
      ...state.ownedItemIds,
    ]);
    if ((input.ownedItemIds ?? []).some((id) => !itemIds.has(id))) {
      throw new BadRequestException('Reader items must belong to the same story');
    }
    return state;
  }

  private name(value: string): string {
    const name = value.trim();
    if (!name) {
      throw new BadRequestException('Reader save name cannot be blank');
    }
    if (name.length > MAX_READER_SAVE_NAME_LENGTH) {
      throw new BadRequestException(
        `Reader save name cannot exceed ${MAX_READER_SAVE_NAME_LENGTH} characters`,
      );
    }
    return name;
  }

  private assertModeAccess(story: Pick<Story, 'capabilities'>, mode: ReaderAutosaveMode): void {
    if (mode === 'simulation' && story.capabilities?.canEdit !== true) {
      throw new NotFoundException('Story not found');
    }
  }
}
