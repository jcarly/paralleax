import { updateInteractionInStory, type Interaction } from '@paralleax/shared';
import type { InteractionInspectorContextProps } from './interactionInspector.types';

export function updateCharacterPresence(
  props: InteractionInspectorContextProps,
  characterId: string,
  selected: boolean,
) {
  const currentIds = props.interaction.characterIds ?? [];
  const characterIds = selected
    ? [...currentIds, characterId]
    : currentIds.filter((id) => id !== characterId);
  updateInteraction(props, { characterIds });
  void props.onPatch(props.interaction.id, { characterIds });
}

export function updateInteraction(
  props: InteractionInspectorContextProps,
  patch: Partial<Interaction>,
) {
  props.onChange(updateInteractionInStory(props.story, props.interaction.id, patch));
}

export function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase();
}
