import { useState } from 'react';
import { Field, ItemTree } from './ParalleaxPrototypeFields.js';
import { ownedItems, type PrototypeEntity } from './ParalleaxPrototypeData.js';

const compactControl = 'form-control form-control--compact';

export function MediaPreview({
  className,
  fileName,
  containerClass = '',
  description = '1600 × 900 · 1.2 MB',
  buttonLabel = 'Replace image',
}: {
  className: string;
  fileName: string;
  containerClass?: string;
  description?: string;
  buttonLabel?: string;
}) {
  return (
    <div className={`pp-media ${containerClass}`}>
      <div className={`pp-photo ${className}`} />
      <div>
        <b>{fileName}</b>
        <small>{description}</small>
        <button>{buttonLabel}</button>
      </div>
    </div>
  );
}

export function CharacterContent({ entity }: { entity: PrototypeEntity | undefined }) {
  return (
    <>
      <CharacterProfile entity={entity} />
      <Field label="Name">
        <input className={compactControl} defaultValue={entity?.name ?? 'Mara Venn'} />
      </Field>
      <Field label="Description">
        <textarea className={compactControl} rows={4} defaultValue={entity?.description ?? ''} />
      </Field>
      <div className="pp-section-title">
        <b>Stats</b>
        <button>＋ Add</button>
      </div>
      <div className="pp-stat-row">
        <span>Trust</span>
        <b>3</b>
        <span>/ 10</span>
      </div>
      <div className="pp-stat-row">
        <span>Health</span>
        <b>8</b>
        <span>/ 10</span>
      </div>
      <CharacterInventory />
    </>
  );
}

function CharacterProfile({ entity }: { entity: PrototypeEntity | undefined }) {
  return (
    <div className="pp-profile">
      <div className="pp-avatar">{entity?.initials ?? 'MV'}</div>
      <div>
        <b>{entity?.name ?? 'Mara Venn'}</b>
        <small>{entity?.subtitle ?? 'Playable character'}</small>
        <button>Change portrait</button>
      </div>
    </div>
  );
}

function CharacterInventory() {
  return (
    <>
      <div className="pp-section-title">
        <b>Inventory</b>
        <button>＋ Add item</button>
      </div>
      <ItemTree items={ownedItems} />
    </>
  );
}

export function LocationContent({ entity }: { entity: PrototypeEntity | undefined }) {
  return (
    <>
      <MediaPreview
        className="pp-glass"
        containerClass="pp-large"
        fileName="glasshouse.jpg"
        description="Image preview"
        buttonLabel="Replace"
      />
      <Field label="Name">
        <input className={compactControl} defaultValue={entity?.name ?? 'The Glasshouse'} />
      </Field>
      <Field label="Description">
        <textarea className={compactControl} rows={5} defaultValue={entity?.description ?? ''} />
      </Field>
      <div className="pp-callout">
        Locations can own item instances and nested item trees, such as household supplies or
        furniture.
      </div>
      <div className="pp-section-title">
        <b>Used in 3 interactions</b>
        <button>Show on graph</button>
      </div>
    </>
  );
}

export function StatContent({ entity }: { entity: PrototypeEntity | undefined }) {
  const maximum = entity?.maximum ?? 10;
  const [defaultValue, setDefaultValue] = useState(entity?.defaultValue ?? 3);
  return (
    <>
      <Field label="Name">
        <input className={compactControl} defaultValue={entity?.name ?? 'Trust'} />
      </Field>
      <Field label="Applies to">
        <select className={compactControl}>
          <option>Characters and item instances</option>
        </select>
      </Field>
      <StatRangeFields maximum={maximum} defaultValue={defaultValue} onChange={setDefaultValue} />
    </>
  );
}

function StatRangeFields({
  maximum,
  defaultValue,
  onChange,
}: {
  maximum: number;
  defaultValue: number;
  onChange: (value: number) => void;
}) {
  return (
    <>
      <div className="pp-split">
        <Field label="Minimum">
          <input className={compactControl} type="number" defaultValue="0" />
        </Field>
        <Field label="Maximum">
          <input className={compactControl} type="number" defaultValue={maximum} />
        </Field>
      </div>
      <Field label="Default value">
        <div className="pp-range-number">
          <input
            type="range"
            min="0"
            max={maximum}
            value={defaultValue}
            onChange={(event) => {
              onChange(Number(event.target.value));
            }}
          />
          <input
            className={compactControl}
            type="number"
            min="0"
            max={maximum}
            value={defaultValue}
            onChange={(event) => {
              onChange(Math.min(maximum, Math.max(0, Number(event.target.value))));
            }}
          />
        </div>
      </Field>
    </>
  );
}

export function ItemContent({
  entity,
  entityId,
}: {
  entity: PrototypeEntity | undefined;
  entityId: string | undefined;
}) {
  return (
    <>
      <ItemMedia entity={entity} />
      <Field label="Definition name">
        <input className={compactControl} defaultValue={entity?.name ?? 'Leather satchel'} />
      </Field>
      <Field label="Description">
        <textarea className={compactControl} rows={4} defaultValue={entity?.description ?? ''} />
      </Field>
      <ItemContents entityId={entityId} />
      <ItemInstanceStats />
    </>
  );
}

function ItemMedia({ entity }: { entity: PrototypeEntity | undefined }) {
  return (
    <div className="pp-media">
      <div className="pp-photo pp-satchel" />
      <div>
        <b>{entity?.name ?? 'Leather satchel'}</b>
        <small>Image preview</small>
        <button>Replace</button>
      </div>
    </div>
  );
}

function ItemContents({ entityId }: { entityId: string | undefined }) {
  return (
    <>
      <div className="pp-section-title">
        <b>Contained items</b>
        <button>＋ Add item</button>
      </div>
      <ItemTree items={entityId === 'item-satchel' ? (ownedItems[0]?.children ?? []) : []} />
    </>
  );
}

function ItemInstanceStats() {
  return (
    <>
      <div className="pp-section-title">
        <b>Instance stats</b>
        <button>＋ Add stat</button>
      </div>
      <div className="pp-stat-row">
        <span>Durability</span>
        <b>7</b>
        <span>/ 10</span>
      </div>
    </>
  );
}
