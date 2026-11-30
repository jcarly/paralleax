import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type ChoiceScriptImportResult, type QspImportResult } from '@paralleax/shared';
import type { ImportChoiceScriptDto, ImportQspDto, QspSourceMetadataDto } from '../dto/stories.dto';
import { StoriesRepository } from '../stories.repository';
import { apiErrorResponse } from '../../operations/api-error-response';
import { ImportJobService } from '../../imports/import-job.service';
import { ChoiceScriptImportWorkerService } from './choicescript-import-worker.service';
import { completeStoryImport, type CompleteImportOptions } from './story-import-completion';
import { createQspImportSource } from './qsp-import-source';
import { QspImportRuntimeService } from './qsp-import-runtime.service';

export const CHOICESCRIPT_IMPORT_SOURCE_LIMIT = 96 * 1024;
export const QSP_IMPORT_SOURCE_LIMIT = 80 * 1024;

interface CreateQspImportOptions {
  input: QspSourceMetadataDto;
  bytes: Buffer;
  userId: string;
  confirmWarnings?: boolean;
  sourceLimit?: number;
  progressId?: string;
  abortSignal?: AbortSignal;
}

@Injectable()
export class StoryImportService {
  constructor(
    private readonly repository: StoriesRepository,
    private readonly qspRuntime: QspImportRuntimeService,
    private readonly choiceScriptWorkers: ChoiceScriptImportWorkerService,
    private readonly jobs: ImportJobService,
  ) {}

  async createChoiceScript(
    input: ImportChoiceScriptDto,
    userId: string,
    confirmWarnings = false,
    abortSignal?: AbortSignal,
  ) {
    const sourceSize = input.files.reduce(
      (total, file) => total + Buffer.byteLength(file.content, 'utf8'),
      0,
    );
    if (sourceSize > CHOICESCRIPT_IMPORT_SOURCE_LIMIT) {
      throw new BadRequestException(
        apiErrorResponse(
          'CHOICESCRIPT_IMPORT_TOO_LARGE',
          'ChoiceScript source files exceed the 96 KiB import limit',
        ),
      );
    }
    const job = this.jobs.create(userId, 'choicescript');
    const jobSignal = this.jobs.getAbortSignal(job.id);
    const effectiveAbortSignal = combineAbortSignals(abortSignal, jobSignal);
    let result: ChoiceScriptImportResult;
    try {
      this.jobs.update(job.id, { status: 'running', phase: 'parsing' });
      result = await this.choiceScriptWorkers.run(
        input.files,
        importOptions(),
        effectiveAbortSignal,
      );
    } catch (caught) {
      if (effectiveAbortSignal?.aborted === true || this.jobs.isCancelled(job.id)) {
        this.jobs.cancel(job.id);
        return this.finishCancelledImport(job.id);
      }
      return this.failInfrastructureImport(job.id, 'choicescript', caught);
    }
    return this.completeImport({
      result,
      sourceLabel: 'ChoiceScript',
      userId,
      confirmWarnings,
      importId: job.id,
      abortSignal: effectiveAbortSignal,
    });
  }

  async createQsp(
    input: ImportQspDto,
    userId: string,
    confirmWarnings = false,
    abortSignal?: AbortSignal,
  ) {
    const bytes = Buffer.from(input.file.contentBase64, 'base64');
    return this.createQspFromBytes({
      input: input.file,
      bytes,
      userId,
      confirmWarnings,
      sourceLimit: QSP_IMPORT_SOURCE_LIMIT,
      progressId: input.progressId,
      abortSignal,
    });
  }

  createUnlimitedQsp(options: Omit<CreateQspImportOptions, 'sourceLimit'>) {
    return this.createQspFromBytes(options);
  }

