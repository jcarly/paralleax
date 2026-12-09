import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isNonEmptyString } from '@paralleax/shared';
import type { EffectType } from './interactionInspectorEffectsModel';

type AddInteractionEffectControlProps = {
  unavailableReasons: Record<EffectType, string | undefined>;
  onAdd: (type: EffectType) => void;
};

export function AddInteractionEffectControl(props: AddInteractionEffectControlProps) {
  const { t } = useTranslation();
  const [isChoosing, setIsChoosing] = useState(false);
  if (!isChoosing) {
    return (
      <button
        aria-label={t('interactionInspector.addEffect')}
        className="ghost interaction-add-effect"
        title={t('interactionInspector.addEffect')}
        type="button"
        onClick={() => {
          setIsChoosing(true);
        }}
      >
        <span aria-hidden="true">Δ+</span>
      </button>
    );
  }
  return (
    <EffectTypePicker
      unavailableReasons={props.unavailableReasons}
      onAdd={(type) => {
        props.onAdd(type);
        setIsChoosing(false);
      }}
      onCancel={() => {
        setIsChoosing(false);
      }}
    />
  );
}

function EffectTypePicker({
  unavailableReasons,
  onAdd,
  onCancel,
}: AddInteractionEffectControlProps & { onCancel: () => void }) {
  const { t } = useTranslation();
  const tooltipIdPrefix = useId();
  return (
    <div
      aria-label={t('interactionInspector.effectType')}
      className="interaction-effect-picker"
      role="group"
    >
      <div className="interaction-effect-picker-header">
        <span>{t('interactionInspector.chooseEffectType')}</span>
        <button
          aria-label={t('interactionInspector.cancelAddEffect')}
          className="ghost interaction-effect-picker-cancel"
          title={t('interactionInspector.cancelAddEffect')}
          type="button"
          onClick={onCancel}
        >
          ×
        </button>
      </div>
      <div className="interaction-effect-type-options">
        <EffectTypeOption
          type="stat"
          tooltipId={`${tooltipIdPrefix}-stat`}
          unavailableReason={unavailableReasons.stat}
          onAdd={onAdd}
        />
        <EffectTypeOption
          type="inventory"
          tooltipId={`${tooltipIdPrefix}-inventory`}
          unavailableReason={unavailableReasons.inventory}
          onAdd={onAdd}
        />
      </div>
    </div>
  );
}

function EffectTypeOption({
  type,
  tooltipId,
  unavailableReason,
  onAdd,
}: {
  type: EffectType;
  tooltipId: string;
  unavailableReason: string | undefined;
  onAdd: (type: EffectType) => void;
}) {
  const { t } = useTranslation();
  const unavailable = unavailableReason !== undefined;
  return (
    <div className="interaction-effect-type-option">
      <button
        aria-describedby={unavailable ? tooltipId : undefined}
        aria-disabled={unavailable}
        className="secondary"
        title={unavailableReason}
        type="button"
        onClick={() => {
          if (!unavailable) {
            onAdd(type);
          }
        }}
      >
        {t(`interactionInspector.effectTypes.${type}`)}
      </button>
      {isNonEmptyString(unavailableReason) ? (
        <FieldHelpTooltipTriggerText tooltipId={tooltipId} help={unavailableReason} />
      ) : null}
    </div>
  );
}

function FieldHelpTooltipTriggerText({ tooltipId, help }: { tooltipId: string; help: string }) {
  return (
    <span className="interaction-effect-type-tooltip" id={tooltipId} role="tooltip">
      {help}
    </span>
  );
}
