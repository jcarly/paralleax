import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { PrototypeStory, StoryFilter } from './ParalleaxPrototypeStoryData';

export function filterPrototypeStories({
  stories,
  query,
  filter,
  sort,
}: {
  stories: PrototypeStory[];
  query: string;
  filter: StoryFilter;
  sort: 'updated' | 'title';
}) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = stories.filter((story) => {
    if (filter === 'recent' && !['12 minutes ago', 'Yesterday'].includes(story.updated)) {
      return false;
    }
    if (filter === 'empty' && story.interactions !== 0) {
      return false;
    }
    return `${story.title} ${story.description}`.toLocaleLowerCase().includes(normalizedQuery);
  });
  return filtered.sort((left, right) =>
    sort === 'title' ? left.title.localeCompare(right.title) : left.id - right.id,
  );
}

export function submitPrototypeStory(
  event: FormEvent,
  options: {
    newTitle: string;
    setStories: Dispatch<SetStateAction<PrototypeStory[]>>;
    setNewTitle: Dispatch<SetStateAction<string>>;
    setCreating: Dispatch<SetStateAction<boolean>>;
    setFilter: Dispatch<SetStateAction<StoryFilter>>;
  },
) {
  event.preventDefault();
  const title = options.newTitle.trim();
  if (!title) {
    return;
  }
  options.setStories((current) => [
    {
      id: Math.max(...current.map(({ id }) => id), 0) + 1,
      title,
      description: 'A new story waiting for its first interaction.',
      interactions: 0,
      characters: 0,
      updated: 'Just now',
      tone: 'blank',
      private: true,
    },
    ...current,
  ]);
  options.setNewTitle('');
  options.setCreating(false);
  options.setFilter('all');
}
