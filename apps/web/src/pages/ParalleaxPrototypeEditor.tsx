import { useEffect, useState } from 'react';
import { prototypeRoutes, type PrototypeRoute } from './ParalleaxPrototypeRoutes.js';
import { Inspector } from './ParalleaxPrototypeInspector.js';
import { Player } from './ParalleaxPrototypePlayer.js';
import { StoryGraph } from '../features/story-editor/graph/ParalleaxPrototypeGraph.js';
import {
  characterEntries,
  itemEntries,
  locationEntries,
  statEntries,
  type InspectorKind,
  type PrototypeSidebarEntity,
} from './ParalleaxPrototypeData.js';

interface PrototypeStoryEditorProps {
  onNavigate: (route: PrototypeRoute) => void;
}

const compactControl = 'form-control form-control--compact';

export function PrototypeStoryEditor({ onNavigate }: PrototypeStoryEditorProps) {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('paralleax-prototype-sidebar') === 'collapsed',
  );
  const [selected, setSelected] = useState<InspectorKind | null>('interaction');
  const [selectedEntityId, setSelectedEntityId] = useState<string>();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    localStorage.setItem('paralleax-prototype-sidebar', collapsed ? 'collapsed' : 'open');
  }, [collapsed]);

  if (playing) {
    return <Player onExit={stopSimulation(setPlaying)} />;
  }
  return (
    <PrototypeEditorShell
      collapsed={collapsed}
      selected={selected}
      selectedEntityId={selectedEntityId}
      onNavigate={onNavigate}
      onSelect={selectEntity(setSelected, setSelectedEntityId)}
      onCloseInspector={closeInspector(setSelected, setSelectedEntityId)}
      onToggleSidebar={toggleSidebar(collapsed, setCollapsed)}
      onSimulate={startSimulation(setPlaying)}
    />
  );
}

function selectEntity(
  setSelected: (kind: InspectorKind) => void,
  setSelectedEntityId: (id: string | undefined) => void,
) {
  return (kind: InspectorKind, id?: string) => {
    setSelected(kind);
    setSelectedEntityId(id);
  };
}

function closeInspector(
  setSelected: (kind: InspectorKind | null) => void,
  setSelectedEntityId: (id: string | undefined) => void,
) {
  return () => {
    setSelected(null);
    setSelectedEntityId(undefined);
  };
}

function toggleSidebar(collapsed: boolean, setCollapsed: (value: boolean) => void) {
  return () => {
    setCollapsed(!collapsed);
  };
}

function startSimulation(setPlaying: (playing: boolean) => void) {
  return () => {
    setPlaying(true);
  };
}

function stopSimulation(setPlaying: (playing: boolean) => void) {
  return () => {
    setPlaying(false);
  };
}

function PrototypeEditorShell({
  collapsed,
  selected,
  selectedEntityId,
  onNavigate,
  onSelect,
  onCloseInspector,
  onToggleSidebar,
  onSimulate,
}: {
  collapsed: boolean;
  selected: InspectorKind | null;
  selectedEntityId: string | undefined;
  onNavigate: (route: PrototypeRoute) => void;
  onSelect: (kind: InspectorKind, id?: string) => void;
  onCloseInspector: () => void;
  onToggleSidebar: () => void;
  onSimulate: () => void;
}) {
  return (
    <div className={`pp-shell ${collapsed ? 'is-collapsed' : ''}`}>
      <EditorHeader onNavigate={onNavigate} onSimulate={onSimulate} />
      <PrototypeSidebar
        collapsed={collapsed}
        selectedEntityId={selectedEntityId}
        onToggle={onToggleSidebar}
        onSelect={onSelect}
      />
      <PrototypeWorkspace onSelect={onSelect} />
      {selected && (
        <Inspector
          key={`${selected}-${selectedEntityId ?? 'new'}`}
          kind={selected}
          entityId={selectedEntityId}
          onClose={onCloseInspector}
        />
      )}
    </div>
  );
}

function EditorHeader({
  onNavigate,
  onSimulate,
}: {
  onNavigate: (route: PrototypeRoute) => void;
  onSimulate: () => void;
}) {
  return (
    <header className="pp-topbar">
      <button
        className="pp-editor-brand"
        type="button"
        onClick={() => {
          onNavigate(prototypeRoutes.stories);
        }}
      >
        <span className="pp-logo">P</span>
        <b>Paralleax</b>
      </button>
      <span>/</span>
      <strong>The Archive Below</strong>
      <nav>
        <button className="active">Story</button>
        <button>Graph</button>
      </nav>
      <div className="pp-spacer" />
      <span className="pp-saved">● Saved</span>
      <button
        type="button"
        onClick={() => {
          onNavigate(prototypeRoutes.designSystem);
        }}
      >
        Design system
      </button>
      <button>Share</button>
      <button className="pp-play" onClick={onSimulate}>
        ▶ Simulate
      </button>
    </header>
  );
}

