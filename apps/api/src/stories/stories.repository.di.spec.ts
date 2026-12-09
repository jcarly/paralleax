import { Test } from '@nestjs/testing';
import { DatabaseConnection } from '../database/database.connection';
import { StoriesRepository } from './stories.repository';
import { database, mockQuery, ownerId } from './stories.repository.test-db';

it('injects the database connection when Nest creates the repository', async () => {
  mockQuery.mockResolvedValue({ rows: [] });
  const module = await Test.createTestingModule({
    providers: [
      StoriesRepository,
      {
        provide: DatabaseConnection,
        useValue: database,
      },
    ],
  }).compile();

  try {
    await module.get(StoriesRepository).list(ownerId);
    expect(mockQuery).toHaveBeenCalled();
  } finally {
    await module.close();
  }
});
