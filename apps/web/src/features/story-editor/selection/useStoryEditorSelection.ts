import {
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getGroupInteractionIds, type Story } from '@paralleax/shared';
import type { OnSelectionChangeParams } from '@xyflow/react';
import type { SelectedTrigger, StoryFlowNode } from '../../../storyGraph';
import {
  createStoryGraphSelection,
  getStoryGraphSelectionNodeIds,
  type StoryGraphSelection,
} from '../../../storyGraphSelection';
import { findInteraction, findSelectedTrigger } from '../../../storySelection';
import {
  getGraphSelectionBase,
  getNextGraphSelection,
  getSelectedCommentTarget,
  getSelectedContextReference,
  getSelectionGestureMode,
  hasAnyInspectorSelection,
  type SelectionGestureMode,
} from './selectionModel.js';

export type StoryEditorExclusiveSelection =
  | { type: 'group'; id: string }
  | { type: 'interaction'; id: string }
  | { type: 'trigger'; trigger: SelectedTrigger }
  | { type: 'graphDecoration'; id: string }
  | { type: 'location'; id: string }
  | { type: 'character'; id: string }
  | { type: 'statDefinition'; id: string }
  | { type: 'itemDefinition'; id: string }
  | { type: 'statDefinitionCreation' };

type ExclusiveSelectionValue = {
  selectedGroupId: string | undefined;
  selectedId: string | undefined;
  selectedTrigger: SelectedTrigger | undefined;
  selectedGraphDecorationId: string | undefined;
  selectedLocationId: string | undefined;
  selectedCharacterId: string | undefined;
  selectedStatDefinitionId: string | undefined;
  selectedItemDefinitionId: string | undefined;
  isCreatingStatDefinition: boolean;
};

const emptyExclusiveSelection: ExclusiveSelectionValue = {
  selectedGroupId: undefined,
  selectedId: undefined,
  selectedTrigger: undefined,
  selectedGraphDecorationId: undefined,
  selectedLocationId: undefined,
  selectedCharacterId: undefined,
  selectedStatDefinitionId: undefined,
  selectedItemDefinitionId: undefined,
  isCreatingStatDefinition: false,
};

export function useStoryEditorSelection(story: Story | undefined) {
  const exclusive = useExclusiveSelection();
  const graph = useGraphSelection(exclusive);
  const entities = useSelectedEntities(story, exclusive, graph.graphSelection);
  const group = useSelectedGroup(story, exclusive.selectedGroupId);
  return {
    ...exclusive,
    ...graph,
    ...entities,
    selectedGroupId: group.selectedGroup?.id,
    groupInteractionIds: group.groupInteractionIds,
  };
}

function useExclusiveSelection() {
  const [selection, setSelection] = useState(emptyExclusiveSelection);
  const selectExclusive = useCallback(
    (nextSelection?: StoryEditorExclusiveSelection) => {
      setSelection(createExclusiveSelectionValue(nextSelection));
    },
    [],
  );
  const focusInteraction = useCallback(
    (interactionId: string) => {
      setSelection((current) => ({
        ...current,
        selectedTrigger: undefined,
        selectedGroupId: undefined,
        selectedId: interactionId,
      }));
    },
    [],
  );
  const selectInteraction = useCallback(
    (interactionId: string) => {
      selectExclusive({ type: 'interaction', id: interactionId });
    },
    [selectExclusive],
  );
  const clearSelection = useCallback(() => {
    selectExclusive();
  }, [selectExclusive]);
  return {
    ...selection,
    selectExclusive,
    focusInteraction,
    selectInteraction,
    clearSelection,
  };
}

function createExclusiveSelectionValue(
  selection?: StoryEditorExclusiveSelection,
): ExclusiveSelectionValue {
  if (selection === undefined) {
    return { ...emptyExclusiveSelection };
  }
  if (selection.type === 'statDefinitionCreation') {
    return { ...emptyExclusiveSelection, isCreatingStatDefinition: true };
  }
  return createEntitySelectionValue(selection);
}

