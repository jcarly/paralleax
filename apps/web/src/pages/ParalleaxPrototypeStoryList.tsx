import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { prototypeRoutes } from './ParalleaxPrototypeRoutes';
import { PortalHeader, type PrototypePageProps } from './ParalleaxPrototypePortalChrome';
import {
  initialStories,
  type PrototypeStory,
  type StoryFilter,
} from './ParalleaxPrototypeStoryData';
import { StoryCard } from './ParalleaxPrototypeStoryCard';
import { filterPrototypeStories, submitPrototypeStory } from './ParalleaxPrototypeStoryListActions';

export function PrototypeStoryList({ onNavigate }: PrototypePageProps) {
  const [stories, setStories] = useState(initialStories);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StoryFilter>('all');
  const [sort, setSort] = useState<'updated' | 'title'>('updated');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const visibleStories = useMemo(
    () => filterPrototypeStories({ stories, query, filter, sort }),
    [filter, query, sort, stories],
  );
  const onCreateStory = (event: FormEvent) => {
    submitPrototypeStory(event, { newTitle, setStories, setNewTitle, setCreating, setFilter });
  };
  const toolbarProps = { query, setQuery, filter, setFilter, sort, setSort, view, setView };

  return (
    <div className="pp-prototype-portal pp-library-page">
      <PortalHeader current="stories" onNavigate={onNavigate} />
      <main className="pp-library-main">
        <StoryListHeading
          onCreate={() => {
            setCreating(true);
          }}
        />
        <StoryListToolbar {...toolbarProps} />
        <StoryListResults
          visibleStories={visibleStories}
          view={view}
          onNavigate={onNavigate}
          setQuery={setQuery}
        />
      </main>
      <StoryCreationDialog
        creating={creating}
        newTitle={newTitle}
        setNewTitle={setNewTitle}
        setCreating={setCreating}
        onCreateStory={onCreateStory}
      />
    </div>
  );
}

interface StoryListViewProps {
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  filter: StoryFilter;
  setFilter: Dispatch<SetStateAction<StoryFilter>>;
  sort: 'updated' | 'title';
  setSort: Dispatch<SetStateAction<'updated' | 'title'>>;
  view: 'grid' | 'list';
  setView: Dispatch<SetStateAction<'grid' | 'list'>>;
}

function StoryListHeading({ onCreate }: { onCreate: () => void }) {
  return (
    <section className="pp-library-heading">
      <div>
        <span className="pp-portal-eyebrow">Your workspace</span>
        <h1>Stories</h1>
        <p>Create, organize, and return to every interactive narrative.</p>
      </div>
      <button
        className="pp-portal-primary"
        type="button"
        onClick={() => {
          onCreate();
        }}
      >
        <span aria-hidden="true">＋</span> New story
      </button>
    </section>
  );
}

function StoryListToolbar(props: StoryListViewProps) {
  const { query, setQuery, filter, setFilter, sort, setSort, view, setView } = props;
  return (
    <section className="pp-library-toolbar" aria-label="Story filters">
      <StorySearchControl query={query} setQuery={setQuery} />
      <StoryFilterControl filter={filter} setFilter={setFilter} />
      <StoryViewControls sort={sort} setSort={setSort} view={view} setView={setView} />
    </section>
  );
}

function StorySearchControl({ query, setQuery }: Pick<StoryListViewProps, 'query' | 'setQuery'>) {
  return (
    <label className="pp-library-search">
      <span aria-hidden="true">⌕</span>
      <span className="pp-portal-sr-only">Search stories</span>
      <input
        aria-label="Search stories"
        type="search"
        placeholder="Search stories…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <kbd>⌘ K</kbd>
    </label>
  );
}

