import type { StatTarget, Story } from '@paralleax/shared';
import { VariablePicker, type VariablePickerSelection } from './VariablePicker';

export type RichTextVariableSelection = VariablePickerSelection;

export function RichTextVariablePicker({
  story,
  selectedTarget,
  onSelect,
  onSelectionClear,
  focusWhenOpened = false,
  filter,
}: {
  story: Story;
  selectedTarget?: StatTarget;
  onSelect: (selection: RichTextVariableSelection) => void;
  onSelectionClear?: () => void;
  focusWhenOpened?: boolean;
  filter?: (target: StatTarget) => boolean;
}) {
  return (
    <VariablePicker
      story={story}
      selectedTarget={selectedTarget}
      focusWhenOpened={focusWhenOpened}
      density="standard"
      filter={filter}
      onSelect={onSelect}
      onSelectionClear={onSelectionClear}
    />
  );
}
