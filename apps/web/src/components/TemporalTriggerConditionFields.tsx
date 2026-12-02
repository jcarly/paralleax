import type { TemporalCondition, Weekday } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { withStableOccurrenceKeys } from '../stableListEntries';

type TemporalRules = TemporalCondition['temporal'];
type UpdateTemporalRules = (patch: Partial<TemporalRules>) => void;

const weekdayOptions: Weekday[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export function TemporalConditionFields({
  condition,
  defaultDate,
  onChange,
}: {
  condition: TemporalCondition;
  defaultDate: string;
  onChange: (condition: TemporalCondition) => void;
}) {
  const { t } = useTranslation();
  const temporal = condition.temporal;
  const update = (patch: Partial<TemporalRules>) => {
    onChange({ temporal: { ...temporal, ...patch } });
  };

  return (
    <fieldset className="temporal-condition">
      <legend>{t('triggerInspector.dateTime')}</legend>
      <WeekdayOptions
        weekdays={temporal.weekdays ?? []}
        onChange={(weekdays) => {
          update({ weekdays });
        }}
      />
      <DateRows temporal={temporal} onChange={update} />
      <DateRangeRows temporal={temporal} onChange={update} />
      <TimeSlotRows temporal={temporal} onChange={update} />
      <TemporalActions temporal={temporal} defaultDate={defaultDate} onChange={update} />
    </fieldset>
  );
}

function WeekdayOptions({
  weekdays,
  onChange,
}: {
  weekdays: Weekday[];
  onChange: (weekdays: Weekday[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="weekday-options">
      {weekdayOptions.map((value) => (
        <label key={value}>
          <input
            type="checkbox"
            checked={weekdays.includes(value)}
            onChange={(event) => {
              onChange(
                event.target.checked
                  ? [...weekdays, value]
                  : weekdays.filter((weekday) => weekday !== value),
              );
            }}
          />
          {t(`triggerInspector.weekday.${value}`)}
        </label>
      ))}
    </div>
  );
}

function DateRows({
  temporal,
  onChange,
}: {
  temporal: TemporalRules;
  onChange: UpdateTemporalRules;
}) {
  const { t } = useTranslation();
  const dateEntries = withStableOccurrenceKeys(temporal.dates ?? [], (date) => date);
  return dateEntries.map(({ item: date, key }, index) => (
    <div className="temporal-row" key={key}>
      <input
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.allowedDate', { number: index + 1 })}
        type="date"
        value={date}
        onChange={(event) => {
          const dates = [...(temporal.dates ?? [])];
          dates[index] = event.target.value;
          onChange({ dates });
        }}
      />
      <button
        aria-label={t('triggerInspector.deleteAllowedDate', { number: index + 1 })}
        className="ghost danger"
        type="button"
        onClick={() => {
          onChange({ dates: temporal.dates?.filter((_, item) => item !== index) });
        }}
      >
        x
      </button>
    </div>
  ));
}

function DateRangeRows({
  temporal,
  onChange,
}: {
  temporal: TemporalRules;
  onChange: UpdateTemporalRules;
}) {
  const { t } = useTranslation();
  const entries = withStableOccurrenceKeys(temporal.dateRanges ?? [], (range) =>
    JSON.stringify(range),
  );
  return entries.map(({ item: range, key }, index) => (
    <div className="temporal-row" key={key}>
      <input
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.dateRangeStart', { number: index + 1 })}
        type="date"
        value={range.startDate}
        onChange={(event) => {
          const dateRanges = [...(temporal.dateRanges ?? [])];
          dateRanges[index] = { ...range, startDate: event.target.value };
          onChange({ dateRanges });
        }}
      />
      <span>{t('triggerInspector.to')}</span>
      <input
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.dateRangeEnd', { number: index + 1 })}
        type="date"
        value={range.endDate}
        onChange={(event) => {
          const dateRanges = [...(temporal.dateRanges ?? [])];
          dateRanges[index] = { ...range, endDate: event.target.value };
          onChange({ dateRanges });
        }}
      />
      <button
        aria-label={t('triggerInspector.deleteDateRange', { number: index + 1 })}
        className="ghost danger"
        type="button"
        onClick={() => {
          onChange({ dateRanges: temporal.dateRanges?.filter((_, item) => item !== index) });
        }}
      >
        x
      </button>
    </div>
  ));
}

function TimeSlotRows({
  temporal,
  onChange,
}: {
  temporal: TemporalRules;
  onChange: UpdateTemporalRules;
}) {
  const { t } = useTranslation();
  const entries = withStableOccurrenceKeys(temporal.timeSlots ?? [], (slot) =>
    JSON.stringify(slot),
  );
  return entries.map(({ item: slot, key }, index) => (
    <div className="temporal-row" key={key}>
      <input
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.timeSlotStart', { number: index + 1 })}
        type="time"
        value={slot.startTime}
        onChange={(event) => {
          const timeSlots = [...(temporal.timeSlots ?? [])];
          timeSlots[index] = { ...slot, startTime: event.target.value };
          onChange({ timeSlots });
        }}
      />
      <span>{t('triggerInspector.to')}</span>
      <input
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.timeSlotEnd', { number: index + 1 })}
        type="time"
        value={slot.endTime}
        onChange={(event) => {
          const timeSlots = [...(temporal.timeSlots ?? [])];
          timeSlots[index] = { ...slot, endTime: event.target.value };
          onChange({ timeSlots });
        }}
      />
      <button
        aria-label={t('triggerInspector.deleteTimeSlot', { number: index + 1 })}
        className="ghost danger"
        type="button"
        onClick={() => {
          onChange({ timeSlots: temporal.timeSlots?.filter((_, item) => item !== index) });
        }}
      >
        x
      </button>
    </div>
  ));
}

function TemporalActions({
  temporal,
  defaultDate,
  onChange,
}: {
  temporal: TemporalRules;
  defaultDate: string;
  onChange: UpdateTemporalRules;
}) {
  const { t } = useTranslation();
  return (
    <div className="temporal-actions">
      <button
        className="secondary"
        type="button"
        onClick={() => {
          onChange({ dates: [...(temporal.dates ?? []), defaultDate] });
        }}
      >
        {t('triggerInspector.addDate')}
      </button>
      <button
        className="secondary"
        type="button"
        onClick={() => {
          onChange({
            dateRanges: [
              ...(temporal.dateRanges ?? []),
              { startDate: defaultDate, endDate: defaultDate },
            ],
          });
        }}
      >
        {t('triggerInspector.addDateRange')}
      </button>
      <button
        className="secondary"
        type="button"
        onClick={() => {
          onChange({
            timeSlots: [...(temporal.timeSlots ?? []), { startTime: '09:00', endTime: '17:00' }],
          });
        }}
      >
        {t('triggerInspector.addTimeSlot')}
      </button>
    </div>
  );
}
