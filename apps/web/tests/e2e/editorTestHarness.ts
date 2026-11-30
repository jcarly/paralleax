import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { z } from 'zod';
import type {
  PaginatedResult,
  Story,
  StoryGraphPositionUpdates,
  StoryRuntimeSliceRequest,
} from '@paralleax/shared';
import {
  storyProjectionBootstrap,
  storyProjectionContextPage,
  storyProjectionInteractionContentPage,
  storyProjectionInteractionPage,
  storyProjectionRuntimeSlice,
  storyProjectionTriggerContentPage,
  storyProjectionTriggerPage,
} from '../../src/test/storyProjectionFixtures';
import type { AuthUser } from '../../src/api';

export const testAuthor: AuthUser = {
  id: 'user-1',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const runtimeSliceRequestSchema = z
  .object({
    currentInteractionId: z.string().nullable().optional(),
    interactionIds: z.array(z.string()).optional(),
    includeOptions: z.boolean().optional(),
    page: z.number().optional(),
    pageSize: z.number().optional(),
  })
  .strict();

const graphPositionUpdatesSchema = z.object({
  interactionUpdates: z.array(
    z.object({
      interactionId: z.string(),
      position: z.object({ x: z.number(), y: z.number() }),
    }),
  ),
  triggerUpdates: z.array(
    z.object({
      interactionId: z.string(),
      triggerIds: z.array(z.string()),
      position: z.object({ x: z.number(), y: z.number() }),
    }),
  ),
});

export async function mockAuthenticatedUser(page: Page, user: AuthUser = testAuthor) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: user }));
}

export async function mockAuthenticatedLibrary(page: Page) {
  await mockAuthenticatedUser(page);
  await page.route(/\/api\/stories(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: paginated([
        {
          id: story.id,
          title: story.title,
          interactionCount: story.interactions.length,
          access: story.access,
          capabilities: story.capabilities,
          owner: { id: 'user-1', displayName: 'Author' },
          createdAt: story.createdAt,
          updatedAt: story.updatedAt,
        },
      ]),
    }),
  );
}

export const story: Story = {
  id: 'story-1',
  title: 'Test story',
  access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
  capabilities: {
    canRead: true,
    canEdit: true,
    canManage: true,
    canComment: false,
  },
  createdAt: '2026-07-14T08:00:00.000Z',
  updatedAt: '2026-07-14T08:00:00.000Z',
  interactions: [
    {
      id: 'interaction-1',
      title: 'Original title',
      body: 'Original content',
      position: { x: 120, y: 140 },
      triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
    },
  ],
};

export function cloneStory() {
  return structuredClone(story);
}

export function storyWithOpeningPath(): Story {
  return {
    ...cloneStory(),
    title: 'New story',
    interactions: [
      {
        id: 'interaction-root',
        title: 'Start',
        body: '',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'trigger-root', inputInteractionIds: [], conditions: [] }],
      },
      {
        id: 'interaction-child',
        title: 'New interaction',
        body: '',
        position: { x: 80, y: 252 },
        triggers: [
          {
            id: 'trigger-child',
            inputInteractionIds: ['interaction-root'],
            conditions: [],
          },
        ],
      },
    ],
  };
}

export function storyWithConditionCandidate(): Story {
  const next = cloneStory();
  next.interactions.push({
    id: 'interaction-2',
    title: 'Visited scene',
    body: 'A previous scene.',
    position: { x: 120, y: 300 },
    triggers: [{ id: 'trigger-2', inputInteractionIds: ['interaction-1'], conditions: [] }],
  });
  return next;
}

export function storyWithHorizontalLink(): Story {
  const next = cloneStory();
  next.interactions.push({
    id: 'interaction-2',
    title: 'Linked scene',
    body: 'A scene connected through a trigger.',
    position: { x: 680, y: 140 },
    triggers: [{ id: 'trigger-2', inputInteractionIds: ['interaction-1'], conditions: [] }],
  });
  return next;
}

/**
 * Reads the graph viewport transform once the initial fit has been applied. Reading it right
 * after navigation can return the identity transform on a slow runner, before the fit moves it.
 */
