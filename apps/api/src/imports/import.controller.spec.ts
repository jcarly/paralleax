import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { of } from 'rxjs';
import type { RequestUser } from '../auth/auth.decorators';
import { ImportJobService, type ImportJobSnapshot } from './import-job.service';
import { ImportController } from './import.controller';

const importId = 'e8896cd2-ddaa-4c81-9432-cbc4ba278db7';
const owner: RequestUser = {
  id: 'owner-1',
  email: 'owner@example.test',
  displayName: 'Owner',
  role: 'user',
  createdAt: '2026-10-14T10:00:00.000Z',
};
const administrator: RequestUser = { ...owner, id: 'admin-1', role: 'admin' };
const otherUser: RequestUser = { ...owner, id: 'other-1' };
const jobs = {
  get: jest.fn<ReturnType<ImportJobService['get']>, Parameters<ImportJobService['get']>>(),
  stream: jest.fn<ReturnType<ImportJobService['stream']>, Parameters<ImportJobService['stream']>>(),
  cancel: jest.fn<ReturnType<ImportJobService['cancel']>, Parameters<ImportJobService['cancel']>>(),
};
let moduleRef: TestingModule;
let controller: ImportController;

function job(overrides: Partial<ImportJobSnapshot> = {}): ImportJobSnapshot {
  return {
    id: importId,
    ownerId: owner.id,
    format: 'qsp',
    status: 'running',
    phase: 'parsing',
    progress: 25,
    warningCount: 0,
    errorCount: 0,
    createdAt: '2026-10-14T10:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    ...overrides,
  };
}

describe('ImportController', () => {
  beforeEach(async () => {
    jest.resetAllMocks();
    jobs.stream.mockReturnValue(of({ type: 'state', data: job() }));
    moduleRef = await Test.createTestingModule({
      controllers: [ImportController],
      providers: [{ provide: ImportJobService, useValue: jobs }],
    }).compile();
    controller = moduleRef.get(ImportController);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it('returns a job to its owner or an administrator and rejects other users', checkJobAccess);
  it('streams only an authorized job and rejects unavailable streams', checkStreamAccess);
  it(
    'cancels an authorized job and leaves report cleanup to import orchestration',
    checkCancellation,
  );
});

function checkJobAccess() {
  jobs.get.mockReturnValue(job());
  expect(controller.getJob(importId, owner)).toMatchObject({ id: importId });
  expect(controller.getJob(importId, administrator)).toMatchObject({ id: importId });
  expect(() => controller.getJob(importId, otherUser)).toThrow(ForbiddenException);
  jobs.get.mockReturnValue(undefined);
  expect(() => controller.getJob(importId, owner)).toThrow(NotFoundException);
}

function checkStreamAccess() {
  jobs.get.mockReturnValue(job());
  expect(controller.streamEvents(importId, owner)).toBe(jobs.stream.mock.results[0]?.value);
  expect(jobs.stream).toHaveBeenCalledWith(owner.id, importId);
  expect(() => controller.streamEvents(importId, otherUser)).toThrow(ForbiddenException);
  jobs.get.mockReturnValue(undefined);
  expect(() => controller.streamEvents(importId, owner)).toThrow(ForbiddenException);
}

function checkCancellation() {
  jobs.get.mockReturnValue(job());
  jobs.cancel.mockReturnValue(true);
  expect(controller.cancel(importId, owner)).toEqual({ status: 'cancelled' });
  expect(jobs.cancel).toHaveBeenCalledWith(importId);
  expect(() => controller.cancel(importId, otherUser)).toThrow(ForbiddenException);
  jobs.cancel.mockReturnValue(false);
  expect(controller.cancel(importId, owner)).toEqual({ status: 'running' });
  jobs.get.mockReturnValue(undefined);
  expect(controller.cancel(importId, owner)).toBeUndefined();
}
