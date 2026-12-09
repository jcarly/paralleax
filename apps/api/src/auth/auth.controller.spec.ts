import { response as expressResponse } from 'express';
import { Test } from '@nestjs/testing';
import { AppConfigService } from '../config/app-config.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController registration policy', () => {
  const result = { email: 'author@example.com', verificationRequired: true as const };

  it('creates an unverified account when registration is open', async () => {
    const register = jest
      .fn<ReturnType<AuthService['register']>, Parameters<AuthService['register']>>()
      .mockResolvedValue(result);
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { register } },
        { provide: AppConfigService, useValue: { registrationMode: 'open', secureCookies: true } },
      ],
    }).compile();
    const controller = moduleRef.get(AuthController);
    await expect(
      controller.register(
        {
          email: 'author@example.com',
          displayName: 'Author',
          password: 'long-enough-password',
        },
        expressResponse,
      ),
    ).resolves.toEqual(result);
    expect(register).toHaveBeenCalledWith('author@example.com', 'long-enough-password', 'Author');
    await moduleRef.close();
  });
});
