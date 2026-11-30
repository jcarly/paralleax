import { DesignPrinciplesGrid } from '../components/DesignSystemReference';
import { ContextRowsReference } from './ContextRowsReference';
import { DesignSystemChoiceControls } from './DesignSystemChoiceControls';
import { ReferenceSection } from './ParalleaxPrototypeDesignSystemSection';
import { swatches } from './ParalleaxPrototypeDesignSystemData';

export const designSystemReferenceSections = (
  <>
    {' '}
    <ReferenceSection
      id="principles"
      eyebrow="01 · Direction"
      title="Product principles"
      description="The interface should reduce cognitive load without hiding narrative structure."
    >
      <DesignPrinciplesGrid className="pp-principle-grid" />
    </ReferenceSection>
    <ReferenceSection
      id="foundations"
      eyebrow="02 · Foundations"
      title="Color, type, and shape"
      description="Warm neutrals support long authoring sessions; moss marks primary action and amber belongs to triggers."
    >
      <div className="pp-reference-card">
        <div className="pp-reference-card-head">
          <h3>Core palette</h3>
          <code>CSS custom properties</code>
        </div>
        <div className="pp-swatch-grid">
          {swatches.map(([name, color, token]) => (
            <div className="pp-swatch" key={token}>
              <span style={{ background: color }} />
              <b>{name}</b>
              <small>{color}</small>
              <code>{token}</code>
            </div>
          ))}
        </div>
      </div>
      <div className="pp-reference-split">
        <div className="pp-reference-card pp-type-samples">
          <div className="pp-reference-card-head">
            <h3>Typography</h3>
            <code>1.25 scale</code>
          </div>
          <div className="display">
            <span>Display</span>
            <b>
              Stories branch.
              <br />
              Ideas connect.
            </b>
            <small>48 / 52 · Newsreader</small>
          </div>
          <div className="heading">
            <span>Heading</span>
            <b>The Archive Below</b>
            <small>24 / 30 · Inter Semibold</small>
          </div>
          <div className="body">
            <span>Body</span>
            <p>A calm, readable rhythm keeps dense tools approachable.</p>
            <small>14 / 22 · Inter Regular</small>
          </div>
          <div className="caption">
            <span>Caption</span>
            <b>EDITED 12 MINUTES AGO</b>
            <small>11 / 16 · Inter Medium</small>
          </div>
        </div>
        <div className="pp-reference-card">
          <div className="pp-reference-card-head">
            <h3>Shape & elevation</h3>
            <code>4 px base</code>
          </div>
          <div className="pp-shape-samples">
            <div>
              <span className="radius-small" />
              <b>Control</b>
              <small>8 px radius</small>
            </div>
            <div>
              <span className="radius-card" />
              <b>Card</b>
              <small>12 px radius</small>
            </div>
            <div>
              <span className="radius-round" />
              <b>Avatar</b>
              <small>Fully round</small>
            </div>
            <div>
              <span className="elevation" />
              <b>Floating</b>
              <small>Layer 2 shadow</small>
            </div>
          </div>
        </div>
      </div>
    </ReferenceSection>
    <ReferenceSection
      id="actions"
      eyebrow="03 · Components"
      title="Actions"
      description="Use one clear primary action per surface. Secondary and ghost actions preserve hierarchy."
    >
      <div className="pp-reference-card">
        <div className="pp-component-row">
          <div>
            <button className="pp-portal-primary" type="button">
              Primary action <span>→</span>
            </button>
            <code>Primary</code>
          </div>
          <div>
            <button className="pp-portal-secondary" type="button">
              Secondary
            </button>
            <code>Secondary</code>
          </div>
          <div>
            <button className="pp-portal-ghost" type="button">
              Ghost action
            </button>
            <code>Ghost</code>
          </div>
          <div>
            <button className="pp-portal-danger" type="button">
              Delete story
            </button>
            <code>Danger</code>
          </div>
          <div>
            <button className="pp-portal-primary" type="button" disabled>
              Unavailable
            </button>
            <code>Disabled</code>
          </div>
          <div>
            <button className="pp-icon-button" type="button" aria-label="More actions">
              •••
            </button>
            <code>Icon</code>
          </div>
        </div>
      </div>
    </ReferenceSection>
    <ReferenceSection
      id="forms"
      eyebrow="04 · Components"
      title="Forms and selection"
      description="Labels remain visible. Searchable targets are separate from the property being changed."
    >
      <div className="pp-reference-card pp-form-reference">
        <label className="pp-portal-field">
          <span>Story title</span>
          <input className="form-control form-control--standard" defaultValue="The Archive Below" />
          <small>Use a specific, recognizable title.</small>
        </label>
        <label className="pp-portal-field">
          <span>Location</span>
          <select className="form-control form-control--standard" defaultValue="glasshouse">
            <option value="glasshouse">The Glasshouse</option>
            <option>Lower archive</option>
          </select>
        </label>
        <label className="pp-portal-field error">
          <span>Required field</span>
          <input className="form-control form-control--standard" placeholder="Add a value" />
          <small>This field cannot be empty.</small>
        </label>
        <label className="pp-portal-field">
          <span>Searchable target</span>
          <input
            className="form-control form-control--standard"
            list="pp-design-targets"
            defaultValue="Mara Venn"
          />
          <datalist id="pp-design-targets">
            <option value="Mara Venn" />
            <option value="Ivo Hale" />
          </datalist>
        </label>
        <DesignSystemChoiceControls />
      </div>
    </ReferenceSection>
    <ReferenceSection
      id="navigation"
      eyebrow="05 · Patterns"
      title="Navigation and content"
      description="Rows combine a compact visual anchor, a primary label, and one useful line of metadata."
    >
      <div className="pp-reference-split">
        <div className="pp-reference-card">
          <div className="pp-reference-card-head">
            <h3>Context rows</h3>
            <code>Sidebar</code>
          </div>
          <ContextRowsReference variant="prototype" />
        </div>
        <div className="pp-reference-card">
          <div className="pp-reference-card-head">
            <h3>Status & identity</h3>
            <code>Metadata</code>
          </div>
          <div className="pp-identity-reference">
            <span className="avatar large moss">MV</span>
            <span className="avatar large blue">IH</span>
            <span className="avatar large amber">K</span>
            <span className="avatar large image">⌖</span>
          </div>
          <div className="pp-badge-reference">
            <span className="pp-portal-badge accent">Saved</span>
            <span className="pp-portal-badge neutral">Private</span>
            <span className="pp-portal-badge warning">Condition</span>
            <span className="pp-portal-badge danger">Failed</span>
          </div>
        </div>
      </div>
    </ReferenceSection>
    <ReferenceSection
      id="narrative"
      eyebrow="06 · Product patterns"
      title="Narrative components"
      description="These patterns carry domain meaning and should stay consistent across editor, inspectors, and simulation."
    >
      <div className="pp-narrative-reference">
        <article className="pp-design-interaction">
          <span className="handle top" />
          <small>START</small>
          <h3>The hidden passage</h3>
          <p>A loose tile reveals a stairway beneath the garden.</p>
          <footer>
            <span>⌖ The Glasshouse</span>
            <span>
              <i>MV</i>
              <i>IH</i>
            </span>
          </footer>
          <span className="handle bottom" />
        </article>
        <div className="pp-design-connector">
          <span />
          <i aria-label="Empty trigger marker" />
          <span />
        </div>
        <article className="pp-design-effect">
          <header>
            <b>Stat change 1</b>
            <button type="button" aria-label="Remove stat effect">
              ×
            </button>
          </header>
          <div>
            <label>
              Target
              <input className="form-control form-control--standard" defaultValue="Mara Venn" />
            </label>
            <label>
              Stat
              <select className="form-control form-control--standard">
                <option>Trust</option>
              </select>
            </label>
            <label>
              Operation
              <select className="form-control form-control--standard">
                <option>Increase by</option>
              </select>
            </label>
            <label>
              Value
              <input
                className="form-control form-control--standard"
                type="number"
                defaultValue="2"
              />
            </label>
          </div>
        </article>
      </div>
      <div className="pp-pattern-notes">
        <div>
          <b>Interaction cards</b>
          <p>
            Show title, a short excerpt, location, and present characters. Do not repeat
            “Interaction”.
          </p>
        </div>
        <div>
          <b>Trigger markers</b>
          <p>
            Use an empty diamond between cards. The marker is selectable; connecting lines are not.
          </p>
        </div>
        <div>
          <b>Effect cards</b>
          <p>Choose a searchable target first, then a separate stat or item field.</p>
        </div>
      </div>
    </ReferenceSection>
    <ReferenceSection
      id="feedback"
      eyebrow="07 · States"
      title="Feedback and empty states"
      description="State messages explain what happened and, when useful, give one clear recovery action."
    >
      <div className="pp-feedback-grid">
        <div className="pp-feedback success">
          <span>✓</span>
          <div>
            <b>All changes saved</b>
            <p>Your latest edits are stored.</p>
          </div>
        </div>
        <div className="pp-feedback progress">
          <span className="spinner" />
          <div>
            <b>Saving changes</b>
            <p>Keep this page open for a moment.</p>
          </div>
        </div>
        <div className="pp-feedback failure">
          <span>!</span>
          <div>
            <b>Could not save</b>
            <p>Check your connection, then try again.</p>
            <button type="button">Retry</button>
          </div>
        </div>
        <div className="pp-feedback empty">
          <span>◇</span>
          <div>
            <b>No items yet</b>
            <p>Add an item definition to use inventory effects.</p>
            <button type="button">Add item</button>
          </div>
        </div>
      </div>
    </ReferenceSection>{' '}
  </>
);
