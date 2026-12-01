import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import type { Story } from '@paralleax/shared';
import type { ReactFlowInstance } from '@xyflow/react';
import type { StoryFlowNode, TriggerFlowEdge } from '../../../storyGraph';
import {
  getInteractionTextOccurrenceCounts,
  getReferencedInteractionIds,
  getStoryContextCategorySuggestions,
  getStoryContextReferenceCounts,
  matchesStoryContextSearch,
  type StoryContextReference,
} from '../../../storyNavigation';
import { createInteractionSearchIndex, searchInteractionIds } from './interactionSearch';

export type StoryContextSection = 'groups' | 'locations' | 'characters' | 'stats' | 'items';

interface StoryContextNavigationDependencies {
  story: Story | undefined;
  selectedId: string | undefined;
  selectedContextReference: StoryContextReference | undefined;
  flowInstanceRef: RefObject<Pick<
    ReactFlowInstance<StoryFlowNode, TriggerFlowEdge>,
    'fitView'
  > | null>;
  selectInteraction: (interactionId: string) => void;
  focusInteraction: (interactionId: string) => void;
}

interface StoryContextPanelState {
  isContextPanelOpen: boolean;
  toggleContextPanel: () => void;
  openContextPanel: () => void;
  openContextSections: Record<StoryContextSection, boolean>;
  toggleContextSection: (section: StoryContextSection) => void;
  openContextSection: (section: StoryContextSection) => void;
}

interface StoryInteractionDataDependencies {
  story: Story | undefined;
  selectedContextReference: StoryContextReference | undefined;
  selectedId: string | undefined;
  searchQuery: string;
  normalizedSearchQuery: string;
}

const storyContextPanelStorageKey = 'paralleax-story-context-panel';

export function useStoryContextNavigation(dependencies: StoryContextNavigationDependencies) {
  const panel = useStoryContextPanelState();
  const search = useStoryContextSearch(panel.openContextSection);
  const normalizedSearchQuery = search.searchQuery.trim().toLocaleLowerCase();
  const context = useStoryContextData(dependencies.story, normalizedSearchQuery);
  const interactions = useStoryInteractionData({
    story: dependencies.story,
    selectedContextReference: dependencies.selectedContextReference,
    selectedId: dependencies.selectedId,
    searchQuery: search.searchQuery,
    normalizedSearchQuery,
  });
  const navigateInteractions = useInteractionNavigation({
    interactions,
    isSearchActive: normalizedSearchQuery !== '',
    flowInstanceRef: dependencies.flowInstanceRef,
    selectInteraction: dependencies.selectInteraction,
    focusInteraction: dependencies.focusInteraction,
  });
  return {
    ...panel,
    ...search,
    ...context,
    ...interactions,
    navigateInteractions,
  };
}

function useStoryContextPanelState(): StoryContextPanelState {
  const [isContextPanelOpen, setIsContextPanelOpen] = useState(getInitialContextPanelOpen);
  const sections = useContextSectionState();
  usePersistContextPanelState(isContextPanelOpen);
  const toggleContextPanel = useCallback(() => {
    setIsContextPanelOpen((isOpen) => !isOpen);
  }, []);
  const openContextPanel = useCallback(() => {
    setIsContextPanelOpen(true);
  }, []);
  return {
    isContextPanelOpen,
    toggleContextPanel,
    openContextPanel,
    ...sections,
  };
}

function usePersistContextPanelState(isOpen: boolean) {
  useEffect(() => {
    try {
      window.localStorage.setItem(storyContextPanelStorageKey, isOpen ? 'open' : 'collapsed');
    } catch {
      // The editor remains usable when browser storage is unavailable.
    }
  }, [isOpen]);
}

function useContextSectionState() {
  const [openContextSections, setOpenContextSections] = useState<
    Record<StoryContextSection, boolean>
  >({
    groups: false,
    locations: false,
    characters: false,
    stats: false,
    items: false,
  });
  const toggleContextSection = useCallback((section: StoryContextSection) => {
    setOpenContextSections((sections) => ({ ...sections, [section]: !sections[section] }));
  }, []);
  const openContextSection = useCallback((section: StoryContextSection) => {
    setOpenContextSections((sections) =>
      sections[section] ? sections : { ...sections, [section]: true },
    );
  }, []);
  return { openContextSections, toggleContextSection, openContextSection };
}

function useStoryContextSearch(openContextSection: (section: StoryContextSection) => void) {
  const [searchQuery, setSearchQueryState] = useState('');
  const setSearchQuery = useCallback(
    (query: string) => {
      setSearchQueryState(query);
      if (query.trim()) {
        openContextSection('groups');
      }
    },
    [openContextSection],
  );
  const clearSearch = useCallback(() => {
    setSearchQuery('');
  }, [setSearchQuery]);
  return { searchQuery, setSearchQuery, clearSearch };
}

function useStoryContextData(story: Story | undefined, normalizedSearchQuery: string) {
  const collections = useFilteredStoryContextCollections(story, normalizedSearchQuery);
  const categories = useStoryContextCategories(story);
  const contextReferenceCounts = useMemo(() => getStoryContextReferenceCounts(story), [story]);
  return { ...collections, ...categories, contextReferenceCounts };
}

