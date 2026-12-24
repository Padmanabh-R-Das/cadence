// Runs before the first paint, so that a dark screen never flashes white.
(function () { var t = 'system'; try { t = localStorage.getItem('cadence-theme') || t; } catch (e) {} document.documentElement.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t; })();
