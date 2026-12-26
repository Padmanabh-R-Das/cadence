// Two pages of Practice as parts of the book on Today: the code check, and the contests. The book puts them into its own list.
import { waits } from '../data/codecheck';
import { contestsReady, loadContests } from '../data/contests';
import { CodeCheck, CodeDial, codeLine, repoOf } from './codecheck';
import { booked, ContestDial, contestLine, Contests } from './contests';
import { Big, Small } from './dials';
import type { Part } from './parts';
import { many } from './practice-bits';

export const code: Part = {
  id: 'code',
  g: 1,
  n: 'Code check',
  what: 'Reads the code you push to a public GitHub repository, finds the problems and tasks in it, and asks how each one went.',
  line: codeLine,
  key: () =>
    repoOf()
      ? 'The bar is every file it has read. Gold waits for your word, violet is still empty, green is settled.'
      : 'It fills when you name a repository. The bar is then every file it has read.',
  small: () => (
    <Small>
      <CodeDial />
    </Small>
  ),
  big: () => {
    const r = repoOf(),
      n = waits.value.length,
      files = r?.fs?.length || 0;
    return (
      <Big
        label="The files of your repository"
        a={!r ? 'Not set' : n ? String(n) : String(files)}
        b={
          !r
            ? 'name a repository'
            : n
              ? n === 1
                ? 'waits for you'
                : 'wait for you'
              : files === 1
                ? 'file read'
                : 'files read'
        }
      >
        <CodeDial big />
      </Big>
    );
  },
  body: () => (
    <div class="pr-part">
      <CodeCheck />
    </div>
  ),
};
export const contests: Part = {
  id: 'contests',
  g: 1,
  n: 'Contests',
  what: 'Coding rounds of the next two weeks, on your own clock. Add one, and your day is planned around it.',
  line: () => {
    // the book shows this line before the page is opened, so it asks for the list itself, once
    if (!contestsReady.value) void loadContests();
    return contestLine();
  },
  key: () =>
    'The bar is the next 30 days, today at its left end. Green rounds are in your plan, blue ones are not. The number is the days left.',
  small: () => (
    <Small>
      <ContestDial />
    </Small>
  ),
  big: () => {
    const b = booked()[0];
    return (
      <Big
        label="Rounds of the next days"
        a={b ? (b.n ? many(b.n, 'day') : 'Today') : 'None'}
        b={b ? (b.n ? 'to your next round' : 'is a round') : 'in your plan'}
      >
        <ContestDial big />
      </Big>
    );
  },
  body: () => (
    <div class="pr-part">
      <Contests />
    </div>
  ),
};
export const PRACTICE_PARTS: Part[] = [code, contests];
