import {
  READER_AUTOSAVE_ID,
  type ReaderSave,
} from '@paralleax/shared';
import { storyReadableSql } from './persistence/story-access-sql';
import { readerSave } from './stories.repository.summary';
import type { ReaderProgressRow, ReaderProgressSaveArguments } from './stories.repository.types';
import { StoriesRepositoryCore } from './stories.repository.core';

export class StoriesRepositoryProgress extends StoriesRepositoryCore {
  async findProgress(
    storyId: string,
    userId: string,
    slotId = READER_AUTOSAVE_ID,
  ): Promise<ReaderSave | undefined> {
    const result = await this.database.pool.query<ReaderProgressRow>(
      `SELECT progress.slot_id, progress.name, progress.state,
              progress.created_at, progress.updated_at
       FROM story_reader_progress AS progress
       JOIN stories ON stories.id = progress.story_id
       JOIN users AS actor ON actor.id = $2
       LEFT JOIN story_user_permissions AS permission
         ON permission.story_id = stories.id AND permission.user_id = $2
       WHERE progress.story_id = $1
         AND progress.user_id = $2
         AND progress.slot_id = $3
         AND ${storyReadableSql('$2')}`,
      [storyId, userId, slotId],
    );
    const row = result.rows.at(0);
    return row === undefined ? undefined : readerSave(row);
  }

  async findProgressSaves(
    storyId: string,
    userId: string,
  ): Promise<Array<ReaderSave & { currentInteractionTitle?: string }>> {
    const result = await this.database.pool.query<ReaderProgressRow>(
      `SELECT progress.slot_id, progress.name, progress.state,
              progress.created_at, progress.updated_at,
              current_interaction.title AS current_interaction_title
       FROM story_reader_progress AS progress
       JOIN stories ON stories.id = progress.story_id
       JOIN users AS actor ON actor.id = $2
       LEFT JOIN interactions AS current_interaction
         ON current_interaction.story_id = progress.story_id
        AND current_interaction.id = progress.state ->> 'currentInteractionId'
       LEFT JOIN story_user_permissions AS permission
         ON permission.story_id = stories.id AND permission.user_id = $2
       WHERE progress.story_id = $1
         AND progress.user_id = $2
         AND ${storyReadableSql('$2')}
       ORDER BY progress.updated_at DESC, progress.slot_id`,
      [storyId, userId],
    );
    return result.rows.map(readerSave);
  }

  async saveProgress(
    storyId: string,
    userId: string,
    ...progress: ReaderProgressSaveArguments
  ): Promise<boolean> {
    const [state, updatedAt, slotId = READER_AUTOSAVE_ID, name, createdAt = updatedAt] = progress;
    const result = await this.database.pool.query(
      `INSERT INTO story_reader_progress
         (user_id, story_id, slot_id, name, state, created_at, updated_at)
       SELECT $2, $1, $5, $6, $3::jsonb, $7, $4
       FROM stories
       JOIN users AS actor ON actor.id = $2
       LEFT JOIN story_user_permissions AS permission
         ON permission.story_id = stories.id AND permission.user_id = $2
       WHERE stories.id = $1
         AND ${storyReadableSql('$2')}
       ON CONFLICT (user_id, story_id, slot_id) DO UPDATE
       SET name = EXCLUDED.name, state = EXCLUDED.state, updated_at = EXCLUDED.updated_at`,
      [storyId, userId, JSON.stringify(state), updatedAt, slotId, name ?? null, createdAt],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async deleteProgress(
    storyId: string,
    userId: string,
    slotId = READER_AUTOSAVE_ID,
  ): Promise<void> {
    await this.database.pool.query(
      'DELETE FROM story_reader_progress WHERE story_id = $1 AND user_id = $2 AND slot_id = $3',
      [storyId, userId, slotId],
    );
  }
}
