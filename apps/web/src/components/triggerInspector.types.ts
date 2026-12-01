import type { Interaction, Story, UpdateTriggerInput } from '@paralleax/shared';
import type { InspectorSemanticCommentProps } from '../features/comments/InspectorCommentField';

export type TriggerInspectorProps = {
  story: Story;
  interaction: Interaction;
  trigger: Interaction['triggers'][number];
  onSaveTrigger: (
    interactionId: string,
    triggerId: string,
    input: UpdateTriggerInput,
  ) => Promise<void>;
} & InspectorSemanticCommentProps;
