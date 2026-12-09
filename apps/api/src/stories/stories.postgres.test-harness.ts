import { randomUUID } from 'node:crypto';
import { isNonEmptyString } from '@paralleax/shared';
import { Pool } from 'pg';
import type { DatabaseConnection } from '../database/database.connection';
import { DatabaseMigrator } from '../database/database.migrator';
import { resetPostgresTestDatabase } from '../database/postgres-test-database';
import { StoriesRepository } from './stories.repository';

type TestUsers = ReturnType<typeof createTestUserIds>;

export function createPostgresTestHarness() {
  const connectionString = process.env.POSTGRES_TEST_DATABASE_URL;
  const describePostgres = isNonEmptyString(connectionString) ? describe : describe.skip;
  const users = createTestUserIds();
  const { pool, database, migrator, repository } = createTestDatabase(connectionString);
  const storyIds: string[] = [];
  const prepare = () => preparePostgresDatabase(pool, migrator, users);
  const cleanupStories = () => removeTestStories(repository, storyIds, users.ownerId);
  const cleanup = () => removeTestUsers(pool, users);
  const registerSuite = (title: string, registerTests: () => void) => {
    registerPostgresSuite({
      describePostgres,
      title,
      prepare,
      cleanupStories,
      cleanup,
      registerTests,
    });
  };

  return { ...users, pool, database, repository, storyIds, registerSuite };
}

function createTestUserIds() {
  return {
    ownerId: 'postgres-user-' + randomUUID(),
    collaboratorId: 'postgres-collaborator-' + randomUUID(),
    adminId: 'postgres-admin-' + randomUUID(),
  };
}

function createTestDatabase(connectionString: string | undefined) {
  const pool = new Pool({ connectionString });
  const database: DatabaseConnection = {
    pool,
    async onModuleDestroy() {
      await pool.end();
    },
  };
  return {
    pool,
    database,
    migrator: new DatabaseMigrator(database),
    repository: new StoriesRepository(database),
  };
}

async function preparePostgresDatabase(pool: Pool, migrator: DatabaseMigrator, users: TestUsers) {
  // Start clean in case an interrupted migration left the schema out of sync.
  await resetPostgresTestDatabase(pool, migrator);
  await pool.query(
    [
      'INSERT INTO users (id, email, password_hash, role, created_at)',
      'VALUES',
      "  ($1, $2, 'test-only', 'user', now()),",
      "  ($3, $4, 'test-only', 'user', now()),",
      "  ($5, $6, 'test-only', 'admin', now())",
    ].join('\n'),
    [
      users.ownerId,
      users.ownerId + '@example.test',
      users.collaboratorId,
      users.collaboratorId + '@example.test',
      users.adminId,
      users.adminId + '@example.test',
    ],
  );
}

async function removeTestStories(
  repository: StoriesRepository,
  storyIds: string[],
  ownerId: string,
) {
  await Promise.all(storyIds.splice(0).map((id) => repository.delete(id, ownerId)));
}

async function removeTestUsers(pool: Pool, users: TestUsers) {
  await pool.query('DELETE FROM users WHERE id = ANY($1::text[])', [
    [users.ownerId, users.collaboratorId, users.adminId],
  ]);
  await pool.end();
}

type PostgresSuiteRegistration = {
  describePostgres: typeof describe;
  title: string;
  prepare: () => Promise<void>;
  cleanupStories: () => Promise<void>;
  cleanup: () => Promise<void>;
  registerTests: () => void;
};

function registerPostgresSuite({
  describePostgres,
  title,
  prepare,
  cleanupStories,
  cleanup,
  registerTests,
}: PostgresSuiteRegistration) {
  describePostgres(title, () => {
    beforeAll(prepare, 30_000);
    afterEach(cleanupStories);
    afterAll(cleanup);
    registerTests();
  });
}
