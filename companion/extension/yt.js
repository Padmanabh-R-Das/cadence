// Cadence Companion: on a YouTube video, notes that it was watched to the end, and nothing else. "To the end" means the
// last part was reached after most of the video had really played, so dragging to the end does not count.
(() => {
  let id = '', seen = new Set(), told = false, prev = null;
  setInterval(() => {
    if (location.pathname !== '/watch') return;
    const now = new URLSearchParams(location.search).get('v') || '';
    if (now !== id) { id = now; seen = new Set(); told = false; prev = null; }
    const player = document.querySelector('#movie_player');
    const v = player && player.querySelector('video');
    // during an ad the player's video is the ad
    if (!v || player.classList.contains('ad-showing') || !isFinite(v.duration) || v.duration < 60) return;
    const t = v.currentTime;
    // what played since the last look (a jump is not playing)
    if (prev !== null && t > prev && t - prev <= 5 * (v.playbackRate || 1) + 2)
      for (let s = Math.floor(prev / 10); s <= Math.floor(t / 10); s++) seen.add(s);
    prev = t;
    if (!told && t >= v.duration * 0.92 && seen.size * 10 >= v.duration * 0.7) {
      told = true;
      try { chrome.runtime.sendMessage({type: 'page', url: location.href, title: document.title.replace(/ - YouTube$/, ''), ended: true}); }
      catch (e) { /* extension reloaded */ }
    }
  }, 5000);
})();
