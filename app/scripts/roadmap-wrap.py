#!/usr/bin/env python3
"""Draws the Roadmap with very long names at phone and laptop widths and fails if any name is cut, spills or covers another.

    npx vite build && python3 -m http.server 4181 -d dist &
    python3 scripts/roadmap-wrap.py http://localhost:4181
"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4181'
LONG = 'Selected in Google Summer of Code with an open source organisation'
WORD = 'Donaudampfschifffahrtsgesellschaftskapitaensmuetzenbandweberei'
SEED = """async ([LONG, WORD]) => {
  const put = (db, key, val) => new Promise((ok, no) => {
    const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(val, key); t.oncomplete = ok; t.onerror = no; });
  const db = await new Promise((ok, no) => { const r = indexedDB.open('cadence'); r.onsuccess = () => ok(r.result); r.onerror = no;
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); });
  const me = { id: 'me', k: 'me', name: 'A', branch: 'cse', sem: 1, made: '2026-12-01', u: 1 };
  const setup = { me };
  ['₹10,000 saved by December', LONG, WORD].forEach((n, i) => {
    setup['g' + i] = { id: 'g' + i, k: 'goal', n, by: '2027-1' + i + '-01', o: i, u: 1 };
    [LONG + ' ' + i, WORD, 'Ship'].forEach((m, j) => {
      setup['m' + i + j] = { id: 'm' + i + j, k: 'mile', g: 'g' + i, n: m, by: '2027-0' + (j + 2) + '-1' + i, src: 'yes', to: 1, from: '2026-12-01', u: 1, ...(j ? { pq: ['m' + i + (j - 1)] } : {}) };
    });
  });
  await put(db, 'guest:b:setup', setup);
  await put(db, 'guest:b:tasks', { t: { id: 't', k: 'task', n: LONG + ' ' + WORD, m: 45, pd: '2027-01-09', u: 1 } });
  await put(db, 'who', 'guest');
}"""
CHECK = """() => {
  const bad = [], name = (e) => (e.closest('[data-id]')?.dataset.id || e.className || e.tagName) + ': ' + e.textContent.slice(0, 30);
  for (const e of document.querySelectorAll('.skm-star > span, .skm-con, .tl-mark, .tl-row, .road-goals button, .mt-card, dialog[open] h2')) {
    // a name on the sky ends in "…" after two lines, and is whole in its card
    if (!e.getClientRects().length || e.matches('.skm-star > span')) continue;
    if (e.scrollWidth > e.clientWidth + 1 || (e.matches('.tl-mark, .tl-row, .skm-con') && e.scrollHeight > e.clientHeight + 1)) bad.push('spills ' + name(e));
  }
  // the names on the sky, and the marks of each lane of the timeline
  const l = [...document.querySelectorAll('.skm-star > span, .tl-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => [e, e.getBoundingClientRect()]);
  for (const [e, a] of l) {
    if (e.matches('span') && a.bottom > e.parentElement.getBoundingClientRect().bottom + 1) bad.push('taller than its place ' + name(e));
    for (const [f, b] of l) if (e !== f && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push('covers ' + name(e));
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page wider than window');
  return [l.length, bad.slice(0, 8)];
}"""


def tours(pg):
    for _ in range(12):
        v = [x for x in pg.locator('.tour').all() if x.is_visible()]
        if not v:
            return
        v[0].locator('button:visible').last.click()
        pg.wait_for_timeout(250)


failed = False
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w, h in [(320, 700), (390, 844), (412, 900), (1440, 900), (1920, 1080)]:
        phone = w < 760
        pg = br.new_context(viewport={'width': w, 'height': h}, has_touch=phone, is_mobile=phone, service_workers='block').new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL + '/#about')
        pg.wait_for_timeout(900)
        pg.evaluate(SEED, [LONG, WORD])
        pg.goto(URL + '/#roadmap')
        pg.reload()
        pg.wait_for_timeout(1500)
        tours(pg)
        for view in ['map', 'goal', 'timeline']:
            if view == 'goal':
                pg.locator('.skm-star[data-id="g1"]').dispatch_event('click')
            if view == 'timeline':
                pg.keyboard.press('Escape')
                pg.wait_for_timeout(500)
                pg.get_by_role('button', name='Timeline', exact=True).or_(pg.get_by_role('tab', name='Timeline', exact=True)).first.click()
            pg.wait_for_timeout(700)
            tours(pg)
            n, bad = pg.evaluate(CHECK)
            seen = n if view != 'timeline' else pg.locator('.tl-mark, .tl-row').count()
            ok = not bad and not errors and seen
            failed |= not ok
            print(f'{w}x{h} {view}: {"ok" if ok else "FAIL"} ({seen} names) {bad or ""} {errors or ""}')
    br.close()
sys.exit(1 if failed else 0)
