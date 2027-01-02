// Runs before the first paint, so that a dark screen never flashes white.
(function () {
  var t = 'system', k = 'living';
  try { t = localStorage.getItem('cadence-theme') || t; k = localStorage.getItem('cadence-look') || k; } catch (e) {}
  var root = document.documentElement, dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = t === 'system' ? (dark ? 'dark' : 'light') : t;
  // high contrast asked of the device: no sky, whatever is kept. Less transparency keeps the sky, with solid surfaces
  if (matchMedia('(forced-colors: active)').matches) k = 'plain';
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches) root.dataset.solid = '';
  root.dataset.look = k === 'plain' ? 'plain' : 'living';
  if (k === 'plain') return;
  // a phone or computer with little to spare gets the same glass without blur (styles.css, data-lite)
  var n = window.navigator || {};
  if (n.hardwareConcurrency <= 4 || n.deviceMemory <= 4) root.dataset.lite = '';
  // The sky of this hour behind the opening picture, the same as the app draws it: a copy of skyAt and skyCss in src/model/sky.ts.
  var S = dark
    ? '0 05070f 0c1127 151b3a 1d2450,5 080b1a 141a3e 3a2f5c 7a4a5e,7 0a1024 1a2553 3f3d72 96664f,11 0b1430 1a2f63 2b4a86 4a628f,15 0a122b 1b2a5b 33427a 7a5d63,18 080c1d 1a1f4a 4a2f5f a45a4a,20 060914 121735 2a2450 54325a,24 05070f 0c1127 151b3a 1d2450'
    : '0 a9b6e2 c6cdec e3dcee f1e3ea,5 a3b5e6 d3d2ee f6dcd6 ffd9b4,7 8fb6f0 bfd6fa fbe6cd ffe0a4,11 86b2f2 b4d1fb e2edfd fff1cf,15 8ab2f0 bcd4f9 efe6dc ffe6b2,18 93a9e4 ddc9e0 fbd3b2 ffc583,20 a2ade0 cfc6e4 efd2d3 f8cdb0,24 a9b6e2 c6cdec e3dcee f1e3ea';
  S = S.split(',').map(function (s) { return s.split(' '); });
  var d = new Date(), h = d.getHours() + d.getMinutes() / 60, i = 1;
  while (S[i][0] <= h) i++;
  var a = S[i - 1], b = S[i], f = (h - a[0]) / (b[0] - a[0]);
  function mix(x, y, f) {
    return '#' + [1, 3, 5].map(function (n) {
      var p = parseInt(x.substr(n, 2), 16), q = parseInt(y.substr(n, 2), 16);
      return ('0' + Math.round(p + (q - p) * f).toString(16)).slice(-2);
    }).join('');
  }
  var c = [1, 2, 3, 4].map(function (j) { return mix('#' + a[j], '#' + b[j], f); });
  root.style.setProperty('--sky-top', c[0]);
  root.style.setProperty('--boot-sky', 'radial-gradient(60% 25% at 50% 90%, ' + c[3] + (dark ? '40' : 'cc') + ', transparent), linear-gradient(180deg, ' + c[0] + ' 0%, ' + c[1] + ' 34%, ' + c[2] + ' 72%, ' + (dark ? mix(c[2], c[3], 0.45) : c[3]) + ' 100%)');
})();
