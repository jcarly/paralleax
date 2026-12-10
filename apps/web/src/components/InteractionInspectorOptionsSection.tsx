import { useTranslation } from 'react-i18next';
import { getOptionDestinations } from '../features/story/choiceLabelDiagnostics';
import { ChoiceLabelErrorIcon } from '../features/story/ChoiceLabelError';
import { InteractionLabel } from '../features/story/InteractionLabel';
import { choiceLabelForDisplay } from '../features/story/interactionTitlePresentation';
import type { InteractionInspectorProps } from './interactionInspector.types';

type InteractionInspectorOptionsProps = Pick<
  InteractionInspectorProps,
  'story' | 'interaction' | 'onSelectInteraction' | 'onAddOption'
>;

export function InteractionInspectorOptionsSection(props: InteractionInspectorOptionsProps) {
  const { t } = useTranslation();
  const destinations = getOptionDestinations(props.story, props.interaction.id);
  return (
    <section className="interaction-inspector-options">
      <h3 className="sr-only">{t('interactionInspector.options')}</h3>
      {destinations.length > 0 ? (
        <ul className="interaction-inspector-option-list">
          {destinations.map((destination, index) => (
            <InteractionOptionRow
              key={destination.id}
              destination={destination}
              index={index}
              count={destinations.length}
              onSelect={() => props.onSelectInteraction?.(destination.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="hint">{t('interactionInspector.noOptions')}</p>
      )}
      {props.onAddOption ? <AddInteractionOptionButton onAdd={props.onAddOption} /> : null}
    </section>
  );
}

function InteractionOptionRow({
  destination,
  index,
  count,
  onSelect,
}: {
  destination: ReturnType<typeof getOptionDestinations>[number];
  index: number;
  count: number;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const label = choiceLabelForDisplay(destination, { index, count }, t, 'author');
  return (
    <li>
      <button
        className="interaction-inspector-readout interaction-inspector-option-readout"
        type="button"
        onClick={onSelect}
      >
        <InteractionLabel
          label={label.label}
          className={`${label.authored ? '' : 'interaction-label-fallback'}${label.needsLabel ? ' choice-label-error' : ''}`}
          suffix={label.needsLabel ? <ChoiceLabelErrorIcon /> : undefined}
        />
        <i className="interaction-inspector-option-arrow" aria-hidden="true">
          →
        </i>
      </button>
    </li>
  );
}

function AddInteractionOptionButton({
  onAdd,
}: {
  onAdd: NonNullable<InteractionInspectorProps['onAddOption']>;
}) {
  const { t } = useTranslation();
  return (
    <button
      aria-label={t('interactionInspector.addOption')}
      className="ghost interaction-inspector-add-option"
      title={t('interactionInspector.addOption')}
      type="button"
      onClick={() => void onAdd()}
    >
      <span aria-hidden="true">+</span>
    </button>
  );
}
