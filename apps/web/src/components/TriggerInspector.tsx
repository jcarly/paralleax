import { TriggerInspectorConditionGroups } from './TriggerInspectorConditionGroups';
import { TriggerInspectorNumericFields } from './TriggerInspectorNumericFields';
import type { TriggerInspectorProps } from './triggerInspector.types';

export function TriggerInspector(props: TriggerInspectorProps) {
  return (
    <div>
      <TriggerInspectorConditionGroups {...props} />
      <hr />
      <TriggerInspectorNumericFields {...props} />
    </div>
  );
}
