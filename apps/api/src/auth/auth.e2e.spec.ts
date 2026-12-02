import 'reflect-metadata';
import { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppConfigService } from '../config/app-config.service';
import type { EmailMessage } from '../email/email.types';
import { createAuthTestApplication } from './auth.e2e.fixtures';

let app: INestApplication;
type HttpServer = NonNullable<Parameters<typeof request>[0]>;
let httpServer: HttpServer;
let sentMessages: EmailMessage[];

beforeEach(async () => {
  sentMessages = [];
  app = await createAuthTestApplication(sentMessages);
  httpServer = readHttpServer(app);
});

afterEach(async () => app.close());

it('verifies a new account before issuing a session, then logs out', async () => {
  const agent = request.agent(httpServer);
  const registered = await agent
    .post('/api/auth/register')
    .send({
      email: 'Author@Example.com',
      password: 'correct horse battery staple',
      displayName: 'Alice Author',
    })
    .expect(201);
  expect(registered.body).toEqual({ email: 'author@example.com', verificationRequired: true });
  expect(registered.headers['set-cookie']).toBeUndefined();
  await agent
    .post('/api/auth/login')
    .send({
      email: 'author@example.com',
      password: 'correct horse battery staple',
    })
    .expect(403);

  const verification = await agent
    .post('/api/auth/verify-email')
    .send({ token: tokenFromLastEmail() });
  if (verification.status !== 200) {
    throw new Error(`Email verification failed: ${JSON.stringify(verification.body)}`);
  }
  const verifiedUser = await agent.get('/api/auth/me').expect(200);
  expect(readProperty(verifiedUser.body, 'email')).toBe('author@example.com');
  expect(typeof readProperty(verifiedUser.body, 'emailVerifiedAt')).toBe('string');
  const renamedUser = await agent
    .patch('/api/auth/me')
    .send({ displayName: 'Renamed Author' })
    .expect(200);
  expect(readProperty(renamedUser.body, 'email')).toBe('author@example.com');
  expect(readProperty(renamedUser.body, 'displayName')).toBe('Renamed Author');
  await agent.post('/api/auth/logout').expect(204);
  await agent.get('/api/auth/me').expect(401);
});

it('issues a session immediately when the local verification bypass is enabled', async () => {
  Object.assign(app.get(AppConfigService), { devSkipEmailVerification: true });
  const agent = request.agent(httpServer);
  const registered = await agent
    .post('/api/auth/register')
    .send({
      email: 'local@example.com',
      password: 'correct horse battery staple',
      displayName: 'Local Author',
    })
    .expect(201);

  expect(readProperty(registered.body, 'verificationRequired')).toBe(false);
  const registeredUser = readProperty(registered.body, 'user');
  expect(readProperty(registeredUser, 'email')).toBe('local@example.com');
  expect(typeof readProperty(registeredUser, 'emailVerifiedAt')).toBe('string');
  expect(registered.headers['set-cookie']).toBeDefined();
  expect(sentMessages).toEqual([]);
  const sessionResponse = await agent.get('/api/auth/me').expect(200);
  expect(readProperty(sessionResponse.body, 'email')).toBe('local@example.com');
  expect(typeof readProperty(sessionResponse.body, 'emailVerifiedAt')).toBe('string');
});

it('returns a neutral password-reset response for an unknown email', async () => {
  await request(httpServer)
    .post('/api/auth/password-reset')
    .send({ email: 'missing@example.com' })
    .expect(204);
  expect(sentMessages).toEqual([]);
});

it('resends verification, rotates passwords, and revokes other sessions through the API', async () => {
  const agent = request.agent(httpServer);
  await agent
    .post('/api/auth/register')
    .send({
      email: 'security@example.com',
      password: 'correct horse battery staple',
      displayName: 'Security Author',
    })
    .expect(201);
  await agent
    .post('/api/auth/resend-verification')
    .send({ email: 'security@example.com' })
    .expect(204);
  const verification = await agent
    .post('/api/auth/verify-email')
    .send({ token: tokenFromLastEmail() });
  if (verification.status !== 200) {
    throw new Error(`Email verification failed: ${JSON.stringify(verification.body)}`);
  }
  await agent
    .post('/api/auth/login')
    .send({ email: 'security@example.com', password: 'correct horse battery staple' })
    .expect(200);
  await agent.post('/api/auth/sessions/revoke-others').expect(204);
  const changedPassword = await agent
    .patch('/api/auth/me/password')
    .send({
      currentPassword: 'correct horse battery staple',
      password: 'changed horse battery staple',
    })
    .expect(200);
  expect(readProperty(changedPassword.body, 'email')).toBe('security@example.com');
  await agent.post('/api/auth/password-reset').send({ email: 'security@example.com' }).expect(204);

  const resetToken = tokenFromLastEmail();
  await agent
    .post('/api/auth/password-reset/confirm')
    .send({ token: resetToken, password: 'replacement horse battery staple' })
    .expect(200);
  await agent
    .post('/api/auth/password-reset/confirm')
    .send({ token: resetToken, password: 'another replacement password' })
    .expect(400);
}, 15_000);

it('keeps the default registration throttle at five requests per minute', async () => {
  await app.listen(0);
  const responses = await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      request(httpServer)
        .post('/api/auth/register')
        .send({
          email: `rate-limited-${index}@example.com`,
          password: 'correct horse battery staple',
          displayName: `Rate Limited ${index}`,
        }),
    ),
  );

  expect(responses.filter(({ status }) => status === 201)).toHaveLength(5);
  expect(responses.filter(({ status }) => status === 429)).toHaveLength(1);
});

it('rejects invalid credentials and protects story routes', async () => {
  await request(httpServer).get('/api/stories').expect(401);
  await request(httpServer)
    .post('/api/auth/register')
    .send({ email: 'invalid', password: 'short', displayName: 'Invalid' })
    .expect(400);
  const invalidCredentials = await request(httpServer)
    .post('/api/auth/login')
    .send({ email: 'missing@example.com', password: 'wrong password' })
    .expect(401);
  expect(readProperty(invalidCredentials.body, 'code')).toBe('INVALID_CREDENTIALS');
});

it('returns one conflict when the same email is registered concurrently', async () => {
  const attempts = await Promise.all([
    request(httpServer).post('/api/auth/register').send({
      email: 'same@example.com',
      password: 'correct horse battery staple',
      displayName: 'Same One',
    }),
    request(httpServer).post('/api/auth/register').send({
      email: 'same@example.com',
      password: 'correct horse battery staple',
      displayName: 'Same Two',
    }),
  ]);

  expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
});

function tokenFromLastEmail() {
  const text = sentMessages.at(-1)?.text ?? '';
  const link = text.match(/https?:\/\/[^\s]+/u)?.[0];
  if (typeof link !== 'string') {
    throw new Error('Expected an account action link in the email');
  }
  const token = new URL(link).searchParams.get('token');
  if (typeof token !== 'string' || token === '') {
    throw new Error('Expected an account action token in the email');
  }
  return token;
}

function readProperty(value: unknown, key: string): unknown {
  if (value === null || typeof value !== 'object') {
    return undefined;
  }
  return Reflect.get(value, key);
}

function readHttpServer(application: INestApplication): HttpServer {
  const server: unknown = application.getHttpServer();
  if (!isHttpServer(server)) {
    throw new Error('Expected the Nest application to expose an HTTP server');
  }
  return server;
}

function isHttpServer(value: unknown): value is HttpServer {
  return value instanceof Server;
}
