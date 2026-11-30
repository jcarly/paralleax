
import type { DatabaseConnection } from '../database/database.connection';
import { Pool } from 'pg';
import { StoriesRepository } from './stories.repository';

export type MockQueryResult = { rows?: Array<Record<string, unknown>>; rowCount?: number | null };

export type QueryMock = jest.Mock<Promise<MockQueryResult>, [sql: string, values?: unknown[]]>;

export type ClientMock = { query: QueryMock; release: jest.Mock<void, []> };

export const mockQuery: QueryMock = jest.fn<Promise<MockQueryResult>, [string, unknown[]?]>();

export const mockClientQuery: QueryMock = jest.fn<Promise<MockQueryResult>, [string, unknown[]?]>();

export const mockRelease: jest.Mock<void, []> = jest.fn<void, []>();

export const mockConnect: jest.Mock<Promise<ClientMock>, []> = jest.fn<Promise<ClientMock>, []>();

export const ownerId = 'user-1';

export const pool = new Proxy(new Pool(), {
  get(target, property) {
    if (property === 'query') {
      return mockQuery;
    }
    if (property === 'connect') {
      return mockConnect;
    }
    const value: unknown = Reflect.get(target, property);
    if (typeof value !== 'function') {
      return value;
    }
    return (...args: unknown[]) => {
      const result: unknown = Reflect.apply(value, target, args);
      return result;
    };
  },
});

export const database: DatabaseConnection = {
  pool,
  async onModuleDestroy() {
    await pool.end();
  },
};

export function repository() {
  return new StoriesRepository(database);
}

export function resetRepositoryMocks() {
  jest.clearAllMocks();
  mockConnect.mockResolvedValue({ query: mockClientQuery, release: mockRelease });
}
