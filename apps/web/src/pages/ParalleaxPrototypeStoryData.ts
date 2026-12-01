export type StoryTone = 'glasshouse' | 'harbor' | 'embers' | 'blank';
export type StoryFilter = 'all' | 'recent' | 'empty';

export interface PrototypeStory {
  id: number;
  title: string;
  description: string;
  interactions: number;
  characters: number;
  updated: string;
  tone: StoryTone;
  private: boolean;
}

export const initialStories: PrototypeStory[] = [
  {
    id: 1,
    title: 'The Archive Below',
    description: 'An archivist follows a trail of erased memories beneath the old quarter.',
    interactions: 18,
    characters: 3,
    updated: '12 minutes ago',
    tone: 'glasshouse',
    private: true,
  },
  {
    id: 2,
    title: 'Harbor Signals',
    description: 'Three lighthouse keepers decode a message that arrives with every storm.',
    interactions: 31,
    characters: 5,
    updated: 'Yesterday',
    tone: 'harbor',
    private: true,
  },
  {
    id: 3,
    title: 'Ashfall',
    description: 'A city evacuation told through conflicting accounts and difficult choices.',
    interactions: 9,
    characters: 4,
    updated: '4 days ago',
    tone: 'embers',
    private: true,
  },
  {
    id: 4,
    title: 'Untitled story',
    description: 'A new story waiting for its first interaction.',
    interactions: 0,
    characters: 0,
    updated: '2 weeks ago',
    tone: 'blank',
    private: true,
  },
];
