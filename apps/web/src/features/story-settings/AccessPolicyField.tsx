import { useTranslation } from 'react-i18next';
import { FieldHelpTooltip } from '../../components/FieldHelpTooltip';

type AccessPolicy = 'visibility' | 'edit' | 'comments';

type AccessPolicyFieldProps<Value extends string> = {
  id: string;
  policy: AccessPolicy;
  options: readonly Value[];
  value: Value;
  disabled: boolean;
  /** Options outside this list stay visible but cannot be chosen. */
  allowedOptions?: readonly Value[];
  note?: string;
  onChange: (value: Value) => void;
};

export function AccessPolicyField<Value extends string>(props: AccessPolicyFieldProps<Value>) {
  const { t } = useTranslation();
  const label = t(`access.${props.policy}.label`);
  const help = t(`access.${props.policy}.help.${props.value}`);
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

function AccessPolicySelect<Value extends string>({
  id,
  options,
  value,
  disabled,
  allowedOptions = options,
  policy,
  onChange,
}: AccessPolicyFieldProps<Value>) {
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
      {options.map((option) => (
        <option key={option} value={option} disabled={!allowedOptions.includes(option)}>
          {t(`access.${policy}.${option}`)}
        </option>
      ))}
    </select>
  );
}

function AccessPolicyNote({ note }: { note: string }) {
  return (
    <p className="product-help" role="status">
      {note}
    </p>
  );
}
