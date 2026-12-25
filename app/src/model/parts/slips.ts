// A small set of mistakes that can be seen in the text of a program with almost no doubt.
// A false alarm costs a beginner an hour and their trust, so every rule here stays silent unless the case is clear.

export type Lang = 'c' | 'cpp' | 'py' | 'java';
export const langOf = (path: string): Lang | null => {
  const x = path.toLowerCase().match(/\.(c|cpp|cc|cxx|py|java)$/)?.[1];
  return !x ? null : x === 'c' || x === 'py' || x === 'java' ? x : 'cpp';
};

export interface Slip {
  /** which mistake, from SLIPS */
  id: string;
  /** the line it is on, counted from 1 */
  line: number;
}
export interface SlipInfo {
  /** its name in plain words */
  n: string;
  /** a question that lets the student find it, shown before any answer */
  ask: string;
  bad: string;
  good: string;
  /** one small exercise */
  task: string;
}
export const SLIPS: Record<string, SlipInfo> = {
  assign: {
    n: 'One = where two are needed',
    ask: 'Does this line compare two things, or does it change one of them?',
    bad: 'if (x = 5)',
    good: 'if (x == 5)',
    task: 'Write five conditions by hand that compare a number, and say each one aloud.',
  },
  semicolon: {
    n: 'A semicolon that ends the loop or the if too early',
    ask: 'Which lines really belong to this loop or condition?',
    bad: 'for (int i = 0; i < n; i++);',
    good: 'for (int i = 0; i < n; i++)',
    task: 'Write a loop that prints 1 to 5, add the wrong semicolon, and explain what it prints now.',
  },
  end: {
    n: 'One step past the end of a list',
    ask: 'With 3 items, which positions exist, and which is the last one this loop asks for?',
    bad: 'i <= n',
    good: 'i < n',
    task: 'Print a list of 3 items with a loop, and write down every value the counter takes.',
  },
  divide: {
    n: 'Dividing two whole numbers loses the rest',
    ask: 'What is 7 / 2 when both are whole numbers?',
    bad: 'double avg = sum / n;',
    good: 'double avg = (double) sum / n;',
    task: 'Find the average of 3 and 4 in a program, first the wrong way, then so that it prints 3.5.',
  },
  text: {
    n: 'Comparing text with ==',
    ask: 'Does == look at the letters, or at where the text is stored?',
    bad: 'name == "yes"',
    good: 'use strcmp in C, or equals in Java',
    task: 'Read a word and check whether it is "yes", without using ==.',
  },
  amp: {
    n: 'scanf without &',
    ask: 'How does scanf know where to put the number?',
    bad: 'scanf("%d", n);',
    good: 'scanf("%d", &n);',
    task: 'Read three numbers with scanf and print them in the opposite order.',
  },
  gets: {
    n: 'gets can write past the end of the text',
    ask: 'What happens when someone types more letters than there is room for?',
    bad: 'gets(name);',
    good: 'fgets(name, sizeof name, stdin);',
    task: 'Read a full name with fgets and remove the line break at its end.',
  },
  input: {
    n: 'Comparing typed text with a number',
    ask: 'What does input() give back: a number, or text?',
    bad: 'x = input() and then x == 5',
    good: 'x = int(input())',
    task: 'Read an age and say whether the person may vote.',
  },
  none: {
    n: 'Keeping the result of a command that gives none',
    ask: 'What does sort() or append() give back?',
    bad: 'a = a.sort()',
    good: 'a.sort()',
    task: 'Sort a list twice: once with sort(), once with sorted(), and print both results.',
  },
  remove: {
    n: 'Removing from a list while going through it',
    ask: 'After one item is removed, which item does the loop look at next?',
    bad: 'for x in a: a.remove(x)',
    good: 'a = [x for x in a if x > 0]',
    task: 'Remove all even numbers from [2, 4, 6, 7] and check that none is left.',
  },
  shared: {
    n: 'A list as a default value is shared between calls',
    ask: 'When is this list made: once, or on every call?',
    bad: 'def add(x, items=[]):',
    good: 'def add(x, items=None):',
    task: 'Call such a function twice and explain why the second result is longer.',
  },
  is: {
    n: '"is" where == is meant',
    ask: 'Do you ask whether two values are equal, or whether they are the same object?',
    bad: 'if x is 5:',
    good: 'if x == 5:',
    task: 'Compare two equal lists with == and with "is", and explain the difference.',
  },
};

