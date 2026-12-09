import { useState } from 'react';
import { Field } from './ParalleaxPrototypeFields.js';

const compactControl = 'form-control form-control--compact';

export type EffectKind = 'stat' | 'item';

interface EffectEntry {
  id: number;
}

export function EffectList({
  kind,
  initialCount = 1,
}: {
  kind: EffectKind;
  initialCount?: number;
}) {
  const [effects, setEffects] = useState<EffectEntry[]>(() =>
    Array.from({ length: initialCount }, (_, index) => ({ id: index + 1 })),
  );
  return (
    <>
      {effects.map((effect, index) => (
        <EffectRow
          key={effect.id}
          kind={kind}
          index={index}
          total={effects.length}
          onMove={(direction) => {
            setEffects((current) => moveEffect(current, index, direction));
          }}
          onRemove={() => {
            setEffects((current) => current.filter(({ id }) => id !== effect.id));
          }}
        />
      ))}
      <button
        className="pp-inline-add"
        onClick={() => {
          setEffects((current) => [...current, { id: Date.now() }]);
        }}
      >
        ＋ Add {kind} effect
      </button>
      {effects.length === 0 && <div className="pp-empty-effect">No {kind} effects yet.</div>}
    </>
  );
}

function moveEffect(effects: EffectEntry[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= effects.length) {
    return effects;
  }
  const next = [...effects];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function EffectRow({
  kind,
  index,
  total,
  onMove,
  onRemove,
}: {
  kind: EffectKind;
  index: number;
  total: number;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="pp-effect pp-unified-effect">
      <div className="pp-effect-toolbar">
        <b>
          {kind === 'stat' ? 'Stat change' : 'Inventory change'} {index + 1}
        </b>
        <span>
          <button
            disabled={index === 0}
            onClick={() => {
              onMove(-1);
            }}
            aria-label="Move effect up"
          >
            ↑
          </button>
          <button
            disabled={index === total - 1}
            onClick={() => {
              onMove(1);
            }}
            aria-label="Move effect down"
          >
            ↓
          </button>
          <button onClick={onRemove} aria-label="Remove effect">
            ×
          </button>
        </span>
      </div>
      <EffectTargetField kind={kind} index={index} />
      {kind === 'stat' ? <StatEffectFields /> : <ItemEffectFields index={index} />}
    </div>
  );
}

function EffectTargetField({ kind, index }: { kind: EffectKind; index: number }) {
  return (
    <Field label="Target">
      <input
        className={compactControl}
        list="effect-targets"
        defaultValue={kind === 'item' && index === 1 ? 'Mara Venn › Leather satchel' : 'Mara Venn'}
      />
      <datalist id="effect-targets">
        <option value="Mara Venn" />
        <option value="Ivo Hale" />
        <option value="The Keeper" />
        <option value="Mara Venn › Leather satchel" />
        <option value="Mara Venn › Healing vial" />
      </datalist>
    </Field>
  );
}

function StatEffectFields() {
  return (
    <>
      <Field label="Stat">
        <select className={compactControl}>
          <option>Trust</option>
          <option>Health</option>
          <option>Insight</option>
          <option>Charge</option>
          <option>Durability</option>
        </select>
      </Field>
      <div className="pp-split">
        <Field label="Operation">
          <select className={compactControl}>
            <option>Increase by</option>
            <option>Decrease by</option>
            <option>Set to</option>
          </select>
        </Field>
        <Field label="Value">
          <input className={compactControl} type="number" defaultValue="2" />
        </Field>
      </div>
    </>
  );
}

function ItemEffectFields({ index }: { index: number }) {
  return (
    <>
      <Field label="Item">
        <select className={compactControl} defaultValue={index === 1 ? 'vial' : 'key'}>
          <option value="key">Old brass key</option>
          <option value="vial">Healing vial</option>
          <option value="map">Weathered map</option>
          <option value="satchel">Leather satchel</option>
        </select>
      </Field>
      <div className="pp-split">
        <Field label="Operation">
          <select className={compactControl} defaultValue={index === 1 ? 'lose' : 'obtain'}>
            <option value="obtain">Obtain</option>
            <option value="lose">Lose</option>
            <option value="move">Move into target</option>
          </select>
        </Field>
        <Field label="Quantity">
          <input className={compactControl} type="number" min="1" defaultValue="1" />
        </Field>
      </div>
    </>
  );
}
