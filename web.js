// Lets Cadence run on its own site, with any AI. There is no server, no account and no API key: when the planner has a
// question for an AI, this shows the question to copy, and reads the answer the person pastes back.
(() => {
  const AIS = { gemini: ["Gemini", "https://gemini.google.com/app"], chatgpt: ["ChatGPT", "https://chatgpt.com/"], claude: ["Claude", "https://claude.ai/new"], other: ["another AI", ""] };
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else if (n === "value") e.value = v; else e.setAttribute(n, v === true ? "" : v); } e.append(...k.flat().filter((x) => x != null && x !== false)); return e; };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const stop = (m) => Object.assign(new Error(m), { code: "cad" });
  let open = null;
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const x = el("textarea", { style: "position:fixed;opacity:0", value: t }); (open || document.body).append(x); x.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} x.remove(); return ok; } }
  const good = (t, json) => { t = String(t || "").trim(); if (!json) return t.length > 20; const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b <= a) return false; try { JSON.parse(t.slice(a, b + 1)); return true; } catch (e) { try { JSON.parse(t.slice(a, b + 1).replace(/[\u0000-\u001f]+/g, " ")); return true; } catch (e2) { return false; } } };
  function ask(prompt, opts) {
    if (open) return Promise.reject(stop("Finish the open question first."));
    const json = /only JSON/.test(prompt), text = (opts && opts.webSearch ? "Search the web for this.\n\n" : "") + prompt + (json ? "\n\nPut the JSON in one code block, with straight quotes and no comments." : "");
    return new Promise((ok, no) => {
      const before = document.activeElement, msg = el("p", { class: "wm", role: "status" }), box = el("textarea", { class: "wt", rows: 5, "aria-label": "Your AI's answer", placeholder: "Paste the answer here", oninput: () => { msg.textContent = ""; } });
      let ai = AIS[get("cad-ai")] ? get("cad-ai") : "gemini";
      const end = (f, v) => { open.remove(); open = null; document.body.style.overflow = ""; removeEventListener("keydown", key); if (before && before.focus) before.focus(); f(v); };
      const cancel = () => end(no, stop("Stopped. Nothing was changed.")), key = (e) => { if (e.key === "Escape") cancel(); };
      const use = (t) => { if (!t.trim()) { msg.textContent = "Paste the answer first."; return; } if (t.trim() === text.trim()) { msg.textContent = "That is the question. Send it to your AI, then copy its answer."; return; } if (!good(t, json)) { msg.textContent = json ? "Part of the answer is missing. Copy the whole code block and paste it again." : "That is too short to be the answer. Copy all of it."; return; } end(ok, { text: t, sources: [...new Set(t.match(/https?:\/\/[^\s)\]}>"']+/g) || [])].slice(0, 12).map((u) => ({ url: u.replace(/[.,;:]+$/, ""), title: u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 90) })) }); };
      const go = el("button", { type: "button", class: "wb p", onclick: async () => { const a = AIS[ai]; if (a[1]) window.open(a[1], "_blank", "noopener"); msg.textContent = await copy(text) ? "Copied. Paste it into " + a[0] + ", then copy the answer." : "Couldn't copy. Open the question below and copy it by hand."; } });
      const name = () => { go.textContent = AIS[ai][1] ? "Copy and open " + AIS[ai][0] : "Copy the question"; pk.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === ai))); };
      const pk = el("div", { class: "wp", role: "group", "aria-label": "Which AI do you use?" }, Object.entries(AIS).map(([k, v]) => el("button", { type: "button", "data-k": k, onclick: () => { ai = k; put("cad-ai", k); name(); } }, k === "other" ? "Another" : v[0])));
      const card = el("div", { class: "wc", role: "dialog", "aria-modal": "true", "aria-label": "Ask your AI", tabindex: "-1" }, el("h2", null, "Ask your AI"), el("p", { class: "wn" }, "Cadence wrote the question. Your own AI answers it, and the free version is enough."), pk, go,
        el("p", { class: "wn" }, json ? "Copy the code block from the answer, then come back." : "Copy the whole answer, then come back."), el("button", { type: "button", class: "wb", onclick: async () => { let t = ""; try { t = await navigator.clipboard.readText(); } catch (e) { msg.textContent = "Your browser didn't allow that. Press and hold in the box and paste."; box.focus(); return; } box.value = t; use(t); } }, "Read what I copied"), box, msg,
        el("div", { class: "wr" }, el("button", { type: "button", class: "wb", onclick: cancel }, "Cancel"), el("button", { type: "button", class: "wb p", onclick: () => use(box.value) }, "Use this answer")), el("details", null, el("summary", null, "See the question"), el("pre", null, text)));
      open = el("div", { class: "wo", onclick: (e) => { if (e.target === open) cancel(); } }, card); document.body.append(open); document.body.style.overflow = "hidden"; addEventListener("keydown", key); name(); card.focus();
    });
  }
  ask.limits = async () => ({ webSearch: true });
  window.claude = { manual: true, use: async (n) => n === "sample" ? ask : null };
  // contests come from a public calendar on this site, refreshed every 6 hours
  const SITE = { cf: "Codeforces", lc: "LeetCode", cc: "CodeChef", ac: "AtCoder", hr: "HackerRank" }, p2 = (n) => String(n).padStart(2, "0"), hm = (d) => p2(d.getHours()) + ":" + p2(d.getMinutes()), ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const feed = async (day, end, sites) => { let j; try { const r = await fetch("data/contests.json", { cache: "no-cache" }); if (!r.ok) throw 0; j = await r.json(); } catch (e) { throw stop("The contest calendar needs internet. Try again when you are online."); }
    const want = (sites || []).length ? sites.map((x) => x.toLowerCase()) : ["codeforces", "leetcode", "codechef", "atcoder"];
    return { items: (j.contests || []).filter((c) => c.rated && c.div !== 1 && c.div !== "agc" && c.div !== "arc" && SITE[c.p] && want.some((w) => w.includes(SITE[c.p].toLowerCase()))).map((c) => { const a = new Date(c.start), z = new Date(+a + c.dur * 6e4); return { name: c.name, site: SITE[c.p], date: ymd(a), start: hm(a), end: ymd(z) === ymd(a) ? hm(z) : "", url: c.url, level: "" }; }).filter((x) => x.date >= day && x.date <= end) }; };
  // one file with everything, because nothing is kept anywhere else
  const keys = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(cadence:|cad-|mc-)/.test(k) && k !== "cad-sample") o[k] = localStorage.getItem(k); } } catch (e) {} return o; };
  const save = () => { const d = new Date(), a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ app: "cadence", v: 1, at: d.toISOString(), data: keys() })], { type: "application/json" })), download: "cadence-backup-" + ymd(d) + ".json" }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); put("cad-backup", ymd(d)); };
  const load = (done) => { const f = el("input", { type: "file", accept: ".json,application/json", style: "display:none", onchange: async () => { let o; try { o = JSON.parse(await f.files[0].text()); if (!o || o.app !== "cadence" || !o.data || !Object.keys(o.data).length || !Object.entries(o.data).every(([k, v]) => /^(cadence:|cad-|mc-)/.test(k) && typeof v === "string")) throw 0; } catch (e) { done("That isn't a Cadence backup. Nothing was changed."); return; } finally { f.remove(); }
    const old = keys(); try { Object.keys(old).forEach((k) => localStorage.removeItem(k)); Object.entries(o.data).forEach(([k, v]) => localStorage.setItem(k, v)); } catch (e) { Object.entries(old).forEach(([k, v]) => put(k, v)); done("There wasn't room for that backup. Nothing was changed."); return; } location.reload(); } }); document.body.append(f); f.click(); };
  // what is shared between devices: the plan's own documents, not copies, reports or this device's settings
  const PRE = "cadence:data/users/me/", OWN = /^(diag-|lock-|backup-|archive-|brief)/;
  const read = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = k.startsWith(PRE) && k.slice(PRE.length); if (n && !OWN.test(n)) try { o[n] = JSON.parse(localStorage.getItem(k)); } catch (e) {} } } catch (e) {} return o; };
  let fire = null, whole = false;
  const write = (d, was) => { const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); if (!same(d.setup, was.setup)) whole = true; for (const n of new Set([...Object.keys(was), ...Object.keys(d)])) { if (same(d[n], was[n])) continue; if (d[n] === undefined) localStorage.removeItem(PRE + n); else localStorage.setItem(PRE + n, JSON.stringify(d[n])); if (fire) fire("data/users/me/" + n); } };
  const sync = (f) => { fire = f; const Y = window.CADSYNC; if (Y && Y.ready) Y.init({ file: "cadence.json", privacy: "privacy.html", read, has: (d) => !!d.setup, write, done: () => { if (whole) location.reload(); } }); };
  window.CADWEB = { feed, save, load, sync, last: () => get("cad-backup") };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (location.protocol === "https:" || location.hostname === "localhost") if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
