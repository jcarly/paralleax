import { BadRequestException } from '@nestjs/common';
import { parseQspLocationBundle, type QspImportSource } from '@paralleax/shared';
import { apiErrorResponse } from '../../operations/api-error-response';
import type { QspSourceMetadataDto } from '../dto/stories.dto';

export function createQspImportSource(
  input: QspSourceMetadataDto,
  bytes: Buffer,
  sourceLimit?: number,
): QspImportSource {
  assertQspFileFormat(input);
  const source = decodeQspSource(input, bytes);
  assertQspSourceLimit(source, sourceLimit);
  return source;
}

function assertQspFileFormat(input: QspSourceMetadataDto) {
  const expectedFormat = qspFormatForFileName(input.name);
  if (expectedFormat !== input.format) {
    throw new BadRequestException(
      apiErrorResponse(
        'QSP_IMPORT_FORMAT_MISMATCH',
        `The file extension does not match the declared QSP ${input.format} format`,
      ),
    );
  }
}

function qspFormatForFileName(name: string): QspImportSource['format'] {
  if (/\.(?:qsp|gam)$/i.test(name)) {
    return 'binary';
  }
  return /\.qsrc$/i.test(name) ? 'locations' : 'text';
}

function decodeQspSource(input: QspSourceMetadataDto, bytes: Buffer): QspImportSource {
  if (input.format === 'binary') {
    return { name: input.name, format: 'binary', content: bufferToArrayBuffer(bytes) };
  }
  const content = decodeUtf8(bytes);
  return input.format === 'locations'
    ? { name: input.name, format: 'locations', content: decodeQspLocationBundle(content) }
    : { name: input.name, format: 'text', content };
}

function decodeQspLocationBundle(content: string) {
  try {
    return parseQspLocationBundle(content);
  } catch (caught) {
    throw new BadRequestException(
      apiErrorResponse(
        'QSP_LOCATION_BUNDLE_INVALID',
        caught instanceof Error ? caught.message : 'The QSP locations bundle is invalid',
      ),
    );
  }
}

function assertQspSourceLimit(source: QspImportSource, sourceLimit: number | undefined) {
  if (sourceLimit === undefined || qspSourceSize(source) <= sourceLimit) {
    return;
  }
  throw new BadRequestException(
    apiErrorResponse('QSP_IMPORT_TOO_LARGE', 'The QSP source exceeds the 80 KiB import limit'),
  );
}

function qspSourceSize(source: QspImportSource) {
  if (source.format === 'binary') {
    return source.content.byteLength;
  }
  if (source.format === 'text') {
    return Buffer.byteLength(source.content, 'utf8');
  }
  return source.content.reduce((total, file) => total + Buffer.byteLength(file.content, 'utf8'), 0);
}

function decodeUtf8(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new BadRequestException(
      apiErrorResponse('QSP_SOURCE_INVALID_UTF8', 'The QSP text source is not valid UTF-8'),
    );
  }
}

function bufferToArrayBuffer(bytes: Buffer): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer) {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  }
  return Uint8Array.from(bytes).buffer;
}
