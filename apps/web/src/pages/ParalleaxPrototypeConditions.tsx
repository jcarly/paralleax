import { useState } from 'react';

export type ConditionKind =
  'character-stat' | 'item-stat' | 'has-item' | 'location' | 'visited' | 'story-time';

const conditionOptions: Array<{ value: ConditionKind; label: string }> = [
  { value: 'character-stat', label: 'Character stat' },
  { value: 'item-stat', label: 'Item stat' },
  { value: 'has-item', label: 'Has item' },
  { value: 'location', label: 'Current location' },
  { value: 'visited', label: 'Interaction visited' },
  { value: 'story-time', label: 'Story time' },
];

const compactControl = 'form-control form-control--compact';

export function TriggerConditionRow({
  initialKind = 'character-stat',
  onRemove,
}: {
  initialKind?: ConditionKind;
  onRemove: () => void;
}) {
  const [conditionKind, setConditionKind] = useState<ConditionKind>(initialKind);
  return (
    <div className="pp-dynamic-condition">
      <ConditionType value={conditionKind} onChange={setConditionKind} onRemove={onRemove} />
      <ConditionFields kind={conditionKind} />
    </div>
  );
}

function ConditionType({
  value,
  onChange,
  onRemove,
}: {
  value: ConditionKind;
  onChange: (value: ConditionKind) => void;
  onRemove: () => void;
}) {
  return (
    <div className="pp-condition-type">
      <select
        className={compactControl}
        value={value}
        onChange={(event) => {
          const nextValue = event.target.value;
          if (isConditionKind(nextValue)) {
            onChange(nextValue);
          }
        }}
      >
        {conditionOptions.map(({ value: optionValue, label }) => (
          <option key={optionValue} value={optionValue}>
            {label}
          </option>
        ))}
      </select>
      <button aria-label="Remove condition" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function ConditionFields({ kind }: { kind: ConditionKind }) {
  switch (kind) {
    case 'character-stat':
      return <CharacterStatFields />;
    case 'item-stat':
      return <ItemStatFields />;
    case 'has-item':
      return <HasItemFields />;
    case 'location':
      return <LocationFields />;
    case 'visited':
      return <VisitedFields />;
    case 'story-time':
      return <StoryTimeFields />;
  }
}

function CharacterStatFields() {
  return (
    <div className="pp-condition-fields four">
      <input className={compactControl} list="condition-characters" defaultValue="Mara Venn" />
      <datalist id="condition-characters">
        <option value="Mara Venn" />
        <option value="Ivo Hale" />
        <option value="The Keeper" />
      </datalist>
      <select className={compactControl}>
        <option>Trust</option>
        <option>Health</option>
        <option>Insight</option>
      </select>
      <ComparisonSelect />
      <input className={compactControl} type="number" defaultValue="4" />
    </div>
  );
}

function ItemStatFields() {
  return (
    <div className="pp-condition-fields four">
      <input
        className={compactControl}
        list="condition-items"
        defaultValue="Mara Venn › Leather satchel"
      />
      <datalist id="condition-items">
        <option value="Mara Venn › Leather satchel" />
        <option value="Mara Venn › Healing vial" />
        <option value="Ivo Hale › Weathered map" />
      </datalist>
      <select className={compactControl}>
        <option>Durability</option>
        <option>Charge</option>
      </select>
      <ComparisonSelect />
      <input className={compactControl} type="number" defaultValue="1" />
    </div>
  );
}

function ComparisonSelect() {
  return (
    <select className={compactControl}>
      <option>≥</option>
      <option>≤</option>
      <option>=</option>
      <option>≠</option>
    </select>
  );
}

function HasItemFields() {
  return (
    <div className="pp-condition-fields three">
      <select className={compactControl}>
        <option>Mara Venn</option>
        <option>Ivo Hale</option>
        <option>The Keeper</option>
      </select>
      <select className={compactControl}>
        <option>Old brass key</option>
        <option>Healing vial</option>
        <option>Weathered map</option>
      </select>
      <select className={compactControl}>
        <option>Has item</option>
        <option>Does not have</option>
      </select>
    </div>
  );
}

function LocationFields() {
  return (
    <div className="pp-condition-fields two">
      <select className={compactControl}>
        <option>Is</option>
        <option>Is not</option>
      </select>
      <select className={compactControl}>
        <option>The Glasshouse</option>
        <option>Old quarter</option>
        <option>Lower archive</option>
        <option>Market square</option>
      </select>
    </div>
  );
}

function VisitedFields() {
  return (
    <div className="pp-condition-fields two">
      <select className={compactControl}>
        <option>Has visited</option>
        <option>Has not visited</option>
      </select>
      <select className={compactControl}>
        <option>A room full of echoes</option>
        <option>The hidden passage</option>
        <option>A quiet warning</option>
      </select>
    </div>
  );
}

function StoryTimeFields() {
  return (
    <div className="pp-condition-fields three">
      <select className={compactControl}>
        <option>Time is after</option>
        <option>Time is before</option>
        <option>Date is</option>
        <option>Weekday is</option>
      </select>
      <input className={compactControl} type="time" defaultValue="23:30" />
      <select className={compactControl}>
        <option>Story timezone</option>
        <option>UTC</option>
      </select>
    </div>
  );
}

function isConditionKind(value: string): value is ConditionKind {
  return conditionOptions.some((option) => option.value === value);
}

export function TriggerConditionGroup({
  title,
  initialConditions = ['character-stat', 'location'],
  onRemove,
}: {
  title: string;
  initialConditions?: ConditionKind[];
  onRemove?: () => void;
}) {
  const [conditions, setConditions] = useState<{ id: number; kind: ConditionKind }[]>(() =>
    initialConditions.map((kind, index) => ({ id: index + 1, kind })),
  );
  return (
    <div className="pp-condition-group">
      <div className="pp-condition-group-title">
        <b>{title}</b>
        {onRemove && <button onClick={onRemove}>Delete group</button>}
      </div>
      <div className="pp-condition-head fixed">
        <span>All conditions must match</span>
        <b>AND</b>
      </div>
      {conditions.map((condition) => (
        <TriggerConditionRow
          key={condition.id}
          initialKind={condition.kind}
          onRemove={() => {
            setConditions((current) => current.filter(({ id }) => id !== condition.id));
          }}
        />
      ))}
      <button
        className="pp-inline-add"
        onClick={() => {
          setConditions((current) => [...current, { id: Date.now(), kind: 'character-stat' }]);
        }}
      >
        ＋ Add condition
      </button>
    </div>
  );
}
