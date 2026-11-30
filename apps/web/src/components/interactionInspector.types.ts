import type { Interaction, Story } from '@paralleax/shared';
import type {
  InspectorSemanticCommentProps,
  InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';

export type InteractionInspectorProps = {
  story: Story;
  interaction: Interaction;
  onChange: (story: Story) => void;
  onPatch: (id: string, patch: Partial<Interaction>) => Promise<boolean | void>;
  onContentSaved?: (body: string) => void;
  onSelectInteraction?: (interactionId: string) => void;
  onAddOption?: () => void | Promise<void>;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;

export type InteractionInspectorContextProps = Pick<
  InteractionInspectorProps,
  | 'story'
  | 'interaction'
  | 'onChange'
  | 'onPatch'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;
