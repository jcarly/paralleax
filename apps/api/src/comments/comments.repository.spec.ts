import { DatabaseConnection } from '../database/database.connection';
import type { StoryCommentThread } from '@paralleax/shared';
import { Test } from '@nestjs/testing';
import { CommentsRepository } from './comments.repository';

type MockQueryResult = { rows: unknown[]; rowCount: number | null };
type QueryMock = jest.Mock<Promise<MockQueryResult>, [sql: string, values?: unknown[]]>;

async function createRepository(query: QueryMock) {
  const moduleRef = await Test.createTestingModule({
    providers: [CommentsRepository, { provide: DatabaseConnection, useValue: { pool: { query } } }],
  }).compile();
  return { moduleRef, repository: moduleRef.get(CommentsRepository) };
}

describe('CommentsRepository', () => {
  it('groups ordered messages by thread in one list projection', async () => {
    const query: QueryMock = jest
      .fn<Promise<MockQueryResult>, [string, unknown[]?]>()
      .mockResolvedValueOnce({
        rows: [
          threadRow('thread-new', '2026-08-25T10:00:00.000Z'),
          {
            ...threadRow('thread-empty', '2026-08-25T09:00:00.000Z'),
            resolved_by: '',
            resolved_by_display_name: '',
            resolved_at: '',
            deleted_by: '',
            deleted_by_display_name: '',
            deleted_at: '',
          },
          threadRow('thread-old', '2026-08-25T08:00:00.000Z'),
        ],
        rowCount: 3,
      })
      .mockResolvedValueOnce({
        rows: [
          {
            ...messageRow('new-1', 'thread-new', '2026-08-25T07:00:00.000Z'),
            edited_at: '',
          },
          messageRow('old-1', 'thread-old', '2026-08-25T07:30:00.000Z'),
          messageRow('new-2', 'thread-new', '2026-08-25T08:00:00.000Z'),
        ],
        rowCount: 3,
      });
    const { moduleRef, repository } = await createRepository(query);

    const threads = await repository.list('story-1');

    expect(threads.map(({ id }) => id)).toEqual(['thread-new', 'thread-empty', 'thread-old']);
    expectThreadMessageIds(threads);
    expectThreadMetadataAbsent(threads[0]);
    expect(threads[0].messages[0]).not.toHaveProperty('editedAt');
    expect(threads[0].createdBy).toEqual({ id: 'user-1', displayName: 'Author' });
    expect(threads[0].createdBy).not.toHaveProperty('email');
    expectThreadMetadataAbsent(threads[1]);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[0]).not.toContain('creator.email');
    expect(query.mock.calls[1]?.[0]).not.toContain('author.email');
    expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('message.thread_id = ANY'), [
      ['thread-new', 'thread-empty', 'thread-old'],
    ]);
    await moduleRef.close();
  });
});

describe('CommentsRepository with no threads', () => {
  it('does not query messages when the story has no comment threads', async () => {
    const query: QueryMock = jest
      .fn<Promise<MockQueryResult>, [string, unknown[]?]>()
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const { moduleRef, repository } = await createRepository(query);

    await expect(repository.list('story-1')).resolves.toEqual([]);
    expect(query).toHaveBeenCalledTimes(1);
    await moduleRef.close();
  });
});

function threadRow(id: string, updatedAt: string) {
  return {
    id,
    story_id: 'story-1',
    anchor: { kind: 'canvas' as const, position: { x: 10, y: 20 } },
    anchor_label: 'Story graph',
    status: 'open' as const,
    created_by: 'user-1',
    created_by_display_name: 'Author',
    created_at: '2026-08-25T07:00:00.000Z',
    updated_at: updatedAt,
    resolved_by: null,
    resolved_by_display_name: null,
    resolved_at: null,
  };
}

function messageRow(id: string, threadId: string, createdAt: string) {
  return {
    id,
    thread_id: threadId,
    author_user_id: 'user-1',
    author_display_name: 'Author',
    body: id,
    created_at: createdAt,
    edited_at: null,
  };
}

function expectThreadMetadataAbsent(thread: StoryCommentThread) {
  expect(thread).not.toHaveProperty('resolvedBy');
  expect(thread).not.toHaveProperty('resolvedAt');
  expect(thread).not.toHaveProperty('deletedBy');
  expect(thread).not.toHaveProperty('deletedAt');
}

function expectThreadMessageIds(threads: StoryCommentThread[]) {
  expect(threads[0].messages.map(({ id }) => id)).toEqual(['new-1', 'new-2']);
  expect(threads[1].messages).toEqual([]);
  expect(threads[2].messages.map(({ id }) => id)).toEqual(['old-1']);
}
