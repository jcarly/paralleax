import { prototypeRoutes, type PrototypeRoute } from './ParalleaxPrototypeRoutes';

export interface PrototypePageProps {
  onNavigate: (route: PrototypeRoute) => void;
}

export function Brand({ onNavigate }: PrototypePageProps) {
  return (
    <button
      className="pp-portal-brand"
      type="button"
      onClick={() => {
        onNavigate(prototypeRoutes.stories);
      }}
    >
      <span aria-hidden="true">P</span>
      <b>Paralleax</b>
    </button>
  );
}

export function PortalHeader({
  current,
  onNavigate,
}: PrototypePageProps & { current: 'stories' | 'design-system' }) {
  return (
    <header className="pp-portal-header">
      <Brand onNavigate={onNavigate} />
      <nav aria-label="Prototype navigation">
        <button
          className={current === 'stories' ? 'active' : ''}
          type="button"
          onClick={() => {
            onNavigate(prototypeRoutes.stories);
          }}
        >
          Stories
        </button>
        <button
          className={current === 'design-system' ? 'active' : ''}
          type="button"
          onClick={() => {
            onNavigate(prototypeRoutes.designSystem);
          }}
        >
          Design system
        </button>
      </nav>
      <PortalHeaderActions onNavigate={onNavigate} />
    </header>
  );
}

function PortalHeaderActions({ onNavigate }: PrototypePageProps) {
  return (
    <>
      <div className="pp-portal-header-spacer" />
      <button className="pp-portal-help" type="button">
        Help
      </button>
      <button className="pp-portal-profile" type="button" aria-label="Open account menu">
        <span>AV</span>
        <span>
          <b>Alex Varenne</b>
          <small>alex@example.com</small>
        </span>
        <i aria-hidden="true">⌄</i>
      </button>
      <button
        className="pp-portal-signout"
        type="button"
        onClick={() => {
          onNavigate(prototypeRoutes.login);
        }}
      >
        Sign out
      </button>
    </>
  );
}
