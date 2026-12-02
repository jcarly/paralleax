import { useState, type FormEvent } from 'react';
import { prototypeRoutes } from './ParalleaxPrototypeRoutes';
import { Brand, type PrototypePageProps } from './ParalleaxPrototypePortalChrome';

function MiniStoryGraph() {
  return (
    <div className="pp-auth-graph" aria-hidden="true">
      <svg viewBox="0 0 560 360" preserveAspectRatio="none">
        <path d="M280 76 V130" />
        <path d="M280 158 V207 H144 V245" />
        <path d="M280 158 V245" />
        <path d="M280 158 V207 H416 V245" />
      </svg>
      <div className="pp-auth-node root">
        <small>START</small>
        <b>A room full of echoes</b>
        <span>The Glasshouse</span>
      </div>
      <span className="pp-auth-trigger" />
      <div className="pp-auth-node left">
        <b>A quiet warning</b>
        <span>Old quarter</span>
      </div>
      <div className="pp-auth-node center">
        <b>The hidden passage</b>
        <span>Lower archive</span>
      </div>
      <div className="pp-auth-node right">
        <b>A voice in the dark</b>
        <span>Lower archive</span>
      </div>
    </div>
  );
}

export function PrototypeAuthPage({
  mode,
  onNavigate,
}: PrototypePageProps & { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const canSubmit =
    email.includes('@') && password.length >= 8 && (!isRegister || password === confirmation);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (canSubmit) {
      onNavigate(prototypeRoutes.stories);
    }
  }

  const props = {
    isRegister,
    onNavigate,
    email,
    setEmail,
    password,
    setPassword,
    confirmation,
    setConfirmation,
    showPassword,
    setShowPassword,
    canSubmit,
    submit,
  };
  return (
    <main className="pp-prototype-portal pp-auth-page">
      <AuthShowcase onNavigate={onNavigate} />
      <AuthPagePanel {...props} />
    </main>
  );
}

interface AuthPageProps {
  isRegister: boolean;
  onNavigate: PrototypePageProps['onNavigate'];
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  confirmation: string;
  setConfirmation: (value: string) => void;
  showPassword: boolean;
  setShowPassword: (update: (current: boolean) => boolean) => void;
  canSubmit: boolean;
  submit: (event: FormEvent) => void;
}

function AuthShowcase({ onNavigate }: PrototypePageProps) {
  return (
    <section className="pp-auth-showcase">
      <Brand onNavigate={onNavigate} />
      <div className="pp-auth-message">
        <span className="pp-portal-eyebrow">Interactive narrative design</span>
        <h1>Every path stays visible.</h1>
        <p>
          Shape branching stories, test their rules, and keep characters, places, items, and time in
          one coherent workspace.
        </p>
      </div>
      <MiniStoryGraph />
      <p className="pp-auth-quote">
        “The graph helps you see the story. The model keeps every path reliable.”
      </p>
    </section>
  );
}

function AuthPagePanel(props: AuthPageProps) {
  const { isRegister, onNavigate } = props;
  return (
    <section className="pp-auth-panel">
      <div className="pp-auth-card">
        <div className="pp-auth-mobile-brand">
          <Brand onNavigate={onNavigate} />
        </div>
        <span className="pp-portal-eyebrow">{isRegister ? 'Start creating' : 'Welcome back'}</span>
        <h2>{isRegister ? 'Create your account' : 'Sign in to Paralleax'}</h2>
        <p>
          {isRegister
            ? 'Create a private workspace for your interactive stories.'
            : 'Continue working on your stories and simulations.'}
        </p>
        <AuthCredentialForm {...props} />
        <AuthPageFooter isRegister={isRegister} onNavigate={onNavigate} />
      </div>
    </section>
  );
}

function AuthCredentialForm(props: AuthPageProps) {
  const {
    isRegister,
    email,
    setEmail,
    password,
    setPassword,
    confirmation,
    setConfirmation,
    showPassword,
    setShowPassword,
    canSubmit,
    submit,
  } = props;
  return (
    <form onSubmit={submit}>
      <AuthEmailField email={email} setEmail={setEmail} />
      <AuthPasswordField
        isRegister={isRegister}
        password={password}
        setPassword={setPassword}
        showPassword={showPassword}
        setShowPassword={setShowPassword}
      />
      <AuthConditionalFields
        isRegister={isRegister}
        password={password}
        confirmation={confirmation}
        setConfirmation={setConfirmation}
        showPassword={showPassword}
      />
      <button className="pp-portal-primary pp-auth-submit" type="submit" disabled={!canSubmit}>
        {isRegister ? 'Create account' : 'Sign in'}
        <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}

function AuthEmailField({ email, setEmail }: Pick<AuthPageProps, 'email' | 'setEmail'>) {
  return (
    <label className="pp-portal-field">
      <span>Email address</span>
      <input
        className="form-control form-control--standard"
        autoComplete="email"
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
      />
    </label>
  );
}

function AuthPasswordField({
  isRegister,
  password,
  setPassword,
  showPassword,
  setShowPassword,
}: Pick<
  AuthPageProps,
  'isRegister' | 'password' | 'setPassword' | 'showPassword' | 'setShowPassword'
>) {
  return (
    <label className="pp-portal-field">
      <span>Password</span>
      <span className="pp-password-field">
        <input
          className="form-control form-control--standard"
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          type={showPassword ? 'text' : 'password'}
          placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setShowPassword((current) => !current);
          }}
        >
          {showPassword ? 'Hide' : 'Show'}
        </button>
      </span>
    </label>
  );
}

function AuthConditionalFields({
  isRegister,
  password,
  confirmation,
  setConfirmation,
  showPassword,
}: Pick<
  AuthPageProps,
  'isRegister' | 'password' | 'confirmation' | 'setConfirmation' | 'showPassword'
>) {
  return (
    <>
      {isRegister ? (
        <label className="pp-portal-field">
          <span>Confirm password</span>
          <input
            className="form-control form-control--standard"
            autoComplete="new-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Repeat your password"
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
            }}
          />
          {confirmation && password !== confirmation ? (
            <small className="pp-field-error">Passwords do not match.</small>
          ) : null}
        </label>
      ) : (
        <div className="pp-auth-options">
          <label>
            <input type="checkbox" /> Keep me signed in
          </label>
          <button type="button">Forgot password?</button>
        </div>
      )}
    </>
  );
}

function AuthPageFooter({
  isRegister,
  onNavigate,
}: Pick<AuthPageProps, 'isRegister' | 'onNavigate'>) {
  return (
    <>
      <div className="pp-auth-switch">
        <span>{isRegister ? 'Already have an account?' : 'New to Paralleax?'}</span>
        <button
          type="button"
          onClick={() => {
            onNavigate(isRegister ? prototypeRoutes.login : prototypeRoutes.register);
          }}
        >
          {isRegister ? 'Sign in' : 'Create an account'}
        </button>
      </div>
      <small className="pp-prototype-note">
        Prototype only — no account data is submitted.
      </small>{' '}
    </>
  );
}
