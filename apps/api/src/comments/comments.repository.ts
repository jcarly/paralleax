import { Injectable } from '@nestjs/common';
import type {
  CommentAnchor,
  CommentAuthor,
  CommentMessage,
  StoryCommentThread,
} from '@paralleax/shared';
import type { PoolClient } from 'pg';
import { DatabaseConnection } from '../database/database.connection';

type ThreadRow = {
  id: string;
  story_id: string;
  anchor: CommentAnchor;
  anchor_label: string;
  status: 'open' | 'resolved';
  created_by: string;
  created_by_display_name: string;
  created_at: Date | string;
  updated_at: Date | string;
  resolved_by: string | null;
  resolved_by_display_name: string | null;
  resolved_at: Date | string | null;
  deleted_by: string | null;
  deleted_by_display_name: string | null;
  deleted_at: Date | string | null;
};

type MessageRow = {
  id: string;
  thread_id: string;
  author_user_id: string;
  author_display_name: string;
  body: string;
  created_at: Date | string;
  edited_at: Date | string | null;
};

type UpdateStatusArguments = [
  storyId: string,
  threadId: string,
  status: 'open' | 'resolved',
  actorId: string,
  timestamp: string,
];

type UpdateAnchorArguments = [
  storyId: string,
  threadId: string,
  anchor: CommentAnchor,
  anchorLabel: string,
  timestamp: string,
];

type InsertMessageInput = {
  client: PoolClient;
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  timestamp: string;
};

@Injectable()
export class CommentsRepository {
  constructor(private readonly database: DatabaseConnection) {}

  async list(storyId: string, includeDeleted = false): Promise<StoryCommentThread[]> {
    const result = await this.database.pool.query<ThreadRow>(
      threadSelect(
        `WHERE thread.story_id = $1${includeDeleted ? '' : ' AND thread.deleted_at IS NULL'}`,
      ) + ' ORDER BY thread.updated_at DESC',
      [storyId],
    );
    if (result.rows.length === 0) {
      return [];
    }
    const messages = await this.database.pool.query<MessageRow>(
      `${messageSelect()} WHERE message.thread_id = ANY($1::text[])
       ORDER BY message.created_at, message.id`,
      [result.rows.map(({ id }) => id)],
    );
    const messagesByThread = groupMessagesByThread(messages.rows);
    return result.rows.map((row) => mapThread(row, messagesByThread.get(row.id) ?? []));
  }

  async find(
    storyId: string,
    threadId: string,
    includeDeleted = false,
  ): Promise<StoryCommentThread | undefined> {
    const result = await this.database.pool.query<ThreadRow>(
      threadSelect(
        `WHERE thread.story_id = $1 AND thread.id = $2${
          includeDeleted ? '' : ' AND thread.deleted_at IS NULL'
        }`,
      ),
      [storyId, threadId],
    );
    const row = result.rows.at(0);
    if (row === undefined) {
      return undefined;
    }
    const messages = await this.database.pool.query<MessageRow>(
      `${messageSelect()} WHERE message.thread_id = $1 ORDER BY message.created_at, message.id`,
      [threadId],
    );
    return mapThread(row, messages.rows);
  }

  async create(input: {
    id: string;
    storyId: string;
    anchor: CommentAnchor;
    anchorLabel: string;
    authorId: string;
    messageId: string;
    body: string;
    timestamp: string;
  }) {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO story_comment_threads
         (id, story_id, anchor, anchor_label, status, created_by, created_at, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, 'open', $5, $6, $6)`,
        [
          input.id,
          input.storyId,
          JSON.stringify(input.anchor),
          input.anchorLabel,
          input.authorId,
          input.timestamp,
        ],
      );
      await insertMessage({
        client,
        id: input.messageId,
        threadId: input.id,
        authorId: input.authorId,
        body: input.body,
        timestamp: input.timestamp,
      });
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return this.find(input.storyId, input.id);
  }

  async addMessage(input: {
    id: string;
    storyId: string;
    threadId: string;
    authorId: string;
    body: string;
    timestamp: string;
  }) {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      await insertMessage({
        client,
        id: input.id,
        threadId: input.threadId,
        authorId: input.authorId,
        body: input.body,
        timestamp: input.timestamp,
      });
      await client.query(
        `UPDATE story_comment_threads
         SET updated_at = $3, revision = revision + 1
         WHERE story_id = $1 AND id = $2`,
        [input.storyId, input.threadId, input.timestamp],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return this.find(input.storyId, input.threadId);
  }

  async updateStatus(...[storyId, threadId, status, actorId, timestamp]: UpdateStatusArguments) {
    await this.database.pool.query(
      `UPDATE story_comment_threads
       SET status = $3,
           resolved_by = CASE WHEN $3 = 'resolved' THEN $4 ELSE NULL END,
           resolved_at = CASE WHEN $3 = 'resolved' THEN $5::timestamptz ELSE NULL END,
           updated_at = $5,
           revision = revision + 1
       WHERE story_id = $1 AND id = $2`,
      [storyId, threadId, status, actorId, timestamp],
    );
    return this.find(storyId, threadId);
  }

  async updateAnchor(
    ...[storyId, threadId, anchor, anchorLabel, timestamp]: UpdateAnchorArguments
  ) {
    await this.database.pool.query(
      `UPDATE story_comment_threads
       SET anchor = $3::jsonb, anchor_label = $4, updated_at = $5, revision = revision + 1
       WHERE story_id = $1 AND id = $2`,
      [storyId, threadId, JSON.stringify(anchor), anchorLabel, timestamp],
    );
    return this.find(storyId, threadId);
  }

  async softDelete(storyId: string, threadId: string, actorId: string, timestamp: string) {
    await this.database.pool.query(
      `UPDATE story_comment_threads
       SET deleted_by = $3, deleted_at = $4, updated_at = $4, revision = revision + 1
       WHERE story_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [storyId, threadId, actorId, timestamp],
    );
    return this.find(storyId, threadId, true);
  }

  async restore(storyId: string, threadId: string, timestamp: string) {
    await this.database.pool.query(
      `UPDATE story_comment_threads
       SET deleted_by = NULL, deleted_at = NULL, updated_at = $3, revision = revision + 1
       WHERE story_id = $1 AND id = $2 AND deleted_at IS NOT NULL`,
      [storyId, threadId, timestamp],
    );
    return this.find(storyId, threadId);
  }
}

