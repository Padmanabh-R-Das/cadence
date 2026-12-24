import 'fake-indexeddb/auto';
const g = globalThis as Record<string, unknown>;
g.addEventListener ||= () => {};
g.removeEventListener ||= () => {};
g.document ||= { visibilityState: 'visible', addEventListener() {} };
g.window ||= g;
g.location ||= { reload() {}, hash: '', search: '' };
