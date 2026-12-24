"""Draws the Cadence mark and every icon from one description. Run it again after changing the mark.

Seven blocks, one for each day of a week, stand in a C. Six are in place. The seventh was missed and is
sliding back in: that is what Cadence does."""
import base64, math, pathlib, sys
from playwright.sync_api import sync_playwright
LOOK = {'cadence': ('#161b2e', '#ffffff', '#7aa2ff'), 'class10': ('#7aa2ff', '#161b2e', '#ffffff')}  # tile, days, the day that moves
INNER, OUTER, START, END, GAP, SOFT, OUT = 22, 44, 42, 318, 7, 3.2, 8

def block(cx, cy, a0, a1, fill, push=0):
    mid = math.radians((a0 + a1) / 2); cx += push * math.cos(mid); cy -= push * math.sin(mid)
    at = lambda r, a: f'{cx + r * math.cos(math.radians(a)):.2f} {cy - r * math.sin(math.radians(a)):.2f}'
    ro, ri = OUTER - SOFT, INNER + SOFT; eo, ei = math.degrees(SOFT / ro), math.degrees(SOFT / ri)
    return f'<path d="M{at(ro, a0 + eo)}A{ro} {ro} 0 0 0 {at(ro, a1 - eo)}L{at(ri, a1 - ei)}A{ri} {ri} 0 0 1 {at(ri, a0 + ei)}Z" fill="{fill}" stroke="{fill}" stroke-width="{2 * SOFT}" stroke-linejoin="round"/>'
def mark(days, moving, cx=48, cy=52):
    w = (END - START - GAP * 6) / 7
    return ''.join(block(cx, cy, START + i * (w + GAP), START + i * (w + GAP) + w, moving if i == 0 else days, OUT if i == 0 else 0) for i in range(7))
def svg(name, size=512, scale=.76, radius=0):
    tile, days, moving = LOOK[name]; s = size * scale / 100; o = size / 2 - 50 * s
    r = f' rx="{radius:g}"' if radius else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}"><rect width="{size}" height="{size}"{r} fill="{tile}"/><g transform="translate({o:.2f} {o:.2f}) scale({s:.4f})">{mark(days, moving)}</g></svg>'

if __name__ == '__main__':
    name, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    (out / 'logo.svg').write_text(svg(name, radius=112))
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        def shot(html, w, h, f, clear=False):
            pg = b.new_page(viewport={'width': w, 'height': h}); pg.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{html}'); pg.wait_for_timeout(150); pg.screenshot(path=str(out / f), omit_background=clear); pg.close()
        for n, f in ((192, 'icon-192.png'), (512, 'icon-512.png')): shot(svg(name, n, .76, n * .22), n, n, f, True)
        shot(svg(name, 180, .74), 180, 180, 'icon-180.png'); shot(svg(name, 512, .6), 512, 512, 'icon-mask-512.png')
        if name == 'cadence':
            font = base64.b64encode(pathlib.Path('public/fonts/anek-latin.woff2').read_bytes()).decode()
            shot(f'''<style>@font-face{{font-family:A;src:url(data:font/woff2;base64,{font});font-weight:100 800}}body{{background:#f4f5f7;font-family:A;color:#14161c;width:1200px;height:630px;display:grid;grid-template-columns:1fr 400px;align-items:center;gap:40px;padding:0 90px;box-sizing:border-box}}</style><div><div style="font-weight:740;font-size:104px;line-height:1;letter-spacing:-.02em">Know what to study today.</div><div style="font-size:38px;color:#555b67;margin-top:30px;line-height:1.3">Miss a day, and Cadence re-plans the rest.</div></div>{svg(name, 400, .76, 88)}''', 1200, 630, 'share.png')
