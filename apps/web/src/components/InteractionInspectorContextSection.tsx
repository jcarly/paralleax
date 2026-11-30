import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isNonEmptyString,
  updateInteractionInStory,
  type Character,
  type Location,
} from '@paralleax/shared';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import { InteractionMetadataIcon } from '../features/story/InteractionMetadataIcon';
import { ContextThumbnail } from './StoryContextList';
import { InspectorCommentSlot } from '../features/comments/InspectorCommentField';
import type { InteractionInspectorProps } from './interactionInspector.types';

type InteractionInspectorContextProps = Pick<
  InteractionInspectorProps,
  | 'story'
  | 'interaction'
  | 'onChange'
  | 'onPatch'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

export function InteractionInspectorContextSection(props: InteractionInspectorContextProps) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'contextAndTiming' }}
      label={t('interactionInspector.contextAndTiming')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <section className="interaction-inspector-context">
        <LocationField {...props} />
        <CharacterPresenceField {...props} />
        <DurationField {...props} />
      </section>
    </InspectorCommentSlot>
  );
}

function LocationField(props: InteractionInspectorContextProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLSelectElement | null>(null);
  const location = (props.story.locations ?? []).find(
    ({ id }) => id === props.interaction.locationId,
  );
  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'location' }}
      label={t('interactionInspector.location')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      {editing ? (
        <LocationSelect props={props} inputRef={inputRef} onFinish={() => { setEditing(false); }} />
      ) : (
        <LocationReadout
          location={location}
          onActivate={() => { setEditing(true); }}
          summary={location?.name ?? t('interactionInspector.noLocationChange')}
        />
      )}
    </InspectorCommentSlot>
  );
}

function LocationSelect({
  props,
  inputRef,
  onFinish,
}: {
  props: InteractionInspectorContextProps;
  inputRef: React.RefObject<HTMLSelectElement | null>;
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--compact">
      {t('interactionInspector.location')}
      <select
        className="form-control form-control--compact"
        ref={inputRef}
        value={props.interaction.locationId ?? ''}
        onChange={(event) => {
          const locationId = event.target.value || null;
          updateInteraction(props, { locationId });
          void props.onPatch(props.interaction.id, { locationId });
          onFinish();
        }}
        onBlur={onFinish}
      >
        <option value="">{t('interactionInspector.noLocationChange')}</option>
        {(props.story.locations ?? []).map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function LocationReadout({
  location,
  summary,
  onActivate,
}: {
  location: Location | undefined;
  summary: string;
  onActivate: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FieldHelpTooltip
      className={`interaction-metadata-control${location ? ' has-value' : ' is-empty'}`}
      label={`${t('interactionInspector.location')}: ${summary}`}
      help={summary}
      onClick={onActivate}
    >
      {location ? (
        <ContextThumbnail
          className="interaction-metadata-avatar"
          imageUrl={location.imageUrl}
          fallback={getInitials(location.name)}
        />
      ) : (
        <InteractionMetadataIcon kind="location" />
      )}
    </FieldHelpTooltip>
  );
}

function CharacterPresenceField(props: InteractionInspectorContextProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const characters = props.story.characters ?? [];
  const present = characters.filter((character) =>
    (props.interaction.characterIds ?? []).includes(character.id),
  );
  const summary =
    present.map(({ name }) => name).join(', ') || t('interactionInspector.noCharacters');
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'characters' }}
      label={t('interactionInspector.charactersPresent')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      {editing ? (
        <CharacterPresenceEditor
          props={props}
          characters={characters}
          onFinish={() => { setEditing(false); }}
        />
      ) : (
        <CharacterPresenceReadout
          present={present}
          summary={summary}
          onActivate={() => { setEditing(true); }}
        />
      )}
    </InspectorCommentSlot>
  );
}

function CharacterPresenceEditor({
  props,
  characters,
  onFinish,
}: {
  props: InteractionInspectorContextProps;
  characters: Character[];
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="character-presence-fieldset">
      <legend>{t('interactionInspector.charactersPresent')}</legend>
      {characters.length === 0 ? (
        <p className="hint">{t('interactionInspector.noCharacters')}</p>
      ) : (
        characters.map((character) => (
          <CharacterPresenceOption
            key={character.id}
            character={character}
            selected={(props.interaction.characterIds ?? []).includes(character.id)}
            onChange={(selected) => { updateCharacterPresence(props, character.id, selected); }}
          />
        ))
      )}
      <button className="ghost" type="button" onClick={onFinish}>
        {t('interactionInspector.doneEditing')}
      </button>
    </fieldset>
  );
}

function CharacterPresenceOption({
  character,
  selected,
  onChange,
}: {
  character: Character;
  selected: boolean;
  onChange: (selected: boolean) => void;
}) {
  return (
    <label className="character-presence-option">
      <input
        checked={selected}
        type="checkbox"
        onChange={(event) => { onChange(event.target.checked); }}
      />
      {isNonEmptyString(character.imageUrl) ? (
        <img className="character-presence-avatar" src={character.imageUrl} alt="" />
      ) : (
        <span className="character-presence-avatar" aria-hidden="true">
          {getInitials(character.name)}
        </span>
      )}
      <span>{character.name}</span>
    </label>
  );
}

function CharacterPresenceReadout({
  present,
  summary,
  onActivate,
}: {
  present: Character[];
  summary: string;
  onActivate: () => void;
}) {
  const { t } = useTranslation();
  const visibleCharacters = present.slice(0, 3);
  return (
    <FieldHelpTooltip
      className={`interaction-metadata-control${present.length ? ' has-value' : ' is-empty'}`}
      label={`${t('interactionInspector.charactersPresent')}: ${summary}`}
      help={summary}
      onClick={onActivate}
    >
      {present.length > 0 ? (
        <span aria-hidden="true" className="interaction-metadata-avatar-stack">
          {visibleCharacters.map((character) => (
            <ContextThumbnail
              key={character.id}
              className="interaction-metadata-avatar"
              imageUrl={character.imageUrl}
              fallback={getInitials(character.name)}
            />
          ))}
          {present.length > visibleCharacters.length ? (
            <span className="interaction-metadata-avatar-overflow">
              +{present.length - visibleCharacters.length}
            </span>
          ) : null}
        </span>
      ) : (
        <InteractionMetadataIcon kind="characters" />
      )}
    </FieldHelpTooltip>
  );
}

function DurationField(props: InteractionInspectorContextProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const hasDuration = props.interaction.durationMinutes !== undefined;
  const summary = hasDuration
    ? `${props.interaction.durationMinutes} ${t('interactionInspector.minutesShort')}`
    : t('interactionInspector.noDuration');
  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'duration' }}
      label={t('interactionInspector.duration')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      {editing ? (
        <DurationEditor props={props} inputRef={inputRef} onFinish={() => { setEditing(false); }} />
      ) : (
        <DurationReadout
          hasDuration={hasDuration}
          summary={summary}
          onActivate={() => { setEditing(true); }}
        />
      )}
    </InspectorCommentSlot>
  );
}

