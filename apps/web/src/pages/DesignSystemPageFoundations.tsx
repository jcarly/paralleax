import { DesignPrinciplesGrid } from '../components/DesignSystemReference';
import { swatches } from './DesignSystemPageData';
import { ReferenceSection } from './DesignSystemPageSection';

export const designSystemFoundationSections = (
  <>
    <ReferenceSection
      id="principles"
      eyebrow="01 · Direction"
      title="Product principles"
      description="The interface reduces cognitive load without hiding narrative structure."
    >
      <DesignPrinciplesGrid className="principle-grid" />
    </ReferenceSection>

    <ReferenceSection
      id="foundations"
      eyebrow="02 · Foundations"
      title="Color, type, and shape"
      description="Warm neutrals support long authoring sessions; moss marks primary action and amber belongs to triggers."
    >
      <div className="reference-card">
        <div className="reference-card-heading">
          <h3>Core palette</h3>
          <code>CSS custom properties</code>
        </div>
        <div className="swatch-grid">
          {swatches.map(({ name, token }) => (
            <div className="swatch" key={token}>
              <span aria-hidden="true" style={{ background: `var(${token})` }} />
              <b>{name}</b>
              <small>{token}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="reference-split">
        <div className="reference-card type-samples">
          <div className="reference-card-heading">
            <h3>Typography</h3>
            <code>Display, heading, body</code>
          </div>
          <div className="display-sample">
            <span>Display</span>
            <b className="display-sample-text">Stories branch. Ideas connect.</b>
            <small>
              var(--type-size-display) / var(--type-leading-display) · var(--font-narrative)
            </small>
          </div>
          <div>
            <span>Heading</span>
            <b className="heading-sample">The Archive Below</b>
            <small>var(--type-size-heading) / var(--type-leading-heading)</small>
          </div>
          <div>
            <span>Body</span>
            <p className="body-sample">A calm, readable rhythm keeps dense tools approachable.</p>
            <small>var(--type-size-body) / var(--type-leading-body)</small>
          </div>
        </div>
        <div className="reference-card">
          <div className="reference-card-heading">
            <h3>Shape and elevation</h3>
            <code>4 px base</code>
          </div>
          <div className="shape-samples">
            <div>
              <span className="control" />
              <b>Control</b>
              <small>8 px radius</small>
            </div>
            <div>
              <span className="card" />
              <b>Card</b>
              <small>12 px radius</small>
            </div>
            <div>
              <span className="round" />
              <b>Avatar</b>
              <small>Fully round</small>
            </div>
            <div>
              <span className="raised" />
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
      description="Product pages and dense authoring controls keep their own action styles."
    >
      <div className="reference-card action-family" data-testid="product-action-catalogue">
        <div className="reference-card-heading">
          <h3>Product pages</h3>
          <code>.product-*</code>
        </div>
        <div className="component-row">
          <div>
            <button className="product-primary" data-testid="product-primary-sample" type="button">
              Primary action <span>→</span>
            </button>
            <code>Primary</code>
          </div>
          <div>
            <button
              className="product-secondary"
              data-testid="product-secondary-sample"
              type="button"
            >
              Secondary
            </button>
            <code>Secondary</code>
          </div>
          <div>
            <button className="product-ghost" type="button">
              Ghost action
            </button>
            <code>Ghost</code>
          </div>
          <div>
            <button className="product-danger" type="button">
              Delete story
            </button>
            <code>Defined, unused by product workflows</code>
          </div>
          <div>
            <button className="product-primary" type="button" disabled>
              Unavailable
            </button>
            <code>Disabled</code>
          </div>
        </div>
      </div>
      <div className="reference-card action-family" data-testid="authoring-action-catalogue">
        <div className="reference-card-heading">
          <h3>Authoring</h3>
          <code>.button / .secondary / .ghost</code>
        </div>
        <div className="component-row">
          <div>
            <button className="button" type="button">
              Primary action
            </button>
            <code>Primary</code>
          </div>
          <div>
            <button
              className="button secondary"
              data-testid="authoring-secondary-sample"
              type="button"
            >
              Secondary action
            </button>
            <code>Secondary</code>
          </div>
          <div>
            <button className="ghost" type="button">
              Ghost action
            </button>
            <code>Ghost</code>
          </div>
          <div>
            <button className="ghost danger" type="button">
              Delete
            </button>
            <code>Destructive ghost</code>
          </div>
        </div>
      </div>
    </ReferenceSection>
  </>
);