function useFilteredStoryContextCollections(story: Story | undefined, query: string) {
  const filteredLocations = useMemo(
    () => (story?.locations ?? []).filter((item) => matchesStoryContextSearch(item, query)),
    [query, story?.locations],
  );
  const filteredCharacters = useMemo(
    () => (story?.characters ?? []).filter((item) => matchesStoryContextSearch(item, query)),
    [query, story?.characters],
  );
  const filteredStatDefinitions = useMemo(
    () => (story?.statDefinitions ?? []).filter((item) => matchesStoryContextSearch(item, query)),
    [query, story?.statDefinitions],
  );
  const filteredItemDefinitions = useMemo(
    () => (story?.itemDefinitions ?? []).filter((item) => matchesStoryContextSearch(item, query)),
    [query, story?.itemDefinitions],
  );
  return {
    filteredLocations,
    filteredCharacters,
    filteredStatDefinitions,
    filteredItemDefinitions,
  };
}

function useStoryContextCategories(story: Story | undefined) {
  const locationCategories = useMemo(
    () => getStoryContextCategorySuggestions(story?.locations ?? []),
    [story?.locations],
  );
  const characterCategories = useMemo(
    () => getStoryContextCategorySuggestions(story?.characters ?? []),
    [story?.characters],
  );
  const statCategories = useMemo(
    () => getStoryContextCategorySuggestions(story?.statDefinitions ?? []),
    [story?.statDefinitions],
  );
  const itemCategories = useMemo(
    () => getStoryContextCategorySuggestions(story?.itemDefinitions ?? []),
    [story?.itemDefinitions],
  );
  return { locationCategories, characterCategories, statCategories, itemCategories };
}

function useStoryInteractionData({
  story,
  selectedContextReference,
  selectedId,
  searchQuery,
  normalizedSearchQuery,
}: StoryInteractionDataDependencies) {
  const occurrenceCounts = useMemo(
    () => getInteractionTextOccurrenceCounts(story, searchQuery),
    [searchQuery, story],
  );
  const interactionSearchIndex = useMemo(() => createInteractionSearchIndex(story), [story]);
  const matchingInteractionIds = useMemo(
    () => searchInteractionIds(interactionSearchIndex, searchQuery),
    [interactionSearchIndex, searchQuery],
  );
  const referencedInteractionIds = useMemo(
    () => getReferencedInteractionIds(story, selectedContextReference),
    [selectedContextReference, story],
  );
  const navigationInteractionIds = normalizedSearchQuery
    ? matchingInteractionIds
    : referencedInteractionIds;
  const currentNavigationIndex = getCurrentNavigationIndex(navigationInteractionIds, selectedId);
  const emphasizedInteractionIds = useMemo(
    () =>
      selectedContextReference?.type === 'location' ||
      selectedContextReference?.type === 'character'
        ? new Set(referencedInteractionIds)
        : undefined,
    [referencedInteractionIds, selectedContextReference?.type],
  );
  return {
    occurrenceCounts,
    matchingInteractionIds,
    referencedInteractionIds,
    navigationInteractionIds,
    currentNavigationIndex,
    emphasizedInteractionIds,
  };
}

function getCurrentNavigationIndex(interactionIds: string[], selectedId: string | undefined) {
  return selectedId !== undefined && selectedId !== '' ? interactionIds.indexOf(selectedId) : -1;
}

function useInteractionNavigation(dependencies: {
  interactions: ReturnType<typeof useStoryInteractionData>;
  isSearchActive: boolean;
  flowInstanceRef: StoryContextNavigationDependencies['flowInstanceRef'];
  selectInteraction: StoryContextNavigationDependencies['selectInteraction'];
  focusInteraction: StoryContextNavigationDependencies['focusInteraction'];
}) {
  const { interactions, isSearchActive, flowInstanceRef, selectInteraction, focusInteraction } =
    dependencies;
  const { navigationInteractionIds, currentNavigationIndex } = interactions;
  return useCallback(
    (direction: -1 | 1) => {
      const nextInteractionId = getNextInteractionId(
        navigationInteractionIds,
        currentNavigationIndex,
        direction,
      );
      if (nextInteractionId === undefined || nextInteractionId === '') {
        return;
      }
      if (isSearchActive) {
        selectInteraction(nextInteractionId);
      } else {
        focusInteraction(nextInteractionId);
      }
      window.requestAnimationFrame(() => {
        void flowInstanceRef.current?.fitView({
          nodes: [{ id: nextInteractionId }],
          duration: 0,
          padding: 0.7,
          maxZoom: 1,
        });
      });
    },
    [
      currentNavigationIndex,
      flowInstanceRef,
      focusInteraction,
      isSearchActive,
      navigationInteractionIds,
      selectInteraction,
    ],
  );
}

function getNextInteractionId(interactionIds: string[], currentIndex: number, direction: -1 | 1) {
  if (interactionIds.length === 0) {
    return undefined;
  }
  const nextIndex =
    currentIndex < 0
      ? direction > 0
        ? 0
        : interactionIds.length - 1
      : (currentIndex + direction + interactionIds.length) % interactionIds.length;
  return interactionIds[nextIndex];
}

function getInitialContextPanelOpen() {
  try {
    return window.localStorage.getItem(storyContextPanelStorageKey) !== 'collapsed';
  } catch {
    return true;
  }
}
