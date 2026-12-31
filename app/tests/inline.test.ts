// Steps written with `code` show it as code, and nothing in a step can become a tag.
import { h } from 'preact';
import { expect, it } from 'vitest';
import { Inline, inlineParts } from '../src/ui/inline';

it('backticks become code, the rest stays text', () => {
  expect(inlineParts('Split a small program into `main.c` and `util.c`')).toEqual([
    { code: false, t: 'Split a small program into ' },
    { code: true, t: 'main.c' },
    { code: false, t: ' and ' },
    { code: true, t: 'util.c' },
  ]);
  const v = Inline({ t: 'Run `gcc a.c`' }) as unknown as { props: { children: unknown[] } };
  const kids = v.props.children as ({ type?: string; props?: { children: string } } | string)[];
  expect(kids[0]).toBe('Run ');
  expect((kids[1] as { type: string }).type).toBe('code');
  expect((kids[1] as { props: { children: string } }).props.children).toBe('gcc a.c');
});
it('a tag in a step stays text, inside code or not', () => {
  const l = inlineParts('<script>alert(1)</script> and `<b>x</b>`');
  expect(l[0]).toEqual({ code: false, t: '<script>alert(1)</script> and ' });
  expect(l[1]).toEqual({ code: true, t: '<b>x</b>' });
  // Preact puts strings in as text nodes, never as markup: the parts are plain strings, not HTML
  const v = Inline({ t: '<script>x</script>' }) as unknown as { props: { children: unknown[] } };
  expect(v.props.children).toEqual(['<script>x</script>']);
  void h;
});
it('a lone backtick is left as it is', () => {
  expect(inlineParts('it`s fine')).toEqual([{ code: false, t: 'it`s fine' }]);
});
