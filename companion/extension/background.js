// Cadence Companion: reports the tab in front to the program on this computer and follows its block verdicts.
const API = 'http://127.0.0.1:47616';
const CADENCE = 'https://cadence-today.web.app/';
const BLOCKED = chrome.runtime.getURL('blocked.html');

async function post(path, body) {
  const r = await fetch(API + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Focus': '1'},
    body: JSON.stringify(body),
  });
  return r.json();
}

// the tab group a tab sits in: an AI that drives the browser keeps its tabs in its own group
async function automation(tab) {
  if (!tab || tab.groupId === undefined || tab.groupId < 0 || !chrome.tabGroups) return false;
  try { return /\bclaude\b|\bmcp\b|^\s*[⌛⏳✅✓✔☑⏸⏹⏯❌✖⚠💤🔄]/i.test((await chrome.tabGroups.get(tab.groupId)).title || ''); } catch (e) { return false; }
}

async function report() {
  // the window in front, whatever kind it is: a site installed as an app is an "app" window
  let tab;
  try {
    const all = await chrome.windows.getAll({windowTypes: ['normal', 'popup', 'app'], populate: false});
    const front = all.find((w) => w.focused);
    [tab] = front ? await chrome.tabs.query({active: true, windowId: front.id})
                  : await chrome.tabs.query({active: true, lastFocusedWindow: true});
  } catch (e) { return; }
  if (!tab || !tab.url || tab.url.startsWith(BLOCKED) || tab.incognito) return;
  let focused = true;
  try { focused = (await chrome.windows.get(tab.windowId)).focused; } catch (e) {}
  let v;
  try {
    v = await post('/tab', {url: tab.url, title: tab.title || '', audible: !!tab.audible, focused, automation: await automation(tab)});
  } catch (e) { return; } // not running: do nothing
  if (v && v.block) {
    const q = new URLSearchParams({
      from: tab.url, title: tab.title || '', why: v.why || '', now: v.now || '',
      locks: (v.locks || []).join(', '), allow: String(v.allowMinutes || 20),
      until: v.until || '', task: v.task || '', back: v.back || '',
    });
    chrome.tabs.update(tab.id, {url: BLOCKED + '?' + q.toString()});
  }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'page' || !sender.tab) return;
  post('/page', {
    url: String(msg.url || sender.tab.url || ''), title: String(msg.title || sender.tab.title || '').slice(0, 200),
    ended: !!msg.ended, accepted: !!msg.accepted, problemUrl: msg.problemUrl || null,
  }).catch(() => {});
});

chrome.tabs.onActivated.addListener(report);
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (tab.active && (info.url || info.title || 'audible' in info || info.status === 'complete')) report();
});
chrome.windows.onFocusChanged.addListener(report);
chrome.runtime.onStartup.addListener(report);
chrome.runtime.onInstalled.addListener(report);
chrome.alarms.create('focus-tick', {periodInMinutes: 0.5});
chrome.alarms.onAlarm.addListener(report);
chrome.action.onClicked.addListener(() => chrome.tabs.create({url: CADENCE}));
