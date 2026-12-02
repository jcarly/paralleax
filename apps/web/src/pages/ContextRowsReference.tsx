import { ContextEntityRow } from '../components/StoryContextList';

const rows = [
  {
    name: 'Mara Venn',
    fallback: 'MV',
    metadata: 'Playable character',
    avatarClass: 'moss',
  },
  { name: 'Ivo Hale', fallback: 'IH', metadata: '3 interactions', avatarClass: 'blue' },
  { name: 'The Glasshouse', fallback: '⌖', metadata: 'Location', avatarClass: 'image' },
];

export function ContextRowsReference({ variant }: { variant: 'editor' | 'prototype' }) {
  return variant === 'prototype' ? <PrototypeContextRows /> : <EditorContextRows />;
}

function EditorContextRows() {
  return rows.map((row, index) => (
    <ContextEntityRow
      key={row.name}
      name={row.name}
      fallback={row.fallback}
      selected={index === 0}
      metadata={row.metadata}
      onSelect={() => undefined}
    />
  ));
}

function PrototypeContextRows() {
  return (
    <div className="pp-context-reference">
      {rows.map((row, index) => (
        <button className={index === 0 ? 'selected' : undefined} key={row.name} type="button">
          <span className={`avatar ${row.avatarClass}`}>{row.fallback}</span>
          <span>
            <b>{row.name}</b>
            <small>{row.metadata}</small>
          </span>
          <i>›</i>
        </button>
      ))}
    </div>
  );
}