function createEntitySelectionValue(
  selection: Exclude<StoryEditorExclusiveSelection, { type: 'statDefinitionCreation' }>,
): ExclusiveSelectionValue {
  const value = { ...emptyExclusiveSelection };
  switch (selection.type) {
    case 'group':
      value.selectedGroupId = selection.id;
      break;
    case 'interaction':
      value.selectedId = selection.id;
      break;
    case 'trigger':
      value.selectedTrigger = selection.trigger;
      break;
    case 'graphDecoration':
      value.selectedGraphDecorationId = selection.id;
      break;
    case 'location':
      value.selectedLocationId = selection.id;
      break;
    case 'character':
      value.selectedCharacterId = selection.id;
      break;
    case 'statDefinition':
      value.selectedStatDefinitionId = selection.id;
      break;
    case 'itemDefinition':
      value.selectedItemDefinitionId = selection.id;
      break;
  }
  return value;
}

type ExclusiveSelectionState = ReturnType<typeof useExclusiveSelection>;

function useGraphSelection(exclusive: ExclusiveSelectionState) {
  const [graphSelection, setGraphSelection] = useState<StoryGraphSelection | undefined>(undefined);
  const { selectExclusive, ...actions } = useGraphSelectionActions(exclusive, setGraphSelection);
  const selectGraphInteractions = useCallback(
    (interactionIds: string[], triggers: StoryGraphSelection['triggers'] = []) => {
      selectExclusive();
      setGraphSelection(
        interactionIds.length > 0 || triggers.length > 0 ? { interactionIds, triggers } : undefined,
      );
    },
    [selectExclusive],
  );
  const handlers = useGraphSelectionGestureHandlers({
    graphSelection,
    selectedId: exclusive.selectedId,
    selectExclusive,
    setGraphSelection,
  });
  const selectedGraphNodeIds = useMemo(
    () => getStoryGraphSelectionNodeIds(graphSelection),
    [graphSelection],
  );
  return {
    graphSelection,
    selectedGraphNodeIds,
    selectGraphInteractions,
    selectExclusive,
    ...actions,
    ...handlers,
  };
}

function useGraphSelectionActions(
  exclusive: ExclusiveSelectionState,
  setGraphSelection: (selection: StoryGraphSelection | undefined) => void,
) {
  const { selectExclusive: selectStoryExclusive, focusInteraction: focusStoryInteraction } =
    exclusive;
  const selectExclusive = useCallback(
    (selection?: StoryEditorExclusiveSelection) => {
      setGraphSelection(undefined);
      selectStoryExclusive(selection);
    },
    [selectStoryExclusive, setGraphSelection],
  );
  const focusInteraction = useCallback(
    (interactionId: string) => {
      setGraphSelection(undefined);
      focusStoryInteraction(interactionId);
    },
    [focusStoryInteraction, setGraphSelection],
  );
  const selectInteraction = useCallback(
    (interactionId: string) => {
      selectExclusive({ type: 'interaction', id: interactionId });
    },
    [selectExclusive],
  );
  const clearSelection = useCallback(() => {
    selectExclusive();
  }, [selectExclusive]);
  return { selectExclusive, focusInteraction, selectInteraction, clearSelection };
}

function useGraphSelectionGestureHandlers({
  graphSelection,
  selectedId,
  selectExclusive,
  setGraphSelection,
}: {
  graphSelection: StoryGraphSelection | undefined;
  selectedId: string | undefined;
  selectExclusive: (selection?: StoryEditorExclusiveSelection) => void;
  setGraphSelection: (selection: StoryGraphSelection | undefined) => void;
}) {
  const activeGesture = useRef(false);
  const candidate = useRef<StoryGraphSelection | undefined>(undefined);
  const base = useRef<StoryGraphSelection | undefined>(undefined);
  const mode = useRef<SelectionGestureMode>('replace');
  const handleGraphSelectionStart = useCallback(
    (event?: { shiftKey: boolean; altKey: boolean }) => {
      base.current = getGraphSelectionBase(graphSelection, selectedId);
      mode.current = getSelectionGestureMode(event);
      activeGesture.current = true;
      candidate.current = undefined;
      selectExclusive();
    },
    [graphSelection, selectExclusive, selectedId],
  );
  const handleGraphSelectionChange = useCallback(({ nodes }: OnSelectionChangeParams<StoryFlowNode>) => {
    if (activeGesture.current) {
      candidate.current = createStoryGraphSelection(nodes);
    }
  }, []);
  const handleGraphSelectionEnd = useCallback(() => {
    activeGesture.current = false;
    setGraphSelection(getNextGraphSelection(candidate.current, base.current, mode.current));
    candidate.current = undefined;
  }, [setGraphSelection]);
  return { handleGraphSelectionStart, handleGraphSelectionChange, handleGraphSelectionEnd };
}

