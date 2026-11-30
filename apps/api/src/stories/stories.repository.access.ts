import type {
  StoryAccessConfiguration,
  StoryAccessSettings,
  StoryCollaboratorRole,
} from '@paralleax/shared';
import {
  storyManageableSql,
} from './persistence/story-access-sql';
import { accessSettings } from './stories.repository.summary';
import { storyAccessSelect } from './stories.repository.sql';
import type { StoryRow } from './stories.repository.types';
import { StoriesRepositoryCore } from './stories.repository.core';

export class StoriesRepositoryAccess extends StoriesRepositoryCore {
  async delete(id: string, ownerId: string): Promise<boolean> {
    const result = await this.database.pool.query(
      `DELETE FROM stories
       USING users AS actor
       WHERE stories.id = $1 AND actor.id = $2
         AND ${storyManageableSql('$2')}`,
      [id, ownerId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getAccess(id: string, userId: string): Promise<StoryAccessConfiguration | undefined> {
    const story = await this.database.pool.query<StoryRow>(
      `${storyAccessSelect}
       WHERE stories.id = $1
         AND ${storyManageableSql('$2')}`,
      [id, userId],
    );
    const row = story.rows.at(0);
    if (row === undefined) {
      return undefined;
    }
    const collaborators = await this.database.pool.query<{
      user_id: string;
      email: string;
      display_name: string;
      role: StoryCollaboratorRole;
    }>(
      `SELECT permission.user_id, users.email, users.display_name, permission.role
       FROM story_user_permissions AS permission
       JOIN users ON users.id = permission.user_id
       WHERE permission.story_id = $1
       ORDER BY users.email`,
      [id],
    );
    return {
      ...accessSettings(row),
      owner: {
        id: row.creator_user_id,
        email: row.owner_email,
        displayName: row.owner_display_name,
      },
      collaborators: collaborators.rows.map((item) => ({
        userId: item.user_id,
        email: item.email,
        displayName: item.display_name,
        role: item.role,
      })),
    };
  }

  async updateAccess(id: string, userId: string, settings: StoryAccessSettings): Promise<boolean> {
    const result = await this.database.pool.query(
      `UPDATE stories
       SET visibility = $3, edit_policy = $4, comment_policy = $5, updated_at = now()
       FROM users AS actor
       WHERE stories.id = $1 AND actor.id = $2
         AND ${storyManageableSql('$2')}`,
      [id, userId, settings.visibility, settings.editPolicy, settings.commentPolicy],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async setCollaborator(
    id: string,
    userId: string,
    email: string,
    role: StoryCollaboratorRole,
  ): Promise<boolean> {
    // Granting an Editor and opening owner-only editing must be atomic. Otherwise a
    // failed second request leaves an invited editor unable to edit the Story.
    const result = await this.database.pool.query<{ granted: boolean }>(
      `WITH granted AS (
         INSERT INTO story_user_permissions (story_id, user_id, role, updated_at)
         SELECT stories.id, invited.id, $4, now()
         FROM stories
         JOIN users AS actor ON actor.id = $2
         JOIN users AS invited ON invited.email = $3
         WHERE stories.id = $1
           AND invited.id <> stories.creator_user_id
           AND ${storyManageableSql('$2')}
         ON CONFLICT (story_id, user_id) DO UPDATE
         SET role = EXCLUDED.role, updated_at = now()
         RETURNING story_id
       ), opened_for_editors AS (
         UPDATE stories
         SET edit_policy = 'collaborators', updated_at = now()
         WHERE stories.id = $1
           AND $4 = 'editor'
           AND stories.edit_policy = 'owner'
           AND stories.visibility <> 'private'
           AND EXISTS (SELECT 1 FROM granted)
         RETURNING stories.id
       )
       SELECT EXISTS (SELECT 1 FROM granted) AS granted,
              (SELECT COUNT(*) FROM opened_for_editors) AS policy_updates`,
      [id, userId, email, role],
    );
    return result.rows[0]?.granted === true;
  }

  async removeCollaborator(id: string, userId: string, collaboratorId: string): Promise<boolean> {
    const result = await this.database.pool.query(
      `DELETE FROM story_user_permissions AS permission
       USING stories, users AS actor
       WHERE permission.story_id = $1 AND permission.user_id = $3
         AND stories.id = permission.story_id AND actor.id = $2
         AND ${storyManageableSql('$2')}`,
      [id, userId, collaboratorId],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
