import { useState, type Dispatch, type SetStateAction } from 'react';
import { withStableOccurrenceKeys } from '../stableListEntries.js';
import { ItemTree } from './ParalleaxPrototypeFields.js';
import { ownedItems } from './ParalleaxPrototypeData.js';

type PlayerSceneId = 'hidden' | 'passage' | 'warning' | 'archive' | 'ending';

interface PlayerSession {
  forced: boolean;
  scene: PlayerSceneId;
  trust: number;
  insight: number;
  hasKey: boolean;
  keyCharge: number;
  storyTime: string;
  history: string[];
}

interface PlayerActions {
  restart: () => void;
  openDoor: () => void;
  returnUpstairs: () => void;
  listenToIvo: () => void;
  ignoreWarning: () => void;
  useKey: () => void;
  readFinalEntry: () => void;
}

const sceneCopy: Record<
  PlayerSceneId,
  { image: string; location: string; title: string; text: string }
> = {
  hidden: {
    image: 'pp-passage',
    location: 'THE GLASSHOUSE',
    title: 'The hidden passage',
    text: 'Mara runs her fingers along the cracked tiles. One of them gives way, revealing a narrow passage into the dark.',
  },
  passage: {
    image: 'pp-passage',
    location: 'LOWER ARCHIVE',
    title: 'Enter the passage',
    text: 'The old mechanism turns with a low metallic sigh. A brass key waits on the first step, as if someone expected her.',
  },
  warning: {
    image: 'pp-glass',
    location: 'THE GLASSHOUSE',
    title: 'A quiet warning',
    text: 'Ivo catches Mara before she crosses the threshold. “Not every locked door is asking to be opened.”',
  },
  archive: {
    image: 'pp-passage',
    location: 'LOWER ARCHIVE',
    title: 'The sealed catalogue',
    text: 'The key vibrates near a sealed catalogue. Its engraved lines flare once, then begin to fade.',
  },
  ending: {
    image: 'pp-passage',
    location: 'LOWER ARCHIVE',
    title: 'A name in the ledger',
    text: 'The catalogue opens at midnight’s final entry. Mara recognizes a name that should not be there: her own.',
  },
};

function initialSession(restarted = false): PlayerSession {
  return {
    forced: false,
    scene: 'hidden',
    trust: 3,
    insight: 4,
    hasKey: false,
    keyCharge: 2,
    storyTime: '23:40',
    history: [restarted ? '23:40 · Simulation restarted' : '23:40 · Simulation started'],
  };
}

export function Player({ onExit }: { onExit: () => void }) {
  const [session, setSession] = useState(() => initialSession());
  const actions = createPlayerActions(session, setSession);
  return (
    <div className="pp-player">
      <PlayerHeader onRestart={actions.restart} onExit={onExit} />
      <PlayerSidebar session={session} />
      <PlayerScene
        session={session}
        actions={actions}
        onForce={(forced) => {
          setSession({ ...session, forced });
        }}
      />
    </div>
  );
}

function createPlayerActions(
  session: PlayerSession,
  setSession: Dispatch<SetStateAction<PlayerSession>>,
): PlayerActions {
  return {
    restart: () => {
      setSession(initialSession(true));
    },
    ...createDoorActions(session, setSession),
    ...createWarningActions(session, setSession),
    ...createArchiveActions(session, setSession),
  };
}

function createDoorActions(
  session: PlayerSession,
  setSession: Dispatch<SetStateAction<PlayerSession>>,
): Pick<PlayerActions, 'openDoor'> {
  return {
    openDoor: () => {
      updateSession(setSession, session, {
        scene: 'passage',
        trust: session.trust + 2,
        hasKey: true,
        storyTime: '23:55',
        log: `23:55 · Door opened${session.forced && session.trust < 4 ? ' (forced)' : ''} · Trust +2 · Key obtained`,
      });
    },
  };
}

function createWarningActions(
  session: PlayerSession,
  setSession: Dispatch<SetStateAction<PlayerSession>>,
): Pick<PlayerActions, 'returnUpstairs' | 'listenToIvo' | 'ignoreWarning'> {
  return {
    returnUpstairs: () => {
      updateSession(setSession, session, {
        scene: 'warning',
        storyTime: '23:50',
        log: '23:50 · Fallback selected · Time +10 min',
      });
    },
    listenToIvo: () => {
      updateSession(setSession, session, {
        scene: 'hidden',
        trust: session.trust + 1,
        storyTime: '00:00',
        log: '00:00 · Listened to Ivo · Trust +1 · Door option unlocked',
      });
    },
    ignoreWarning: () => {
      updateSession(setSession, session, {
        scene: 'hidden',
        storyTime: '23:55',
        log: '23:55 · Warning ignored · No effects',
      });
    },
  };
}

function createArchiveActions(
  session: PlayerSession,
  setSession: Dispatch<SetStateAction<PlayerSession>>,
): Pick<PlayerActions, 'useKey' | 'readFinalEntry'> {
  return {
    useKey: () => {
      updateSession(setSession, session, {
        scene: 'archive',
        keyCharge: 1,
        storyTime: '00:10',
        log: '00:10 · Key used · Charge −1 · Time +15 min',
      });
    },
    readFinalEntry: () => {
      updateSession(setSession, session, {
        scene: 'ending',
        insight: session.insight + 2,
        storyTime: '00:30',
        log: '00:30 · Fixed story time applied · Insight +2',
      });
    },
  };
}