function threadSelect(where: string) {
  return `SELECT thread.id, thread.story_id, thread.anchor, thread.anchor_label, thread.status,
                 thread.created_by, creator.display_name AS created_by_display_name,
                 thread.created_at, thread.updated_at, thread.resolved_by,
                 resolver.display_name AS resolved_by_display_name, thread.resolved_at,
                 thread.deleted_by, deleter.display_name AS deleted_by_display_name,
                 thread.deleted_at
          FROM story_comment_threads AS thread
          JOIN users AS creator ON creator.id = thread.created_by
          LEFT JOIN users AS resolver ON resolver.id = thread.resolved_by
          LEFT JOIN users AS deleter ON deleter.id = thread.deleted_by
          ${where}`;
}

function messageSelect() {
  return `SELECT message.id, message.thread_id, message.author_user_id,
                 author.display_name AS author_display_name, message.body,
                 message.created_at, message.edited_at
          FROM story_comment_messages AS message
          JOIN users AS author ON author.id = message.author_user_id`;
}

async function insertMessage({
  client,
  id,
  threadId,
  authorId,
  body,
  timestamp,
}: InsertMessageInput) {
  await client.query(
    `INSERT INTO story_comment_messages
     (id, thread_id, author_user_id, body, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, threadId, authorId, body, timestamp],
  );
}

function mapThread(row: ThreadRow, messages: MessageRow[]): StoryCommentThread {
  return {
    id: row.id,
    storyId: row.story_id,
    anchor: row.anchor,
    anchorLabel: row.anchor_label,
    status: row.status,
    createdBy: author(row.created_by, row.created_by_display_name),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    ...(isPresent(row.resolved_by) && isPresent(row.resolved_by_display_name)
      ? { resolvedBy: author(row.resolved_by, row.resolved_by_display_name) }
      : {}),
    ...(isPresent(row.resolved_at) ? { resolvedAt: iso(row.resolved_at) } : {}),
    ...(isPresent(row.deleted_by) && isPresent(row.deleted_by_display_name)
      ? { deletedBy: author(row.deleted_by, row.deleted_by_display_name) }
      : {}),
    ...(isPresent(row.deleted_at) ? { deletedAt: iso(row.deleted_at) } : {}),
    messages: messages.map(mapMessage),
  };
}

function mapMessage(row: MessageRow): CommentMessage {
  return {
    id: row.id,
    threadId: row.thread_id,
    author: author(row.author_user_id, row.author_display_name),
    body: row.body,
    createdAt: iso(row.created_at),
    ...(isPresent(row.edited_at) ? { editedAt: iso(row.edited_at) } : {}),
  };
}

function isPresent(value: string | Date | null | undefined): value is string | Date {
  return typeof value === 'string' ? value !== '' : value instanceof Date;
}

function groupMessagesByThread(rows: MessageRow[]) {
  const messagesByThread = new Map<string, MessageRow[]>();
  for (const row of rows) {
    const messages = messagesByThread.get(row.thread_id);
    if (messages) {
      messages.push(row);
    } else {
      messagesByThread.set(row.thread_id, [row]);
    }
  }
  return messagesByThread;
}

function author(id: string, displayName: string): CommentAuthor {
  return { id, displayName };
}

function iso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
