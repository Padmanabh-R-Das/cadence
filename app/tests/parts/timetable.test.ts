import { describe, expect, it } from 'vitest';
import { readTimetable } from '../../src/model/parts/timetable';

const one = (x: string) => {
  const y = readTimetable(x).got[0];
  return y && [y.n, y.days.join(''), y.a, y.b, y.t];
};
describe('a timetable as students write it', () => {
  it.each([
    ['Mon 9-10 DBMS', ['DBMS', '1', '09:00', '10:00', 'class']],
    ['Mon, Wed, Fri 10:00-11:00 Maths', ['Maths', '135', '10:00', '11:00', 'class']],
    ['Mon to Fri 9 to 4 Classes', ['Classes', '12345', '09:00', '16:00', 'class']],
    ['DSA lab every Tuesday 2pm to 5pm', ['DSA lab', '2', '14:00', '17:00', 'class']],
    ['Thursday 2-5 OS lab', ['OS lab', '4', '14:00', '17:00', 'class']],
    ['Lunch daily 1-2 pm', ['Lunch', '0123456', '13:00', '14:00', 'meal']],
    ['Gym every day 6-7am', ['Gym', '0123456', '06:00', '07:00', 'other']],
    ['Sat 11-1 Sports', ['Sports', '6', '11:00', '13:00', 'class']],
    ['Wednesday 11:30 am - 12:30 pm Signals', ['Signals', '3', '11:30', '12:30', 'class']],
    ['Fri 14:00-15:30', ['Classes', '5', '14:00', '15:30', 'class']],
  ])('%s', (x, y) => expect(one(x)).toEqual(y));
  it('takes a day as a heading and joins the same class of several days', () => {
    const r = readTimetable('Monday\n9-10 DBMS\n10-11 OS\nTuesday\n9-10 DBMS');
    expect(r.got).toEqual([
      { n: 'DBMS', days: [1, 2], a: '09:00', b: '10:00', t: 'class' },
      { n: 'OS', days: [1], a: '10:00', b: '11:00', t: 'class' },
    ]);
  });
  it('gives back what it cannot read', () =>
    expect(readTimetable('9-10 DBMS\nMon DBMS\nMon 9-99 X').left).toEqual(['9-10 DBMS', 'Mon DBMS', 'Mon 9-99 X']));
});
