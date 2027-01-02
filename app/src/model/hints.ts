// A hint is said for a few days from the first time it was seen, and then waits behind a "?". The first day is kept on the device.
import { gap, isDate } from './dates';

/** first: the day it was first shown, if any. It is said on that day and until `days` days have passed. */
export const retired = (first: string | null | undefined, today: string, days: number) =>
  !!first && isDate(first) && gap(first, today) >= days;

type Shelf = Pick<Storage, 'getItem' | 'setItem'>;
const key = (id: string) => 'cadence-hint-' + id;
/** The day this hint was first shown here. Where nothing can be remembered there is none, and the line simply stays. */
export const firstSeen = (shelf: () => Shelf, id: string) => {
  try {
    return shelf().getItem(key(id));
  } catch {
    return null;
  }
};
/** Writes down today as the first day, once. */
export const see = (shelf: () => Shelf, id: string, today: string) => {
  try {
    if (!firstSeen(shelf, id)) shelf().setItem(key(id), today);
  } catch {
    /* fine */
  }
};
