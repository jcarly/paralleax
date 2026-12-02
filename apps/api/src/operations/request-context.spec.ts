import { Logger } from '@nestjs/common';
import * as express from 'express';
import * as request from 'supertest';
import { getRequestId, requestContextMiddleware, type RequestWithId } from './request-context';

it('preserves a safe incoming request id and exposes it in the response', async () => {
  const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  const response = await request(createApp(200))
    .get('/api/stories?token=hidden')
    .set('X-Request-Id', 'gateway-request-1')
    .expect(200);

  expect(response.headers['x-request-id']).toBe('gateway-request-1');
  expect(log).toHaveBeenCalledWith(
    expect.objectContaining({
      event: 'http_request',
      requestId: 'gateway-request-1',
      path: '/api/stories',
      status: 200,
    }),
  );
});

it('replaces unsafe request ids and logs failed requests without query strings', async () => {
  const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const response = await request(createApp(503))
    .get('/api/stories?secret=value')
    .set('X-Request-Id', 'unsafe request id')
    .expect(503);

  expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/u);
  expect(error).toHaveBeenCalledWith(
    expect.objectContaining({ path: '/api/stories', status: 503 }),
  );
});

it('uses a safe fallback before middleware initialization', () => {
  const uninitializedRequest: Pick<RequestWithId, 'requestId'> = {};
  expect(getRequestId(uninitializedRequest)).toBe('unknown');
});

function createApp(statusCode: number) {
  const app = express();
  app.use(requestContextMiddleware);
  app.get('/api/stories', (_request, response) => response.sendStatus(statusCode));
  return app;
}
