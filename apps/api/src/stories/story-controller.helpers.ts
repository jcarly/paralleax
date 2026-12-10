import {
  BadRequestException,
  ConflictException,
  UnsupportedMediaTypeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { NativeStoryImportError, NATIVE_STORY_FILE_LIMIT } from './application/native-story-import';
import { apiErrorResponse } from '../operations/api-error-response';
import { readBinaryRequestBody } from '../operations/request-body';

export function nativeStoryFilename(title: string): string {
  const name = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${name || 'story'}.paralleax.json`;
}

export async function readNativeStoryFile(request: Request): Promise<Buffer> {
  const contentType = request.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/octet-stream') {
    throw new UnsupportedMediaTypeException('Expected an application/octet-stream Story file');
  }
  return readBinaryRequestBody(request, NATIVE_STORY_FILE_LIMIT);
}

export async function nativeStoryResponse<T>(work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof NativeStoryImportError)) {
      throw error;
    }
    const body = apiErrorResponse(error.code, error.message, { path: error.path });
    if (error.code === 'STORY_QUOTA_EXCEEDED') {
      throw new UnprocessableEntityException(body);
    }
    if (error.code === 'ID_COLLISION') {
      throw new ConflictException(body);
    }
    throw new BadRequestException(body);
  }
}

export function responseAbortSignal(response: Response): AbortSignal {
  const controller = new AbortController();
  response.once('close', () => {
    if (!response.writableEnded) {
      controller.abort();
    }
  });
  return controller.signal;
}
