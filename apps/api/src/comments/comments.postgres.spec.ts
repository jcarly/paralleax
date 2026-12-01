import { randomUUID } from 'node:crypto';
import type { Story } from '@paralleax/shared';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseConnection } from '../database/database.connection';
import { DatabaseMigrator } from '../database/database.migrator';
import { resetPostgresTestDatabase } from '../database/postgres-test-database';
import { StoriesRepository } from '../stories/stories.repository';
import { CommentsRepository } from './comments.repository';

const connectionString = process.env.POSTGRES_TEST_DATABASE_URL;
const describePostgres =
  connectionString !== undefined && connectionString !== '' ? describe : describe.skip;
const appConfig = new AppConfigService();
const database = new DatabaseConnection(
  Object.assign(appConfig, {
    databaseUrl: connectionString ?? appConfig.databaseUrl,
    postgresSsl: false,
  }),
);
const pool = database.pool;
const migrator = new DatabaseMigrator(database);
const stories = new StoriesRepository(database);
const comments = new CommentsRepository(database);
const ownerId = `comment-owner-${randomUUID()}`;
const storyId = `comment-story-${randomUUID()}`;

describePostgres('CommentsRepository PostgreSQL integration', () => {
  beforeAll(setupTestDatabase, 30_000);
  afterAll(async () => database.onModuleDestroy());
  it('persists a thread and replies transactionally, then cascades them with the story', async () => {
    await createThread();
    await addReply();
    await resolveAndDeleteThread();
    await restoreThread();
    await verifyStoryCascade();
  });
});

async function setupTestDatabase() {
  await resetPostgresTestDatabase(pool, migrator);
  await insertOwner();
  await stories.save(storyFixture(), ownerId);
}

async function insertOwner() {
  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, created_at)
     VALUES ($1, $2, 'test-only', 'user', now())`,
    [ownerId, `${ownerId}@example.test`],
  );
}

function storyFixture(): Story {
  const timestamp = new Date().toISOString();
  return {
    id: storyId,
    title: 'Commented story',
    createdAt: timestamp,
    updatedAt: timestamp,
    interactions: [
      {
        id: 'interaction-1',
        title: 'Arrival',
        body: 'The harbor is quiet.',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
      },
    ],
  };
}

async function createThread() {
  const created = await comments.create({
    id: 'thread-1',
    storyId,
    anchor: { kind: 'entity', targetType: 'interaction', targetId: 'interaction-1' },
    anchorLabel: 'Arrival',
    authorId: ownerId,
    messageId: 'message-1',
    body: 'Initial note',
    timestamp: '2026-08-13T09:00:00.000Z',
  });
  expect(created).toMatchObject({
    id: 'thread-1',
    status: 'open',
    messages: [{ id: 'message-1', body: 'Initial note' }],
  });
}

async function addReply() {
  const replied = await comments.addMessage({
    id: 'message-2',
    storyId,
    threadId: 'thread-1',
    authorId: ownerId,
    body: 'Follow-up',
    timestamp: '2026-08-13T09:05:00.000Z',
  });
  expect(replied?.messages.map(({ body }) => body)).toEqual(['Initial note', 'Follow-up']);
}

async function resolveAndDeleteThread() {
  await comments.updateStatus(storyId, 'thread-1', 'resolved', ownerId, '2026-08-13T09:10:00.000Z');
  const deleted = await comments.softDelete(
    storyId,
    'thread-1',
    ownerId,
    '2026-08-13T09:15:00.000Z',
  );
  expect(deleted).toMatchObject({
    id: 'thread-1',
    deletedBy: { id: ownerId },
    deletedAt: '2026-08-13T09:15:00.000Z',
    messages: [{ id: 'message-1' }, { id: 'message-2' }],
  });
  await expect(comments.list(storyId)).resolves.toEqual([]);
  await expect(comments.find(storyId, 'thread-1')).resolves.toBeUndefined();
  await expect(comments.list(storyId, true)).resolves.toHaveLength(1);
}

async function restoreThread() {
  const restored = await comments.restore(storyId, 'thread-1', '2026-08-13T09:20:00.000Z');
  expect(restored).toMatchObject({ id: 'thread-1', status: 'resolved' });
  expect(restored?.deletedAt).toBeUndefined();
}

async function verifyStoryCascade() {
  await stories.delete(storyId, ownerId);
  await expect(pool.query('SELECT id FROM story_comment_threads')).resolves.toMatchObject({
    rows: [],
  });
  await expect(pool.query('SELECT id FROM story_comment_messages')).resolves.toMatchObject({
    rows: [],
  });
}
