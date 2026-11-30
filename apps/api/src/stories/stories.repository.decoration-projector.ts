import type { GraphDecoration } from '@paralleax/shared';
import type { GraphDecorationRow } from './stories.repository.types';

export function projectGraphDecorationRow(decoration: GraphDecorationRow): GraphDecoration {
  const position = { x: decoration.position_x, y: decoration.position_y };
  if (decoration.kind === 'frame') {
    if (typeof decoration.width !== 'number' || typeof decoration.height !== 'number') {
      throw new Error('Invalid persisted frame decoration: dimensions are missing');
    }
    return {
      id: decoration.id,
      kind: 'frame',
      position,
      color: decoration.color,
      width: decoration.width,
      height: decoration.height,
    };
  }

  if (
    typeof decoration.text_content !== 'string' ||
    typeof decoration.font_size !== 'number' ||
    typeof decoration.font_family !== 'string' ||
    typeof decoration.font_weight !== 'string' ||
    typeof decoration.font_style !== 'string'
  ) {
    throw new Error('Invalid persisted text decoration: content or style is missing');
  }
  return {
    id: decoration.id,
    kind: 'text',
    position,
    color: decoration.color,
    text: decoration.text_content,
    fontSize: decoration.font_size,
    fontFamily: decoration.font_family,
    fontWeight: decoration.font_weight,
    fontStyle: decoration.font_style,
  };
}
