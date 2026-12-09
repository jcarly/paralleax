import { Injectable } from '@nestjs/common';
import type { QspImportProgress, QspImportResult, QspImportSource } from '@paralleax/shared';
import { ImportJobService } from '../../imports/import-job.service';
import { QspImportWorkerService } from './qsp-import-worker.service';
import { QspImportProgressService } from './qsp-import-progress.service';

export interface QspImportExecutionOptions {
  source: QspImportSource;
  userId: string;
  progressId?: string;
  jobId: string;
  abortSignal?: AbortSignal;
}

@Injectable()
export class QspImportRuntimeService {
  constructor(
    private readonly worker: QspImportWorkerService,
    private readonly progress: QspImportProgressService,
    private readonly jobs: ImportJobService,
  ) {}

  run(options: QspImportExecutionOptions): Promise<QspImportResult> {
    const { source, userId, progressId, jobId, abortSignal } = options;
    this.jobs.update(jobId, { status: 'running', phase: 'decoding' });
    return this.worker.run(
      source,
      (progress) => {
        this.publishProgress(userId, progressId, jobId, progress);
      },
      abortSignal,
    );
  }

  publish(userId: string, progressId: string | undefined, update: QspImportProgress) {
    this.progress.publish(userId, progressId, update);
  }

  complete(userId: string, progressId: string | undefined) {
    this.progress.complete(userId, progressId);
  }

  private publishProgress(
    userId: string,
    progressId: string | undefined,
    jobId: string,
    progress: QspImportProgress,
  ) {
    this.progress.publish(userId, progressId, progress);
    this.jobs.update(jobId, {
      phase: progress.phase,
      progress:
        progress.total !== undefined && progress.total > 0
          ? Math.floor((progress.completed / progress.total) * 100)
          : 0,
      total: progress.total,
      currentFile: progress.currentFile,
    });
  }
}
