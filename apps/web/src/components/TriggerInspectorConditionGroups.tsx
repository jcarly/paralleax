import {
  getTriggerConditionGroups,
  type TriggerCondition,
  type TriggerConditionGroup,
} from '@paralleax/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { InspectorCommentSlot } from '../features/comments/InspectorCommentField';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import { TriggerConditionGroupSection } from './TriggerInspectorConditionGroup';
import type { TriggerInspectorProps } from './triggerInspector.types';

type TriggerInspectorConditionGroupsProps = Pick<
  TriggerInspectorProps,
  | 'story'
  | 'interaction'
  | 'trigger'
  | 'onSaveTrigger'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

type TriggerConditionGroupsListProps = {
  story: TriggerInspectorProps['story'];
  interactionId: string;
  groups: TriggerConditionGroup[];
  editingConditionKey: string | null;
  activeConditionRef: RefObject<HTMLDivElement | null>;
  pendingConditionFocusRef: RefObject<boolean>;
  onEditingConditionChange: (key: string | null) => void;
  onSaveGroups: (groups: TriggerConditionGroup[]) => Promise<void>;
  onUpdateGroup: (groupId: string, conditions: TriggerCondition[]) => Promise<void>;
  onPrepareConditionFocus: () => void;
};

export function TriggerInspectorConditionGroups(props: TriggerInspectorConditionGroupsProps) {
  const { t } = useTranslation();
  const groups = getTriggerConditionGroups(props.trigger);
  const editor = useTriggerConditionEditor(props, groups);
  return (
    <>
      <div className="field-heading-with-help">
        <h3>{t('triggerInspector.title')}</h3>
        <FieldHelpTooltip
          label={t('triggerInspector.title')}
          help={t('triggerInspector.variantsHelp')}
        />
      </div>
      <InspectorCommentSlot
        slot={{ kind: 'section', section: 'conditions' }}
        label={t('triggerInspector.title')}
        semanticCommentCounts={props.semanticCommentCounts}
        onOpenSemanticComments={props.onOpenSemanticComments}
      >
        <TriggerConditionGroupsList
          story={props.story}
          interactionId={props.interaction.id}
          groups={groups}
          editingConditionKey={editor.editingConditionKey}
          activeConditionRef={editor.activeConditionRef}
          pendingConditionFocusRef={editor.pendingConditionFocusRef}
          onEditingConditionChange={editor.setEditingConditionKey}
          onSaveGroups={editor.saveGroups}
          onUpdateGroup={editor.updateGroup}
          onPrepareConditionFocus={editor.prepareConditionFocus}
        />
      </InspectorCommentSlot>
    </>
  );
}

function useTriggerConditionEditor(
  props: TriggerInspectorConditionGroupsProps,
  groups: TriggerConditionGroup[],
) {
  const { interaction, trigger, onSaveTrigger } = props;
  const [editingConditionKey, setEditingConditionKey] = useState<string | null>(null);
  const activeConditionRef = useRef<HTMLDivElement>(null);
  const pendingConditionFocusRef = useRef(false);
  const prepareConditionFocus = useCallback(() => {
    pendingConditionFocusRef.current = true;
  }, []);
  useCollapseConditionEditor(editingConditionKey, setEditingConditionKey, activeConditionRef);
  useFocusNewConditionEditor(editingConditionKey, activeConditionRef, pendingConditionFocusRef);
  const saveGroups = useCallback(
    (conditionGroups: TriggerConditionGroup[]) =>
      onSaveTrigger(interaction.id, trigger.id, { conditionGroups }),
    [interaction.id, onSaveTrigger, trigger.id],
  );
  const updateGroup = useCallback(
    (groupId: string, conditions: TriggerCondition[]) =>
      saveGroups(groups.map((group) => (group.id === groupId ? { ...group, conditions } : group))),
    [groups, saveGroups],
  );
  return {
    editingConditionKey,
    setEditingConditionKey,
    activeConditionRef,
    pendingConditionFocusRef,
    prepareConditionFocus,
    saveGroups,
    updateGroup,
  };
}

function useCollapseConditionEditor(
  editingConditionKey: string | null,
  setEditingConditionKey: (
    key: string | null | ((current: string | null) => string | null),
  ) => void,
  activeConditionRef: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const conditionKey = editingConditionKey;
    const row = activeConditionRef.current;
    if (conditionKey === null || row === null) {
      return;
    }
    const collapseOnFocusOut = (event: FocusEvent) => {
      const nextTarget = event.relatedTarget;
      if (!(nextTarget instanceof Node) || !row.contains(nextTarget)) {
        setEditingConditionKey((current) => (current === conditionKey ? null : current));
      }
    };
    const collapseOnEnter = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        setEditingConditionKey((current) => (current === conditionKey ? null : current));
      }
    };
    row.addEventListener('focusout', collapseOnFocusOut);
    row.addEventListener('keyup', collapseOnEnter);
    return () => {
      row.removeEventListener('focusout', collapseOnFocusOut);
      row.removeEventListener('keyup', collapseOnEnter);
    };
  }, [activeConditionRef, editingConditionKey, setEditingConditionKey]);
}

function useFocusNewConditionEditor(
  editingConditionKey: string | null,
  activeConditionRef: RefObject<HTMLDivElement | null>,
  pendingConditionFocusRef: RefObject<boolean>,
) {
  useLayoutEffect(() => {
    if (editingConditionKey === null || !pendingConditionFocusRef.current) {
      return;
    }
    const editor = activeConditionRef.current;
    pendingConditionFocusRef.current = false;
    (
      editor?.querySelector<HTMLElement>('select, input, textarea') ??
      editor?.querySelector<HTMLElement>('button:not(.condition-summary)')
    )?.focus();
  }, [activeConditionRef, editingConditionKey, pendingConditionFocusRef]);
}

function TriggerConditionGroupsList(props: TriggerConditionGroupsListProps) {
  const { t } = useTranslation();
  return (
    <>
      {props.groups.map((group, groupIndex) => (
        <TriggerConditionGroupSection
          key={group.id}
          story={props.story}
          interactionId={props.interactionId}
          group={group}
          groupIndex={groupIndex}
          groups={props.groups}
          editingConditionKey={props.editingConditionKey}
          activeConditionRef={props.activeConditionRef}
          pendingConditionFocusRef={props.pendingConditionFocusRef}
          onEditingConditionChange={props.onEditingConditionChange}
          onSaveGroups={props.onSaveGroups}
          onUpdateGroup={props.onUpdateGroup}
          onPrepareConditionFocus={props.onPrepareConditionFocus}
        />
      ))}
      <button
        className="trigger-add-group"
        type="button"
        onClick={() => {
          void props.onSaveGroups([
            ...props.groups,
            { id: createConditionGroupId(), conditions: [] },
          ]);
        }}
      >
        <span aria-hidden="true" className="trigger-add-group-icon">
          +
        </span>
        <span>{t('triggerInspector.addGroup')}</span>
      </button>
    </>
  );
}

function createConditionGroupId(): string {
  const randomUUID: unknown = Reflect.get(globalThis.crypto, 'randomUUID');
  if (typeof randomUUID === 'function') {
    const generatedId: unknown = Reflect.apply(randomUUID, globalThis.crypto, []);
    if (typeof generatedId === 'string' && generatedId.length > 0) {
      return generatedId;
    }
  }
  return `condition-group-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
