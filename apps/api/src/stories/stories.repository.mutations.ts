import {
  createStoryChangeDelta,
  defaultStoryAccess,
  storyHistoryOperations,
  type Story,
} from '@paralleax/shared';
import type { PoolClient } from 'pg';
import { assertStoryWithinQuotas } from './story-quotas';
import { persistCompleteStory } from './persistence/story-complete.persistence';
import { persistStoryDifference } from './persistence/stories.persistence.writer';
import { planNativeStoryPersistenceIds } from './persistence/native-story-identifiers.persistence';
import {
  deleteStoryChangeProposal,
  findStoryChangeProposal,
  insertStoryChangeProposal,
  type StoredStoryChangeProposal,
} from './persistence/story-change-proposals.persistence';
import {
  findCommittedStoryChangeProposal,
  insertStoryHistoryEvent,
} from './persistence/story-history.persistence';
import type { NativeStoryImportRequest } from './application/native-story-import.port';
import { StoriesRepositoryCore } from './stories.repository.core';
import type { StoryChangeProposalCommit } from './stories.repository.types';

export class StoriesRepositoryMutations extends StoriesRepositoryCore {
  async save(story: Story, ownerId: string): Promise<void> {
    await this.transaction(async (client) => {
      await this.saveWith(client, story, ownerId);
    });
  }

  async createNativeStory(request: NativeStoryImportRequest): Promise<Story> {
    return this.transaction(async (client) => {
      const maps = await planNativeStoryPersistenceIds(client, request.content, request.storyId);
      const story: Story = {
        ...request.prepare(maps),
        id: request.storyId,
        revision: 1,
        access: { ...defaultStoryAccess },
      };
      await persistCompleteStory(client, story, request.ownerId, 'insert');
      return story;
    });
  }

  async saveMany(stories: readonly Story[], ownerId: string): Promise<void> {
    await this.transaction(async (client) => {
      for (const story of stories) {
        assertStoryWithinQuotas(story);
      }
      for (const story of stories) {
        await this.saveWith(client, story, ownerId);
      }
    });
  }

  async mutate(
    id: string,
    mutation: (story: Story) => Story | Promise<Story>,
    ownerId: string,
    operation: string = storyHistoryOperations.storyUpdated,
  ): Promise<Story | undefined> {
    return this.transaction(async (client) => {
      if (!(await this.hasEditAccess(client, id, ownerId, true))) {
        return undefined;
      }
      return this.mutateLocked(client, { id, mutation, ownerId, operation });
    });
  }

  async saveChangeProposal(
    proposal: StoredStoryChangeProposal & { createdAt: string },
    maxPerUser: number,
  ): Promise<void> {
    await this.transaction((client) => insertStoryChangeProposal(client, proposal, maxPerUser));
  }

  async commitChangeProposal(input: {
    id: string;
    ownerId: string;
    proposalId: string;
    operation: string;
    now: string;
    build: (proposal: StoredStoryChangeProposal) => {
      mutation: (story: Story) => Story;
      result: unknown;
    };
  }): Promise<StoryChangeProposalCommit | undefined> {
    const { id, ownerId, proposalId } = input;
    return this.transaction(async (client) => {
      if (!(await this.hasEditAccess(client, id, ownerId, true))) {
        return undefined;
      }
      const committed = await findCommittedStoryChangeProposal(client, id, proposalId);
      if (committed) {
        return committed.actorUserId === ownerId
          ? { kind: 'replayed' as const, proposal: committed }
          : { kind: 'missing' as const };
      }
      const proposal = await findStoryChangeProposal(client, {
        id: proposalId,
        storyId: id,
        userId: ownerId,
        now: input.now,
      });
      if (!proposal) {
        return { kind: 'missing' as const };
      }
      const { mutation, result } = input.build(proposal);
      const story = await this.mutateLocked(client, {
        id,
        mutation,
        ownerId,
        operation: input.operation,
        proposal: { id: proposalId, result },
      });
      await deleteStoryChangeProposal(client, proposalId);
      return story ? { kind: 'committed' as const, story } : undefined;
    });
  }

  private async mutateLocked(
    client: PoolClient,
    input: {
      id: string;
      mutation: (story: Story) => Story | Promise<Story>;
      ownerId: string;
      operation: string;
      proposal?: { id: string; result: unknown };
    },
  ): Promise<Story | undefined> {
    const { id, mutation, ownerId, operation, proposal } = input;
    const current = await this.findWith(client, id, ownerId);
    if (!current) {
      return undefined;
    }
    const updated = await mutation(structuredClone(current));
    assertStoryWithinQuotas(updated, current);
    const changes = createStoryChangeDelta(current, updated);
    await persistStoryDifference(client, current, updated, changes);
    const stored = await this.findWith(client, id, ownerId);
    if (
      stored &&
      changes &&
      updated.revision !== current.revision &&
      updated.revision !== undefined
    ) {
      // Undo and redo compare deltas with the Story as it is read back, which
      // omits empty optional values the mutation may have set. Recording the
      // difference between the two stored forms keeps every event replayable.
      const storedChanges = createStoryChangeDelta(current, stored);
      if (storedChanges) {
        await insertStoryHistoryEvent(client, {
          storyId: id,
          actorUserId: ownerId,
          revision: updated.revision,
          kind: 'change',
          operation,
          changes: storedChanges,
          createdAt: updated.updatedAt,
          ...(proposal === undefined ? {} : { proposal }),
        });
      }
    }
    return stored;
  }
}
