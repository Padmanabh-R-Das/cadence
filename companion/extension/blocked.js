const API = 'http://127.0.0.1:47616';
const q = new URLSearchParams(location.search);
const from = q.get('from') || '';
const title = q.get('title') || '';
const $ = (id) => document.getElementById(id);

$('now').textContent = q.get('now') || 'Back to the plan';
$('why').textContent = q.get('why') || '';
$('locks').textContent = q.get('locks') ? 'Lock: ' + q.get('locks') : '';
$('page').textContent = title ? title + ' (' + from + ')' : from;
$('study').textContent = "It's study: allow " + (q.get('allow') || '20') + ' min';

async function post(path, body) {
  const r = await fetch(API + path, {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-Focus': '1'}, body: JSON.stringify(body),
  });
  return r.json();
}

$('back').onclick = () => chrome.tabs.getCurrent((t) => t && chrome.tabs.remove(t.id));
$('study').onclick = async () => {
  try {
    await post('/allow', {url: from, title, reason: 'study'});
    location.replace(from);
  } catch (e) { $('msg').textContent = 'The companion is not running.'; }
};
$('rest').onclick = async () => {
  try {
    await post('/switch', {text: 'Break', minutes: 15, rest: true});
    location.replace(from);
  } catch (e) { $('msg').textContent = 'The companion is not running.'; }
};
