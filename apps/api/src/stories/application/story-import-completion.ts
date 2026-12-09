import {
  BadRequestException,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  defaultStoryAccess,
  resolveStoryAccess,
  type ChoiceScriptImportResult,
  type QspImportResult,
  type StorySummary,
} from '@paralleax/shared';
import { apiErrorResponse } from '../../operations/api-error-response';
import type { ImportJobService } from '../../imports/import-job.service';
import type { StoriesRepository } from '../stories.repository';

export interface CompleteImportOptions {
  result: ChoiceScriptImportResult | QspImportResult;
  sourceLabel: string;
  userId: string;
  confirmWarnings: boolean;
  importId: string;
  abortSignal?: AbortSignal;
  onSaving?: () => void;
}

interface ImportCompletionContext extends CompleteImportOptions {
  repository: StoriesRepository;
  jobs: ImportJobService;
}

export async function completeStoryImport(options: ImportCompletionContext) {
  const { result, sourceLabel, importId, abortSignal, jobs } = options;
  if (cancelImportIfNeeded(jobs, importId, abortSignal)) {
    return finishCancelledImport(jobs, importId);
  }
  if (!result.story || result.report.errorCount > 0) {
    return failReportedImport(jobs, importId, sourceLabel, result.report);
  }
  if (!options.confirmWarnings && result.report.warningCount > 0) {
    return requestImportConfirmation(jobs, importId, result.report);
  }
  return persistImportedStory(options);
}

async function persistImportedStory(options: ImportCompletionContext) {
  const { result, userId, importId, abortSignal, onSaving, jobs } = options;
  if (cancelImportIfNeeded(jobs, importId, abortSignal)) {
    return finishCancelledImport(jobs, importId);
  }
  if (!beginImportPersistence(jobs, importId, result)) {
    return finishCancelledImport(jobs, importId);
  }
  const story = result.story;
  if (!story) {
    throw new Error('A successful import must include a Story.');
  }
  onSaving?.();
  try {
    await options.repository.save(story, userId);
  } catch (caught) {
    return failImportSave(jobs, caught, importId, result.report);
  }
  return finishImportedStory(jobs, result, importId);
}

function cancelImportIfNeeded(
  jobs: ImportJobService,
  importId: string,
  abortSignal: AbortSignal | undefined,
) {
  if (abortSignal?.aborted === true) {
    jobs.cancel(importId);
  }
  return jobs.isCancelled(importId);
}

function beginImportPersistence(
  jobs: ImportJobService,
  importId: string,
  result: ChoiceScriptImportResult | QspImportResult,
) {
  return jobs.beginPersistence(importId, {
    warningCount: result.report.warningCount,
    errorCount: result.report.errorCount,
  });
}

function failReportedImport(
  jobs: ImportJobService,
  importId: string,
  sourceLabel: string,
  report: ChoiceScriptImportResult['report'] | QspImportResult['report'],
): never {
  jobs.update(importId, {
    status: 'failed',
    phase: 'finalizing',
    warningCount: report.warningCount,
    errorCount: report.errorCount,
  });
  jobs.complete(importId);
  throw new BadRequestException(
    apiErrorResponse('STORY_IMPORT_FAILED', `${sourceLabel} import failed`, { importId, report }),
  );
}

function requestImportConfirmation(
  jobs: ImportJobService,
  importId: string,
  report: ChoiceScriptImportResult['report'] | QspImportResult['report'],
) {
  jobs.update(importId, {
    status: 'awaiting_confirmation',
    phase: 'finalizing',
    warningCount: report.warningCount,
    errorCount: report.errorCount,
  });
  jobs.complete(importId);
  return { status: 'confirmation_required' as const, importId, report };
}

function failImportSave(
  jobs: ImportJobService,
  caught: unknown,
  importId: string,
  report: ChoiceScriptImportResult['report'] | QspImportResult['report'],
): never {
  jobs.update(importId, { status: 'failed', phase: 'finalizing' });
  jobs.complete(importId);
  if (caught instanceof UnprocessableEntityException) {
    return rethrowUnprocessableImport(caught, importId, report);
  }
  throw new InternalServerErrorException(
    apiErrorResponse(
      'STORY_IMPORT_SAVE_FAILED',
      'The converted Story could not be saved; a diagnostic preview is included.',
      { importId, report },
    ),
    { cause: caught },
  );
}

function rethrowUnprocessableImport(
  caught: UnprocessableEntityException,
  importId: string,
  report: ChoiceScriptImportResult['report'] | QspImportResult['report'],
): never {
  const original = caught.getResponse();
  if (typeof original !== 'object') {
    throw caught;
  }
  const details =
    'details' in original && typeof original.details === 'object' && original.details !== null
      ? original.details
      : {};
  throw new UnprocessableEntityException({
    ...original,
    details: { ...details, importId, report },
  });
}

function finishImportedStory(
  jobs: ImportJobService,
  result: ChoiceScriptImportResult | QspImportResult,
  importId: string,
) {
  const storyData = result.story;
  if (!storyData) {
    throw new Error('A successful import must include a Story.');
  }
  jobs.update(importId, {
    status: 'completed',
    phase: 'finalizing',
    progress: 100,
    warningCount: result.report.warningCount,
    errorCount: result.report.errorCount,
    storyId: storyData.id,
  });
  jobs.complete(importId);
  const story = toStorySummary(storyData);
  return { status: 'imported' as const, importId, story, report: result.report };
}

function finishCancelledImport(jobs: ImportJobService, importId: string) {
  jobs.complete(importId);
  return { status: 'cancelled' as const, importId };
}

function toStorySummary(result: NonNullable<ChoiceScriptImportResult['story']>) {
  const access = result.access ?? defaultStoryAccess;
  const story: StorySummary = {
    id: result.id,
    revision: result.revision,
    title: result.title,
    interactionCount: result.interactions.length,
    startDateTime: result.startDateTime,
    access,
    capabilities:
      result.capabilities ?? resolveStoryAccess(access, { authenticated: true, isOwner: true }),
    owner: result.owner,
    createdAt: result.createdAt,
    updatedAt: result.updatedAt,
  };
  return story;
}
