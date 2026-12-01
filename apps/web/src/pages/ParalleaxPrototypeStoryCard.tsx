import type { PrototypeStory } from './ParalleaxPrototypeStoryData';

function StoryCover({ story }: { story: PrototypeStory }) {
  return (
    <div
      className={`pp-story-cover ${story.tone}`}
      role="img"
      aria-label={`Abstract cover for ${story.title}`}
    >
      <div className="pp-cover-path" />
      <span className="pp-cover-node one" />
      <span className="pp-cover-trigger" />
      <span className="pp-cover-node two" />
      <small>{String(story.id).padStart(2, '0')}</small>
    </div>
  );
}

export function StoryCard({ story, onOpen }: { story: PrototypeStory; onOpen: () => void }) {
  return (
    <article className="pp-story-card">
      <StoryCover story={story} />
      <div className="pp-story-card-body">
        <div className="pp-story-card-title">
          <span className="pp-portal-badge neutral">{story.private ? 'Private' : 'Shared'}</span>
          <button type="button" aria-label={`More actions for ${story.title}`}>
            •••
          </button>
        </div>
        <h3>{story.title}</h3>
        <p>{story.description}</p>
        <dl>
          <div>
            <dt>Interactions</dt>
            <dd>{story.interactions}</dd>
          </div>
          <div>
            <dt>Characters</dt>
            <dd>{story.characters}</dd>
          </div>
        </dl>
      </div>
      <footer>
        <span>Edited {story.updated}</span>
        <button className="pp-portal-secondary" type="button" onClick={onOpen}>
          Open editor <span aria-hidden="true">→</span>
        </button>
      </footer>
    </article>
  );
}
