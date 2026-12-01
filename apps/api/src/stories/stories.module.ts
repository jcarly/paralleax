import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ImportsModule } from '../imports/imports.module';
import { StoriesController } from './stories.controller';
import { StoriesLibraryController } from './stories-library.controller';
import { StoriesReaderController } from './stories-reader.controller';
import { StoryChangesController } from './story-changes.controller';
import { StoriesRepository } from './stories.repository';
import { StoriesService } from './stories.service';
import { StoryEventsService } from './story.events';
import { StoryImportService } from './application/story-import';
import { NativeStoryImportService } from './application/native-story-import';
import { NATIVE_STORY_IMPORT_PORT } from './application/native-story-import.port';
import { StoryAccessService } from './application/story-access';
import { StoryChangesService } from './application/story-changes';
import { StoryContextService } from './application/story-context';
import { StoryGraphService } from './application/story-graph';
import { StoryGroupService } from './application/story-groups';
import { StoryHistoryService } from './application/story-history';
import { StoryMetadataService } from './application/story-metadata';
import { StoryMutationService } from './application/story-mutations';
import { StoryReaderProgressService } from './application/story-reader-progress';
import { StoryRuntimeService } from './application/story-runtime';
import { QspImportWorkerService } from './application/qsp-import-worker.service';
import { ChoiceScriptImportWorkerService } from './application/choicescript-import-worker.service';
import { QspImportProgressService } from './application/qsp-import-progress.service';
import { QspImportRuntimeService } from './application/qsp-import-runtime.service';

@Module({
  imports: [DatabaseModule, ImportsModule],
  controllers: [
    StoriesController,
    StoriesLibraryController,
    StoriesReaderController,
    StoryChangesController,
  ],
  providers: [
    StoriesRepository,
    StoriesService,
    StoryEventsService,
    StoryImportService,
    NativeStoryImportService,
    { provide: NATIVE_STORY_IMPORT_PORT, useExisting: StoriesRepository },
    QspImportWorkerService,
    ChoiceScriptImportWorkerService,
    QspImportProgressService,
    QspImportRuntimeService,
    StoryAccessService,
    StoryChangesService,
    StoryContextService,
    StoryGraphService,
    StoryGroupService,
    StoryHistoryService,
    StoryMetadataService,
    StoryMutationService,
    StoryReaderProgressService,
    StoryRuntimeService,
  ],
  exports: [StoriesRepository],
})
export class StoriesModule {}