  private async createQspFromBytes(options: CreateQspImportOptions) {
    const {
      input,
      bytes,
      userId,
      confirmWarnings = false,
      sourceLimit,
      progressId,
      abortSignal,
    } = options;
    const source = createQspImportSource(input, bytes, sourceLimit);
    const job = this.jobs.create(userId, 'qsp');
    const jobSignal = this.jobs.getAbortSignal(job.id);
    const effectiveAbortSignal = combineAbortSignals(abortSignal, jobSignal);
    let result: QspImportResult;
    try {
      result = await this.qspRuntime.run({
        source,
        userId,
        progressId,
        jobId: job.id,
        abortSignal: effectiveAbortSignal,
      });
    } catch (caught) {
      this.qspRuntime.complete(userId, progressId);
      return this.handleQspWorkerFailure(job.id, effectiveAbortSignal, caught);
    }
    return this.completeQspImport({
      result,
      userId,
      confirmWarnings,
      importId: job.id,
      progressId,
      abortSignal: effectiveAbortSignal,
    });
  }

  private handleQspWorkerFailure(
    jobId: string,
    abortSignal: AbortSignal | undefined,
    caught: unknown,
  ) {
    if (abortSignal?.aborted === true || this.jobs.isCancelled(jobId)) {
      this.jobs.cancel(jobId);
      return this.finishCancelledImport(jobId);
    }
    return this.failInfrastructureImport(jobId, 'qsp', caught);
  }

  private async completeQspImport(options: {
    result: QspImportResult;
    userId: string;
    confirmWarnings: boolean;
    importId: string;
    progressId: string | undefined;
    abortSignal: AbortSignal | undefined;
  }) {
    const { result, userId, confirmWarnings, importId, progressId, abortSignal } = options;
    try {
      const willPersist =
        result.story !== undefined &&
        result.report.errorCount === 0 &&
        (confirmWarnings || result.report.warningCount === 0);
      const outcome = await this.completeImport({
        result,
        sourceLabel: 'QSP',
        userId,
        confirmWarnings,
        importId,
        abortSignal,
        onSaving: willPersist
          ? () => {
              this.publishQspSaving(userId, progressId);
            }
          : undefined,
      });
      if (outcome.status === 'imported') {
        this.qspRuntime.publish(userId, progressId, {
          phase: 'saving',
          completed: 1,
          total: 1,
        });
      }
      return outcome;
    } finally {
      this.qspRuntime.complete(userId, progressId);
    }
  }

  private publishQspSaving(userId: string, progressId: string | undefined) {
    this.qspRuntime.publish(userId, progressId, { phase: 'saving', completed: 0 });
  }

  private async completeImport(options: CompleteImportOptions) {
    return completeStoryImport({
      ...options,
      repository: this.repository,
      jobs: this.jobs,
    });
  }

  private async finishCancelledImport(importId: string) {
    this.jobs.complete(importId);
    return { status: 'cancelled' as const, importId };
  }

  private async failInfrastructureImport(
    importId: string,
    format: 'choicescript' | 'qsp',
    caught: unknown,
  ): Promise<never> {
    this.jobs.update(importId, { status: 'failed', phase: 'finalizing' });
    this.jobs.complete(importId);
    throw this.importInfrastructureError(importId, format, caught);
  }

  private importInfrastructureError(importId: string, format: string, caught: unknown) {
    const errorType = caught instanceof Error ? caught.name : 'UnknownError';
    return new InternalServerErrorException(
      apiErrorResponse(
        'STORY_IMPORT_EXECUTION_FAILED',
        `${format} import execution failed during processing.`,
        { importId, format, errorType },
      ),
      { cause: caught instanceof Error ? caught : undefined },
    );
  }
}

function importOptions() {
  return {
    storyId: randomUUID(),
    timestamp: new Date().toISOString(),
    createId: randomUUID,
  };
}

function combineAbortSignals(
  requestSignal: AbortSignal | undefined,
  jobSignal: AbortSignal | undefined,
) {
  return requestSignal && jobSignal
    ? AbortSignal.any([requestSignal, jobSignal])
    : (requestSignal ?? jobSignal);
}
