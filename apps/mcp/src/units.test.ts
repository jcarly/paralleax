import { join } from 'node:path';
import { expect, it } from 'vitest';
import { apiUrlFromEnvironment, proxyBasicAuthFromEnvironment, sessionFilePath } from './config.js';
import { createToolLogger } from './logger.js';
import { apiError, connectPerTest, stubFetch } from './test/fake-api.js';

const connect = connectPerTest();
const storyId = '44444444-4444-4444-8444-444444444444';
const base = `/stories/${storyId}`;

it('resolves the API URL and session file from the environment', () => {
  expect(apiUrlFromEnvironment({}).href).toBe('http://localhost:3000/api');
  expect(apiUrlFromEnvironment({ PARALLEAX_API_URL: 'https://p.example/api' }).host).toBe(
    'p.example',
  );
  expect(sessionFilePath({ PARALLEAX_MCP_SESSION_FILE: '/tmp/s.json' })).toBe('/tmp/s.json');
  expect(sessionFilePath({ XDG_CONFIG_HOME: '/cfg' })).toBe(
    join('/cfg', 'paralleax-mcp', 'session.json'),
  );
  expect(sessionFilePath({})).toMatch(/\.config[/\\]paralleax-mcp[/\\]session\.json$/);
});

it('binds optional proxy Basic credentials to the configured API origin', () => {
  expect(proxyBasicAuthFromEnvironment({})).toBeUndefined();
  expect(
    proxyBasicAuthFromEnvironment({
      PARALLEAX_API_URL: 'https://staging.example/api',
      PARALLEAX_PROXY_BASIC_USER: 'staging',
      PARALLEAX_PROXY_BASIC_PASSWORD: 'synthetic',
    }),
  ).toEqual({ origin: 'https://staging.example', username: 'staging', password: 'synthetic' });
  expect(() => proxyBasicAuthFromEnvironment({ PARALLEAX_PROXY_BASIC_USER: 'staging' })).toThrow(
    /must both be set/,
  );
  expect(() =>
    proxyBasicAuthFromEnvironment({
      PARALLEAX_PROXY_BASIC_USER: 'staging:admin',
      PARALLEAX_PROXY_BASIC_PASSWORD: 'synthetic',
    }),
  ).toThrow(/invalid characters/);
});

it('sends proxy Basic Auth and the Paralleax session cookie together to the staging API origin', async () => {
  const api = stubFetch({ 'GET /stories': { body: { stories: [], nextCursor: null } } });
  const { call, close } = await connect(api.fetchImpl, {
    proxyBasicAuth: {
      origin: 'http://localhost:3000',
      username: 'staging',
      password: 'synthetic',
    },
  });
  try {
    await call('list_stories', {});
    expect(api.requests[0]?.headers).toMatchObject({
      authorization: `Basic ${Buffer.from('staging:synthetic').toString('base64')}`,
    });
    expect(api.requests[0]?.headers.cookie).toContain('paralleax_session=');
  } finally {
    await close();
  }
});

it('writes one JSON line per tool call', () => {
  const lines: string[] = [];
  createToolLogger((line) => lines.push(line)).log({ tool: 't', outcome: 'ok', durationMs: 3 });
  expect(lines[0]).toMatch(/^\{"at":".+","tool":"t","outcome":"ok","durationMs":3\}\n$/);
});

it('reads structure without context and tolerates missing content entries', async () => {
  const meta = { revision: 1, hasMore: true };
  const api = stubFetch({
    [`GET ${base}/editor`]: {
      body: {
        id: storyId,
        title: 'S',
        revision: 1,
        interactionCount: 1,
        triggerCount: 1,
        contextCounts: {},
      },
    },
    [`GET ${base}/editor/interactions`]: {
      body: { ...meta, interactions: [{ id: 'a', title: 'A', position: { x: 0, y: 0 } }] },
    },
    [`GET ${base}/editor/content/interactions`]: { body: { ...meta, interactions: [] } },
    [`GET ${base}/editor/triggers`]: {
      body: { ...meta, triggers: [{ id: 't', inputInteractionIds: [], outputInteractionId: 'a' }] },
    },
    [`GET ${base}/editor/content/triggers`]: { body: { ...meta, triggers: [] } },
  });
  const { call } = await connect(api.fetchImpl);
  const result = await call('get_story_structure', { storyId, includeContext: false, page: 2 });
  expect(result.data).toMatchObject({
    story: { canEdit: false },
    interactions: [{ id: 'a', bodyLength: 0, locationId: null }],
    triggers: [{ id: 't', conditionGroups: [], timerSeconds: null }],
    hasMoreInteractions: true,
    consistentRevision: true,
  });
  expect(result.data).not.toHaveProperty('context');
  expect(api.requests.some(({ path }) => path.endsWith('/context'))).toBe(false);
});