export async function readSettledViewportTransform(page: Page, viewport: Locator): Promise<string> {
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  const read = () => viewport.evaluate((element) => getComputedStyle(element).transform);
  let previous = await read();
  await expect
    .poll(
      async () => {
        const current = await read();
        const settled = current === previous;
        previous = current;
        return settled;
      },
      { intervals: [200] },
    )
    .toBe(true);
  return previous;
}

export async function getEdgeEndDirection(page: Page, edgeId: string) {
  return page
    .locator(`[data-id="${edgeId}"] .react-flow__edge-path`)
    .evaluate((element: SVGPathElement) => {
      const length = element.getTotalLength();
      const before = element.getPointAtLength(Math.max(0, length - 8));
      const end = element.getPointAtLength(length);
      return { dx: end.x - before.x, dy: end.y - before.y };
    });
}

type StorySource = Story | (() => Story);

export interface MockEditorResponseMetric {
  path: string;
  payloadBytes: number;
}

export async function mockStory(
  page: Page,
  initialStory: StorySource = cloneStory(),
  onEditorResponse?: (metric: MockEditorResponseMetric) => void,
) {
  await page.route('**/api/stories/story-1/editor**', async (route) => {
    const current = resolveStory(initialStory);
    const url = new URL(route.request().url());
    const { page: pageNumber, pageSize } = pageRequest(url);
    const response = storyEditorProjection(current, url.pathname, pageNumber, pageSize);
    const payload = structuredClone(response);
    onEditorResponse?.({
      path: url.pathname,
      payloadBytes: new TextEncoder().encode(JSON.stringify(payload)).byteLength,
    });
    await route.fulfill({ json: payload });
  });
  await page.route('**/api/stories/story-1', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: structuredClone(resolveStory(initialStory)) });
      return;
    }

    await route.fallback();
  });
}

type StoryEditorProjection = (story: Story, page: number, pageSize: number) => unknown;

const storyEditorProjections: Partial<Record<string, StoryEditorProjection>> = {
  '/editor/context': (current, page, pageSize) =>
    storyProjectionContextPage(current, page, pageSize),
  '/editor/interactions': (current, page, pageSize) =>
    storyProjectionInteractionPage(current, page, pageSize),
  '/editor/triggers': (current, page, pageSize) =>
    storyProjectionTriggerPage(current, page, pageSize),
  '/editor/content/interactions': (current, page, pageSize) =>
    storyProjectionInteractionContentPage(current, page, pageSize),
  '/editor/content/triggers': (current, page, pageSize) =>
    storyProjectionTriggerContentPage(current, page, pageSize),
};

function storyEditorProjection(current: Story, path: string, page: number, pageSize: number) {
  const suffix = Object.keys(storyEditorProjections).find((candidate) => path.endsWith(candidate));
  return (
    storyEditorProjections[suffix ?? '']?.(current, page, pageSize) ??
    storyProjectionBootstrap(current)
  );
}

export async function mockRuntimeStory(
  page: Page,
  initialStory: StorySource,
  options: {
    bootstrapFailure?: () => { status: number; message: string } | undefined;
  } = {},
) {
  await page.route('**/api/stories/story-1/runtime**', (route) =>
    fulfillRuntimeStoryRequest(route, initialStory, options),
  );
}

async function fulfillRuntimeStoryRequest(
  route: Route,
  initialStory: StorySource,
  options: { bootstrapFailure?: () => { status: number; message: string } | undefined },
) {
  const current = resolveStory(initialStory);
  const url = new URL(route.request().url());
  if (await fulfillRuntimeContextRequest(route, current, url)) {
    return;
  }
  if (await fulfillRuntimeSliceRequest(route, current, url)) {
    return;
  }
  await fulfillRuntimeBootstrapRequest(route, current, options);
}

