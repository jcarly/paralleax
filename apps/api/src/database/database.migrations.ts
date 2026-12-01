import { foundationMigrations } from './database.migrations.foundation';
import { catalogMigrations } from './database.migrations.catalog';
import { itemRootsMigrations } from './database.migrations.item-roots';
import { accessCommentsMigrations } from './database.migrations.access-comments';
import { typedContentMigrations } from './database.migrations.typed-content';
import { groupsProposalsMigrations } from './database.migrations.groups-proposals';
import type { DatabaseMigration } from './database.migration.types';

export type { DatabaseMigration } from './database.migration.types';

export const databaseMigrations: DatabaseMigration[] = [
  ...foundationMigrations,
  ...catalogMigrations,
  ...itemRootsMigrations,
  ...accessCommentsMigrations,
  ...typedContentMigrations,
  ...groupsProposalsMigrations,
];
