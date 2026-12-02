import type { Story } from '@paralleax/shared';
import type { PoolClient } from 'pg';
import type { DatabaseConnection } from '../database/database.connection';
import type { Queryable } from './persistence/stories.persistence.types';
import { persistCompleteStory } from './persistence/story-complete.persistence';
import { storyEditableSql, storyReadableSql } from './persistence/story-access-sql';
import { loadStoryAssemblyRows } from './stories.repository.assembly-loader';
import { projectStoryAssembly } from './stories.repository.assembly-projector';
import { storyAccessSelect } from './stories.repository.sql';
import type { StoryRow } from './stories.repository.types';

export class StoriesRepositoryCore {
  constructor(protected readonly database: DatabaseConnection) {}

  protected async findAccessibleStoryRow(
    queryable: Queryable,
    id: string,
    userId?: string,
  ): Promise<StoryRow | undefined> {
    const result = await queryable.query<StoryRow>(
      `${storyAccessSelect}
       WHERE stories.id = $1
         AND ${storyReadableSql('$2')}`,
      [id, userId ?? null],
    );
    return result.rows[0];
  }

  protected async findWith(queryable: Queryable, id: string, userId?: string) {
    const row = await this.findAccessibleStoryRow(queryable, id, userId);
    return row ? (await this.assemble(queryable, [row]))[0] : undefined;
  }

  protected async assemble(queryable: Queryable, storyRows: StoryRow[]): Promise<Story[]> {
    if (storyRows.length === 0) {
      return [];
    }
    const rows = await loadStoryAssemblyRows(
      queryable,
      storyRows.map(({ id }) => id),
    );
    return projectStoryAssembly(storyRows, rows);
  }

  protected async transaction<T>(
    work: (client: PoolClient) => Promise<T>,
    mode?: 'ISOLATION LEVEL REPEATABLE READ, READ ONLY',
  ): Promise<T> {
    const client = await this.database.pool.connect();
    try {
      await client.query(mode === undefined ? 'BEGIN' : `BEGIN ${mode}`);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  protected async hasEditAccess(
    queryable: Queryable,
    id: string,
    userId: string,
    lock = false,
  ): Promise<boolean> {
    const result = await queryable.query(
      `SELECT stories.id
       FROM stories
       JOIN users AS actor ON actor.id = $2
       LEFT JOIN story_user_permissions AS permission
         ON permission.story_id = stories.id AND permission.user_id = $2
       WHERE stories.id = $1
         AND ${storyEditableSql('$2')}
       ${lock ? 'FOR UPDATE OF stories' : ''}`,
      [id, userId],
    );
    return Boolean(result.rowCount);
  }

  protected async saveWith(client: PoolClient, story: Story, ownerId: string): Promise<void> {
    await persistCompleteStory(client, story, ownerId, 'upsert');
  }
}
