import { getTriggerAppearanceProbability, getTriggerTimerSeconds } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { InspectorCommentSlot } from '../features/comments/InspectorCommentField';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import type { TriggerInspectorProps } from './triggerInspector.types';

export function TriggerInspectorNumericFields(props: TriggerInspectorProps) {
  return (
    <>
      <TriggerProbabilityField {...props} />
      <TriggerTimerField {...props} />
    </>
  );
}

function TriggerProbabilityField(props: TriggerInspectorProps) {
  const { t } = useTranslation();
  const probability = getTriggerAppearanceProbability(props.trigger);
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'appearanceProbability' }}
      label={t('triggerInspector.appearanceProbability')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <div className="form-field form-field--compact">
        <div className="field-label-with-help">
          <span>{t('triggerInspector.appearanceProbability')}</span>
          <FieldHelpTooltip
            label={t('triggerInspector.appearanceProbability')}
            help={t('triggerInspector.appearanceProbabilityHelp')}
          />
        </div>
        <div className="trigger-probability-field">
          <input
            className="form-control form-control--compact"
            aria-label={t('triggerInspector.appearanceProbability')}
            defaultValue={probability}
            key={`${props.trigger.id}:${probability}`}
            max={100}
            min={0}
            type="number"
            onBlur={(event) => {
              saveProbability(props, event.currentTarget);
            }}
          />
          <span aria-hidden="true">%</span>
        </div>
      </div>
    </InspectorCommentSlot>
  );
}

function TriggerTimerField(props: TriggerInspectorProps) {
  const { t } = useTranslation();
  const seconds = getTriggerTimerSeconds(props.trigger);
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'timer' }}
      label={t('triggerInspector.timer')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <div className="form-field form-field--compact">
        <div className="field-label-with-help">
          <span>{t('triggerInspector.timer')}</span>
          <FieldHelpTooltip
            label={t('triggerInspector.timer')}
            help={t('triggerInspector.timerHelp')}
          />
        </div>
        <div className="trigger-probability-field">
          <input
            className="form-control form-control--compact"
            aria-label={t('triggerInspector.timer')}
            defaultValue={seconds ?? ''}
            key={`${props.trigger.id}:timer:${seconds ?? 'none'}`}
            min={0}
            placeholder="—"
            step={1}
            type="number"
            onBlur={(event) => {
              saveTimer(props, event.currentTarget);
            }}
          />
          <span aria-hidden="true">s</span>
        </div>
      </div>
    </InspectorCommentSlot>
  );
}

function saveProbability(props: TriggerInspectorProps, input: HTMLInputElement) {
  const value = Math.round(Math.min(100, Math.max(0, Number(input.value))));
  input.value = String(value);
  if (value === getTriggerAppearanceProbability(props.trigger)) {
    return;
  }
  void props.onSaveTrigger(props.interaction.id, props.trigger.id, {
    appearanceProbability: value,
  });
}

function saveTimer(props: TriggerInspectorProps, input: HTMLInputElement) {
  const rawValue = input.value.trim();
  const value = rawValue
    ? Math.round(Math.min(2_147_483_647, Math.max(0, Number(rawValue))))
    : null;
  input.value = value === null ? '' : String(value);
  if (value === getTriggerTimerSeconds(props.trigger)) {
    return;
  }
  void props.onSaveTrigger(props.interaction.id, props.trigger.id, { timerSeconds: value });
}
