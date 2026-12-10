import { getStoryWeekday, isStoryDateTime } from './calendar.js';
import type { TemporalCondition } from './types.js';

export function temporalConditionMatches(
  condition: TemporalCondition,
  currentDateTime: string,
): boolean {
  if (!isStoryDateTime(currentDateTime)) {
    return false;
  }
  const currentDate = currentDateTime.slice(0, 10);
  const currentTime = currentDateTime.slice(11);
  if (!matchesCalendarDate(condition, currentDate)) {
    return false;
  }
  if (!matchesCalendarWeekday(condition, currentDateTime)) {
    return false;
  }
  return matchesTimeSlot(condition, currentTime);
}

function matchesCalendarDate(condition: TemporalCondition, currentDate: string) {
  const dates = condition.temporal.dates ?? [];
  const ranges = condition.temporal.dateRanges ?? [];
  if (dates.length === 0 && ranges.length === 0) {
    return true;
  }
  return (
    dates.includes(currentDate) ||
    ranges.some(({ startDate, endDate }) => currentDate >= startDate && currentDate <= endDate)
  );
}

function matchesCalendarWeekday(condition: TemporalCondition, currentDateTime: string) {
  const weekdays = condition.temporal.weekdays ?? [];
  return weekdays.length === 0 || weekdays.includes(getStoryWeekday(currentDateTime));
}

function matchesTimeSlot(condition: TemporalCondition, currentTime: string) {
  const slots = condition.temporal.timeSlots ?? [];
  return (
    slots.length === 0 ||
    slots.some(({ startTime, endTime }) => isTimeWithinSlot(currentTime, startTime, endTime))
  );
}

function isTimeWithinSlot(currentTime: string, startTime: string, endTime: string) {
  return startTime < endTime
    ? currentTime >= startTime && currentTime < endTime
    : currentTime >= startTime || currentTime < endTime;
}
