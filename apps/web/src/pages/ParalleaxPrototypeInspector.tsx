import { useState } from 'react';
import { isNonEmptyString } from '@paralleax/shared';
import { EffectList } from './ParalleaxPrototypeEffects.js';
import { TriggerConditionGroup, type ConditionKind } from './ParalleaxPrototypeConditions.js';
import { Field } from './ParalleaxPrototypeFields.js';
import {
  CharacterContent,
  ItemContent,
  LocationContent,
  MediaPreview,
  StatContent,
} from './ParalleaxPrototypeEntityInspectorContent.js';
import {
  icons,
  prototypeEntities,
  type InspectorKind,
  type PrototypeEntity,
} from './ParalleaxPrototypeData.js';

const compactControl = 'form-control form-control--compact';

const inspectorNames: Record<InspectorKind, string> = {
  interaction: 'The hidden passage',
  trigger: 'Trust is earned',
  character: 'Mara Venn',
  location: 'The Glasshouse',
  stat: 'Trust',
  item: 'Leather satchel',
};

export function Inspector({
  kind,
  entityId,
  onClose,
}: {
  kind: InspectorKind;
  entityId?: string;
  onClose: () => void;
}) {
  const entity = isNonEmptyString(entityId) ? prototypeEntities[entityId] : undefined;
  return (
    <aside className="pp-inspector">
      <InspectorHeading kind={kind} name={entity?.name ?? inspectorNames[kind]} onClose={onClose} />
      <InspectorContent kind={kind} entity={entity} entityId={entityId} />
    </aside>
  );
}

function InspectorHeading({
  kind,
  name,
  onClose,
}: {
  kind: InspectorKind;
  name: string;
  onClose: () => void;
}) {
  return (
    <div className="pp-inspector-head">
      <div>
        <small>
          {icons[kind]} {kind}
        </small>
        <h2>{name}</h2>
      </div>
      <button onClick={onClose}>×</button>
    </div>
  );
}

function InspectorContent({
  kind,
  entity,
  entityId,
}: {
  kind: InspectorKind;
  entity: PrototypeEntity | undefined;
  entityId: string | undefined;
}) {
  switch (kind) {
    case 'interaction':
      return <InteractionContent />;
    case 'trigger':
      return <TriggerContent />;
    case 'character':
      return <CharacterContent entity={entity} />;
    case 'location':
      return <LocationContent entity={entity} />;
    case 'stat':
      return <StatContent entity={entity} />;
    case 'item':
      return <ItemContent entity={entity} entityId={entityId} />;
  }
}

function InteractionContent() {
  return (
    <>
      <Field label="Card title">
        <input className={compactControl} defaultValue="The hidden passage" />
      </Field>
      <Field label="Story text">
        <textarea
          className={compactControl}
          rows={7}
          defaultValue="Mara runs her fingers along the cracked tiles. One of them gives way, revealing a narrow passage into the dark."
        />
      </Field>
      <MediaPreview className="pp-passage" fileName="passage.jpg" />
      <Field label="Location">
        <select className={compactControl} defaultValue="glass">
          <option value="glass">The Glasshouse</option>
          <option>Market square</option>
        </select>
      </Field>
      <InteractionTiming />
      <ParticipantFields />
      <InteractionEffects />
      <InteractionOptions />
    </>
  );
}

type DurationMode = 'delay' | 'fixed';

function InteractionTiming() {
  const [durationMode, setDurationMode] = useState<DurationMode>('delay');
  return (
    <div className="pp-timing-block">
      <div className="pp-section-title">
        <b>Interaction duration</b>
      </div>
      <Field label="Advance story time">
        <select
          className={compactControl}
          value={durationMode}
          onChange={(event) => {
            setDurationModeFromInput(event.target.value, setDurationMode);
          }}
        >
          <option value="delay">By a duration</option>
          <option value="fixed">To a fixed date and time</option>
        </select>
      </Field>
      <DurationFields mode={durationMode} />
    </div>
  );
}

function setDurationModeFromInput(value: string, setMode: (mode: DurationMode) => void) {
  if (value === 'delay' || value === 'fixed') {
    setMode(value);
  }
}

