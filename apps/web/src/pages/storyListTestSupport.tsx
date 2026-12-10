import { cleanup, render, screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, vi } from 'vitest';
import type { QspImportReport, Story, StorySummary } from '@paralleax/shared';
import { StoryList } from './StoryList';
import { api, type AuthUser } from '../api';

export function setupStoryListTestSuite() {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    FakeEventSource.instances.length = 0;
    vi.stubGlobal('EventSource', FakeEventSource);
  });
}
export const standardUser: AuthUser = {
  id: 'user-1',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const administrator: AuthUser = {
  ...standardUser,
  id: 'admin-1',
  email: 'admin@example.com',
  role: 'admin',
};

export class FakeEventSource {
  static readonly instances: FakeEventSource[] = [];

  readonly listeners = new Map<string, Set<EventListener>>();
  closed = false;

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
    queueMicrotask(() => {
      this.emit('ready');
    });
  }

  addEventListener(type: string, listener: EventListener) {
    const listeners = this.listeners.get(type) ?? new Set<EventListener>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  close() {
    this.closed = true;
  }

  emit(type: string, data = '') {
    const event = new MessageEvent(type, { data });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}
export const stories: StorySummary[] = [
  {
    id: 'story-1',
    title: 'First story',
    createdAt: '2026-07-14T08:00:00.000Z',
    updatedAt: '2026-07-14T08:00:00.000Z',
    interactionCount: 0,
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
    capabilities: { canRead: true, canEdit: true, canManage: true, canComment: true },
    owner: { id: standardUser.id, displayName: standardUser.displayName },
  },
  {
    id: 'story-2',
    title: 'Second story',
    createdAt: '2026-07-14T08:00:00.000Z',
    updatedAt: '2026-07-14T08:00:00.000Z',
    interactionCount: 1,
    access: {
      visibility: 'authenticated',
      editPolicy: 'owner',
      commentPolicy: 'readers',
    },
    capabilities: { canRead: true, canEdit: false, canManage: false, canComment: true },
    owner: { id: 'user-2', displayName: 'Reviewer' },
  },
];

export function importedStorySummary(story: Story): StorySummary {
  return {
    id: story.id,
    title: story.title,
    interactionCount: story.interactions.length,
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
    capabilities: { canRead: true, canEdit: true, canManage: true, canComment: true },
    createdAt: story.createdAt,
    updatedAt: story.updatedAt,
  };
}

export function importedStoryFixture({
  id,
  title,
  interactionId,
  interactionTitle,
  body,
  date,
}: {
  id: string;
  title: string;
  interactionId: string;
  interactionTitle: string;
  body: string;
  date: string;
}): Story {
  return {
    id,
    title,
    createdAt: date,
    updatedAt: date,
    interactions: [
      {
        id: interactionId,
        title: interactionTitle,
        body,
        position: { x: 80, y: 120 },
        triggers: [{ id: `trigger-${interactionId}`, inputInteractionIds: [], conditions: [] }],
      },
    ],
  };
}

export function qspImportReport(overrides: Partial<QspImportReport> = {}): QspImportReport {
  return {
    format: 'qsp',
    warningCount: 0,
    errorCount: 0,
    sourceFileCount: 1,
    locationCount: 1,
    actionCount: 0,
    interactionCount: 1,
    convertedStatementCount: 0,
    approximatedStatementCount: 0,
    unsupportedStatementCount: 0,
    coverage: [],
    issues: [],
    ...overrides,
  };
}

export function renderEmptyStoryList(user: AuthUser = standardUser) {
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  render(
    <MemoryRouter>
      <StoryList user={user} />
    </MemoryRouter>,
  );
}

export async function openEmptyStoryImport(
  user: UserEvent,
  format: 'choicescript' | 'qsp' = 'choicescript',
  storyUser: AuthUser = standardUser,
) {
  renderEmptyStoryList(storyUser);
  await screen.findByRole('heading', { name: 'No stories found' });
  await user.click(screen.getByRole('button', { name: 'Import a story' }));
  if (format === 'qsp') {
    await screen.findByLabelText('Source format');
    await user.selectOptions(screen.getByLabelText('Source format'), 'qsp');
    return screen.getByLabelText('QSP game or location files');
  }
  return screen.findByLabelText('ChoiceScript scene files');
}

export function filterStorySummaries(options?: { query?: string; filter?: string }) {
  const items = structuredClone(stories)
    .filter((story) =>
      story.title.toLocaleLowerCase().includes(options?.query?.toLocaleLowerCase() ?? ''),
    )
    .filter((story) => {
      if (options?.filter === 'editable') {
        return story.capabilities?.canEdit === true;
      }
      if (options?.filter === 'commentable') {
        return story.capabilities?.canComment === true;
      }
      if (options?.filter === 'owned') {
        return story.owner?.id === standardUser.id;
      }
      return true;
    });
  return storyPage(items);
}

export function storyWithOpeningPath(): Story {
  return {
    id: 'story-3',
    title: 'New story',
    createdAt: '2026-07-14T08:00:00.000Z',
    updatedAt: '2026-07-14T08:00:00.000Z',
    interactions: [
      {
        id: 'story-3-root',
        title: 'Start',
        body: '',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'story-3-root-trigger', inputInteractionIds: [], conditions: [] }],
      },
      {
        id: 'story-3-child',
        title: 'New interaction',
        body: '',
        position: { x: 80, y: 252 },
        triggers: [
          {
            id: 'story-3-child-trigger',
            inputInteractionIds: ['story-3-root'],
            conditions: [],
          },
        ],
      },
    ],
  };
}

export function mockCleanChoiceScriptImport(story: Story) {
  vi.mocked(api.importChoiceScript).mockResolvedValue({
    status: 'imported',
    importId: '00000000-0000-4000-8000-000000000002',
    story: importedStorySummary(story),
    report: {
      format: 'choicescript',
      warningCount: 0,
      errorCount: 0,
      sourceFileCount: 2,
      sceneCount: 2,
      interactionCount: 1,
      convertedCommandCount: 2,
      approximatedCommandCount: 0,
      ignoredCommandCount: 0,
      issues: [],
    },
  });
}

export function mockQspConfirmationAndImport(story: Story) {
  const report = qspImportReport({
    warningCount: 101,
    sourceFileCount: 1,
    locationCount: 1,
    interactionCount: 1,
    convertedStatementCount: 1,
    approximatedStatementCount: 1,
    coverage: [
      { feature: 'locations' as const, support: 'supported' as const, occurrences: 1 },
      { feature: 'variables' as const, support: 'partial' as const, occurrences: 0 },
    ],
  });
  vi.mocked(api.importQsp)
    .mockResolvedValueOnce({
      status: 'confirmation_required',
      importId: '00000000-0000-4000-8000-000000000003',
      report,
    })
    .mockResolvedValueOnce({
      status: 'imported',
      importId: '00000000-0000-4000-8000-000000000004',
      story: importedStorySummary(story),
      report,
    });
}
export function storyPage(
  items: StorySummary[],
  overrides: Partial<{
    page: number;
    pageSize: number;
    totalCount: number;
    hasMore: boolean;
  }> = {},
) {
  return {
    items,
    page: 1,
    pageSize: 24,
    totalCount: items.length,
    hasMore: false,
    ...overrides,
  };
}
