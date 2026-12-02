import {
  STORY_LIST_PAGE_SIZE,
  type PaginatedResult,
  type Story,
  type StoryEditorBootstrap,
  type StoryEditorContextPage,
  type StoryEditorInteractionContentPage,
  type StoryEditorInteractionPage,
  type StoryEditorTriggerContentPage,
  type StoryEditorTriggerPage,
  type StoryHistory,
  type StoryListOptions,
  type StoryRuntimeBootstrap,
  type StoryRuntimeContextPage,
  type StoryRuntimeSlice,
  type StoryRuntimeSliceRequest,
  type StorySummary,
} from '@paralleax/shared';
import {
  storyAnonymouslyDiscoverableSql,
  storyDiscoverableSql,
  storyReadableSql,
} from './persistence/story-access-sql';
import {
  readStoryEditorContextPage,
  readStoryEditorInteractionContentPage,
  readStoryEditorInteractionPage,
  readStoryEditorTriggerContentPage,
  readStoryEditorTriggerPage,
} from './persistence/story-editor.persistence';
import { readStoryRuntimeSlice } from './persistence/story-runtime.persistence';
import { readStoryHistory } from './persistence/story-history.persistence';
import {
  authenticatedStoryFilter,
  capabilities,
  editorBootstrap,
  pageResult,
  storySummary,
  storySummaryOrder,
} from './stories.repository.summary';
import { storyAccessSelect } from './stories.repository.sql';
import type {
  PublicStorySummaryRow,
  StoryEditorBootstrapRow,
  StorySummaryRow,
} from './stories.repository.types';
import { StoriesRepositoryCore } from './stories.repository.core';

export class StoriesRepositoryRead extends StoriesRepositoryCore {
  async list(
    userId: string,
    options: StoryListOptions = { page: 1, pageSize: STORY_LIST_PAGE_SIZE },
  ): Promise<PaginatedResult<StorySummary>> {
    const filter = authenticatedStoryFilter(options.filter ?? 'all');
    const order = storySummaryOrder(options.sort ?? 'updated');
    const query = options.query?.trim() ?? '';
    const offset = (options.page - 1) * options.pageSize;
    const result = await this.database.pool.query<StorySummaryRow>(
      `SELECT stories.id, stories.revision, stories.title, stories.creator_user_id,
              owner.email AS owner_email, owner.display_name AS owner_display_name,
              stories.visibility, stories.edit_policy,
              stories.comment_policy, actor.id AS actor_id, actor.role AS actor_role,
              permission.role AS collaborator_role, stories.start_date_time,
              stories.created_at, stories.updated_at,
              (SELECT COUNT(*) FROM interactions WHERE interactions.story_id = stories.id)
                AS interaction_count,
              COUNT(*) OVER() AS total_count
       FROM stories
       JOIN users AS owner ON owner.id = stories.creator_user_id
       JOIN users AS actor ON actor.id = $1
       LEFT JOIN story_user_permissions AS permission
         ON permission.story_id = stories.id AND permission.user_id = $1
       WHERE ${storyDiscoverableSql('$1')}
       AND ($2 = '' OR stories.title ILIKE '%' || $2 || '%')
       AND (${filter})
       ORDER BY ${order}
       LIMIT $3 OFFSET $4`,
      [userId, query, options.pageSize, offset],
    );
    return pageResult(
      result.rows.map((row) => storySummary(row, userId)),
      result.rows.at(0) === undefined ? 0 : Number(result.rows[0].total_count),
      options,
    );
  }

  async listPublic(
    options: StoryListOptions = { page: 1, pageSize: STORY_LIST_PAGE_SIZE },
  ): Promise<PaginatedResult<StorySummary>> {
    const order = storySummaryOrder(options.sort ?? 'updated');
    const query = options.query?.trim() ?? '';
    const offset = (options.page - 1) * options.pageSize;
    const result = await this.database.pool.query<PublicStorySummaryRow>(
      `SELECT stories.id, stories.revision, stories.title, stories.creator_user_id,
              owner.display_name AS owner_display_name,
              stories.visibility, stories.edit_policy, stories.comment_policy,
              NULL::text AS actor_id, NULL::text AS actor_role,
              NULL::text AS collaborator_role, stories.start_date_time,
              stories.created_at, stories.updated_at,
              (SELECT COUNT(*) FROM interactions WHERE interactions.story_id = stories.id)
                AS interaction_count,
              COUNT(*) OVER() AS total_count
       FROM stories
       JOIN users AS owner ON owner.id = stories.creator_user_id
       WHERE ${storyAnonymouslyDiscoverableSql}
         AND ($1 = '' OR stories.title ILIKE '%' || $1 || '%')
       ORDER BY ${order}
       LIMIT $2 OFFSET $3`,
      [query, options.pageSize, offset],
    );
    return pageResult(
      result.rows.map((row) => storySummary(row)),
      result.rows.at(0) === undefined ? 0 : Number(result.rows[0].total_count),
      options,
    );
  }