function DurationEditor({
  props,
  inputRef,
  onFinish,
}: {
  props: InteractionInspectorContextProps;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="form-field form-field--compact">
      <div className="field-label-with-help">
        <span>{t('interactionInspector.duration')}</span>
        <FieldHelpTooltip
          label={t('interactionInspector.duration')}
          help={t('interactionInspector.durationHelp')}
        />
      </div>
      <span className="interaction-duration-input form-control-group form-control-group--compact">
        <input
          className="form-control form-control--compact"
          aria-label={t('interactionInspector.durationMinutes')}
          ref={inputRef}
          min="0"
          step="1"
          type="number"
          value={props.interaction.durationMinutes ?? 0}
          onChange={(event) => {
            const durationMinutes = Math.max(0, Math.trunc(Number(event.target.value) || 0));
            updateInteraction(props, { durationMinutes });
          }}
          onBlur={(event) => {
            const durationMinutes = Math.max(0, Math.trunc(Number(event.target.value) || 0));
            void props.onPatch(props.interaction.id, { durationMinutes });
            onFinish();
          }}
        />
        <small className="form-control-suffix">{t('interactionInspector.minutes')}</small>
      </span>
    </div>
  );
}

function DurationReadout({
  hasDuration,
  summary,
  onActivate,
}: {
  hasDuration: boolean;
  summary: string;
  onActivate: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FieldHelpTooltip
      className={`interaction-metadata-control${hasDuration ? ' has-value' : ' is-empty'}`}
      label={`${t('interactionInspector.duration')}: ${summary}`}
      help={summary}
      onClick={onActivate}
    >
      <InteractionMetadataIcon kind="time" />
      {hasDuration ? <span className="interaction-metadata-duration-value">{summary}</span> : null}
    </FieldHelpTooltip>
  );
}

function updateCharacterPresence(
  props: InteractionInspectorContextProps,
  characterId: string,
  selected: boolean,
) {
  const currentIds = props.interaction.characterIds ?? [];
  const characterIds = selected
    ? [...currentIds, characterId]
    : currentIds.filter((id) => id !== characterId);
  updateInteraction(props, { characterIds });
  void props.onPatch(props.interaction.id, { characterIds });
}

function updateInteraction(
  props: InteractionInspectorContextProps,
  patch: Partial<InteractionInspectorProps['interaction']>,
) {
  props.onChange(updateInteractionInStory(props.story, props.interaction.id, patch));
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase();
}
