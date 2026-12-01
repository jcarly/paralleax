import type { Story } from '@paralleax/shared';
import { Test, type TestingModule } from '@nestjs/testing';
import { StoriesRepository } from '../stories.repository';
import { StoryEventsService } from '../story.events';
import { StoryMutationService } from './story-mutations';

const repository = {
  mutate: jest.fn<
    ReturnType<StoriesRepository['mutate']>,
    Parameters<StoriesRepository['mutate']>
  >(),
  find: jest.fn<ReturnType<StoriesRepository['find']>, Parameters<StoriesRepository['find']>>(),
};
const events = {
  publishChange: jest.fn<
    ReturnType<StoryEventsService['publishChange']>,
    Parameters<StoryEventsService['publishChange']>
  >(),
};
let moduleRef: TestingModule;
let service: StoryMutationService;

beforeEach(async () => {
  jest.clearAllMocks();
  repository.find.mockResolvedValue(undefined);
  moduleRef = await Test.createTestingModule({
    providers: [
      StoryMutationService,
      { provide: StoriesRepository, useValue: repository },
      { provide: StoryEventsService, useValue: events },
    ],
  }).compile();
  service = moduleRef.get(StoryMutationService);
});
afterEach(async () => {
  await moduleRef.close();
  jest.useRealTimers();
});

describe('StoryMutationService', () => {
  it('normalizes and versions one authorized mutation before publishing it', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-25T15:00:00.000Z'));
    repository.mutate.mockImplementation(async (_storyId, mutation) => mutation(storyFixture()));

    const updated = await service.update(
      'story-1',
      (story) => ({ ...story, id: 'foreign-id', title: 'Updated' }),
      'user-1',
      'interaction.updated',
    );

    expect(updated).toMatchObject({
      id: 'story-1',
      revision: 3,
      title: 'Updated',
      updatedAt: '2026-08-25T15:00:00.000Z',
      interactions: [{ id: 'root', position: { x: 80, y: 120 } }],
    });
    expect(repository.mutate).toHaveBeenCalledWith(
      'story-1',
      expect.any(Function),
      'user-1',
      'interaction.updated',
    );
    expect(events.publishChange).toHaveBeenCalledWith('story-1', 'updated', 3);
  });

  it('does not publish when the story cannot be mutated', async () => {
    repository.mutate.mockResolvedValue(undefined);

    await expect(service.update('missing-story', (story) => story, 'user-1')).rejects.toThrow(
      'Story not found',
    );
    expect(events.publishChange).not.toHaveBeenCalled();
  });
});

describe('StoryMutationService access errors', () => {
  it('returns forbidden for a readable Story that the actor cannot edit', async () => {
    repository.mutate.mockResolvedValue(undefined);
    repository.find.mockResolvedValue(storyFixture());

    await expect(service.update('story-1', (story) => story, 'reader-1')).rejects.toThrow(
      'Story edit access required',
    );
  });
});

function storyFixture(): Story {
  const story: Story = {
    id: 'story-1',
    revision: 2,
    title: 'Story',
    createdAt: '2026-08-25T08:00:00.000Z',
    updatedAt: '2026-08-25T08:00:00.000Z',
    interactions: [
      {
        id: 'root',
        title: 'Root',
        body: 'Start',
        position: { x: 10, y: 20 },
        triggers: [{ id: 'trigger-root', inputInteractionIds: [], conditions: [] }],
      },
    ],
  };
  delete (story.interactions[0] as Partial<Story['interactions'][number]>).position;
  return story;
}
