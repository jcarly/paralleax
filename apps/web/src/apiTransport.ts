import type { ZodType } from 'zod';
import type * as apiResponseSchemas from './apiResponseSchemas.js';

type ApiResponseSchemaName = keyof typeof apiResponseSchemas;

type ResponseSchemaResult<T> = { schema: ZodType<T> } | { error: unknown };
type RequestOptions = { responseSchemaTiming?: 'parallel' | 'before-request' };

export function loadResponseSchema<Name extends ApiResponseSchemaName>(name: Name) {
  return import('./apiResponseSchemas.js').then((schemas) => schemas[name]);
}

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
  responseSchema: Promise<ZodType<T>>,
  options: RequestOptions = {},
): Promise<T> {
  const schemaResult = settleResponseSchema(responseSchema);
  const schema =
    getResponseSchemaTiming(init, options) === 'before-request'
      ? await waitForResponseSchema(schemaResult, init?.signal)
      : undefined;
  const response = await fetchApi(path, init);
  return parseRequestResponse(path, response, schema, schemaResult);
}

function getResponseSchemaTiming(init: RequestInit | undefined, options: RequestOptions) {
  if (options.responseSchemaTiming !== undefined) {
    return options.responseSchemaTiming;
  }
  const method = (init?.method ?? 'GET').toUpperCase();
  return method === 'GET' || method === 'HEAD' ? 'parallel' : 'before-request';
}

async function fetchApi(path: string, init: RequestInit | undefined): Promise<Response> {
  try {
    return await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw networkUnavailable();
  }
}

async function parseRequestResponse<T>(
  path: string,
  response: Response,
  schema: ZodType<T> | undefined,
  schemaResult: Promise<ResponseSchemaResult<T>>,
): Promise<T> {
  if (!response.ok) {
    throw apiError(path, response.status, await response.text());
  }
  try {
    const body: unknown = response.status === 204 ? undefined : await response.json();
    const loadedSchema = schema ? { schema } : await schemaResult;
    if ('error' in loadedSchema) {
      throw responseSchemaUnavailable();
    }
    return parseSuccessfulResponse(loadedSchema.schema, body, response.status);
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
  responseSchema: Promise<ZodType<T>>,
  onUploadProgress?: (percentage: number) => void,
  signal?: AbortSignal,
];

export function uploadBinary<T>(...args: BinaryUploadArgs<T>): Promise<T> {
  const [path, content, responseSchema, onUploadProgress, signal] = args;
  const schemaResult = settleResponseSchema(responseSchema);
  return waitForResponseSchema(schemaResult, signal).then(
    (schema) =>
      new Promise((resolve, reject) => {
        const xhr = createBinaryUploadRequest({
          path,
          responseSchema: schema,
          onUploadProgress,
          signal,
          resolve,
          reject,
        });
        xhr?.send(content);
      }),
  );
}

interface BinaryUploadRequestContext<T> {
  path: string;
  responseSchema: ZodType<T>;
  onUploadProgress: ((percentage: number) => void) | undefined;
  signal: AbortSignal | undefined;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

interface BinaryUploadResponseContext<T> {
  path: string;
  responseSchema: ZodType<T>;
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
    reject(requestCancelled());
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
  xhr.onload = () =>
    void handleBinaryUploadResponse({ path, responseSchema, xhr, cleanup, resolve, reject });
  xhr.onerror = () => {
    cleanup();
    reject(networkUnavailable());
  };
  xhr.onabort = rejectCancelled;

  if (signal?.aborted === true) {
    rejectCancelled();
    return undefined;
  }
  signal?.addEventListener('abort', abort, { once: true });
  return xhr;
}

async function handleBinaryUploadResponse<T>(context: BinaryUploadResponseContext<T>) {
  const { path, responseSchema, xhr, cleanup, resolve, reject } = context;
  if (xhr.status < 200 || xhr.status >= 300) {
    cleanup();
    reject(apiError(path, xhr.status, xhr.responseText));
    return;
  }
  try {
    cleanup();
    const body: unknown = xhr.status === 204 ? undefined : JSON.parse(xhr.responseText);
    resolve(parseSuccessfulResponse(responseSchema, body, xhr.status));
  } catch (error) {
    cleanup();
    reject(error instanceof ApiError ? error : invalidServerResponse(xhr.status));
  }
}

function waitForResponseSchema<T>(
  schemaResult: Promise<ResponseSchemaResult<T>>,
  signal: AbortSignal | null | undefined,
): Promise<ZodType<T>> {
  if (signal?.aborted === true) {
    return Promise.reject(requestCancelled());
  }
  return new Promise((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener('abort', abort);
    const abort = () => {
      cleanup();
      reject(requestCancelled());
    };
    signal?.addEventListener('abort', abort, { once: true });
    void schemaResult.then((result) => {
      cleanup();
      if (signal?.aborted === true) {
        reject(requestCancelled());
      } else if ('error' in result) {
        reject(responseSchemaUnavailable());
      } else {
        resolve(result.schema);
      }
    });
  });
}

function settleResponseSchema<T>(
  responseSchema: Promise<ZodType<T>>,
): Promise<ResponseSchemaResult<T>> {
  return responseSchema.then(
    (schema) => ({ schema }),
    (error: unknown) => ({ error }),
  );
}

function requestCancelled() {
  return new ApiError('The request was cancelled', 0, { code: 'REQUEST_CANCELLED' });
}

function networkUnavailable() {
  return new ApiError('The server could not be reached', 0, { code: 'NETWORK_UNAVAILABLE' });
}

function responseSchemaUnavailable() {
  return new ApiError('The response schema could not be loaded', 0, {
    code: 'RESPONSE_SCHEMA_UNAVAILABLE',
  });
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

function parseSuccessfulResponse<T>(responseSchema: ZodType<T>, body: unknown, status: number): T {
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
    const parsedError = parseApiErrorBody(body);
    if (parsedError === undefined) {
      return new ApiError(message, status);
    }
    if (Array.isArray(parsedError.message)) {
      message = parsedError.message.join(', ');
    } else if (typeof parsedError.message === 'string' && parsedError.message.length > 0) {
      message = parsedError.message;
    }
    code = parsedError.code;
    requestId = parsedError.requestId;
    details = parsedError.details;
  } catch {
    // Preserve plain-text and non-JSON error responses.
  }
  return new ApiError(message, status, { code, requestId, details });
}

function parseApiErrorBody(body: string): ApiErrorBody | undefined {
  const parsed: unknown = JSON.parse(body);
  return isApiErrorBody(parsed) ? parsed : undefined;
}

type ApiErrorBody = {
  code?: string;
  message?: string | string[];
  requestId?: string;
  details?: unknown;
};

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    isOptionalString(value.code) &&
    isOptionalErrorMessage(value.message) &&
    isOptionalString(value.requestId)
  );
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isOptionalErrorMessage(value: unknown): value is string | string[] | undefined {
  return value === undefined || typeof value === 'string' || isStringArray(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
