import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConditionType } from '../triggerConditionAuthoring';

const conditionTypes: ConditionType[] = [
  'interaction',
  'location',
  'character',
  'stat',
  'item',
  'dateTime',
];

export function AddConditionControl({
  initiallyOpen = false,
  unavailableReasons,
  onAdd,
}: {
  initiallyOpen?: boolean;
  unavailableReasons: Record<ConditionType, string | undefined>;
  onAdd: (type: ConditionType) => void;
}) {
  const { t } = useTranslation();
  const [isChoosing, setIsChoosing] = useState(initiallyOpen);

  if (isChoosing) {
    return (
      <ConditionTypePicker
        unavailableReasons={unavailableReasons}
        onAdd={onAdd}
        onCancel={() => {
          setIsChoosing(false);
        }}
      />
    );
  }

  return (
    <button
      className="secondary trigger-add-condition"
      type="button"
      onClick={() => {
        setIsChoosing(true);
      }}
    >
      {t('triggerInspector.addCondition')}
    </button>
  );
}

function ConditionTypePicker({
  unavailableReasons,
  onAdd,
  onCancel,
}: {
  unavailableReasons: Record<ConditionType, string | undefined>;
  onAdd: (type: ConditionType) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const tooltipIdPrefix = useId();
  return (
    <div
      aria-label={t('triggerInspector.conditionType')}
      className="trigger-condition-picker"
      role="group"
    >
      <div className="trigger-condition-picker-header">
        <span>{t('triggerInspector.chooseConditionType')}</span>
        <button
          aria-label={t('triggerInspector.cancelAddCondition')}
          className="ghost trigger-condition-picker-cancel"
          title={t('triggerInspector.cancelAddCondition')}
          type="button"
          onClick={onCancel}
        >
          ×
        </button>
      </div>
      <ConditionTypeOptions
        tooltipIdPrefix={tooltipIdPrefix}
        unavailableReasons={unavailableReasons}
        onAdd={onAdd}
        onChooseAnother={onCancel}
      />
    </div>
  );
}

function ConditionTypeOptions({
  tooltipIdPrefix,
  unavailableReasons,
  onAdd,
  onChooseAnother,
}: {
  tooltipIdPrefix: string;
  unavailableReasons: Record<ConditionType, string | undefined>;
  onAdd: (type: ConditionType) => void;
  onChooseAnother: () => void;
}) {
  return (
    <div className="trigger-condition-type-options">
      {conditionTypes.map((type) => (
        <ConditionTypeOption
          key={type}
          type={type}
          tooltipId={`${tooltipIdPrefix}-${type}`}
          unavailableReason={unavailableReasons[type]}
          onAdd={onAdd}
          onChooseAnother={onChooseAnother}
        />
      ))}
    </div>
  );
}

function ConditionTypeOption({
  type,
  tooltipId,
  unavailableReason,
  onAdd,
  onChooseAnother,
}: {
  type: ConditionType;
  tooltipId: string;
  unavailableReason: string | undefined;
  onAdd: (type: ConditionType) => void;
  onChooseAnother: () => void;
}) {
  const { t } = useTranslation();
  const isUnavailable = unavailableReason !== undefined && unavailableReason !== '';
  return (
    <div
      aria-describedby={isUnavailable ? tooltipId : undefined}
      className="trigger-condition-type-option"
      title={unavailableReason}
    >
      <button
        aria-describedby={isUnavailable ? tooltipId : undefined}
        aria-disabled={isUnavailable || undefined}
        className="secondary"
        title={unavailableReason}
        type="button"
        onClick={() => {
          if (isUnavailable) {
            return;
          }
          onAdd(type);
          onChooseAnother();
        }}
      >
        {t(`triggerInspector.conditionTypes.${type}`)}
      </button>
      {isUnavailable ? (
        <span className="trigger-condition-type-tooltip" id={tooltipId} role="tooltip">
          {unavailableReason}
        </span>
      ) : null}
    </div>
  );
}
