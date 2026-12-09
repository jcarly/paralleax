import { InteractionInspectorBodySection } from './InteractionInspectorBodySection';
import { InteractionInspectorContextSection } from './InteractionInspectorContextSection';
import { InteractionInspectorEffectsSection } from './InteractionInspectorEffectsSection';
import { InteractionInspectorOptionsSection } from './InteractionInspectorOptionsSection';
import { InteractionInspectorTitleSection } from './InteractionInspectorTitleSection';
import type { InteractionInspectorProps } from './interactionInspector.types';

export function InteractionInspector(props: InteractionInspectorProps) {
  return <InteractionInspectorView key={props.interaction.id} props={props} />;
}

function InteractionInspectorView({ props }: { props: InteractionInspectorProps }) {
  return (
    <div className="interaction-inspector">
      <div className="interaction-inspector-presentation">
        <InteractionInspectorTitleSection {...props} />
        <InteractionInspectorContextSection {...props} />
        <InteractionInspectorBodySection {...props} />
      </div>
      <InteractionInspectorEffectsSection {...props} />
      <InteractionInspectorOptionsSection {...props} />
    </div>
  );
}
