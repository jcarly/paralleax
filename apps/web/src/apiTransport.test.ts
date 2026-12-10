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

it('observes a schema load failure when a binary upload is already cancelled', async () => {
  const xhrConstructor = vi.fn();
  vi.stubGlobal('XMLHttpRequest', xhrConstructor);
  const controller = new AbortController();
  controller.abort();
  let rejectSchema: ((error: Error) => void) | undefined;
  const responseSchema = new Promise<typeof stringSchema>((_resolve, reject) => {
    rejectSchema = reject;
  });
  const unhandledRejections: unknown[] = [];
  const captureUnhandledRejection = (error: unknown) => unhandledRejections.push(error);
  process.on('unhandledRejection', captureUnhandledRejection);

  try {
    const upload = uploadBinary(
      '/stories/imports/native',
      new Blob(['story']),
      responseSchema,
      undefined,
      controller.signal,
    );
    await expect(upload).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
    rejectSchema?.(new Error('chunk unavailable'));
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(xhrConstructor).not.toHaveBeenCalled();
    expect(unhandledRejections).toEqual([]);
  } finally {
    process.off('unhandledRejection', captureUnhandledRejection);
  }
});

it('does not start a binary upload when its schema loads after prior cancellation', async () => {
  const xhrConstructor = vi.fn();
  vi.stubGlobal('XMLHttpRequest', xhrConstructor);
  const controller = new AbortController();
  controller.abort();

  await expect(
    uploadBinary(
      '/stories/imports/native',
      new Blob(['story']),
      Promise.resolve(stringSchema),
      undefined,
      controller.signal,
    ),
  ).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });

  expect(xhrConstructor).not.toHaveBeenCalled();
});

it('cancels a binary upload while waiting for its response schema', async () => {
  const xhrConstructor = vi.fn();
  vi.stubGlobal('XMLHttpRequest', xhrConstructor);
  const controller = new AbortController();
  let rejectSchema: ((error: Error) => void) | undefined;
  const responseSchema = new Promise<typeof stringSchema>((_resolve, reject) => {
    rejectSchema = reject;
  });
  const unhandledRejections: unknown[] = [];
  const captureUnhandledRejection = (error: unknown) => unhandledRejections.push(error);
  process.on('unhandledRejection', captureUnhandledRejection);

  try {
    const upload = uploadBinary(
      '/stories/imports/native',
      new Blob(['story']),
      responseSchema,
      undefined,
      controller.signal,
    );
    controller.abort();

    await expect(upload).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
    rejectSchema?.(new Error('chunk unavailable'));
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(xhrConstructor).not.toHaveBeenCalled();
    expect(unhandledRejections).toEqual([]);
  } finally {
    process.off('unhandledRejection', captureUnhandledRejection);
  }
});

it('cancels a binary upload after it has started', async () => {
  const xhrInstances: FakeXmlHttpRequest[] = [];

  class FakeXmlHttpRequest {
    status = 0;
    responseText = '';
    upload = {
      onprogress: null as ((event: ProgressEvent) => void) | null,
      onload: null as (() => void) | null,
    };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    open = vi.fn();
    setRequestHeader = vi.fn();
    send = vi.fn();
    abort = vi.fn(() => this.onabort?.());

    constructor() {
      xhrInstances.push(this);
    }
  }

  vi.stubGlobal('XMLHttpRequest', FakeXmlHttpRequest);
  const controller = new AbortController();
  const upload = uploadBinary(
    '/stories/imports/native',
    new Blob(['story']),
    Promise.resolve(stringSchema),
    undefined,
    controller.signal,
  );
  await vi.waitFor(() => {
    expect(xhrInstances).toHaveLength(1);
  });
  const xhr = xhrInstances[0];
  const cancellation = expect(upload).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });

  controller.abort();

  expect(xhr.send).toHaveBeenCalledWith(expect.any(Blob));
  expect(xhr.abort).toHaveBeenCalledOnce();
  await cancellation;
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