function useSelectedEntities(
  story: Story | undefined,
  exclusive: ExclusiveSelectionState,
  graphSelection: StoryGraphSelection | undefined,
) {
  const entities = getSelectedEntityRecords(story, exclusive);
  const {
    selected,
    selectedTriggerTarget,
    selectedGraphDecoration,
    selectedLocation,
    selectedCharacter,
    selectedStatDefinition,
    selectedItemDefinition,
  } = entities;
  const selectedContextReference = useSelectedContextReference(exclusive);
  const selectedCommentTarget = getSelectedCommentTarget({
    selected,
    selectedTriggerTarget,
    selectedLocation,
    selectedCharacter,
    selectedStatDefinition,
    selectedItemDefinition,
  });
  const hasInspectorSelection = hasAnyInspectorSelection({
    graphSelection,
    selected,
    selectedTriggerTarget,
    selectedGraphDecoration,
    selectedLocation,
    selectedCharacter,
    selectedStatDefinition,
    selectedItemDefinition,
    isCreatingStatDefinition: exclusive.isCreatingStatDefinition,
  });
  return {
    selected,
    selectedTriggerTarget,
    selectedGraphDecoration,
    selectedLocation,
    selectedCharacter,
    selectedStatDefinition,
    selectedItemDefinition,
    selectedContextReference,
    selectedCommentTarget,
    hasInspectorSelection,
  };
}

function getSelectedEntityRecords(story: Story | undefined, selection: ExclusiveSelectionState) {
  return {
    ...getPrimarySelectionRecords(story, selection),
    ...getContextSelectionRecords(story, selection),
  };
}

function getPrimarySelectionRecords(story: Story | undefined, selection: ExclusiveSelectionState) {
  return {
    selected: findInteraction(story, selection.selectedId),
    selectedTriggerTarget: findSelectedTrigger(story, selection.selectedTrigger),
    selectedGraphDecoration: story?.graphDecorations?.find(
      ({ id }) => id === selection.selectedGraphDecorationId,
    ),
    selectedLocation: story?.locations?.find(({ id }) => id === selection.selectedLocationId),
  };
}

function getContextSelectionRecords(story: Story | undefined, selection: ExclusiveSelectionState) {
  return {
    selectedCharacter: story?.characters?.find(({ id }) => id === selection.selectedCharacterId),
    selectedStatDefinition: story?.statDefinitions?.find(
      ({ id }) => id === selection.selectedStatDefinitionId,
    ),
    selectedItemDefinition: story?.itemDefinitions?.find(
      ({ id }) => id === selection.selectedItemDefinitionId,
    ),
  };
}

function useSelectedContextReference(exclusive: ExclusiveSelectionState) {
  const {
    selectedLocationId,
    selectedCharacterId,
    selectedStatDefinitionId,
    selectedItemDefinitionId,
  } = exclusive;
  return useMemo(
    () =>
      getSelectedContextReference({
        selectedLocationId,
        selectedCharacterId,
        selectedStatDefinitionId,
        selectedItemDefinitionId,
      }),
    [selectedCharacterId, selectedItemDefinitionId, selectedLocationId, selectedStatDefinitionId],
  );
}

function useSelectedGroup(story: Story | undefined, selectedGroupId: string | undefined) {
  const selectedGroup = story?.groups?.find(({ id }) => id === selectedGroupId);
  const groupInteractionIds = useMemo(
    () =>
      selectedGroup && story
        ? new Set(
            getGroupInteractionIds(story.groups ?? [], selectedGroup.id).filter((id) =>
              story.interactions.some((interaction) => interaction.id === id),
            ),
          )
        : undefined,
    [selectedGroup, story],
  );
  return { selectedGroup, groupInteractionIds };
}