function DurationFields({ mode }: { mode: DurationMode }) {
  if (mode === 'fixed') {
    return (
      <Field label="Advance to">
        <input className={compactControl} type="datetime-local" defaultValue="2026-10-14T23:40" />
      </Field>
    );
  }
  return (
    <div className="pp-split">
      <Field label="Duration">
        <input className={compactControl} type="number" min="0" defaultValue="15" />
      </Field>
      <Field label="Unit">
        <select className={compactControl}>
          <option>Minutes</option>
          <option>Hours</option>
          <option>Days</option>
        </select>
      </Field>
    </div>
  );
}

function ParticipantFields() {
  return (
    <details className="pp-accordion" open>
      <summary>
        <span>◉ Characters present</span>
        <b>2</b>
      </summary>
      <div className="pp-chip-list">
        <button>
          <span className="pp-thumb pp-mara">MV</span>Mara Venn ×
        </button>
        <button>
          <span className="pp-thumb pp-ivo">IH</span>Ivo Hale ×
        </button>
        <button className="pp-add-chip">＋ Add character</button>
      </div>
    </details>
  );
}

function InteractionEffects() {
  return (
    <>
      <details className="pp-accordion" open>
        <summary>
          <span>↗ Stat effects</span>
          <b>1</b>
        </summary>
        <EffectList kind="stat" />
      </details>
      <details className="pp-accordion" open>
        <summary>
          <span>▣ Item effects</span>
          <b>2</b>
        </summary>
        <EffectList kind="item" initialCount={2} />
      </details>
    </>
  );
}

function InteractionOptions() {
  return (
    <>
      <div className="pp-section-title">
        <b>Options</b>
        <button>＋ Add option</button>
      </div>
      <div className="pp-option-row">
        <span>Open the hidden door</span>
        <small>→ Trust is earned</small>
      </div>
      <div className="pp-option-row">
        <span>Return upstairs</span>
        <small>→ A quiet warning</small>
      </div>
    </>
  );
}

function TriggerContent() {
  const [triggerGroups, setTriggerGroups] = useState<number[]>([1, 2]);
  return (
    <>
      <p className="pp-hint">
        This marker groups alternative routes between the same source and destination. Each
        condition group is a distinct trigger. Conditions inside one group are combined with AND;
        matching any group makes the route available.
      </p>
      <div className="pp-route-summary">
        <span>From</span>
        <b>The hidden passage</b>
        <span>To</span>
        <b>Enter the passage</b>
      </div>
      <div className="pp-section-title">
        <b>Alternative condition groups</b>
        <button
          onClick={() => {
            setTriggerGroups((current) => [...current, Date.now()]);
          }}
        >
          ＋ Add OR group
        </button>
      </div>
      <div className="pp-or-stack">
        {triggerGroups.map((groupId, index) => (
          <TriggerGroup
            key={groupId}
            index={index}
            total={triggerGroups.length}
            onRemove={removeGroup(setTriggerGroups, groupId)}
          />
        ))}
      </div>
      <div className="pp-trigger-summary">
        <span>Destination</span>
        <b>Enter the passage</b>
        <small>Effects and duration are configured on that interaction.</small>
      </div>
    </>
  );
}

function removeGroup(
  setGroups: (update: (current: number[]) => number[]) => void,
  groupId: number,
) {
  return () => {
    setGroups((current) => current.filter((id) => id !== groupId));
  };
}

function TriggerGroup({
  index,
  total,
  onRemove,
}: {
  index: number;
  total: number;
  onRemove: () => void;
}) {
  const initialConditions: ConditionKind[] =
    index === 0 ? ['character-stat', 'location'] : index === 1 ? ['visited'] : ['character-stat'];
  return (
    <div>
      {index > 0 && (
        <div className="pp-or-separator">
          <span>OR</span>
        </div>
      )}
      <TriggerConditionGroup
        title={`Condition group ${index + 1}`}
        initialConditions={initialConditions}
        onRemove={total > 1 ? onRemove : undefined}
      />
    </div>
  );
}
