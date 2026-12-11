import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type {
  StoryCommentPolicy,
  StoryEditPolicy,
  StoryVisibility,
} from '@paralleax/shared';
import { FieldHelpTooltip } from '../../components/FieldHelpTooltip';

type AccessPolicyValues = {
  visibility: StoryVisibility;
  edit: StoryEditPolicy;
  comments: StoryCommentPolicy;
};
type AccessPolicy = keyof AccessPolicyValues;

type AccessPolicyFieldProps<Policy extends AccessPolicy> = {
  id: string;
  policy: Policy;
  options: readonly AccessPolicyValues[Policy][];
  value: AccessPolicyValues[Policy];
  disabled: boolean;
  /** Options outside this list stay visible but cannot be chosen. */
  allowedOptions?: readonly AccessPolicyValues[Policy][];
  note?: string;
  onChange: (value: AccessPolicyValues[Policy]) => void;
};

export function AccessPolicyField<Policy extends AccessPolicy>(
  props: AccessPolicyFieldProps<Policy>,
) {
  const { t } = useTranslation();
  const label = translateAccessPolicyKey(t, `access.${props.policy}.label`);
  const help = translateAccessPolicyKey(t, `access.${props.policy}.help.${props.value}`);
  return (
    <div className="form-field form-field--standard">
      <AccessPolicyFieldHeading id={props.id} label={label} help={help} />
      <AccessPolicySelect {...props} />
      {props.note === undefined ? null : <AccessPolicyNote note={props.note} />}
    </div>
  );
}

function AccessPolicyFieldHeading({
  id,
  label,
  help,
}: {
  id: string;
  label: string;
  help: string;
}) {
  return (
    <div className="field-label-with-help">
      <label htmlFor={id}>{label}</label>
      <FieldHelpTooltip label={label} help={help} />
    </div>
  );
}

function AccessPolicySelect<Policy extends AccessPolicy>({
  id,
  options,
  value,
  disabled,
  allowedOptions = options,
  policy,
  onChange,
}: AccessPolicyFieldProps<Policy>) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--standard"
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        const nextValue = allowedOptions.find((option) => option === event.currentTarget.value);
        if (nextValue !== undefined) {
          onChange(nextValue);
        }
      }}
    >
      {options.map((option) => {
        return (
          <option key={option} value={option} disabled={!allowedOptions.includes(option)}>
            {translateAccessPolicyKey(t, `access.${policy}.${option}`)}
          </option>
        );
      })}
    </select>
  );
}

function translateAccessPolicyKey(t: TFunction, key: string): string {
  return t(key, key);
}

function AccessPolicyNote({ note }: { note: string }) {
  return (
    <p className="product-help" role="status">
      {note}
    </p>
  );
}
