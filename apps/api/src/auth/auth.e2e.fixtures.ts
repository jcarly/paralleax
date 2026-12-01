import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module';
import { DatabaseMigrator } from '../database/database.migrator';
import { EmailService } from '../email/email.service';
import type { EmailMessage } from '../email/email.types';
import { StoriesRepository } from '../stories/stories.repository';
import { AuthRepository, type AccountActionTokenKind, type AuthUser } from './auth.repository';

interface AuthTestState {
  users: Map<string, AuthUser>;
  sessions: Map<string, { userId: string; expiresAt: string }>;
  actionTokens: Map<string, { userId: string; kind: AccountActionTokenKind }>;
}

export async function createAuthTestApplication(sentMessages: EmailMessage[]) {
  const authRepository = new InMemoryAuthRepository(createAuthTestState());
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AuthRepository)
    .useValue(authRepository)
    .overrideProvider(EmailService)
    .useValue(createEmailStub(sentMessages))
    // The account flow never reads stories; an empty stub fails any accidental call.
    .overrideProvider(StoriesRepository)
    .useValue({})
    .overrideProvider(DatabaseMigrator)
    .useValue({ run: jest.fn().mockResolvedValue(undefined) })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.setGlobalPrefix('api');
  await app.init();
  return app;
}

function createAuthTestState(): AuthTestState {
  return { users: new Map(), sessions: new Map(), actionTokens: new Map() };
}

function createEmailStub(sentMessages: EmailMessage[]) {
  return {
    isConfigured: true,
    send(message: EmailMessage) {
      sentMessages.push(message);
      return Promise.resolve({ messageId: `<${sentMessages.length}@example.com>` });
    },
  };
}

function removeSessions(state: AuthTestState, userId: string) {
  for (const [tokenHash, session] of state.sessions) {
    if (session.userId === userId) {
      state.sessions.delete(tokenHash);
    }
  }
}

function managedUser(user: AuthUser) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
    ...(typeof user.emailVerifiedAt === 'string' && user.emailVerifiedAt !== ''
      ? { emailVerifiedAt: user.emailVerifiedAt }
      : {}),
  };
}

class InMemoryAuthRepository {
  constructor(private readonly state: AuthTestState) {}

  findUserByEmail(email: string) {
    return Promise.resolve(this.state.users.get(email));
  }

  findUserById(id: string) {
    return Promise.resolve([...this.state.users.values()].find((user) => user.id === id));
  }

  createUser(user: Omit<AuthUser, 'role'>) {
    if (this.state.users.has(user.email)) {
      return Promise.resolve(undefined);
    }
    const created: AuthUser = { ...user, role: this.state.users.size === 0 ? 'admin' : 'user' };
    this.state.users.set(created.email, created);
    return Promise.resolve(created);
  }

  createSession(session: { tokenHash: string; userId: string; expiresAt: string }) {
    this.state.sessions.set(session.tokenHash, session);
    return Promise.resolve();
  }

  findUserBySessionHash(tokenHash: string) {
    const session = this.state.sessions.get(tokenHash);
    if (session === undefined || new Date(session.expiresAt) <= new Date()) {
      return Promise.resolve(undefined);
    }
    return this.findUserById(session.userId);
  }

  deleteSession(tokenHash: string) {
    this.state.sessions.delete(tokenHash);
    return Promise.resolve();
  }

  deleteOtherSessions(userId: string, currentTokenHash: string) {
    for (const [tokenHash, session] of this.state.sessions) {
      if (session.userId === userId && tokenHash !== currentTokenHash) {
        this.state.sessions.delete(tokenHash);
      }
    }
    return Promise.resolve();
  }

  deleteExpiredSessions() {
    const now = new Date();
    for (const [tokenHash, session] of this.state.sessions) {
      if (new Date(session.expiresAt) <= now) {
        this.state.sessions.delete(tokenHash);
      }
    }
    return Promise.resolve();
  }

  deleteExpiredAccountActionTokens() {
    return Promise.resolve();
  }

  createOrReplaceAccountActionToken(token: {
    userId: string;
    kind: AccountActionTokenKind;
    tokenHash: string;
  }) {
    for (const [tokenHash, candidate] of this.state.actionTokens) {
      if (candidate.userId === token.userId && candidate.kind === token.kind) {
        this.state.actionTokens.delete(tokenHash);
      }
    }
    this.state.actionTokens.set(token.tokenHash, { userId: token.userId, kind: token.kind });
    return Promise.resolve();
  }

  verifyEmailWithActionToken(tokenHash: string, now: string) {
    const token = this.state.actionTokens.get(tokenHash);
    if (token?.kind !== 'verify_email') {
      return Promise.resolve(undefined);
    }
    this.state.actionTokens.delete(tokenHash);
    const user = [...this.state.users.values()].find(({ id }) => id === token.userId);
    if (user !== undefined) {
      user.emailVerifiedAt = now;
    }
    return Promise.resolve(user);
  }

  resetPasswordWithActionToken(tokenHash: string, passwordHash: string) {
    const token = this.state.actionTokens.get(tokenHash);
    if (token?.kind !== 'reset_password') {
      return Promise.resolve(undefined);
    }
    this.state.actionTokens.delete(tokenHash);
    const user = [...this.state.users.values()].find(({ id }) => id === token.userId);
    if (user !== undefined) {
      user.passwordHash = passwordHash;
      removeSessions(this.state, user.id);
    }
    return Promise.resolve(user);
  }

  updatePasswordAndRevokeSessions(userId: string, passwordHash: string) {
    const user = [...this.state.users.values()].find((candidate) => candidate.id === userId);
    if (user !== undefined) {
      user.passwordHash = passwordHash;
    }
    removeSessions(this.state, userId);
    return Promise.resolve();
  }

  updateDisplayName(id: string, displayName: string) {
    const user = [...this.state.users.values()].find((candidate) => candidate.id === id);
    if (user === undefined) {
      return Promise.resolve(undefined);
    }
    user.displayName = displayName;
    return Promise.resolve(managedUser(user));
  }

  claimMigratedStories() {
    return Promise.resolve(0);
  }
}
