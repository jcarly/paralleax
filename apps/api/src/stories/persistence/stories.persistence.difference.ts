import { isStoryGraphPositionDelta, type Story, type StoryChangeDelta } from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { persistGraphPositionDifference } from './stories.persistence.positions';
import {
  persistStatAssignmentDifference,
  insertInteractionStatEffects,
} from './stories.persistence.stats';
import { persistInteractionDifferences } from './stories.persistence.interactions';
import { persistGroupDifference } from './stories.persistence.groups';
import { addChange } from './stories.persistence.fields';
import {
  persistLocationDifference,
  persistStatDefinitionDifference,
  persistItemDefinitionDifference,
  persistCharacterDifference,
} from './stories.persistence.catalog';
import { persistGraphDecorationDifference } from './stories.persistence.decorations';

export async function persistStoryDifference(
  client: Queryable,
  before: Story,
  after: Story,
  delta?: StoryChangeDelta,
) {
  await persistStoryFields(client, before, after);
  await persistGraphPositionDifference(client, before, after);
  if (delta && isStoryGraphPositionDelta(delta)) {
    return;
  }

  await persistEntityDifferences(client, before, after);
  const statAssignmentsChanged = await persistStatAssignmentDifference(client, before, after);
  await persistInteractionDifferences(client, before, after, statAssignmentsChanged);
  if (statAssignmentsChanged) {
    await insertInteractionStatEffects(client, after);
  }
  await persistGroupDifference(client, before, after);
}

async function persistStoryFields(client: Queryable, before: Story, after: Story) {
  const storyChanges: string[] = [];
  const storyValues: unknown[] = [after.id];
  addChange(storyChanges, storyValues, 'title', before.title, after.title);
  addChange(
    storyChanges,
    storyValues,
    'start_date_time',
    before.startDateTime,
    after.startDateTime,
  );
  addChange(storyChanges, storyValues, 'updated_at', before.updatedAt, after.updatedAt);
  addChange(storyChanges, storyValues, 'revision', before.revision, after.revision);
  if (storyChanges.length > 0) {
    await client.query(`UPDATE stories SET ${storyChanges.join(', ')} WHERE id = $1`, storyValues);
  }
}

async function persistEntityDifferences(client: Queryable, before: Story, after: Story) {
  await persistLocationDifference(client, before, after);
  await persistStatDefinitionDifference(client, before, after);
  await persistItemDefinitionDifference(client, before, after);
  await persistCharacterDifference(client, before, after);
  await persistGraphDecorationDifference(client, before, after);
}
