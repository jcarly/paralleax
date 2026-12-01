import {
  applyStoryChangeDelta,
  createStoryHistoryMutationResult,
  invertStoryChangeDelta,
  type StoryHistoryMutationResult,
} from '@paralleax/shared';
import type { PoolClient } from 'pg';
import { assertStoryWithinQuotas } from './story-quotas';
import {
  findStoryHistoryCandidate,
  insertStoryHistoryEvent,
  readStoryHistory,
} from './persistence/story-history.persistence';
import { StoriesRepositoryCore } from './stories.repository.core';
import { persistStoryDifference } from './persistence/stories.persistence.writer';

class StoryHistoryConflictError extends Error {
  constructor(readonly paths: string[]) {
    super('The Story change can no longer be applied safely.');
  }
}

function isPostgresHistoryConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  return ['23503', '23505', '23514'].includes(String(error.code));
}

export class StoriesRepositoryHistory extends StoriesRepositoryCore {
  async revertHistory(
    id: string,
    userId: string,
    action: 'undo' | 'redo',
  ): Promise<
    | { kind: 'applied'; result: StoryHistoryMutationResult }
    | { kind: 'unavailable' }
    | { kind: 'conflict'; paths: string[] }
    | undefined
  > {
    try {
      return await this.transaction((client) =>
        this.revertHistoryInTransaction(client, id, userId, action),
      );
    } catch (error) {
      if (error instanceof StoryHistoryConflictError) {
        return { kind: 'conflict', paths: error.paths };
      }
      if (isPostgresHistoryConflict(error)) {
        return { kind: 'conflict', paths: [] };
      }
      throw error;
    }
  }

  private async revertHistoryInTransaction(
    client: PoolClient,
    id: string,
    userId: string,
    action: 'undo' | 'redo',
  ) {
    if (!(await this.hasEditAccess(client, id, userId, true))) {
      return undefined;
    }
    const event = await findStoryHistoryCandidate(client, id, userId, action);
    if (!event) {
      return { kind: 'unavailable' as const };
    }
    const current = await this.findWith(client, id, userId);
    if (!current) {
      return undefined;
    }
    const reverted = applyStoryChangeDelta(current, event.changes, 'backward');
    if (!reverted.applied) {
      throw new StoryHistoryConflictError(reverted.conflicts.map(({ path }) => path));
    }

    const updated = reverted.story;
    updated.id = id;
    updated.updatedAt = new Date().toISOString();
    updated.revision = (current.revision ?? 1) + 1;
    assertStoryWithinQuotas(updated, current);
    const changes = invertStoryChangeDelta(event.changes);

    await persistStoryDifference(client, current, updated, changes);
    await insertStoryHistoryEvent(client, {
      storyId: id,
      actorUserId: userId,
      revision: updated.revision,
      kind: action,
      operation: event.operation,
      changes,
      createdAt: updated.updatedAt,
      revertsEventId: String(event.id),
    });
    const history = await readStoryHistory(client, id, userId);
    return {
      kind: 'applied' as const,
      result: createStoryHistoryMutationResult(current, updated, changes, history),
    };
  }
}
