import { InteractionEffectCard } from '../components/InteractionEffectCard';
import { ContextRowsReference } from './ContextRowsReference';
import { DesignSystemChoiceControls } from './DesignSystemChoiceControls';
import { ReferenceSection } from './DesignSystemPageSection';

export const designSystemPatternSections = (
  <>
    <ReferenceSection
      id="forms"
      eyebrow="04 · Components"
      title="Forms and selection"
      description="Standard controls are 44 px tall. Labels use 12 px; values use 14 px."
    >
      <div className="reference-card form-reference">
        <label className="form-field form-field--standard">
          <span>Story title</span>
          <input className="form-control form-control--standard" defaultValue="The Archive Below" />
          <small>Use a specific, recognizable title.</small>
        </label>
        <label className="form-field form-field--standard">
          <span>Location</span>
          <select className="form-control form-control--standard" defaultValue="glasshouse">
            <option value="glasshouse">The Glasshouse</option>
            <option>Lower archive</option>
          </select>
        </label>
        <div className="form-field form-field--standard form-field--error">
          <label htmlFor="design-required-field">Required field</label>
          <input
            className="form-control form-control--standard"
            id="design-required-field"
            aria-describedby="design-required-field-error"
            aria-invalid="true"
            placeholder="Add a value"
          />
          <small id="design-required-field-error">This field cannot be empty.</small>
        </div>
        <label className="form-field form-field--standard">
          <span>Searchable target</span>
          <input
            className="form-control form-control--standard"
            list="design-targets"
            defaultValue="Mara Venn"
          />
          <datalist id="design-targets">
            <option value="Mara Venn" />
            <option value="Ivo Hale" />
          </datalist>
        </label>
        <label className="form-field form-field--standard">
          <span>Category</span>
          <input
            className="form-control form-control--standard"
            list="design-categories"
            placeholder="Uncategorized"
          />
          <datalist id="design-categories">
            <option value="Allies" />
            <option value="Antagonists" />
          </datalist>
          <small>Suggest existing same-type categories while allowing a new one.</small>
        </label>
        <label className="form-field form-field--standard">
          <span>Notes</span>
          <textarea
            className="form-control form-control--standard form-control--multiline"
            defaultValue="Standard textareas keep their natural multiline height."
            rows={3}
          />
        </label>
        <label className="form-field form-field--standard">
          <span>Read only</span>
          <input className="form-control form-control--standard" readOnly value="Imported title" />
        </label>
        <label className="form-field form-field--standard">
          <span>Disabled</span>
          <input className="form-control form-control--standard" disabled value="Unavailable" />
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
      <div className="reference-split">
        <div className="reference-card">
          <div className="reference-card-heading">
            <h3>Context rows</h3>
            <code>Sidebar</code>
          </div>
          <ul className="context-entity-list">
            <ContextRowsReference variant="editor" />
          </ul>
        </div>
        <div className="reference-card">
          <div className="reference-card-heading">
            <h3>Status and identity</h3>
            <code>Metadata</code>
          </div>
          <div className="identity-reference">
            <span className="reference-avatar large moss">MV</span>
            <span className="reference-avatar large blue">IH</span>
            <span className="reference-avatar large amber">K</span>
          </div>
          <div className="badge-reference">
            <span className="product-badge accent">Saved</span>
            <span className="product-badge neutral">Private</span>
            <span className="product-badge warning">Condition</span>
            <span className="product-badge danger">Failed</span>
          </div>
        </div>
      </div>
    </ReferenceSection>

    <ReferenceSection
      id="narrative"
      eyebrow="06 · Product patterns"
      title="Narrative components"
      description="These patterns carry domain meaning and stay consistent across editor, inspectors, and simulation."
    >
      <div className="narrative-reference">
        <article className="design-interaction-card">
          <span className="node-handle top" />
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
          <span className="node-handle bottom" />
        </article>
        <div className="design-connector">
          <span aria-hidden="true" />
          <button aria-label="Linked Trigger marker" className="trigger-marker" type="button" />
          <button
            aria-label="Selected linked Trigger marker"
            className="trigger-marker selected"
            type="button"
          />
          <span aria-hidden="true" />
        </div>
        <div className="compact-effect-reference">
          <small className="form-density-caption">Compact fields · 36 px</small>
          <InteractionEffectCard
            title="Stat change 1"
            removeAction={
              <button
                aria-label="Remove stat effect"
                className="ghost danger interaction-effect-remove"
                type="button"
                onClick={() => undefined}
              >
                x
              </button>
            }
          >
            <label className="form-field form-field--compact">
              Target
              <input className="form-control form-control--compact" defaultValue="Mara Venn" />
            </label>
            <label className="form-field form-field--compact">
              Stat
              <select className="form-control form-control--compact" defaultValue="trust">
                <option value="trust">Trust</option>
              </select>
            </label>
            <label className="form-field form-field--compact">
              Operation
              <select className="form-control form-control--compact" defaultValue="increase">
                <option value="increase">Increase by</option>
              </select>
            </label>
            <div className="form-field form-field--compact">
              <label htmlFor="design-stat-effect-value">Value</label>
              <input
                className="form-control form-control--compact"
                id="design-stat-effect-value"
                type="number"
                defaultValue="2"
              />
            </div>
          </InteractionEffectCard>
        </div>
      </div>
      <div className="pattern-notes">
        <div>
          <b>Interaction cards</b>
          <p>Show title, excerpt, location, and present characters without a redundant label.</p>
        </div>
        <div>
          <b>Trigger markers</b>
          <p>
            Use an amber diamond; selection and focus add emphasis without changing its geometry.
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
      description="State messages explain what happened and give one clear recovery action when useful."
    >
      <div className="feedback-grid">
        <div className="feedback success">
          <span>✓</span>
          <div>
            <b>All changes saved</b>
            <p>Your latest edits are stored.</p>
          </div>
        </div>
        <div className="feedback progress">
          <span className="loading-ring" />
          <div>
            <b>Saving changes</b>
            <p>Keep this page open for a moment.</p>
          </div>
        </div>
        <div className="feedback failure">
          <span>!</span>
          <div>
            <b>Could not save</b>
            <p>Check your connection, then try again.</p>
            <button type="button">Retry</button>
          </div>
        </div>
        <div className="feedback empty">
          <span>◇</span>
          <div>
            <b>No items yet</b>
            <p>Add an item definition to use inventory effects.</p>
            <button type="button">Add item</button>
          </div>
        </div>
      </div>
    </ReferenceSection>
  </>
);