function updateSession(
  setSession: Dispatch<SetStateAction<PlayerSession>>,
  current: PlayerSession,
  update: Partial<PlayerSession> & { log: string },
) {
  const { log, ...values } = update;
  setSession({ ...current, ...values, history: [log, ...current.history] });
}

function PlayerHeader({ onRestart, onExit }: { onRestart: () => void; onExit: () => void }) {
  return (
    <header className="pp-player-top">
      <b>Paralleax Preview</b>
      <span>The Archive Below</span>
      <button onClick={onRestart}>↻ Restart</button>
      <button onClick={onExit}>Exit simulation</button>
    </header>
  );
}

function PlayerSidebar({ session }: { session: PlayerSession }) {
  return (
    <aside className="pp-player-stats">
      <div className="pp-avatar big">MV</div>
      <h2>Mara Venn</h2>
      <p>Archivist</p>
      <h3>Stats</h3>
      <PlayerStat label="Trust" value={session.trust} maximum={10} />
      <PlayerStat label="Health" value={8} maximum={10} />
      <PlayerStat label="Insight" value={session.insight} maximum={20} />
      <h3>Inventory</h3>
      <ItemTree items={ownedItems} />
      {session.hasKey && <GainedKey charge={session.keyCharge} />}
      <PlayerHistory entries={session.history} />
    </aside>
  );
}

function PlayerStat({ label, value, maximum }: { label: string; value: number; maximum: number }) {
  return (
    <div>
      <span>{label}</span>
      <b>
        {value} / {maximum}
      </b>
      <i style={{ width: `${(value / maximum) * 100}%` }} />
    </div>
  );
}

function GainedKey({ charge }: { charge: number }) {
  return (
    <div className="pp-gained-item">
      <span>▣ Old brass key</span>
      <b>Charge {charge}/2</b>
    </div>
  );
}

function PlayerHistory({ entries }: { entries: string[] }) {
  return (
    <>
      <h3>Simulation log</h3>
      <ol className="pp-simulation-log">
        {withStableOccurrenceKeys(entries, (entry) => entry).map(({ item: entry, key }) => (
          <li key={key}>{entry}</li>
        ))}
      </ol>
    </>
  );
}

function PlayerScene({
  session,
  actions,
  onForce,
}: {
  session: PlayerSession;
  actions: PlayerActions;
  onForce: (forced: boolean) => void;
}) {
  const copy = sceneCopy[session.scene];
  return (
    <main className="pp-scene">
      <div className={`pp-scene-image ${copy.image}`} />
      <small>
        {copy.location} · {session.storyTime}
      </small>
      <h1>{copy.title}</h1>
      <p>{copy.text}</p>
      <SceneChoices session={session} actions={actions} />
      {session.scene === 'ending' && <EndingOutcome onRestart={actions.restart} />}
      {session.scene === 'hidden' && <ForceOptions checked={session.forced} onChange={onForce} />}
    </main>
  );
}

function SceneChoices({ session, actions }: { session: PlayerSession; actions: PlayerActions }) {
  switch (session.scene) {
    case 'hidden':
      return <HiddenChoices session={session} actions={actions} />;
    case 'warning':
      return <WarningChoices actions={actions} />;
    case 'passage':
      return <PassageChoices onUseKey={actions.useKey} />;
    case 'archive':
      return <ArchiveChoices onReadFinal={actions.readFinalEntry} />;
    case 'ending':
      return null;
  }
}

function HiddenChoices({ session, actions }: { session: PlayerSession; actions: PlayerActions }) {
  return (
    <div className="pp-choices">
      <button onClick={actions.returnUpstairs}>
        Return upstairs <span>→</span>
      </button>
      <button
        className={session.trust >= 4 ? '' : session.forced ? 'forced' : 'unavailable'}
        disabled={session.trust < 4 && !session.forced}
        onClick={actions.openDoor}
      >
        Open the hidden door{' '}
        <small>
          {session.trust >= 4
            ? 'Trust condition satisfied'
            : `Requires Trust ≥ 4${session.forced ? ' · Forced' : ''}`}
        </small>
        <span>→</span>
      </button>
    </div>
  );
}

function WarningChoices({ actions }: { actions: PlayerActions }) {
  return (
    <div className="pp-choices">
      <button onClick={actions.listenToIvo}>
        Listen to Ivo, then return <small>Trust +1</small>
        <span>→</span>
      </button>
      <button onClick={actions.ignoreWarning}>
        Ignore the warning <span>→</span>
      </button>
    </div>
  );
}

function PassageChoices({ onUseKey }: { onUseKey: () => void }) {
  return (
    <div className="pp-choices">
      <button onClick={onUseKey}>
        Use the key on the sealed catalogue <small>Old brass key Charge −1</small>
        <span>→</span>
      </button>
    </div>
  );
}

function ArchiveChoices({ onReadFinal }: { onReadFinal: () => void }) {
  return (
    <div className="pp-choices">
      <button onClick={onReadFinal}>
        Read the final entry <small>Advance to 00:30 · Insight +2</small>
        <span>→</span>
      </button>
    </div>
  );
}

function EndingOutcome({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="pp-outcome">
      <b>Prototype path complete</b>
      <span>Relative duration, fixed time, stat and item-instance effects were applied.</span>
      <button onClick={onRestart}>Return to start</button>
    </div>
  );
}

function ForceOptions({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="pp-force">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />{' '}
      Force unavailable options <small>Simulation only</small>
    </label>
  );
}
