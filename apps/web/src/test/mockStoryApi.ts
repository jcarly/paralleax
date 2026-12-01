import { vi, type Mock } from 'vitest';
import type { api } from '../api';

type StoryApiKey = keyof typeof api;
type StoryApiMock = Partial<Record<StoryApiKey, Mock>>;

export function createStoryApiMock() {
  return {
    ...createStoryProjectionMocks(),
    ...createStoryProgressMocks(),
    ...createStoryMutationMocks(),
    ...createStoryAccessMocks(),
    ...createCommentMocks(),
  } satisfies StoryApiMock;
}

function createStoryProjectionMocks(): StoryApiMock {
  return {
    getStory: vi.fn(),
    getStoryRuntimeBootstrap: vi.fn(),
    getStoryRuntimeContextPage: vi.fn(),
    getStoryRuntimeSlice: vi.fn(),
    getStoryEditorBootstrap: vi.fn(),
    getStoryEditorContextPage: vi.fn(),
    getStoryEditorInteractionPage: vi.fn(),
    getStoryEditorTriggerPage: vi.fn(),
    getStoryEditorInteractionContentPage: vi.fn(),
    getStoryEditorTriggerContentPage: vi.fn(),
  };
}

function createStoryProgressMocks(): StoryApiMock {
  return {
    getStoryHistory: vi.fn(),
    undoStoryChange: vi.fn(),
    redoStoryChange: vi.fn(),
    getReaderProgress: vi.fn(),
    saveReaderProgress: vi.fn(),
    deleteReaderProgress: vi.fn(),
    listReaderSaves: vi.fn(),
    getReaderSave: vi.fn(),
    createReaderSave: vi.fn(),
    updateReaderSave: vi.fn(),
    deleteReaderSave: vi.fn(),
  };
}

function createStoryMutationMocks(): StoryApiMock {
  return {
    createInteraction: vi.fn(),
    updateInteraction: vi.fn(),
    deleteInteraction: vi.fn(),
    updateStoryGraphPositions: vi.fn(),
    createGraphDecoration: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
    updateGraphDecoration: vi.fn(),
    deleteGraphDecoration: vi.fn(),
    addTrigger: vi.fn(),
    updateTrigger: vi.fn(),
    deleteTrigger: vi.fn(),
    createLocation: vi.fn(),
    updateLocation: vi.fn(),
    createCharacter: vi.fn(),
    updateCharacter: vi.fn(),
    createStatDefinition: vi.fn(),
    updateStatDefinition: vi.fn(),
    createItemDefinition: vi.fn(),
    updateItemDefinition: vi.fn(),
    createCharacterStat: vi.fn(),
    updateCharacterStat: vi.fn(),
    createCharacterItem: vi.fn(),
  };
}

function createStoryAccessMocks(): StoryApiMock {
  return {
    getStoryAccess: vi.fn(),
    updateStoryAccess: vi.fn(),
    setStoryCollaborator: vi.fn(),
    removeStoryCollaborator: vi.fn(),
    renameStory: vi.fn(),
    updateStory: vi.fn(),
  };
}

function createCommentMocks(): StoryApiMock {
  return {
    listCommentThreads: vi.fn(),
    createCommentThread: vi.fn(),
    addCommentMessage: vi.fn(),
    updateCommentThreadStatus: vi.fn(),
    updateCommentThreadAnchor: vi.fn(),
    deleteCommentThread: vi.fn(),
    restoreCommentThread: vi.fn(),
  };
}
