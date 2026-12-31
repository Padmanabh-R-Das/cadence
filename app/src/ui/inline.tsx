// A step or a line of text written with `code` in backticks, as an AI or a syllabus often writes it. The backticks become a
// code element; everything stays text, so nothing in it can become a tag or a script.
import type { JSX } from 'preact';

export function inlineParts(s: string): { code: boolean; t: string }[] {
  const out: { code: boolean; t: string }[] = [];
  const re = /`([^`\n]+)`/g;
  let at = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > at) out.push({ code: false, t: s.slice(at, m.index) });
    out.push({ code: true, t: m[1] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ code: false, t: s.slice(at) });
  return out;
}
export const Inline = ({ t }: { t: string }): JSX.Element => (
  <>{inlineParts(t).map((x, i) => (x.code ? <code key={i}>{x.t}</code> : x.t))}</>
);
