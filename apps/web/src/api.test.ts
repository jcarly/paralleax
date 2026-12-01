import { expect, it, vi } from 'vitest';
import { ApiError, api } from './api';
import {
  assertApiCallSequence,
  createApiFetchMock,
  jsonResponse,
  type ApiCallExpectation,
} from './test/apiTestSupport';

const fetchMock = createApiFetchMock();
const validAuthUser = {
  id: 'user-1',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const authCalls = [
  {
    request: () => api.me(),
    path: '/api/auth/me',
    response: jsonResponse(validAuthUser),
  },
  {
    request: () => api.register('author@example.com', 'secret-password', 'Author'),
    path: '/api/auth/register',
    init: {
      method: 'POST',
      body: JSON.stringify({
        email: 'author@example.com',
        password: 'secret-password',
        displayName: 'Author',
      }),
    },
    response: jsonResponse({ email: 'author@example.com', verificationRequired: true }),
  },
  {
    request: () => api.updateCurrentUser('Renamed Author'),
    path: '/api/auth/me',
    init: { method: 'PATCH', body: JSON.stringify({ displayName: 'Renamed Author' }) },
    response: jsonResponse({ ...validAuthUser, displayName: 'Renamed Author' }),
  },
  {
    request: () => api.verifyEmail('verification-token-value-that-is-long-enough'),
    path: '/api/auth/verify-email',
    init: {
      method: 'POST',
      body: JSON.stringify({ token: 'verification-token-value-that-is-long-enough' }),
    },
    response: jsonResponse(validAuthUser),
  },
  {
    request: () => api.requestPasswordReset('author@example.com'),
    path: '/api/auth/password-reset',
    init: { method: 'POST', body: JSON.stringify({ email: 'author@example.com' }) },
    response: jsonResponse('', { status: 204 }),
  },
  {
    request: () =>
      api.resetPassword('reset-token-value-that-is-long-enough', 'new-secret-password'),
    path: '/api/auth/password-reset/confirm',
    init: {
      method: 'POST',
      body: JSON.stringify({
        token: 'reset-token-value-that-is-long-enough',
        password: 'new-secret-password',
      }),
    },
    response: jsonResponse(validAuthUser),
  },
  {
    request: () => api.changePassword('current-password', 'new-secret-password'),
    path: '/api/auth/me/password',
    init: {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'current-password',
        password: 'new-secret-password',
      }),
    },
    response: jsonResponse(validAuthUser),
  },
  {
    request: () => api.revokeOtherSessions(),
    path: '/api/auth/sessions/revoke-others',
    init: { method: 'POST' },
    response: jsonResponse('', { status: 204 }),
  },
  {
    request: () => api.logout(),
    path: '/api/auth/logout',
    init: { method: 'POST' },
    response: jsonResponse('', { status: 204 }),
  },
  {
    request: () => api.deleteCharacterStat('story-1', 'character-1', 'stat-1'),
    path: '/api/stories/story-1/characters/character-1/stats/stat-1',
    init: { method: 'DELETE' },
    response: jsonResponse({
      revision: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
      characterId: 'character-1',
      statId: 'stat-1',
    }),
  },
  {
    request: () => api.deleteCharacterItem('story-1', 'character-1', 'item-1'),
    path: '/api/stories/story-1/characters/character-1/items/item-1',
    init: { method: 'DELETE' },
    response: jsonResponse({
      revision: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
      characterId: 'character-1',
      itemId: 'item-1',
    }),
  },
] satisfies readonly ApiCallExpectation[];

it('calls authentication and character resource removal endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse({ id: 'user-1', email: 'author@example.com' }));
  await assertApiCallSequence(fetchMock, authCalls);
});

it('returns undefined for 204 responses', async () => {
  fetchMock.mockResolvedValue(jsonResponse('', { status: 204 }));
  await expect(api.deleteStory('story-1')).resolves.toBeUndefined();
});

it('throws response text for failed requests', async () => {
  fetchMock.mockResolvedValue(jsonResponse('Bad request', { status: 400 }));
  await expect(api.getStory('story-1')).rejects.toThrow('Bad request');
});

it('joins validation messages from failed requests', async () => {
  fetchMock.mockResolvedValue(
    jsonResponse({ message: ['Title is required', 'Story is unavailable'] }, { status: 400 }),
  );
  await expect(api.getStory('story-1')).rejects.toMatchObject({
    message: 'Title is required, Story is unavailable',
    status: 400,
  });
});

it('preserves the raw error body when its metadata is malformed', async () => {
  const body = JSON.stringify({ code: 400, message: 'Bad request' });
  fetchMock.mockResolvedValue(jsonResponse({ code: 400, message: 'Bad request' }, { status: 400 }));
  await expect(api.getStory('story-1')).rejects.toMatchObject({
    message: body,
    status: 400,
    code: undefined,
  });
});

it('rejects malformed successful response bodies', async () => {
  fetchMock.mockResolvedValue(jsonResponse({ id: 'user-1' }));
  await expect(api.me()).rejects.toMatchObject({
    message: 'The server returned an invalid response',
    status: 200,
    code: 'INVALID_SERVER_RESPONSE',
  });
});

it('preserves stable API error metadata for support and recovery', async () => {
  fetchMock.mockResolvedValue(
    jsonResponse(
      {
        status: 409,
        code: 'STORY_REVISION_CONFLICT',
        message: 'The story changed elsewhere.',
        requestId: 'request-1',
        details: { revision: 4 },
      },
      { status: 409 },
    ),
  );
  const error = await api.getStory('story-1').catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    message: 'The story changed elsewhere.',
    status: 409,
    code: 'STORY_REVISION_CONFLICT',
    requestId: 'request-1',
    details: { revision: 4 },
  });
});

it('signals an expired session for protected requests only', async () => {
  const expired = vi.fn();
  window.addEventListener('paralleax:session-expired', expired);
  fetchMock.mockResolvedValue(jsonResponse('Authentication required', { status: 401 }));
  await expect(api.listStories()).rejects.toThrow('Authentication required');
  expect(expired).toHaveBeenCalledOnce();
  expired.mockClear();
  await expect(api.login('author@example.com', 'wrong password')).rejects.toThrow();
  expect(expired).not.toHaveBeenCalled();
  window.removeEventListener('paralleax:session-expired', expired);
});
