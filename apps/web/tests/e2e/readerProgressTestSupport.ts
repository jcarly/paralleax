import { z } from 'zod';

const saveReaderProgressInputSchema = z.object({
  journeyInteractionIds: z.array(z.string()),
  ownedItemIds: z.array(z.string()),
  randomSeed: z.string(),
  stepStartedAt: z.array(z.string()),
});

export function parseSaveReaderProgressInput(value: unknown) {
  return saveReaderProgressInputSchema.parse(value);
}
