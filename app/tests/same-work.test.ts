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
