import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import { defaultStoryAccess, type Story } from '@paralleax/shared';
import { DatabaseMigrator } from '../database/database.migrator';
import {
  insertPostgresTestUsers,
  itWithPostgres,
  postgresTestDatabaseUrl,
  resetPostgresTestDatabase,
  sharedPostgresTestConnection,
  truncatePostgresTestTables,
} from '../database/postgres-test-database';
import { StoriesRepository } from './stories.repository';
import { parseResponse, required } from './test/api-json';
import {
  apiRequests,
  startStoriesApi,
  storiesApiTestUsers,
  type ApiHttpServer,
  type StoriesApi,
} from './test/stories-api';

// These hooks make persistence-dependent stories API suites skip together when PostgreSQL is absent.
export const it = itWithPostgres;
export const pool = new Pool({ connectionString: postgresTestDatabaseUrl });
const database = sharedPostgresTestConnection(pool);
export let api: StoriesApi;
export let app: INestApplication;
export let httpServer: ApiHttpServer;
export const { getApi, postApi, patchApi, deleteApi } = apiRequests(() => httpServer);

beforeAll(() => resetPostgresTestDatabase(pool, new DatabaseMigrator(database)), 30_000);
beforeEach(async () => {
  await truncatePostgresTestTables(pool);
  await insertPostgresTestUsers(pool, storiesApiTestUsers);
  api = await startStoriesApi({ database });
  ({ app, httpServer } = api);
});
afterEach(() => api.close());
afterAll(() => pool.end());

export async function createStory(title = 'Test story'): Promise<Story> {
  const now = new Date().toISOString();
  const story: Story = {
    id: randomUUID(),
    revision: 1,
    title,
    startDateTime: now.slice(0, 16),
    locations: [],
    characters: [],
    interactions: [],
    access: { ...defaultStoryAccess },
    createdAt: now,
    updatedAt: now,
  };
  // Most endpoint tests need an empty graph fixture; the POST contract is tested separately.
  await app.get(StoriesRepository).save(story, 'test-user');
  return story;
}
export async function createInteraction(
  storyId: string,
  input: Record<string, unknown> = {},
): Promise<Story> {
  await postApi(`/api/stories/${storyId}/interactions`, input, 201);
  const response = await getApi(`/api/stories/${storyId}`, 200);
  parseResponse(response);
  const story = await app.get(StoriesRepository).find(storyId, 'test-user');
  return required(story, `Story ${storyId} was not persisted.`);
}
