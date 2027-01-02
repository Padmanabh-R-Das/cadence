import 'fake-indexeddb/auto';
const g = globalThis as Record<string, unknown>;
g.addEventListener ||= () => {};
g.removeEventListener ||= () => {};
g.document ||= { visibilityState: 'visible', addEventListener() {} };
g.window ||= g;
g.location ||= { reload() {}, hash: '', search: '' };
g.innerWidth ||= 1440; // a laptop, for the screens' own modules (size.ts)
g.innerHeight ||= 900;
if (!g.localStorage) {
  // like the browser's: the saved keys are its own enumerable properties
  const shelf = Object.create({
    getItem: (k: string) => shelf[k] ?? null,
    setItem: (k: string, v: string) => void (shelf[k] = String(v)),
    removeItem: (k: string) => void delete shelf[k],
    clear: () => Object.keys(shelf).forEach((k) => delete shelf[k]),
  });
  g.localStorage = shelf;
}
