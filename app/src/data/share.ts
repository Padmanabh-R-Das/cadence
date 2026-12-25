// A shared subject as text: one topic in each line, and a line that begins with "# " before the topics of a unit.
import type { Topic } from '../model/types';
import type { TopicRow } from '../content/colleges';
import { readTopics } from './actions';

export function shareText(tops: Topic[], most = 5900): string {
  let unit = '',
    out = '';
  for (const t of tops) {
    const head = (t.un || '') === unit ? '' : `# ${t.un || ''}\n`,
      next = `${head}${t.n.replace(/[\n|]/g, ' ')}|${Math.min(4, t.m || 1)}\n`;
    if (out.length + next.length > most) break;
    out += next;
    unit = t.un || '';
  }
  return out.trimEnd();
}
export function readShared(text: string): TopicRow[] {
  const out: TopicRow[] = [];
  let unit = '';
  for (const l of text.split('\n')) {
    if (/^#( |$)/.test(l)) unit = l.slice(1).trim().slice(0, 90);
    else for (const [n, m] of readTopics(l, true)) out.push(unit ? [n, m, unit] : [n, m]);
  }
  return out.slice(0, 80);
}
