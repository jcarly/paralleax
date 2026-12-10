import { ForbiddenException } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { AppConfigService } from '../config/app-config.service';
import { OriginGuard } from './origin.guard';

function requestContext(method: string, origin?: string) {
  return new ExecutionContextHost([
    {
      method,
      header: (name: string) => (name === 'origin' ? origin : undefined),
    },
  ]);
}

describe('OriginGuard', () => {
  const productionConfig = Object.assign(new AppConfigService(), {
    nodeEnvironment: 'production',
    corsOrigin: 'https://app.example.com',
  });

  it('allows safe requests and exact production origins', () => {
    const guard = new OriginGuard(productionConfig);
    expect(guard.canActivate(requestContext('GET'))).toBe(true);
    expect(guard.canActivate(requestContext('POST', 'https://app.example.com'))).toBe(true);
  });

  it('rejects missing or unexpected origins for production mutations', () => {
    const guard = new OriginGuard(productionConfig);
    expect(() => guard.canActivate(requestContext('POST'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(requestContext('PATCH', 'https://evil.example.com'))).toThrow(
      'Request origin is not allowed',
    );
  });

  it('does not constrain local and test requests', () => {
    const testConfig = Object.assign(new AppConfigService(), { nodeEnvironment: 'test' });
    const guard = new OriginGuard(testConfig);
    expect(guard.canActivate(requestContext('DELETE'))).toBe(true);
  });
});
