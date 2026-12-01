/** Returns whether an optional string contains at least one character. */
export function isNonEmptyString(value: string | null | undefined): value is string {
  return typeof value === 'string' && value !== '';
}
