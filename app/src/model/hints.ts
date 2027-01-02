// A hint is said for a few days from the first time it was seen, and then waits behind a "?".
import { gap, isDate } from './dates';

/** first: the day it was first shown on this device, if any. It is said on that day and until `days` days have passed. */
export const retired = (first: string | null | undefined, today: string, days: number) =>
  !!first && isDate(first) && gap(first, today) >= days;
