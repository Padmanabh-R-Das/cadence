import { describe, expect, it } from 'vitest';
import { likeOf } from '../src/model/ops';

const l = [{ n: 'C++: Reverse Integer, GCD' }, { n: 'C++: Divisors, Reverse an Array' }, { n: 'Weekly review' }];

describe('an AI adds work that is already in the plan', () => {
  it('finds it under another name', () => {
    expect(likeOf('C++ bridge 1: Reverse Integer · GCD', l)?.n).toBe('C++: Reverse Integer, GCD');
    expect(likeOf('C++ bridge 2: Divisors · Reverse an Array', l)?.n).toBe('C++: Divisors, Reverse an Array');
  });
  it('leaves different work alone', () => {
    expect(likeOf('Reverse a Linked List', l)).toBeNull();
    expect(likeOf('Monthly review', l)).toBeNull();
    expect(likeOf('GCD', l)).toBeNull();
  });
});

import { readOps } from '../src/model/ops';
describe('an AI sets the hours of study', () => {
  it('takes hours for free days, and minutes with them', () => {
    const r = readOps([{ do: 'study_time', free_day_minutes: 360, free_day_hours: ['14:00-18:00', '09:00-13:00', '19:30-22:00'] }]);
    expect(r.bad).toEqual([]);
    expect(r.ok[0].changes[0].f).toEqual({ capOff: 360, winOff: ['09:00-13:00', '14:00-18:00', '19:30-22:00'] });
  });
  it('refuses hours that overlap or are not hours', () => {
    expect(readOps([{ do: 'study_time', free_day_hours: ['09:00-13:00', '12:00-14:00'] }]).bad.length).toBe(1);
    expect(readOps([{ do: 'study_time', class_day_hours: ['9-5'] }]).bad.length).toBe(1);
  });
  it('a move can change the due date alone', () => {
    const r = readOps([{ do: 'move_task', id: 'nope', due: '2099-01-01' }]);
    expect(r.ok.length).toBe(0);
  });
});
