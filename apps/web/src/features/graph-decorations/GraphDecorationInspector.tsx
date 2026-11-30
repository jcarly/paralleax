import { useTranslation } from 'react-i18next';
import type { GraphDecoration, UpdateGraphDecorationInput } from '@paralleax/shared';

type FrameDecoration = Extract<GraphDecoration, { kind: 'frame' }>;
type TextDecoration = Extract<GraphDecoration, { kind: 'text' }>;
type DecorationFontFamily = TextDecoration['fontFamily'];

const decorationFontFamilies: readonly DecorationFontFamily[] = [
  'sans',
  'serif',
  'monospace',
  'display',
];

interface GraphDecorationInspectorProps {
  decoration: GraphDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}

export function GraphDecorationInspector({ decoration, onPatch }: GraphDecorationInspectorProps) {
  const { t } = useTranslation();
  return (
    <div className="graph-decoration-inspector">
      <h2>{t(decoration.kind === 'frame' ? 'decoration.frame' : 'decoration.text')}</h2>
      <DecorationColorField color={decoration.color} onPatch={onPatch} />
      {decoration.kind === 'frame' ? (
        <FrameDecorationFields decoration={decoration} onPatch={onPatch} />
      ) : (
        <TextDecorationFields decoration={decoration} onPatch={onPatch} />
      )}
    </div>
  );
}

function DecorationColorField({
  color,
  onPatch,
}: {
  color: string;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  const { t } = useTranslation();
  return (
    <label>
      {t('decoration.color')}
      <input
        aria-label={t('decoration.color')}
        type="color"
        value={color}
        onChange={(event) => {
          onPatch({ color: event.target.value });
        }}
      />
    </label>
  );
}

function FrameDecorationFields({
  decoration,
  onPatch,
}: {
  decoration: FrameDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="graph-decoration-size-fields">
      <label className="form-field form-field--compact">
        <span className="form-field-label">{t('decoration.width')}</span>
        <DecorationNumberInput
          label={t('decoration.width')}
          value={Math.round(decoration.width)}
          min={120}
          onCommit={(width) => {
            onPatch({ width });
          }}
        />
      </label>
      <label className="form-field form-field--compact">
        <span className="form-field-label">{t('decoration.height')}</span>
        <DecorationNumberInput
          label={t('decoration.height')}
          value={Math.round(decoration.height)}
          min={80}
          onCommit={(height) => {
            onPatch({ height });
          }}
        />
      </label>
    </div>
  );
}

function TextDecorationFields({
  decoration,
  onPatch,
}: {
  decoration: TextDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  return (
    <>
      <TextContentFields decoration={decoration} onPatch={onPatch} />
      <TextStyleFields decoration={decoration} onPatch={onPatch} />
    </>
  );
}

function TextContentFields({
  decoration,
  onPatch,
}: {
  decoration: TextDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <label className="form-field form-field--compact">
        <span className="form-field-label">{t('decoration.content')}</span>
        <textarea
          className="form-control form-control--compact form-control--multiline"
          aria-label={t('decoration.content')}
          key={`${decoration.id}:${decoration.text}`}
          maxLength={2000}
          rows={5}
          defaultValue={decoration.text}
          onBlur={(event) => {
            if (event.target.value !== decoration.text) {
              onPatch({ text: event.target.value });
            }
          }}
        />
      </label>
      <label className="form-field form-field--compact">
        <span className="form-field-label">{t('decoration.fontSize')}</span>
        <DecorationNumberInput
          label={t('decoration.fontSize')}
          value={decoration.fontSize}
          min={10}
          max={96}
          onCommit={(fontSize) => {
            onPatch({ fontSize });
          }}
        />
      </label>
    </>
  );
}

function TextStyleFields({
  decoration,
  onPatch,
}: {
  decoration: TextDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  return (
    <>
      <FontFamilyField fontFamily={decoration.fontFamily} onPatch={onPatch} />
      <FontStyleFields decoration={decoration} onPatch={onPatch} />
    </>
  );
}

function FontFamilyField({
  fontFamily,
  onPatch,
}: {
  fontFamily: DecorationFontFamily;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--compact">
      <span className="form-field-label">{t('decoration.fontFamily')}</span>
      <select
        className="form-control form-control--compact"
        value={fontFamily}
        onChange={(event) => {
          if (isDecorationFontFamily(event.target.value)) {
            onPatch({ fontFamily: event.target.value });
          }
        }}
      >
        <option value="sans">{t('decoration.font.sans')}</option>
        <option value="serif">{t('decoration.font.serif')}</option>
        <option value="monospace">{t('decoration.font.monospace')}</option>
        <option value="display">{t('decoration.font.display')}</option>
      </select>
    </label>
  );
}

function FontStyleFields({
  decoration,
  onPatch,
}: {
  decoration: TextDecoration;
  onPatch: (patch: UpdateGraphDecorationInput) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="graph-decoration-style-fields">
      <label>
        <input
          type="checkbox"
          checked={decoration.fontWeight === 'bold'}
          onChange={(event) => {
            onPatch({ fontWeight: event.target.checked ? 'bold' : 'normal' });
          }}
        />
        {t('decoration.bold')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={decoration.fontStyle === 'italic'}
          onChange={(event) => {
            onPatch({ fontStyle: event.target.checked ? 'italic' : 'normal' });
          }}
        />
        {t('decoration.italic')}
      </label>
    </div>
  );
}

function isDecorationFontFamily(value: string): value is DecorationFontFamily {
  return decorationFontFamilies.some((fontFamily) => fontFamily === value);
}

function DecorationNumberInput({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max?: number;
  onCommit: (value: number) => void;
}) {
  function commit(input: HTMLInputElement) {
    const parsed = Number(input.value);
    const next = Number.isFinite(parsed) ? Math.min(max ?? Infinity, Math.max(min, parsed)) : value;
    input.value = String(next);
    if (next !== value) {
      onCommit(next);
    }
  }

  return (
    <input
      className="form-control form-control--compact"
      aria-label={label}
      key={`${label}:${value}`}
      type="number"
      min={min}
      {...(max === undefined ? {} : { max })}
      defaultValue={value}
      onBlur={(event) => {
        commit(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
    />
  );
}
