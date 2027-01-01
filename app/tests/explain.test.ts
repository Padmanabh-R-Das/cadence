import { describe, expect, it } from 'vitest';
import type { Catalog } from '../src/content/catalog';
import json from '../src/content/catalog.json';
import { AIMS } from '../src/model/parts/aims';
import { AIM_PATHS, catalogStepAt, stepKey, catalogStepFor, explainPrompt, stale } from '../src/model/parts/explain';

const cat = json as unknown as Catalog;

describe('which catalog step a star is', () => {
  it('finds a step of the same name, whatever the signs and capitals', () => {
    const f = catalogStepFor('maths for ML!', 'ai', cat)!;
    expect([f.path.id, f.step.n, f.byName]).toEqual(['ml', 'Maths for ML', true]);
  });
  it('takes a strong overlap of words', () => {
    expect(catalogStepFor('Practise core supervised learning', 'ai', cat)?.step.n).toBe('Core supervised learning');
  });
  it('takes nothing on a weak one', () => {
    expect(catalogStepFor('Learning to cook', 'ai', cat)).toBeNull();
    expect(catalogStepFor('Read about supervised study groups at college', 'ai', cat)).toBeNull();
  });
  it('never looks into another area', () => {
    expect(catalogStepFor('Maths for ML', 'dev', cat)).toBeNull();
    expect(catalogStepFor('Maths for ML', 'other', cat)).toBeNull();
  });
  it('reads what a star remembers, and nothing from a broken memory', () => {
    expect(catalogStepAt('ai/ml/1', cat)?.step.n).toBe('Maths for ML');
    expect(catalogStepAt(`ai/ml/${stepKey('Maths for ML')}`, cat)?.step.n).toBe('Maths for ML');
    expect(catalogStepAt('ai/ml/no-such-step', cat)).toBeNull();
    for (const x of [null, '', 'ai/ml', 'ai/ml/99', 'no/such/0']) expect(catalogStepAt(x, cat)).toBeNull();
  });
});

describe('the message for the student’s own AI', () => {
  it('holds the step and the goal, and asks for sources', () => {
    const p = explainPrompt({ n: 'Learn Verilog', by: '2027-03-01' }, 'A chip design internship', 'Electronics');
    for (const x of ['Learn Verilog', 'A chip design internship', 'sources', 'link', 'Done:', 'does NOT lead'])
      expect(p).toContain(x);
  });
});

describe('sources', () => {
  it('are stale after 180 days', () => {
    expect(stale('2027-01-01', '2027-06-30')).toBe(false);
    expect(stale('2027-01-01', '2027-07-01')).toBe(true);
  });
  it('of a ready road are paths that the catalog has', () => {
    for (const [aim, ids] of Object.entries(AIM_PATHS)) {
      expect(AIMS.map((a) => a.id)).toContain(aim);
      for (const id of ids) {
        const [a, p] = id.split('/');
        expect(cat.areas.find((x) => x.id === a)?.paths.find((x) => x.id === p)).toBeTruthy();
      }
    }
  });
});
