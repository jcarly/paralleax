import { isNonEmptyString } from '@paralleax/shared';
import { z } from 'zod';

export class ApiError extends Error {
  readonly code?: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    readonly status: number,
    { code, requestId, details }: { code?: string; requestId?: string; details?: unknown } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export async function request<T>(
  path: string,
  init: RequestInit | undefined,
  responseSchema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!response.ok) {
    throw apiError(path, response.status, await response.text());
  }
  try {
    const body: unknown = response.status === 204 ? undefined : await response.json();
    return parseSuccessfulResponse(responseSchema, body, response.status);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw invalidServerResponse(response.status);
  }
}

type BinaryUploadArgs<T> = [
  path: string,
  content: Blob,
  responseSchema: z.ZodType<T>,
  onUploadProgress?: (percentage: number) => void,
  signal?: AbortSignal,
];

export function uploadBinary<T>(...args: BinaryUploadArgs<T>): Promise<T> {
  const [path, content, responseSchema, onUploadProgress, signal] = args;
  return new Promise((resolve, reject) => {
    const xhr = createBinaryUploadRequest({
      path,
      responseSchema,
      onUploadProgress,
      signal,
      resolve,
      reject,
    });
    xhr?.send(content);
  });
}

interface BinaryUploadRequestContext<T> {
  path: string;
  responseSchema: z.ZodType<T>;
  onUploadProgress: ((percentage: number) => void) | undefined;
  signal: AbortSignal | undefined;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

interface BinaryUploadResponseContext<T> {
  path: string;
  responseSchema: z.ZodType<T>;
  xhr: XMLHttpRequest;
  cleanup: () => void;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

function createBinaryUploadRequest<T>(context: BinaryUploadRequestContext<T>) {
  const { path, responseSchema, onUploadProgress, signal, resolve, reject } = context;
  const xhr = new XMLHttpRequest();
  const abort = () => {
    xhr.abort();
  };
  const cleanup = () => signal?.removeEventListener('abort', abort);
  const rejectCancelled = () => {
    cleanup();
    reject(new ApiError('The request was cancelled', 0, { code: 'REQUEST_CANCELLED' }));
  };

  xhr.open('POST', `/api${path}`);
  xhr.setRequestHeader('Content-Type', 'application/octet-stream');
  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable || event.total <= 0) {
      return;
    }
    onUploadProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
  };
  xhr.upload.onload = () => onUploadProgress?.(100);
  xhr.onload = () => {
    handleBinaryUploadResponse({ path, responseSchema, xhr, cleanup, resolve, reject });
  };
  xhr.onerror = () => {
    cleanup();
    reject(new ApiError('The server could not be reached', 0, { code: 'NETWORK_UNAVAILABLE' }));
  };
  xhr.onabort = rejectCancelled;

  if (signal?.aborted === true) {
    rejectCancelled();
    return undefined;
  }
  signal?.addEventListener('abort', abort, { once: true });
  return xhr;
}

function handleBinaryUploadResponse<T>(context: BinaryUploadResponseContext<T>) {
  const { path, responseSchema, xhr, cleanup, resolve, reject } = context;
  if (xhr.status < 200 || xhr.status >= 300) {
    cleanup();
    reject(apiError(path, xhr.status, xhr.responseText));
    return;
  }
  try {
    cleanup();
    const body: unknown = xhr.status === 204 ? undefined : JSON.parse(xhr.responseText);
    const result = responseSchema.safeParse(body);
    if (!result.success) {
      reject(invalidServerResponse(xhr.status));
      return;
    }
    resolve(result.data);
  } catch {
    cleanup();
    reject(invalidServerResponse(xhr.status));
  }
}

function parseSuccessfulResponse<T>(
  responseSchema: z.ZodType<T>,
  body: unknown,
  status: number,
): T {
  const result = responseSchema.safeParse(body);
  if (!result.success) {
    throw invalidServerResponse(status);
  }
  return result.data;
}

function invalidServerResponse(status: number) {
  return new ApiError('The server returned an invalid response', status, {
    code: 'INVALID_SERVER_RESPONSE',
  });
}

function apiError(path: string, status: number, body: string) {
  if (status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event('paralleax:session-expired'));
  }
  let message = body || `HTTP ${status}`;
  let code: string | undefined;
  let requestId: string | undefined;
  let details: unknown;
  try {
    const parsedError = z
      .object({
        code: z.string().optional(),
        message: z.union([z.string(), z.array(z.string())]).optional(),
        requestId: z.string().optional(),
        details: z.unknown().optional(),
      })
      .safeParse(JSON.parse(body));
    if (!parsedError.success) {
      return new ApiError(message, status);
    }
    if (Array.isArray(parsedError.data.message)) {
      message = parsedError.data.message.join(', ');
    } else if (isNonEmptyString(parsedError.data.message)) {
      message = parsedError.data.message;
    }
    code = parsedError.data.code;
    requestId = parsedError.data.requestId;
    details = parsedError.data.details;
  } catch {
    // Preserve plain-text and non-JSON error responses.
  }
  return new ApiError(message, status, { code, requestId, details });
}
