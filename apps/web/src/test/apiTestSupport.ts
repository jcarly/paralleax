import { afterEach, beforeEach, expect, vi, type Mock } from 'vitest';

const jsonHeaders = { headers: { 'Content-Type': 'application/json' } };

export interface ApiCallExpectation {
  request: () => Promise<unknown>;
  path: string;
  init?: RequestInit;
  response?: Response;
}

export function createApiFetchMock() {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  return fetchMock;
}

export async function assertApiCallSequence(
  fetchMock: Mock,
  calls: readonly ApiCallExpectation[],
): Promise<void> {
  for (const { request, path, init, response } of calls) {
    if (response) {
      fetchMock.mockResolvedValueOnce(response);
    }
    await request();
    expect(fetchMock).toHaveBeenLastCalledWith(path, { ...jsonHeaders, ...init });
  }
}

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const status = init.status ?? 200;
  const responseBody = [204, 205, 304].includes(status)
    ? null
    : typeof body === 'string'
      ? body
      : JSON.stringify(body);
  return new Response(responseBody, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}
