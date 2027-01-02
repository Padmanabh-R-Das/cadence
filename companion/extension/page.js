// Cadence Companion: reads one fact from problem pages and nothing else: whether your latest submission was Accepted.
// No code, no text of the problem, nothing typed is read or sent. The fact goes only to the program on this computer.
(() => {
  let last = '';
  let timer = null;
  const text = (el) => (el && el.textContent || '').trim();

  function leetcode() {
    const m = location.pathname.match(/^(\/problems\/[^/]+)\/submissions\/(\d+)/);
    if (!m) return null;
    const res = document.querySelector('[data-e2e-locator="submission-result"]');
    return res && /^Accepted\b/.test(text(res)) ? {accepted: true, problemUrl: location.origin + m[1] + '/', id: m[2]} : null;
  }

  function codeforces() {
    // your submissions page: the newest row says which problem and whether it was accepted
    const row = document.querySelector('table.status-frame-datatable tr[data-submission-id]');
    if (!row || !/\/(my|status)\b|submissions/.test(location.pathname + location.search)) return null;
    const link = row.querySelector('a[href*="/problem/"]');
    return link && row.querySelector('.verdict-accepted')
      ? {accepted: true, problemUrl: link.href, id: row.getAttribute('data-submission-id')} : null;
  }

  function scan() {
    const info = location.hostname.endsWith('leetcode.com') ? leetcode() : codeforces();
    if (!info || info.id === last) return;
    last = info.id;
    try { chrome.runtime.sendMessage({type: 'page', url: location.href, ...info}); } catch (e) { /* extension reloaded */ }
  }

  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 1500); })
    .observe(document.documentElement, {subtree: true, childList: true});
  scan();
})();
