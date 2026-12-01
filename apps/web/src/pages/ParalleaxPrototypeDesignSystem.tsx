import { prototypeRoutes } from './ParalleaxPrototypeRoutes';
import { DesignSystemSectionLinks } from '../components/DesignSystemReference';
import { PortalHeader, type PrototypePageProps } from './ParalleaxPrototypePortalChrome';
import { designSystemReferenceSections } from './ParalleaxPrototypeDesignSystemReference';

function DesignSystemSidebar({ onNavigate }: PrototypePageProps) {
  return (
    <aside className="pp-design-nav">
      <div>
        <span className="pp-portal-eyebrow">Reference</span>
        <b>Design system</b>
        <small>Prototype · 0.2</small>
      </div>
      <DesignSystemSectionLinks />
      <button
        className="pp-portal-secondary"
        type="button"
        onClick={() => {
          onNavigate(prototypeRoutes.editor);
        }}
      >
        Open editor <span aria-hidden="true">↗</span>
      </button>
    </aside>
  );
}

const designSystemHero = (
  <section className="pp-design-hero">
    <span className="pp-portal-badge accent">Living reference</span>
    <h1>A calm interface for complex stories.</h1>
    <p>
      These foundations and components are the visual source of truth for the Paralleax prototype.
      Product screens should compose them before inventing a new pattern.
    </p>
    <dl>
      <div>
        <dt>Base unit</dt>
        <dd>4 px</dd>
      </div>
      <div>
        <dt>Body type</dt>
        <dd>Inter</dd>
      </div>
      <div>
        <dt>Display type</dt>
        <dd>Newsreader</dd>
      </div>
      <div>
        <dt>Contrast</dt>
        <dd>WCAG AA</dd>
      </div>
    </dl>
  </section>
);

export function PrototypeDesignSystem({ onNavigate }: PrototypePageProps) {
  return (
    <div className="pp-prototype-portal pp-design-page">
      <PortalHeader current="design-system" onNavigate={onNavigate} />
      <DesignSystemSidebar onNavigate={onNavigate} />
      <main className="pp-design-main">
        {designSystemHero}

        {designSystemReferenceSections}
      </main>
    </div>
  );
}