it('maps unknown API error bodies to their HTTP status', async () => {
  const api = stubFetch({ 'GET /stories': { status: 500, body: 'oops' } });
  const forbidden = stubFetch({ 'GET /stories': apiError(403, 'STORY_ACCESS_DENIED') });
  const first = await connect(api.fetchImpl);
  expect((await first.call('list_stories', {})).data).toMatchObject({
    error: { code: 'HTTP_500', message: 'Request failed' },
  });
  const second = await connect(forbidden.fetchImpl);
  expect((await second.call('list_stories', {})).data).toMatchObject({
    error: { hint: expect.stringContaining('cannot') as unknown },
  });
});

const emptyPages = { revision: 1, hasMore: false };

/** The routes of a story with no interactions and one page of context. */
function contextRoutes(context: object) {
  return {
    [`GET ${base}/editor`]: {
      body: {
        id: storyId,
        title: 'S',
        revision: 1,
        interactionCount: 0,
        triggerCount: 0,
        contextCounts: {},
      },
    },
    [`GET ${base}/editor/interactions`]: { body: { ...emptyPages, interactions: [] } },
    [`GET ${base}/editor/content/interactions`]: { body: { ...emptyPages, interactions: [] } },
    [`GET ${base}/editor/triggers`]: { body: { ...emptyPages, triggers: [] } },
    [`GET ${base}/editor/content/triggers`]: { body: { ...emptyPages, triggers: [] } },
    [`GET ${base}/editor/context`]: { body: context },
  };
}

it('reads every stat assignment of the context, page by page, and flags a next page', async () => {
  const assignment = (id: string, ownerType: string, ownerId?: string) => ({
    id,
    statDefinitionId: 'definition',
    ownerType,
    ...(ownerId === undefined ? {} : { ownerId }),
    initialValue: 100,
  });
  const api = stubFetch(
    contextRoutes({
      ...emptyPages,
      hasMore: true,
      locations: [],
      characters: [],
      itemDefinitions: [],
      statDefinitions: [
        { id: 'definition', name: 'Reserve', valueType: 'number', changePerHour: -1 },
      ],
      statAssignments: [
        assignment('a1', 'story'),
        assignment('a2', 'character', 'c1'),
        assignment('a3', 'itemDefinition', 'i1'),
      ],
    }),
  );
  const { call } = await connect(api.fetchImpl);

  const result = await call('get_story_structure', { storyId, contextPage: 3 });

  expect(result.data).toMatchObject({
    context: {
      page: 3,
      hasMore: true,
      statDefinitions: [
        { id: 'definition', name: 'Reserve', valueType: 'number', changePerHour: -1 },
      ],
      statAssignments: [
        { id: 'a1', ownerType: 'story', initialValue: 100 },
        { id: 'a2', ownerType: 'character', ownerId: 'c1' },
        { id: 'a3', ownerType: 'itemDefinition', ownerId: 'i1' },
      ],
    },
  });
  expect(api.requests.find(({ path }) => path.endsWith('/editor/context'))?.query).toMatchObject({
    page: '3',
  });
});

it('fails with a contract error when the context response omits the stat assignments', async () => {
  const api = stubFetch(
    contextRoutes({
      ...emptyPages,
      locations: [],
      characters: [],
      itemDefinitions: [],
      statDefinitions: [],
    }),
  );
  const { call } = await connect(api.fetchImpl);

  const result = await call('get_story_structure', { storyId });

  expect(result.isError).toBe(true);
  expect(result.data).toMatchObject({ error: { code: 'API_CONTRACT_MISMATCH' } });
  expect(result.data).not.toHaveProperty('context');
});
