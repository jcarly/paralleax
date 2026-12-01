import { Logger, ServiceUnavailableException } from '@nestjs/common';
import * as Brevo from '@getbrevo/brevo';
import { AppConfigService } from '../config/app-config.service';
import { EmailService } from './email.service';
import { TestEmailOutbox } from './test-email-outbox';

jest.mock('@getbrevo/brevo', () => {
  const actual = jest.requireActual<typeof Brevo>('@getbrevo/brevo');
  return { ...actual, BrevoClient: jest.fn() };
});

const mockBrevoClient = jest.mocked(Brevo.BrevoClient);
const ActualBrevoClient = jest.requireActual<typeof Brevo>('@getbrevo/brevo').BrevoClient;

beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.restoreAllMocks());

async function expectUnavailableDelivery(action: Promise<unknown>) {
  let error: unknown;
  try {
    await action;
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(ServiceUnavailableException);
  if (!(error instanceof ServiceUnavailableException)) {
    return;
  }
  const response: unknown = error.getResponse();
  expect(isRecord(response) ? response.code : undefined).toBe('EMAIL_DELIVERY_UNAVAILABLE');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

it('sends one normalized transactional message through the Brevo API', async () => {
  const sendTransacEmail = mockClient();
  sendTransacEmail.mockResolvedValue({ messageId: '<message-1@example.com>' });
  const service = new EmailService(configuredEmailConfig());

  await expect(
    service.send({
      to: ' reader@example.com ',
      subject: ' Verify your account ',
      text: ' Verification link ',
      html: ' <p>Verification link</p> ',
    }),
  ).resolves.toEqual({ messageId: '<message-1@example.com>' });

  expect(mockBrevoClient).toHaveBeenCalledWith({
    apiKey: 'xkeysib-secret',
    timeoutInSeconds: 10,
    maxRetries: 0,
  });
  expect(sendTransacEmail).toHaveBeenCalledWith(
    {
      sender: { email: 'no-reply@example.com', name: 'Paralleax' },
      to: [{ email: 'reader@example.com' }],
      subject: 'Verify your account',
      textContent: 'Verification link',
      htmlContent: '<p>Verification link</p>',
      replyTo: { email: 'support@example.com' },
    },
    { maxRetries: 0 },
  );
});

it.each([undefined, '', '   '])('omits blank HTML bodies: %j', async (html) => {
  const outbox = new TestEmailOutbox();
  const service = new EmailService(configuredEmailConfig({ testEmailOutbox: true }), outbox);

  await service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body', html });

  expect(outbox.latestFor('reader@example.com')).not.toHaveProperty('html');
});

it('does not create a Brevo client until the first delivery attempt', () => {
  const service = new EmailService(configuredEmailConfig());
  expect(service.isConfigured).toBe(true);
  expect(mockBrevoClient).not.toHaveBeenCalled();
});

it('captures normalized messages in the test-only outbox without constructing a Brevo client', async () => {
  const outbox = new TestEmailOutbox();
  const service = new EmailService(configuredEmailConfig({ testEmailOutbox: true }), outbox);

  const delivered = await service.send({
    to: ' reader@example.com ',
    subject: ' Verify your account ',
    text: ' Verification link ',
  });

  expect(service.isConfigured).toBe(true);
  expect(delivered.messageId).toMatch(/^<[^>]+@test\.paralleax\.invalid>$/);
  expect(outbox.latestFor('reader@example.com')).toMatchObject({
    to: 'reader@example.com',
    subject: 'Verify your account',
    text: 'Verification link',
  });
  expect(mockBrevoClient).not.toHaveBeenCalled();
});

it('fails closed if test-outbox configuration is missing its in-memory provider', async () => {
  const service = new EmailService(configuredEmailConfig({ testEmailOutbox: true }));

  await expectUnavailableDelivery(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  );
});

it('fails safely when Brevo delivery is not configured', async () => {
  const service = new EmailService(
    configuredEmailConfig({
      brevoApiKey: undefined,
      emailFrom: undefined,
      emailReplyTo: undefined,
    }),
  );
  expect(service.isConfigured).toBe(false);
  await expectUnavailableDelivery(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  );
  expect(mockBrevoClient).not.toHaveBeenCalled();
});

it('does not expose unexpected delivery failures to a caller', async () => {
  const sendTransacEmail = mockClient();
  sendTransacEmail.mockRejectedValue(new Error('connection refused'));
  jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const service = new EmailService(configuredEmailConfig());

  await expectUnavailableDelivery(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  );
});

it('logs safe Brevo diagnostics without exposing responses or credentials', async () => {
  const brevoError = new Brevo.BrevoError({
    message: 'Authentication failed for reader@example.com with xkeysib-secret',
    statusCode: 401,
    body: {
      code: 'unauthorized',
      message: 'Invalid API key xkeysib-secret for reader@example.com',
    },
    cause: new Error('xkeysib-secret'),
  });
  const sendTransacEmail = mockClient();
  sendTransacEmail.mockRejectedValue(brevoError);
  const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const service = new EmailService(configuredEmailConfig());

  await expectUnavailableDelivery(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  );

  expect(loggerError).toHaveBeenCalledWith({
    event: 'email_delivery_failed',
    provider: 'brevo',
    errorType: 'api',
    statusCode: 401,
    providerCode: 'unauthorized',
  });
  expect(JSON.stringify(loggerError.mock.calls)).not.toMatch(
    /xkeysib-secret|reader@example\.com|Invalid API key/,
  );
});

it.each([0, NaN])('omits an invalid provider status from logs: %s', async (statusCode) => {
  const error = new Brevo.BrevoError({ message: 'failure', statusCode });
  const sendTransacEmail = mockClient();
  sendTransacEmail.mockRejectedValue(error);
  const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const service = new EmailService(configuredEmailConfig());

  await expect(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  ).rejects.toThrow();
  expect(loggerError).toHaveBeenCalledWith({
    event: 'email_delivery_failed',
    provider: 'brevo',
    errorType: 'api',
  });
});

it('identifies Brevo timeouts without logging their message', async () => {
  const sendTransacEmail = mockClient();
  sendTransacEmail.mockRejectedValue(
    new Brevo.BrevoTimeoutError('Timed out while sending to reader@example.com'),
  );
  const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const service = new EmailService(configuredEmailConfig());

  await expectUnavailableDelivery(
    service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
  );

  expect(loggerError).toHaveBeenCalledWith({
    event: 'email_delivery_failed',
    provider: 'brevo',
    errorType: 'timeout',
  });
  expect(JSON.stringify(loggerError.mock.calls)).not.toContain('reader@example.com');
});

it.each([undefined, ''])(
  'fails safely when Brevo returns a missing or empty message id: %j',
  async (messageId) => {
    const sendTransacEmail = mockClient();
    sendTransacEmail.mockResolvedValue({ messageId });
    const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const service = new EmailService(configuredEmailConfig());

    await expectUnavailableDelivery(
      service.send({ to: 'reader@example.com', subject: 'Subject', text: 'Body' }),
    );

    expect(loggerError).toHaveBeenCalledWith({
      event: 'email_delivery_rejected',
      provider: 'brevo',
      reason: 'missing_message_id',
    });
    expect(JSON.stringify(loggerError.mock.calls)).not.toContain('reader@example.com');
  },
);

it('rejects header-injection input before it reaches Brevo', async () => {
  const service = new EmailService(configuredEmailConfig());
  await expect(
    service.send({
      to: 'reader@example.com\r\nBcc: attacker@example.com',
      subject: 'Subject',
      text: 'Body',
    }),
  ).rejects.toThrow('Transactional email recipient must be a non-empty single-line value');
  expect(mockBrevoClient).not.toHaveBeenCalled();
});

function mockClient() {
  const client = new ActualBrevoClient({ apiKey: 'xkeysib-secret' });
  const sendTransacEmail = jest.spyOn(client.transactionalEmails, 'sendTransacEmail');
  mockBrevoClient.mockImplementation(() => client);
  return sendTransacEmail;
}

function configuredEmailConfig(overrides: Partial<AppConfigService> = {}) {
  return Object.assign(new AppConfigService(), {
    brevoApiKey: 'xkeysib-secret',
    emailFrom: { email: 'no-reply@example.com', name: 'Paralleax' },
    emailReplyTo: { email: 'support@example.com' },
    ...overrides,
  });
}
