import {
  isNonEmptyString,
  STORY_EDITOR_PAGE_SIZE,
  STORY_LIST_PAGE_SIZE,
  type ChoiceScriptSourceFile,
  type QspSourceFormat,
  type NativeStoryImportSummary,
  type NativeStoryImportResult,
  type CreateReaderSaveInput,
  type PaginatedResult,
  type ReaderProgress,
  type ReaderAutosaveMode,
  type ReaderSave,
  type ReaderSaveSummary,
  type SaveReaderProgressInput,
  type StoryEditorBootstrap,
  type StoryEditorContextPage,
  type StoryEditorInteractionContentPage,
  type StoryEditorInteractionPage,
  type StoryEditorTriggerContentPage,
  type StoryEditorTriggerPage,
  type StoryHistory,
  type StoryHistoryMutationResult,
  type StoryGraphPositionUpdates,
  type StoryMutationMetadata,
  type StoryRuntimeBootstrap,
  type StoryRuntimeContextPage,
  type StoryRuntimeSlice,
  type StoryRuntimeSliceRequest,
  type Story,
  type StorySummary,
  type StoryListOptions,
  type UpdateStoryInput,
  type StoryAccessConfiguration,
  type StoryAccessSettings,
  type StoryCollaboratorRole,
} from '@paralleax/shared';
import type {
  ChoiceScriptImportResponse,
  QspImportResponse,
  UnlimitedQspImportInput,
} from './api.types.js';
export type {
  AuthUser,
  ChoiceScriptImportResponse,
  ManagedUser,
  QspImportResponse,
  RegistrationResult,
  StoryImportResponse,
  UnlimitedQspImportInput,
} from './api.types.js';

export { ApiError } from './apiTransport';
import { request, loadResponseSchema, uploadBinary } from './apiTransport';

function readerProgressPath(storyId: string, mode: ReaderAutosaveMode): string {
  return `/stories/${storyId}/progress${mode === 'simulation' ? '/simulation' : ''}`;
}

function paginationPath(path: string, page: number, pageSize: number): string {
  const search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return `${path}?${search.toString()}`;
}

function storyListPath(path: string, options: Partial<StoryListOptions>): string {
  const search = new URLSearchParams({
    page: String(options.page ?? 1),
    pageSize: String(options.pageSize ?? STORY_LIST_PAGE_SIZE),
    filter: options.filter ?? 'all',
    sort: options.sort ?? 'updated',
  });
  const query = options.query?.trim();
  if (isNonEmptyString(query)) {
    search.set('query', query);
  }
  return `${path}?${search.toString()}`;
}

import { authApi } from './apiAuth';
import { commentThreadApi } from './apiCommentThreads';
import { storyMutationApi } from './apiStoryMutations';

