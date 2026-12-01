import { useStoryInteractionActions } from './storyInteractionPersistence';
import { useGraphDecorationActions } from './storyGraphDecorationPersistence';
import {
  type StoryGraphPersistenceContext,
  type StoryGraphPersistenceDependencies,
} from './storyGraphPersistenceTypes';
import { useStoryTriggerActions } from '../graph/storyTriggerPersistence';

const ignoreConnectionConflict = () => {};

export function useStoryGraphPersistence(dependencies: StoryGraphPersistenceDependencies) {
  const context: StoryGraphPersistenceContext = {
    ...dependencies,
    onConnectionConflict: dependencies.onConnectionConflict ?? ignoreConnectionConflict,
  };
  const triggers = useStoryTriggerActions(context);
  const interactions = useStoryInteractionActions(context, triggers.createConnectionTrigger);
  const decorations = useGraphDecorationActions(context);

  return {
    saveTrigger: triggers.saveTrigger,
    moveTrigger: triggers.moveTrigger,
    saveGraphPositions: triggers.saveGraphPositions,
    deleteTrigger: triggers.deleteTrigger,
    deleteTriggerInput: triggers.deleteTriggerInput,
    connectInteractions: triggers.connectInteractions,
    connectToExistingTrigger: triggers.connectToExistingTrigger,
    createRoot: interactions.createRoot,
    createChild: interactions.createChild,
    createChildFromInteraction: interactions.createChildFromInteraction,
    createParentForInteraction: interactions.createParentForInteraction,
    patchInteraction: interactions.patchInteraction,
    deleteInteraction: interactions.deleteInteraction,
    createGraphDecoration: decorations.createGraphDecoration,
    updateGraphDecoration: decorations.updateGraphDecoration,
    deleteGraphDecoration: decorations.deleteGraphDecoration,
  };
}