/** Blanks out comments and what stands between quotes, letter for letter, so that lines and places stay the same. */
export function bare(text: string, lang: Lang): string {
  const blank = (x: string) => x.replace(/[^\n]/g, ' '),
    keepQuotes = (x: string) => x[0] + 'x'.repeat(Math.max(0, x.length - 2)) + x[x.length - 1];
  const token =
    lang === 'py'
      ? /("""[\s\S]*?"""|'''[\s\S]*?''')|(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g
      : /(\/\*[\s\S]*?\*\/)|(\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g;
  return text.replace(/\r/g, '').replace(token, (x, a, b) => (a || b ? blank(x) : keepQuotes(x)));
}

/** Names declared only as whole numbers in this file, and never as anything else. */
function wholeNumbers(code: string): Set<string> {
  const ints = new Set<string>(),
    other = new Set<string>();
  const names = (x: string) =>
    x.split(',').flatMap((y) => {
      const m = y.trim().match(/^([*&]*)\s*([A-Za-z_]\w*)\s*(\[)?/);
      return m ? [{ n: m[2], plain: !m[1] && !m[3] }] : [];
    });
  for (const m of code.matchAll(/\b(int|long|short)\s+([^;(){}]+)[;)]/g))
    for (const x of names(m[2].replace(/\b(int|long|short)\b/g, ''))) (x.plain ? ints : other).add(x.n);
  for (const m of code.matchAll(/\b(?:float|double|char|auto|string|String|size_t|bool|boolean)\b\s*([^;(){}]+)[;)=]/g))
    for (const x of names(m[1])) other.add(x.n);
  for (const x of other) ints.delete(x);
  return ints;
}
const escape = (x: string) => x.replace(/[$]/g, '\\$&');

/** The mistakes in one file. Each kind is named once, at its first line. */
export function findSlips(text: string, lang: Lang): Slip[] {
  if (text.length > 60000) return [];
  const code = bare(text, lang),
    out = new Map<string, number>(),
    add = (id: string, at: number) => {
      if (!out.has(id)) out.set(id, code.slice(0, at).split('\n').length);
    };
  const each = (re: RegExp, f: (m: RegExpExecArray) => void) => {
    for (const m of code.matchAll(re)) f(m as RegExpExecArray);
  };

  if (lang === 'py') {
    // x = input(), never turned into a number, and then compared with one
    each(/^[ \t]*([A-Za-z_]\w*)[ \t]*=[ \t]*input\([^\n]*\)[ \t]*$/gm, (m) => {
      const set = [...code.matchAll(new RegExp(`^[ \\t]*${m[1]}[ \\t]*=[^=]|\\bfor[ \\t]+${m[1]}\\b`, 'gm'))];
      if (set.length !== 1) return;
      const rest = code.slice(m.index + m[0].length),
        c = rest.match(
          new RegExp(`(?:\\bif|\\bwhile|\\belif)[ \\t]+${m[1]}[ \\t]*(?:==|!=|<=?|>=?)[ \\t]*-?\\d+[ \\t]*:`),
        );
      if (c) add('input', m.index + m[0].length + c.index!);
    });
    each(/^[ \t]*([A-Za-z_]\w*)[ \t]*=[ \t]*\1\.(sort|append|reverse|extend)\([^\n]*\)[ \t]*$/gm, (m) => {
      // other things have an append of their own that does give something back: the name must be a plain list
      if (new RegExp(`^[ \\t]*${m[1]}[ \\t]*=[ \\t]*(?:\\[|list\\(|sorted\\(|[^\\n]*\\.split\\()`, 'm').test(code))
        add('none', m.index);
    });
    each(
      /^([ \t]*)for[ \t]+(\w+)[ \t]+in[ \t]+([A-Za-z_]\w*)[ \t]*:[ \t]*\n((?:\1[ \t]+[^\n]*\n?|[ \t]*\n)+)/gm,
      (m) => {
        const at = m[4].search(new RegExp(`(?:^|[^\\w.])${m[3]}\\.(?:remove|pop)\\(`));
        // leaving the loop right after it is fine
        if (at >= 0 && !/\b(break|return)\b/.test(m[4].slice(at))) add('remove', m.index);
      },
    );
    each(/\bdef[ \t]+\w+\([^)\n]*=[ \t]*(\[\]|\{\})[^)\n]*\)/g, (m) => {
      const name = m[0].match(/(\w+)[ \t]*(?::[^=,]*)?=[ \t]*(?:\[\]|\{\})/)?.[1],
        body = code.slice(m.index + m[0].length).split(/\n(?=\S)/)[0];
      // it only does harm when the function changes the list
      if (
        name &&
        new RegExp(`\\b${name}(?:\\.(?:append|extend|insert|add|update|pop)\\(|\\[[^\\]]*\\][ \\t]*=[^=])`).test(body)
      )
        add('shared', m.index);
    });
    each(/\b(?:if|while|elif)[ \t]+[A-Za-z_]\w*[ \t]+is[ \t]+(?:not[ \t]+)?(?:\d+|"x*"|'x*')[ \t]*:/g, (m) =>
      add('is', m.index),
    );
    each(
      /\bfor[ \t]+(\w+)[ \t]+in[ \t]+range\([ \t]*(?:0[ \t]*,[ \t]*)?len\((\w+)\)[ \t]*\+[ \t]*1[ \t]*\)[ \t]*:[ \t]*\n[ \t]+[^\n]*/g,
      (m) => {
        if (new RegExp(`\\b${m[2]}\\[${m[1]}\\]`).test(m[0]) && !/\bif\b/.test(m[0])) add('end', m.index);
      },
    );
  } else {
    each(/\b(?:if|while)\s*\(\s*[A-Za-z_]\w*(?:\[\w+\])?\s*=\s*(?:-?\d+|'x{1,2}')\s*\)/g, (m) =>
      add('assign', m.index),
    );
    // only when a block follows: an empty loop on purpose has none
    each(/\b(?:for|if)\s*\((?:[^()]|\([^()]*\))*\)\s*;\s*\{/g, (m) => add('semicolon', m.index));
    each(
      /\bfor\s*\(\s*(?:int|size_t|long)?\s*(\w+)\s*=\s*0\s*;\s*\1\s*<=\s*([A-Za-z_]\w*)(\.size\(\)|\.length\(\)|\.length)?\s*;\s*(?:\1\s*\+\+|\+\+\s*\1)\s*\)\s*\{?([^{}]*)/g,
      (m) => {
        const [, i, n, size, body] = m;
        if (/\b(if|break)\b/.test(body)) return;
        if (size) {
          // in C++ the place after the last letter of a string may be read
          if (lang === 'cpp' && new RegExp(`\\bstring\\b[^;(){}]*\\b${n}\\b`).test(code)) return;
          if (new RegExp(`\\b${escape(n)}\\s*(?:\\[\\s*${i}\\s*\\]|\\.charAt\\(\\s*${i}\\s*\\))`).test(body))
            add('end', m.index);
          return;
        }
        // int a[n]; and then a[i] up to and with n
        const list = body.match(new RegExp(`\\b(\\w+)\\s*\\[\\s*${i}\\s*\\]`))?.[1];
        if (
          list &&
          new RegExp(
            `\\b(?:int|float|double|char|long)\\s+(?:\\w+\\s*,\\s*)*${list}\\s*\\[\\s*${n}\\s*\\]\\s*[;,=]`,
          ).test(code.slice(0, m.index))
        )
          add('end', m.index);
      },
    );
    const ints = wholeNumbers(code);
    each(/\b(?:float|double)\s+\w+\s*=\s*([A-Za-z_]\w*)\s*\/\s*([A-Za-z_]\w*|[2-9]\d*)\s*;/g, (m) => {
      if (ints.has(m[1]) && (ints.has(m[2]) || /^\d/.test(m[2]))) add('divide', m.index);
    });
    if (lang === 'c' || lang === 'java')
      each(/\b(?:if|while)\s*\([^\n;{]*[A-Za-z_]\w*\s*(?:==|!=)\s*"x*"/g, (m) => add('text', m.index));
    if (lang === 'c') {
      each(/\bgets\s*\(/g, (m) => {
        if (!/\bgets\s*\([^)]*\)\s*\{/.test(code)) add('gets', m.index);
      });
      each(/\bscanf\s*\(\s*"x*"\s*,\s*([A-Za-z_]\w*)\s*\)/g, (m) => {
        const shown = text.replace(/\r/g, '').slice(m.index, m.index + m[0].length);
        if (/%l?l?d"/.test(shown) && ints.has(m[1])) add('amp', m.index);
      });
    }
  }
  return [...out].map(([id, line]) => ({ id, line })).sort((a, b) => a.line - b.line);
}

/**
 * Does a file hold work? "empty" has nothing in it, "start" only what an editor or a website puts there:
 * includes, an empty main or an empty Solution class. Null means there is something written by the student.
 */
export function unwritten(text: string, lang: Lang): 'empty' | 'start' | null {
  if (!text.trim()) return 'empty';
  if (text.length > 20000) return null;
  let x = bare(text, lang);
  if (lang === 'py') {
    x = x
      .split('\n')
      .filter((l) => {
        const y = l.trim();
        return (
          y &&
          !/^(from|import)\b/.test(y) &&
          !/^(class|def)\b.*:$/.test(y) &&
          !/^@/.test(y) &&
          !/^(pass|\.\.\.|return|return None)$/.test(y) &&
          !/^if __name__\s*==/.test(y) &&
          !/^(main|solve)\(\)$/.test(y) &&
          !/^["'].*["']$/.test(y)
        );
      })
      .join('\n');
  } else {
    x = x
      .replace(/^\s*#[^\n]*$/gm, '')
      .replace(/^\s*(using|import|package|typedef)\b[^;]*;/gm, '')
      .replace(/\b(public|private|protected)\s*:/g, '');
    // take away empty functions and classes from the inside out
    for (let i = 0, was = ''; i < 6 && was !== x; i++) {
      was = x;
      x = x.replace(
        /(?:(?:public|private|protected|static|final|class|struct|const|unsigned)\s+)*[\w:<>[\],\s*&]{0,160}?(?:\([^(){};]*\)\s*(?:const\s*)?)?\{\s*(?:return(?:\s+0)?\s*;)?\s*\}\s*;?/g,
        ' ',
      );
    }
  }
  return /[A-Za-z0-9]/.test(x) ? null : 'start';
}