  async findEditorBootstrap(id: string, userId: string): Promise<StoryEditorBootstrap | undefined> {
    const result = await this.database.pool.query<StoryEditorBootstrapRow>(
      `SELECT accessible.*,
         (SELECT COUNT(*) FROM locations WHERE story_id = accessible.id) AS location_count,
         (SELECT COUNT(*) FROM characters WHERE story_id = accessible.id) AS character_count,
         (SELECT COUNT(*) FROM stat_definitions WHERE story_id = accessible.id)
           AS stat_definition_count,
         (SELECT COUNT(*) FROM stat_assignments WHERE story_id = accessible.id)
           AS stat_assignment_count,
         (SELECT COUNT(*) FROM item_definitions WHERE story_id = accessible.id)
           AS item_definition_count,
         (SELECT COUNT(*) FROM item_instances WHERE story_id = accessible.id) AS item_instance_count,
         (SELECT COUNT(*) FROM story_groups WHERE story_id = accessible.id) AS group_count,
         (SELECT COUNT(*) FROM graph_decorations WHERE story_id = accessible.id)
           AS graph_decoration_count,
         (SELECT COUNT(*) FROM interactions WHERE story_id = accessible.id) AS interaction_count,
         (SELECT COUNT(*) FROM triggers
            JOIN interactions trigger_outputs
              ON trigger_outputs.id = triggers.output_interaction_id
            WHERE trigger_outputs.story_id = accessible.id) AS trigger_count
       FROM (
         ${storyAccessSelect}
         WHERE stories.id = $1
           AND ${storyReadableSql('$2')}
       ) AS accessible`,
      [id, userId],
    );
    const row = result.rows.at(0);
    if (row === undefined) {
      return undefined;
    }
    return editorBootstrap(row, userId);
  }

  async findEditorContextPage(
    id: string,
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<StoryEditorContextPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorContextPage(this.database.pool, {
      storyId: id,
      revision: story.revision,
      page,
      pageSize,
    });
  }

  async findEditorInteractionPage(
    id: string,
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<StoryEditorInteractionPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorInteractionPage(this.database.pool, {
      storyId: id,
      revision: story.revision,
      page,
      pageSize,
    });
  }

  async findEditorTriggerPage(
    id: string,
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<StoryEditorTriggerPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorTriggerPage(this.database.pool, {
      storyId: id,
      revision: story.revision,
      page,
      pageSize,
    });
  }

  async findEditorInteractionContentPage(
    id: string,
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<StoryEditorInteractionContentPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorInteractionContentPage(this.database.pool, {
      storyId: id,
      revision: story.revision,
      page,
      pageSize,
    });
  }

  async findEditorTriggerContentPage(
    id: string,
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<StoryEditorTriggerContentPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorTriggerContentPage(this.database.pool, {
      storyId: id,
      revision: story.revision,
      page,
      pageSize,
    });
  }

  async findRuntimeBootstrap(
    id: string,
    userId?: string,
  ): Promise<StoryRuntimeBootstrap | undefined> {
    const bootstrap = await this.findEditorBootstrap(id, userId ?? '');
    return bootstrap
      ? { ...bootstrap, contextCounts: { ...bootstrap.contextCounts, groups: 0 } }
      : undefined;
  }

  async findRuntimeAccess(
    id: string,
    userId?: string,
  ): Promise<Pick<Story, 'id' | 'revision' | 'capabilities'> | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    return story
      ? {
          id: story.id,
          revision: story.revision,
          capabilities: capabilities(story, userId),
        }
      : undefined;
  }

  async findRuntimeContextPage(
    id: string,
    userId: string | undefined,
    page: number,
    pageSize: number,
  ): Promise<StoryRuntimeContextPage | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryEditorContextPage(
      this.database.pool,
      {
        storyId: id,
        revision: story.revision,
        page,
        pageSize,
      },
      false,
      false,
    );
  }

  async findRuntimeSlice(
    id: string,
    userId: string | undefined,
    request: StoryRuntimeSliceRequest,
  ): Promise<StoryRuntimeSlice | undefined> {
    const story = await this.findAccessibleStoryRow(this.database.pool, id, userId);
    if (!story) {
      return undefined;
    }
    return readStoryRuntimeSlice(this.database.pool, {
      storyId: id,
      revision: story.revision,
      currentInteractionId: request.currentInteractionId,
      interactionIds: request.interactionIds ?? [],
      includeOptions: request.includeOptions,
      page: request.page,
      pageSize: request.pageSize,
    });
  }

  async find(id: string, userId?: string): Promise<Story | undefined> {
    return this.transaction(async (client) => {
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      return this.findWith(client, id, userId);
    });
  }

  async findEditableSnapshot(id: string, userId: string): Promise<Story | 'forbidden' | undefined> {
    return this.transaction(async (client) => {
      if (!(await this.hasEditAccess(client, id, userId))) {
        return (await this.findWith(client, id, userId)) ? 'forbidden' : undefined;
      }
      return this.findWith(client, id, userId);
    }, 'ISOLATION LEVEL REPEATABLE READ, READ ONLY');
  }

  async getHistory(id: string, userId: string, limit = 50): Promise<StoryHistory | undefined> {
    if (!(await this.hasEditAccess(this.database.pool, id, userId))) {
      return undefined;
    }
    return readStoryHistory(this.database.pool, id, userId, limit);
  }
}
