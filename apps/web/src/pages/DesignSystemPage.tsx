import { Link } from 'react-router-dom';
import { DesignSystemSectionLinks } from '../components/DesignSystemReference';
import { designSystemFoundationSections } from './DesignSystemPageFoundations';
import { designSystemPatternSections } from './DesignSystemPagePatterns';
import './ProductPages.css';
import '../features/story-editor/graph/storyGraph.css';

export function DesignSystemPage() {
  return (
    <div className="product-page design-layout">
      <aside className="design-navigation">
        <div>
          <span className="product-eyebrow">Reference</span>
          <b>Design system</b>
          <small>Living reference · 0.3</small>
        </div>
        <DesignSystemSectionLinks />
        <Link className="product-secondary" to="/">
          Browse stories <span aria-hidden="true">→</span>
        </Link>
      </aside>
      <main className="design-main">
        <section className="design-hero">
          <span className="product-badge accent">Living reference</span>
          <h1>A calm interface for complex stories.</h1>
          <p>
            These foundations and components are the visual source of truth for Paralleax. Product
            screens should compose them before introducing a new pattern.
          </p>
          <dl>
            <div>
              <dt>Base unit</dt>
              <dd>4 px</dd>
            </div>
            <div>
              <dt>Interface type</dt>
              <dd>Geist / system fallback</dd>
            </div>
            <div>
              <dt>Narrative type</dt>
              <dd>Georgia</dd>
            </div>
            <div>
              <dt>Target contrast</dt>
              <dd>WCAG AA</dd>
            </div>
          </dl>
        </section>
        {designSystemFoundationSections}
        {designSystemPatternSections}
      </main>
    </div>
  );
}
