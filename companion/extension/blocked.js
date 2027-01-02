const API = 'http://127.0.0.1:47616';
const q = new URLSearchParams(location.search);
const from = q.get('from') || '';
const title = q.get('title') || '';
const $ = (id) => document.getElementById(id);
const web = (u) => /^https?:\/\//.test(u);

const hour = new Date().getHours();
document.documentElement.dataset.hour = hour < 5 || hour >= 20 ? 'night' : hour < 8 ? 'dawn' : hour >= 17 ? 'dusk' : 'day';

$('why').textContent = q.get('why') || '';
const until = q.get('until') ? new Date(q.get('until') + 'T00:00').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) : '';
$('locks').textContent = q.get('locks') ? 'Lock: ' + q.get('locks') + (until ? ', until ' + until : '') : '';
$('locks').hidden = !q.get('locks');
$('page').textContent = title || from;
$('back').textContent = q.get('task') ? 'Back to ' + q.get('task') : 'Back to the plan';
$('need').textContent = 'I need this page (' + (q.get('allow') || '20') + ' min)';

async function post(path, body) {
  const r = await fetch(API + path, {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-Focus': '1'}, body: JSON.stringify(body),
  });
  return r.json();
}
const gone = () => { $('msg').textContent = 'The companion is not running.'; };

$('back').onclick = () => { if (web(q.get('back') || '')) location.replace(q.get('back')); };
$('close').onclick = () => chrome.tabs.getCurrent((t) => t && chrome.tabs.remove(t.id));
$('need').onclick = async () => {
  try {
    await post('/allow', {url: from, title, reason: 'need'});
    if (web(from)) location.replace(from);
  } catch (e) { gone(); }
};
$('rest').onclick = async () => {
  try {
    await post('/switch', {text: 'Break', minutes: 15, rest: true});
    if (web(from)) location.replace(from);
  } catch (e) { gone(); }
};
