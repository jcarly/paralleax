import { AppConfigService } from '../config/app-config.service';
import { DatabaseConnection } from './database.connection';
import { DatabaseMigrator } from './database.migrator';
import { resetPostgresTestDatabase, waitForPostgres } from './postgres-test-database';
import { isNonEmptyString } from '@paralleax/shared';
import {
  upgradeLiteralEffects,
  upgradeFlatGroups,
  keepFirstGroupMembership,
  preserveLegacyJsonStory,
  migrateCommentPolicies,
} from './tests/migration-core';
import {
  upgradeCharacterItems,
  removeLocationItemTrees,
  restoreLocationRoots,
} from './tests/migration-items';
import {
  generalizeTypedStats,
  addPrivateDisplayIdentities,
  upgradeAccountActions,
  addCommentDeletionMetadata,
} from './tests/migration-accounts';

const connectionString = process.env.POSTGRES_TEST_DATABASE_URL;
const describePostgres = isNonEmptyString(connectionString) ? describe : describe.skip;
const appConfig = new AppConfigService();
const database = new DatabaseConnection(
  Object.assign(appConfig, {
    databaseUrl: connectionString ?? appConfig.databaseUrl,
    postgresSsl: false,
  }),
);
const pool = database.pool;

describePostgres('Database migrations PostgreSQL upgrade', () => {
  beforeAll(async () => {
    await waitForPostgres(pool);
  });

  afterAll(async () => {
    // Migration scenarios intentionally construct partial historical schemas.
    // Restore a current schema so another PostgreSQL suite can safely reuse the
    // dedicated test database regardless of Jest's file execution order.
    await resetPostgresTestDatabase(pool, new DatabaseMigrator(database));
    await database.onModuleDestroy();
  }, 60_000);

  it('upgrades literal effects and enforces exactly one expression or literal value', () =>
    upgradeLiteralEffects(database));

  it('upgrades flat Groups without losing membership or changing existing Stories', () =>
    upgradeFlatGroups(database));

  it('keeps the first persisted Group membership regardless of depth and enforces uniqueness', () =>
    keepFirstGroupMembership(database));

  it('preserves a legacy JSON story, graph, conditions, and owner', () =>
    preserveLegacyJsonStory(database));

  it('migrates removed comment policies and enforces the editor default', () =>
    migrateCommentPolicies(database));

  it('moves existing character items and exact effects to item instances without changing ids', () =>
    upgradeCharacterItems(database));

  it('removes location item trees while preserving character item trees and valid references', () =>
    removeLocationItemTrees(database));

  it('restores constrained location roots in a forward migration', () =>
    restoreLocationRoots(database));

  it('generalizes legacy character and item stats into typed owner assignments', () =>
    generalizeTypedStats(database));

  it('adds private display identities without deriving them from account emails', () =>
    addPrivateDisplayIdentities(database));

  it('marks upgraded accounts verified and constrains one-use account actions', () =>
    upgradeAccountActions(database));

  it('adds recoverable deletion metadata to existing comment threads', () =>
    addCommentDeletionMetadata(database));
});
