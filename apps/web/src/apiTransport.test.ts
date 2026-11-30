import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, request, uploadBinary } from './apiTransport';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('does not send a mutation if its response schema cannot load', async () => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchMock);

  await expect(
    request('/stories', { method: 'POST' }, Promise.reject(new Error('chunk unavailable'))),
  ).rejects.toMatchObject({ code: 'RESPONSE_SCHEMA_UNAVAILABLE', status: 0 });

  expect(fetchMock).not.toHaveBeenCalled();
});

it('does not create a binary upload if its response schema cannot load', async () => {
  const xhrConstructor = vi.fn();
  vi.stubGlobal('XMLHttpRequest', xhrConstructor);

  await expect(
    uploadBinary(
      '/stories/imports/native',
      new Blob(['story']),
      Promise.reject(new Error('chunk unavailable')),
    ),
  ).rejects.toMatchObject({ code: 'RESPONSE_SCHEMA_UNAVAILABLE', status: 0 });

  expect(xhrConstructor).not.toHaveBeenCalled();
});

it('cancels a binary upload while waiting for its response schema', async () => {
  const xhrConstructor = vi.fn();
  vi.stubGlobal('XMLHttpRequest', xhrConstructor);
  const controller = new AbortController();
  const responseSchema = new Promise<typeof stringSchema>(() => undefined);
  const upload = uploadBinary(
    '/stories/imports/native',
    new Blob(['story']),
    responseSchema,
    undefined,
    controller.signal,
  );

  controller.abort();

  await expect(upload).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
  expect(xhrConstructor).not.toHaveBeenCalled();
});

it('starts a read-only POST while its response schema loads', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(JSON.stringify('slice'), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  let resolveSchema: ((schema: typeof stringSchema) => void) | undefined;
  const responseSchema = new Promise<typeof stringSchema>((resolve) => {
    resolveSchema = resolve;
  });

  const response = request(
    '/stories/story-1/runtime/slice',
    { method: 'POST', body: '{}' },
    responseSchema,
    { responseSchemaTiming: 'parallel' },
  );

  expect(fetchMock).toHaveBeenCalledOnce();
  resolveSchema?.(stringSchema);
  await expect(response).resolves.toBe('slice');
});

it('distinguishes a response-schema load failure from an invalid response', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(JSON.stringify('valid body'), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  const error = await request(
    '/stories',
    undefined,
    Promise.reject(new Error('chunk unavailable')),
  ).catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ code: 'RESPONSE_SCHEMA_UNAVAILABLE' });
  expect(fetchMock).toHaveBeenCalledOnce();
});

it('reports a fetch failure as a network error', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')));

  await expect(request('/stories', undefined, Promise.resolve(stringSchema))).rejects.toMatchObject(
    {
      code: 'NETWORK_UNAVAILABLE',
      status: 0,
    },
  );
});

it('reports an invalid success response after sending a mutation', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(JSON.stringify({ storyId: 4 }), { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);

  await expect(
    request('/stories', { method: 'POST' }, Promise.resolve(z.object({ storyId: z.string() }))),
  ).rejects.toMatchObject({ code: 'INVALID_SERVER_RESPONSE', status: 201 });
  expect(fetchMock).toHaveBeenCalledOnce();
});

const stringSchema = z.string();