export const api = {
  ...authApi,
  listStories: (options: Partial<StoryListOptions> = {}) =>
    request<PaginatedResult<StorySummary>>(
      storyListPath('/stories', options),
      undefined,
      loadResponseSchema('storySummaryPageSchema'),
    ),
  listPublicStories: (options: Partial<StoryListOptions> = {}) =>
    request<PaginatedResult<StorySummary>>(
      storyListPath('/stories/public', options),
      undefined,
      loadResponseSchema('storySummaryPageSchema'),
    ),
  getStory: (id: string) =>
    request<Story>(`/stories/${id}`, undefined, loadResponseSchema('storySchema')),
  getStoryRuntimeBootstrap: (id: string) =>
    request<StoryRuntimeBootstrap>(
      `/stories/${id}/runtime`,
      undefined,
      loadResponseSchema('storyEditorBootstrapSchema'),
    ),
  getStoryRuntimeContextPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryRuntimeContextPage>(
      paginationPath(`/stories/${id}/runtime/context`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorContextPageSchema'),
    ),
  getStoryRuntimeSlice: (id: string, input: Partial<StoryRuntimeSliceRequest> = {}) =>
    request<StoryRuntimeSlice>(
      `/stories/${id}/runtime/slice`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...(isNonEmptyString(input.currentInteractionId)
            ? { currentInteractionId: input.currentInteractionId }
            : {}),
          ...(input.interactionIds ? { interactionIds: input.interactionIds } : {}),
          ...(input.includeOptions !== undefined ? { includeOptions: input.includeOptions } : {}),
          page: input.page ?? 1,
          pageSize: input.pageSize ?? STORY_EDITOR_PAGE_SIZE,
        }),
      },
      loadResponseSchema('storyRuntimeSliceSchema'),
      { responseSchemaTiming: 'parallel' },
    ),
  getStoryEditorBootstrap: (id: string) =>
    request<StoryEditorBootstrap>(
      `/stories/${id}/editor`,
      undefined,
      loadResponseSchema('storyEditorBootstrapSchema'),
    ),
  getStoryEditorContextPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorContextPage>(
      paginationPath(`/stories/${id}/editor/context`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorContextPageSchema'),
    ),
  getStoryEditorInteractionPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorInteractionPage>(
      paginationPath(`/stories/${id}/editor/interactions`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorInteractionPageSchema'),
    ),
  getStoryEditorTriggerPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorTriggerPage>(
      paginationPath(`/stories/${id}/editor/triggers`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorTriggerPageSchema'),
    ),
  getStoryEditorInteractionContentPage: (
    id: string,
    page: number,
    pageSize = STORY_EDITOR_PAGE_SIZE,
  ) =>
    request<StoryEditorInteractionContentPage>(
      paginationPath(`/stories/${id}/editor/content/interactions`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorInteractionContentPageSchema'),
    ),
  getStoryEditorTriggerContentPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorTriggerContentPage>(
      paginationPath(`/stories/${id}/editor/content/triggers`, page, pageSize),
      undefined,
      loadResponseSchema('storyEditorTriggerContentPageSchema'),
    ),
  getStoryHistory: (id: string) =>
    request<StoryHistory>(
      `/stories/${id}/history`,
      undefined,
      loadResponseSchema('storyHistorySchema'),
    ),
  undoStoryChange: (id: string) =>
    request<StoryHistoryMutationResult>(
      `/stories/${id}/history/undo`,
      { method: 'POST' },
      loadResponseSchema('storyHistoryMutationResultSchema'),
    ),
  redoStoryChange: (id: string) =>
    request<StoryHistoryMutationResult>(
      `/stories/${id}/history/redo`,
      { method: 'POST' },
      loadResponseSchema('storyHistoryMutationResultSchema'),
    ),
  getStoryAccess: (id: string) =>
    request<StoryAccessConfiguration>(
      `/stories/${id}/access`,
      undefined,
      loadResponseSchema('storyAccessConfigurationSchema'),
    ),
  updateStoryAccess: (id: string, settings: StoryAccessSettings) =>
    request<StoryAccessConfiguration>(
      `/stories/${id}/access`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          visibility: settings.visibility,
          editPolicy: settings.editPolicy,
          commentPolicy: settings.commentPolicy,
        }),
      },
      loadResponseSchema('storyAccessConfigurationSchema'),
    ),
  setStoryCollaborator: (id: string, email: string, role: StoryCollaboratorRole) =>
    request<StoryAccessConfiguration>(
      `/stories/${id}/access/collaborators`,
      {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      },
      loadResponseSchema('storyAccessConfigurationSchema'),
    ),
  removeStoryCollaborator: (id: string, userId: string) =>
    request<void>(
      `/stories/${id}/access/collaborators/${userId}`,
      { method: 'DELETE' },
      loadResponseSchema('emptyResponseSchema'),
    ),
  getReaderProgress: (storyId: string, mode: ReaderAutosaveMode = 'reader') =>
    request<{ progress: ReaderProgress | null }>(
      readerProgressPath(storyId, mode),
      undefined,
      loadResponseSchema('readerProgressEnvelopeSchema'),
    ).then(({ progress }) => progress),
  saveReaderProgress: (
    storyId: string,
    input: SaveReaderProgressInput,
    mode: ReaderAutosaveMode = 'reader',
  ) =>
    request<ReaderProgress>(
      readerProgressPath(storyId, mode),
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('readerProgressSchema'),
    ),
  deleteReaderProgress: (storyId: string, mode: ReaderAutosaveMode = 'reader') =>
    request<void>(
      readerProgressPath(storyId, mode),
      { method: 'DELETE' },
      loadResponseSchema('emptyResponseSchema'),
    ),
  listReaderSaves: (storyId: string) =>
    request<ReaderSaveSummary[]>(
      `/stories/${storyId}/progress/saves`,
      undefined,
      loadResponseSchema('readerSaveSummaryArraySchema'),
    ),
  getReaderSave: (storyId: string, saveId: string) =>
    request<ReaderSave>(
      `/stories/${storyId}/progress/saves/${saveId}`,
      undefined,
      loadResponseSchema('readerSaveSchema'),
    ),
  createReaderSave: (storyId: string, input: CreateReaderSaveInput) =>
    request<ReaderSave>(
      `/stories/${storyId}/progress/saves`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('readerSaveSchema'),
    ),
  updateReaderSave: (storyId: string, saveId: string, input: CreateReaderSaveInput) =>
    request<ReaderSave>(
      `/stories/${storyId}/progress/saves/${saveId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('readerSaveSchema'),
    ),
  deleteReaderSave: (storyId: string, saveId: string) =>
    request<void>(
      `/stories/${storyId}/progress/saves/${saveId}`,
      { method: 'DELETE' },
      loadResponseSchema('emptyResponseSchema'),
    ),
  createStory: (title: string) =>
    request<Story>(
      '/stories',
      { method: 'POST', body: JSON.stringify({ title }) },
      loadResponseSchema('storySchema'),
    ),
  createDemoStories: () =>
    request<Story[]>(
      '/stories/demo',
      { method: 'POST', body: JSON.stringify({}) },
      loadResponseSchema('storyArraySchema'),
    ),
  importChoiceScript: (
    files: ChoiceScriptSourceFile[],
    confirmWarnings = false,
    signal?: AbortSignal,
  ) =>
    request<ChoiceScriptImportResponse>(
      '/stories/imports/choicescript',
      {
        method: 'POST',
        body: JSON.stringify({ files, ...(confirmWarnings ? { confirmWarnings: true } : {}) }),
        ...(signal ? { signal } : {}),
      },
      loadResponseSchema('choiceScriptImportResponseSchema'),
    ),
  previewNativeStory: (file: Blob, signal?: AbortSignal) =>
    uploadBinary<NativeStoryImportSummary>(
      '/stories/imports/native/preview',
      file,
      loadResponseSchema('nativeStoryImportSummarySchema'),
      undefined,
      signal,
    ),
  importNativeStory: (file: Blob, signal?: AbortSignal) =>
    uploadBinary<NativeStoryImportResult>(
      '/stories/imports/native',
      file,
      loadResponseSchema('nativeStoryImportResultSchema'),
      undefined,
      signal,
    ),
  importQsp: (
    file: { name: string; format: QspSourceFormat; contentBase64: string },
    confirmWarnings = false,
    progressId?: string,
    signal?: AbortSignal,
  ) =>
    request<QspImportResponse>(
      '/stories/imports/qsp',
      {
        method: 'POST',
        body: JSON.stringify({
          file,
          ...(confirmWarnings ? { confirmWarnings: true } : {}),
          ...(isNonEmptyString(progressId) ? { progressId } : {}),
        }),
        signal,
      },
      loadResponseSchema('qspImportResponseSchema'),
    ),
  importUnlimitedQsp: ({
    file,
    onUploadProgress,
    confirmWarnings = false,
    progressId,
    signal,
  }: UnlimitedQspImportInput) =>
    uploadBinary<QspImportResponse>(
      `/stories/imports/qsp/admin?name=${encodeURIComponent(file.name)}&format=${file.format}${confirmWarnings ? '&confirmWarnings=true' : ''}${isNonEmptyString(progressId) ? `&progressId=${encodeURIComponent(progressId)}` : ''}`,
      file.content,
      loadResponseSchema('qspImportResponseSchema'),
      onUploadProgress,
      signal,
    ),
  renameStory: (id: string, title: string) =>
    request<Story>(
      `/stories/${id}`,
      { method: 'PATCH', body: JSON.stringify({ title }) },
      loadResponseSchema('storySchema'),
    ),
  updateStory: (id: string, input: UpdateStoryInput) =>
    request<Story>(
      `/stories/${id}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      loadResponseSchema('storySchema'),
    ),
  deleteStory: (id: string) =>
    request<void>(
      `/stories/${id}`,
      { method: 'DELETE' },
      loadResponseSchema('emptyResponseSchema'),
    ),
  updateStoryGraphPositions: (id: string, input: StoryGraphPositionUpdates) =>
    request<StoryMutationMetadata>(
      `/stories/${id}/graph/positions`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('storyMutationMetadataSchema'),
    ),
  ...commentThreadApi,
  ...storyMutationApi,
};