async function fulfillRuntimeContextRequest(route: Route, current: Story, url: URL) {
  if (!url.pathname.endsWith('/runtime/context')) {
    return false;
  }
  const { page: pageNumber, pageSize } = pageRequest(url);
  await route.fulfill({
    json: structuredClone(storyProjectionContextPage(current, pageNumber, pageSize, false)),
  });
  return true;
}

async function fulfillRuntimeSliceRequest(route: Route, current: Story, url: URL) {
  if (!url.pathname.endsWith('/runtime/slice')) {
    return false;
  }
  const request: Partial<StoryRuntimeSliceRequest> = runtimeSliceRequestSchema.parse(
    route.request().postDataJSON(),
  );
  await route.fulfill({ json: structuredClone(storyProjectionRuntimeSlice(current, request)) });
  return true;
}

async function fulfillRuntimeBootstrapRequest(
  route: Route,
  current: Story,
  options: { bootstrapFailure?: () => { status: number; message: string } | undefined },
) {
  const bootstrapFailure = options.bootstrapFailure?.();
  if (bootstrapFailure) {
    await route.fulfill({
      status: bootstrapFailure.status,
      json: { message: bootstrapFailure.message },
    });
    return;
  }
  await route.fulfill({ json: structuredClone(storyProjectionBootstrap(current, false)) });
}

export function paginated<T>(items: T[], page = 1, pageSize = 24): PaginatedResult<T> {
  const offset = (page - 1) * pageSize;
  return {
    items: items.slice(offset, offset + pageSize),
    page,
    pageSize,
    totalCount: items.length,
    hasMore: page * pageSize < items.length,
  };
}

export async function mockGraphPositionUpdates(
  page: Page,
  onUpdate: (updates: StoryGraphPositionUpdates) => void | Promise<void> = () => {},
) {
  await page.route('**/api/stories/story-1/graph/positions', async (route) => {
    const updates = graphPositionUpdatesSchema.parse(route.request().postDataJSON());
    await onUpdate(updates);
    await route.fulfill({
      json: {
        revision: 2,
        updatedAt: '2026-07-14T08:01:00.000Z',
      },
    });
  });
}

export async function mockEditorBackgroundRequests(page: Page) {
  await page.addInitScript(() => {
    class TestEventSource {
      readonly listeners = new Map<string, Array<() => void>>();
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;

      constructor(readonly url: string) {
        const testWindow = window as typeof window & { storyEvents?: TestEventSource[] };
        testWindow.storyEvents = [...(testWindow.storyEvents ?? []), this];
        setTimeout(() => this.onopen?.(), 0);
      }

      addEventListener(type: string, listener: () => void) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
      }

      emit(type: string) {
        this.listeners.get(type)?.forEach((listener) => {
          listener();
        });
      }

      close() {}
    }

    Object.defineProperty(window, 'EventSource', { configurable: true, value: TestEventSource });
  });
  await page.route('**/api/stories/story-1/comment-threads', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/stories/story-1/history', (route) =>
    route.fulfill({ json: { entries: [], canUndo: false, canRedo: false } }),
  );
  await mockGraphPositionUpdates(page);
}

export async function prepareEditorPage(
  page: Page,
  initialStory: StorySource = cloneStory(),
  onEditorResponse?: (metric: MockEditorResponseMetric) => void,
) {
  await mockAuthenticatedUser(page);
  await mockEditorBackgroundRequests(page);
  await mockStory(page, initialStory, onEditorResponse);
}

export async function openInteractionTitleEditor(page: Page, title: string) {
  await page.getByRole('button', { name: `Title: ${title}`, exact: true }).click();
  return page.getByLabel('Title', { exact: true });
}

export async function openInteractionBodyEditor(page: Page) {
  await page.locator('.interaction-content-preview').click();
  return page.getByRole('textbox', { name: 'Content', exact: true });
}

function resolveStory(source: StorySource): Story {
  return typeof source === 'function' ? source() : source;
}

function pageRequest(url: URL): { page: number; pageSize: number } {
  return {
    page: positiveNumber(url.searchParams.get('page'), 1),
    pageSize: positiveNumber(url.searchParams.get('pageSize'), 100),
  };
}

function positiveNumber(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
