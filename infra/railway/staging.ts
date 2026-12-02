import { defineRailway, empty, image, preserve, project, service, volume } from 'railway/iac';

export const partial = 'paralleax-staging';

const postgresVolume = volume('staging-postgres-volume', {
  sizeMB: 500,
  region: 'sfo',
});

const postgres = service('Postgres', {
  source: image('ghcr.io/railwayapp-templates/postgres-ssl:18'),
  env: {
    POSTGRES_DB: preserve(),
    POSTGRES_PASSWORD: preserve(),
    POSTGRES_USER: preserve(),
  },
  volumeMounts: {
    '/var/lib/postgresql/data': postgresVolume,
  },
  networking: {
    privateNetworkEndpoint: 'paralleaxstagingpostgres',
  },
  regions: { sfo: 1 },
  deploy: {
    runtime: 'V2',
    useLegacyStacker: false,
    ipv6EgressEnabled: false,
    restartPolicyType: 'ON_FAILURE',
    restartPolicyMaxRetries: 10,
  },
});

const api = service('@paralleax/api', {
  // This resource has no GitHub source. The manual release workflow connects
  // only an already-published image digest after validating its run artifact.
  source: empty(),
  env: {
    CORS_ORIGIN: 'https://${{web.RAILWAY_PUBLIC_DOMAIN}}',
    DATABASE_HOST: '${{Postgres.RAILWAY_PRIVATE_DOMAIN}}',
    DATABASE_PORT: '5432',
    DATABASE_NAME: '${{Postgres.POSTGRES_DB}}',
    DATABASE_USER: '${{Postgres.POSTGRES_USER}}',
    DATABASE_PASSWORD: '${{Postgres.POSTGRES_PASSWORD}}',
    BREVO_API_KEY: preserve(),
    EMAIL_FROM: preserve(),
    EMAIL_REPLY_TO: preserve(),
    NODE_ENV: 'production',
    PORT: '3000',
    POSTGRES_SSL: 'true',
    REGISTRATION_MODE: 'open',
    RUNTIME_TARGET: 'api',
    SENTRY_DSN: preserve(),
  },
  networking: {
    privateNetworkEndpoint: 'paralleaxstagingapi',
  },
  preDeploy: 'node apps/api/dist/main.js --migrate',
  // Railway marks the API deployment ready only after PostgreSQL and the
  // expected schema have passed the application's readiness check.
  healthcheck: '/api/ready',
  healthcheckTimeout: 300,
  regions: { sfo: 1 },
  deploy: {
    runtime: 'V2',
    useLegacyStacker: false,
    ipv6EgressEnabled: false,
    restartPolicyType: 'ON_FAILURE',
    restartPolicyMaxRetries: 10,
  },
});

const web = service('@paralleax/web', {
  source: empty(),
  env: {
    API_HOST: api.env.RAILWAY_PRIVATE_DOMAIN,
    API_PORT: '3000',
    PORT: '8080',
    RUNTIME_TARGET: 'web',
    STAGING_BASIC_AUTH_USER: preserve(),
    STAGING_BASIC_AUTH_PASSWORD_HASH: preserve(),
    VITE_POSTHOG_API_HOST: preserve(),
    VITE_POSTHOG_FEEDBACK_SURVEY_ID: preserve(),
    VITE_POSTHOG_PROJECT_TOKEN: preserve(),
    VITE_SENTRY_DSN: preserve(),
    VITE_SENTRY_TRACES_SAMPLE_RATE: preserve(),
  },
  networking: {
    privateNetworkEndpoint: 'paralleaxstagingweb',
  },
  healthcheck: '/healthz',
  healthcheckTimeout: 300,
  regions: { sfo: 1 },
  deploy: {
    runtime: 'V2',
    useLegacyStacker: false,
    ipv6EgressEnabled: false,
    restartPolicyType: 'ON_FAILURE',
    restartPolicyMaxRetries: 10,
  },
});

export default defineRailway(() =>
  project('paralleax-staging', {
    environments: ['staging'],
    resources: [postgres, postgresVolume, api, web],
  }),
);
