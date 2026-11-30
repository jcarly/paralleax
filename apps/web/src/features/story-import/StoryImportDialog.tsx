import { StoryImportDialogView } from './StoryImportDialogView';
import { useStoryImportController } from './useStoryImportController';
import type { StoryImportDialogProps } from './storyImportTypes';

export function StoryImportDialog(props: StoryImportDialogProps) {
  const controller = useStoryImportController(props);
  return <StoryImportDialogView controller={controller} />;
}
