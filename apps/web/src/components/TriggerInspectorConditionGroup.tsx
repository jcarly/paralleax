import type { Story, TriggerCondition, TriggerConditionGroup } from '@paralleax/shared';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { conditionUnavailableReasons, createTriggerCondition } from '../triggerConditionAuthoring';
import { describeTriggerCondition } from '../triggerConditionPresentation';
import { AddConditionControl, TriggerConditionFields } from './TriggerConditionEditor';

export type TriggerConditionGroupSectionProps = {
  story: Story;
  interactionId: string;
  group: TriggerConditionGroup;
  groupIndex: number;
  groups: TriggerConditionGroup[];
  editingConditionKey: string | null;
  activeConditionRef: RefObject<HTMLDivElement | null>;
  pendingConditionFocusRef: RefObject<boolean>;
  onEditingConditionChange: (key: string | null) => void;
  onSaveGroups: (groups: TriggerConditionGroup[]) => Promise<void>;
  onUpdateGroup: (groupId: string, conditions: TriggerCondition[]) => Promise<void>;
  onPrepareConditionFocus: () => void;
};

export function TriggerConditionGroupSection(props: TriggerConditionGroupSectionProps) {
  const { t } = useTranslation();
  return (
    <div className="trigger-variant">
      {props.groupIndex > 0 ? <div className="or-divider">{t('triggerInspector.or')}</div> : null}
      {props.groups.length > 1 ? <TriggerConditionGroupHeader {...props} /> : null}
      <TriggerConditionRows {...props} />
      <TriggerGroupAddCondition {...props} />
    </div>
  );
}

function TriggerConditionGroupHeader({
  groups,
  group,
  onSaveGroups,
}: TriggerConditionGroupSectionProps) {
  const { t } = useTranslation();
  return (
    <div className="trigger-variant-header editor-heading-row">
      <button
        aria-label={t('triggerInspector.deleteGroup')}
        className="ghost danger trigger-variant-delete"
        title={t('triggerInspector.deleteGroup')}
        type="button"
        onClick={() => {
          void onSaveGroups(groups.filter(({ id }) => id !== group.id));
        }}
      >
        ×
      </button>
    </div>
  );
}

function TriggerConditionRows(props: TriggerConditionGroupSectionProps) {
  const { t } = useTranslation();
  const { group } = props;
  return (
    <div className="conditions" role="group" aria-label={t('triggerInspector.title')}>
      {group.conditions.length === 0 ? (
        <p className="condition-empty" role="status">
          {t('triggerInspector.noConditions')}
        </p>
      ) : null}
      {group.conditions.map((condition, index) => {
        const conditionKey = `${group.id}:${index}`;
        return (
          <TriggerConditionRow key={conditionKey} {...props} condition={condition} index={index} />
        );
      })}
    </div>
  );
}

function TriggerConditionRow({
  story,
  interactionId,
  group,
  index,
  condition,
  editingConditionKey,
  activeConditionRef,
  onEditingConditionChange,
  onUpdateGroup,
}: TriggerConditionGroupSectionProps & { index: number; condition: TriggerCondition }) {
  const { t } = useTranslation();
  const conditionKey = `${group.id}:${index}`;
  const description = describeTriggerCondition(story, condition, t);
  return (
    <div
      role="group"
      aria-label={description}
      className="condition-row-wrap"
      ref={editingConditionKey === conditionKey ? activeConditionRef : undefined}
    >
      {index > 0 ? (
        <div className="condition-connector" aria-label={t('triggerInspector.and')}>
          {t('triggerInspector.and')}
        </div>
      ) : null}
      <div className="condition">
        <TriggerConditionRowEditor
          story={story}
          interactionId={interactionId}
          group={group}
          index={index}
          condition={condition}
          editing={editingConditionKey === conditionKey}
          conditionKey={conditionKey}
          description={description}
          onEditingConditionChange={onEditingConditionChange}
          onUpdateGroup={onUpdateGroup}
        />
        <TriggerConditionDeleteButton group={group} index={index} onUpdateGroup={onUpdateGroup} />
      </div>
    </div>
  );
}

function TriggerConditionDeleteButton({
  group,
  index,
  onUpdateGroup,
}: Pick<TriggerConditionGroupSectionProps, 'group' | 'onUpdateGroup'> & { index: number }) {
  const { t } = useTranslation();
  return (
    <button
      aria-label={t('triggerInspector.deleteCondition', { number: index + 1 })}
      className="ghost danger"
      type="button"
      onClick={() => {
        void onUpdateGroup(
          group.id,
          group.conditions.filter((_, itemIndex) => itemIndex !== index),
        );
      }}
    >
      ×
    </button>
  );
}

function TriggerConditionRowEditor(props: {
  story: Story;
  interactionId: string;
  group: TriggerConditionGroup;
  index: number;
  condition: TriggerCondition;
  editing: boolean;
  conditionKey: string;
  description: string;
  onEditingConditionChange: (key: string | null) => void;
  onUpdateGroup: (groupId: string, conditions: TriggerCondition[]) => Promise<void>;
}) {
  return props.editing ? (
    <TriggerConditionFieldsEditor {...props} />
  ) : (
    <TriggerConditionSummary
      description={props.description}
      conditionKey={props.conditionKey}
      onEditingConditionChange={props.onEditingConditionChange}
    />
  );
}

function TriggerConditionSummary({
  description,
  conditionKey,
  onEditingConditionChange,
}: Pick<
  Parameters<typeof TriggerConditionRowEditor>[0],
  'description' | 'conditionKey' | 'onEditingConditionChange'
>) {
  const { t } = useTranslation();
  return (
    <button
      aria-expanded={false}
      aria-label={`${t('triggerInspector.editCondition')}: ${description}`}
      className="condition-summary"
      data-testid="condition-summary"
      type="button"
      onClick={() => {
        onEditingConditionChange(conditionKey);
      }}
    >
      {description}
    </button>
  );
}

function TriggerConditionFieldsEditor({
  story,
  interactionId,
  group,
  index,
  condition,
  onUpdateGroup,
}: Pick<
  Parameters<typeof TriggerConditionRowEditor>[0],
  'story' | 'interactionId' | 'group' | 'index' | 'condition' | 'onUpdateGroup'
>) {
  return (
    <div className="condition-fields">
      <TriggerConditionFields
        condition={condition}
        currentInteractionId={interactionId}
        story={story}
        onChange={(nextCondition) => {
          const next = [...group.conditions];
          next[index] = nextCondition;
          void onUpdateGroup(group.id, next);
        }}
      />
    </div>
  );
}

function TriggerGroupAddCondition(props: TriggerConditionGroupSectionProps) {
  const { t } = useTranslation();
  return (
    <AddConditionControl
      unavailableReasons={conditionUnavailableReasons(props.story, props.interactionId, t)}
      onAdd={(type) => {
        const condition = createTriggerCondition(props.story, props.interactionId, type);
        if (!condition) {
          return;
        }
        const nextConditions = [...props.group.conditions, condition];
        props.onPrepareConditionFocus();
        props.onEditingConditionChange(`${props.group.id}:${nextConditions.length - 1}`);
        void props.onUpdateGroup(props.group.id, nextConditions);
      }}
    />
  );
}
