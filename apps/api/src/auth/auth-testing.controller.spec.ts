import { NotFoundException } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { TestEmailOutbox } from '../email/test-email-outbox';
import { AuthTestingController } from './auth-testing.controller';

describe('AuthTestingController', () => {
  it('returns the latest matching test email only when the explicit test outbox is enabled', () => {
    const outbox = new TestEmailOutbox();
    outbox.record({
      to: 'author@example.com',
      subject: 'Verify your account',
      text: 'http://localhost:5173/verify-email?token=verification-token',
    });
    const enabledConfig = Object.assign(new AppConfigService(), { testEmailOutbox: true });
    const enabled = new AuthTestingController(enabledConfig, outbox);

    expect(enabled.latestEmail(' AUTHOR@example.com ')).toMatchObject({
      to: 'author@example.com',
      subject: 'Verify your account',
    });

    const disabledConfig = Object.assign(new AppConfigService(), { testEmailOutbox: false });
    const disabled = new AuthTestingController(disabledConfig, outbox);
    expect(() => disabled.latestEmail('author@example.com')).toThrow(NotFoundException);
    expect(() => enabled.latestEmail('missing@example.com')).toThrow(NotFoundException);
  });
});
