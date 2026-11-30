import { Inject, Injectable } from '@nestjs/common';
import type { NativeStoryImportPort } from './application/native-story-import.port';
import { DatabaseConnection } from '../database/database.connection';
import { StoriesRepositoryAccess } from './stories.repository.access';
import { StoriesRepositoryHistory } from './stories.repository.history';
import { StoriesRepositoryMutations } from './stories.repository.mutations';
import { StoriesRepositoryProgress } from './stories.repository.progress';
import { StoriesRepositoryRead } from './stories.repository.read';
export type { StoryChangeProposalCommit } from './stories.repository.types';

@Injectable()
export class StoriesRepository implements NativeStoryImportPort {
  private readonly reads: StoriesRepositoryRead;
  private readonly mutations: StoriesRepositoryMutations;
  private readonly history: StoriesRepositoryHistory;
  private readonly progress: StoriesRepositoryProgress;
  private readonly access: StoriesRepositoryAccess;

  constructor(@Inject(DatabaseConnection) database: DatabaseConnection) {
    this.reads = new StoriesRepositoryRead(database);
    this.mutations = new StoriesRepositoryMutations(database);
    this.history = new StoriesRepositoryHistory(database);
    this.progress = new StoriesRepositoryProgress(database);
    this.access = new StoriesRepositoryAccess(database);
  }

  get list() {
    return this.reads.list.bind(this.reads);
  }
  get listPublic() {
    return this.reads.listPublic.bind(this.reads);
  }
  get findEditorBootstrap() {
    return this.reads.findEditorBootstrap.bind(this.reads);
  }
  get findEditorContextPage() {
    return this.reads.findEditorContextPage.bind(this.reads);
  }
  get findEditorInteractionPage() {
    return this.reads.findEditorInteractionPage.bind(this.reads);
  }
  get findEditorTriggerPage() {
    return this.reads.findEditorTriggerPage.bind(this.reads);
  }
  get findEditorInteractionContentPage() {
    return this.reads.findEditorInteractionContentPage.bind(this.reads);
  }
  get findEditorTriggerContentPage() {
    return this.reads.findEditorTriggerContentPage.bind(this.reads);
  }
  get findRuntimeBootstrap() {
    return this.reads.findRuntimeBootstrap.bind(this.reads);
  }
  get findRuntimeAccess() {
    return this.reads.findRuntimeAccess.bind(this.reads);
  }
  get findRuntimeContextPage() {
    return this.reads.findRuntimeContextPage.bind(this.reads);
  }
  get findRuntimeSlice() {
    return this.reads.findRuntimeSlice.bind(this.reads);
  }
  get find() {
    return this.reads.find.bind(this.reads);
  }
  get findEditableSnapshot() {
    return this.reads.findEditableSnapshot.bind(this.reads);
  }
  get getHistory() {
    return this.reads.getHistory.bind(this.reads);
  }
  get save() {
    return this.mutations.save.bind(this.mutations);
  }
  get createNativeStory() {
    return this.mutations.createNativeStory.bind(this.mutations);
  }
  get saveMany() {
    return this.mutations.saveMany.bind(this.mutations);
  }
  get mutate() {
    return this.mutations.mutate.bind(this.mutations);
  }
  get saveChangeProposal() {
    return this.mutations.saveChangeProposal.bind(this.mutations);
  }
  get commitChangeProposal() {
    return this.mutations.commitChangeProposal.bind(this.mutations);
  }
  get revertHistory() {
    return this.history.revertHistory.bind(this.history);
  }
  get findProgress() {
    return this.progress.findProgress.bind(this.progress);
  }
  get findProgressSaves() {
    return this.progress.findProgressSaves.bind(this.progress);
  }
  get saveProgress() {
    return this.progress.saveProgress.bind(this.progress);
  }
  get deleteProgress() {
    return this.progress.deleteProgress.bind(this.progress);
  }
  get delete() {
    return this.access.delete.bind(this.access);
  }
  get getAccess() {
    return this.access.getAccess.bind(this.access);
  }
  get updateAccess() {
    return this.access.updateAccess.bind(this.access);
  }
  get setCollaborator() {
    return this.access.setCollaborator.bind(this.access);
  }
  get removeCollaborator() {
    return this.access.removeCollaborator.bind(this.access);
  }
}