function PrototypeSidebar({
  collapsed,
  selectedEntityId,
  onToggle,
  onSelect,
}: {
  collapsed: boolean;
  selectedEntityId: string | undefined;
  onToggle: () => void;
  onSelect: (kind: InspectorKind, id?: string) => void;
}) {
  return (
    <aside className="pp-sidebar">
      <button className="pp-collapse" onClick={onToggle} title="Toggle sidebar">
        {collapsed ? '›' : '‹'}
      </button>
      <SidebarContent selectedEntityId={selectedEntityId} onSelect={onSelect} />
    </aside>
  );
}

function SidebarContent({
  selectedEntityId,
  onSelect,
}: {
  selectedEntityId: string | undefined;
  onSelect: (kind: InspectorKind, id?: string) => void;
}) {
  return (
    <div className="pp-side-content">
      <SidebarSearch />
      <div className="pp-context-lists">
        <ContextEntityGroup
          title="Characters"
          addLabel="Add character"
          kind="character"
          entries={characterEntries}
          selectedEntityId={selectedEntityId}
          onSelect={onSelect}
        />
        <ContextEntityGroup
          title="Locations"
          addLabel="Add location"
          kind="location"
          entries={locationEntries}
          selectedEntityId={selectedEntityId}
          onSelect={onSelect}
        />
        <ContextEntityGroup
          title="Stats"
          addLabel="Add stat"
          kind="stat"
          entries={statEntries}
          selectedEntityId={selectedEntityId}
          onSelect={onSelect}
        />
        <ContextEntityGroup
          title="Items"
          addLabel="Add item"
          kind="item"
          entries={itemEntries}
          selectedEntityId={selectedEntityId}
          onSelect={onSelect}
        />
      </div>
      <StoryMap />
      <SidebarFooter />
    </div>
  );
}

function SidebarSearch() {
  return (
    <div className="pp-search">
      ⌕ <input className={compactControl} placeholder="Search story…" />
      <kbd>⌘K</kbd>
    </div>
  );
}

function ContextEntityGroup({
  title,
  addLabel,
  kind,
  entries,
  selectedEntityId,
  onSelect,
}: {
  title: string;
  addLabel: string;
  kind: InspectorKind;
  entries: PrototypeSidebarEntity[];
  selectedEntityId: string | undefined;
  onSelect: (kind: InspectorKind, id?: string) => void;
}) {
  return (
    <details className="pp-side-group" open>
      <summary>
        <span>{title}</span>
        <b>{entries.length}</b>
      </summary>
      {entries.map((entry) => (
        <ContextEntityRow
          key={entry.id}
          entry={entry}
          kind={kind}
          selected={selectedEntityId === entry.id}
          onSelect={() => {
            onSelect(kind, entry.id);
          }}
        />
      ))}
      <button
        className="pp-side-add"
        onClick={() => {
          onSelect(kind);
        }}
      >
        ＋ {addLabel}
      </button>
    </details>
  );
}

function ContextEntityRow({
  entry,
  kind,
  selected,
  onSelect,
}: {
  entry: PrototypeSidebarEntity;
  kind: InspectorKind;
  selected: boolean;
  onSelect: () => void;
}) {
  return kind === 'stat' ? (
    <StatEntityRow entry={entry} selected={selected} onSelect={onSelect} />
  ) : (
    <EntityRow entry={entry} selected={selected} onSelect={onSelect} />
  );
}

function EntityRow({
  entry,
  selected,
  onSelect,
}: {
  entry: PrototypeSidebarEntity;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button className={selected ? 'selected pp-context-row' : 'pp-context-row'} onClick={onSelect}>
      <span className={`pp-thumb ${entry.iconClass}`}>{entry.icon}</span>
      <span>
        {entry.name}
        <small>{entry.description}</small>
      </span>
      <i>›</i>
    </button>
  );
}

function StatEntityRow({
  entry,
  selected,
  onSelect,
}: {
  entry: PrototypeSidebarEntity;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className={selected ? 'selected pp-stat-context' : 'pp-stat-context'}
      onClick={onSelect}
    >
      <span className={`pp-stat-symbol ${entry.iconClass}`}>{entry.icon}</span>
      <span>{entry.name}</span>
      <small>{entry.description}</small>
    </button>
  );
}

function StoryMap() {
  return (
    <section className="pp-story-map">
      <small>Story map</small>
      <button className="selected">
        <span>⌘</span>All interactions<b>8</b>
      </button>
      <button>
        <span>⚑</span>Starting point
      </button>
    </section>
  );
}

function SidebarFooter() {
  return (
    <div className="pp-side-footer">
      <button>
        ⚙ <span>Story settings</span>
      </button>
      <button>
        ⌨ <span>Shortcuts</span>
      </button>
    </div>
  );
}

function PrototypeWorkspace({ onSelect }: { onSelect: (kind: InspectorKind) => void }) {
  return (
    <main className="pp-workspace">
      <div className="pp-crumb">
        <span>Story</span>
        <b>Graph overview</b>
        <div />
        <button>Undo</button>
        <button>Redo</button>
        <button>•••</button>
      </div>
      <StoryGraph select={onSelect} />
    </main>
  );
}