function StoryFilterControl({
  filter,
  setFilter,
}: Pick<StoryListViewProps, 'filter' | 'setFilter'>) {
  return (
    <div className="pp-library-filters">
      {(
        [
          ['all', 'All stories'],
          ['recent', 'Recently edited'],
          ['empty', 'Empty'],
        ] as const
      ).map(([value, label]) => (
        <button
          aria-pressed={filter === value}
          className={filter === value ? 'active' : ''}
          key={value}
          type="button"
          onClick={() => {
            setFilter(value);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function StoryViewControls({
  sort,
  setSort,
  view,
  setView,
}: Pick<StoryListViewProps, 'sort' | 'setSort' | 'view' | 'setView'>) {
  return (
    <>
      <StorySortControl sort={sort} setSort={setSort} />
      <div className="pp-view-toggle" aria-label="Story layout">
        <button
          aria-label="Grid view"
          aria-pressed={view === 'grid'}
          className={view === 'grid' ? 'active' : ''}
          type="button"
          onClick={() => {
            setView('grid');
          }}
        >
          ▦
        </button>
        <button
          aria-label="List view"
          aria-pressed={view === 'list'}
          className={view === 'list' ? 'active' : ''}
          type="button"
          onClick={() => {
            setView('list');
          }}
        >
          ☷
        </button>
      </div>
    </>
  );
}

function StorySortControl({
  sort,
  setSort,
}: Pick<StoryListViewProps, 'sort' | 'setSort'>) {
  return (
    <label className="pp-library-sort">
      <span>Sort by</span>
      <select
        className="form-control form-control--compact"
        value={sort}
        onChange={(event) => {
          const nextSort = event.currentTarget.value;
          if (nextSort === 'updated' || nextSort === 'title') {
            setSort(nextSort);
          }
        }}
      >
        <option value="updated">Last edited</option>
        <option value="title">Title</option>
      </select>
    </label>
  );
}

interface StoryListResultsProps {
  visibleStories: PrototypeStory[];
  view: 'grid' | 'list';
  onNavigate: PrototypePageProps['onNavigate'];
  setQuery: StoryListViewProps['setQuery'];
}

function StoryListResults({
  visibleStories,
  view,
  onNavigate,
  setQuery,
}: {
  visibleStories: PrototypeStory[];
  view: StoryListViewProps['view'];
  onNavigate: PrototypePageProps['onNavigate'];
  setQuery: StoryListViewProps['setQuery'];
}) {
  return (
    <>
      <div className="pp-library-count">
        <b>{visibleStories.length}</b> {visibleStories.length === 1 ? 'story' : 'stories'}
      </div>{' '}
      {visibleStories.length ? (
        <StoryCards visibleStories={visibleStories} view={view} onNavigate={onNavigate} />
      ) : (
        <StoryEmptyState setQuery={setQuery} />
      )}
    </>
  );
}

function StoryCards({
  visibleStories,
  view,
  onNavigate,
}: Pick<StoryListResultsProps, 'visibleStories' | 'view' | 'onNavigate'>) {
  return (
    <section className={`pp-story-grid ${view === 'list' ? 'list' : ''}`}>
      {visibleStories.map((story) => (
        <StoryCard
          key={story.id}
          story={story}
          onOpen={() => {
            onNavigate(prototypeRoutes.editor);
          }}
        />
      ))}
    </section>
  );
}

function StoryEmptyState({ setQuery }: { setQuery: StoryListViewProps['setQuery'] }) {
  return (
    <section className="pp-library-empty">
      <span aria-hidden="true">◇</span>
      <h2>No stories found</h2>
      <p>Try another search or create a new story.</p>
      <button
        className="pp-portal-secondary"
        type="button"
        onClick={() => {
          setQuery('');
        }}
      >
        Clear search
      </button>
    </section>
  );
}
interface StoryCreationDialogProps {
  creating: boolean;
  newTitle: string;
  setNewTitle: Dispatch<SetStateAction<string>>;
  setCreating: Dispatch<SetStateAction<boolean>>;
  onCreateStory: (event: FormEvent) => void;
}

function StoryCreationDialog(props: StoryCreationDialogProps) {
  const titleRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (props.creating) {
      titleRef.current?.focus();
    }
  }, [props.creating]);
  return props.creating ? <StoryCreationDialogContent {...props} titleRef={titleRef} /> : null;
}

function StoryCreationDialogContent(
  props: StoryCreationDialogProps & { titleRef: RefObject<HTMLInputElement | null> },
) {
  return (
    <div className="pp-modal-backdrop" role="presentation">
      <section
        className="pp-new-story-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-story-title"
      >
        <div className="pp-dialog-icon" aria-hidden="true">
          ◇
        </div>
        <span className="pp-portal-eyebrow">New narrative</span>
        <h2 id="new-story-title">Create a story</h2>
        <p>Start with a private, empty story. You can add its first interaction in the editor.</p>
        <StoryCreationForm {...props} />
      </section>
    </div>
  );
}

function StoryCreationForm({
  titleRef,
  newTitle,
  setNewTitle,
  setCreating,
  onCreateStory,
}: StoryCreationDialogProps & { titleRef: RefObject<HTMLInputElement | null> }) {
  return (
    <form onSubmit={onCreateStory}>
      <label className="pp-portal-field">
        <span>Story title</span>
        <input
          className="form-control form-control--standard"
          ref={titleRef}
          placeholder="Untitled story"
          value={newTitle}
          onChange={(event) => {
            setNewTitle(event.target.value);
          }}
        />
      </label>
      <StoryCreationDialogActions setCreating={setCreating} isTitleEmpty={!newTitle.trim()} />
    </form>
  );
}

function StoryCreationDialogActions({
  setCreating,
  isTitleEmpty,
}: Pick<StoryCreationDialogProps, 'setCreating'> & { isTitleEmpty: boolean }) {
  return (
    <div className="pp-dialog-actions">
      <button
        className="pp-portal-secondary"
        type="button"
        onClick={() => {
          setCreating(false);
        }}
      >
        Cancel
      </button>
      <button className="pp-portal-primary" type="submit" disabled={isTitleEmpty}>
        Create story
      </button>
    </div>
  );
}
