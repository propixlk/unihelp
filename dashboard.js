/* UniHelp v10 — "Midnight Atlas" dashboard layer (loads after unihelp.js).
 * • Replaces the Home page with one clean dashboard where every number appears exactly once.
 * • Modern SVG charts (rings, gradient bars, area lines, donut, day strip) that also upgrade Analytics / Attendance charts.
 * • One orchestrated entrance per page change, count-up numbers, live countdowns. Respects "reduce motion".
 * Nothing here touches sync, Pomodoro, PIN lock or Telegram logic. */
/* ───────── v10.4 — Sticky notes: Notes page + dashboard card ─────────
 * Placed BEFORE the dashboard code so window.UHNotes exists on the first render.
 * Same "Quick Note" sheet and fields, so saving, offline queue, sync, calendar and Telegram reminders keep working.
 * Colour + tilt come from the note ID. */
(() => {
"use strict";
const REDUCED = matchMedia("(prefers-reduced-motion:reduce)").matches;
const SHEET = "Quick Note", COLORS = ["yellow", "pink", "mint", "sky", "lilac", "peach"];
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const seen = new Set();   // notes already on screen → only NEW notes play the drop-in
window.addEventListener("hashchange", () => seen.clear());

function when(r) {
  const d = parseD(r.Date); if (!d) return null;
  const hasT = !!r.Time, at = hasT ? withTime(d, r.Time) : null;
  const diff = Math.round((sod(d) - sod(new Date())) / 864e5);
  const day = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : fmtD(d);
  return { text: day + (hasT ? " · " + fmtT(r.Time) : ""), bell: hasT, late: !isDone(r.Status) && (hasT ? at < new Date() : diff < 0), today: diff === 0 };
}
function noteHTML(r, mini) {
  const h = hash(r.ID), c = COLORS[h % COLORS.length], rot = (((h >> 3) % 50) - 25) / 10;
  const done = isDone(r.Status), w = when(r), det = r.other ? String(r.other) : "", id = esc(r.ID);
  return `<article class="sn ${c}${mini ? " mini" : ""}${done ? " done" : ""}${w && w.late ? " late" : ""}" data-note="${id}" style="--rot:${rot}deg" tabindex="0" role="button" aria-label="Edit note">
    <i class="pin"></i>
    <div class="sn-t">${esc(r.Note)}</div>
    ${det && !mini ? `<div class="sn-d">${esc(det.slice(0, 220))}</div>` : ""}
    ${r.Link ? `<a class="sn-l" href="${esc(r.Link)}" target="_blank" rel="noopener">🔗 Link</a>` : ""}
    <div class="sn-f">${w ? `<span class="sn-w"><span class="bell">${w.bell ? "⏰" : "📅"}</span> ${esc(w.text)}</span>` : "<span></span>"}
      ${done ? `<button class="sn-b" data-sn-reopen="${id}" title="Reopen">↺</button>` : `<button class="sn-b ok" data-sn-done="${id}" title="Done">✓</button>`}</div>
  </article>`;
}
const composer = () => `<form class="snq" id="snq" autocomplete="off"><span class="snq-ic">🗒</span>
      <input id="snqi" maxlength="500" placeholder="Stick a quick note…" value="${esc(S.ui.snDraft || "")}" enterkeyhint="done">
      <button class="btn pri" type="submit">📌 Add</button></form>`;

VIEWS.notes = () => {
  const f = S.ui.noteFilter || "pending", all = rows(SHEET).filter(r => r.ID);
  const pend = all.filter(r => !isDone(r.Status)).length;
  const list = (f === "pending" ? all.filter(r => !isDone(r.Status)) : all.slice());
  const key = r => (r.Date || "") + " " + (r.Time || r.made_time || "");
  list.sort((a, b) => (isDone(a.Status) - isDone(b.Status)) || key(b).localeCompare(key(a)));
  return `${composer()}
    <div class="chips"><button class="chip ${f === "pending" ? "on" : ""}" data-nf="pending">Pending (${pend})</button><button class="chip ${f === "all" ? "on" : ""}" data-nf="all">All (${all.length})</button></div>
    ${list.length ? `<div class="snboard">${list.map(r => noteHTML(r)).join("")}</div>` : `<div class="snempty"><div class="big">🗒</div>${f === "pending" ? "Nothing stuck up — all clear! 🎉" : "No notes yet"}<div class="tiny">Type above and hit Enter to stick your first note.</div></div>`}
    <div class="tiny" style="margin-top:10px">Tap a note to edit it. Add a date &amp; time (＋ button) to get a reminder 30 min before and on time. You can also send <b>/note text</b> to your bot.</div>
    <button class="fab" id="fab" title="Note with date / time">＋</button>`;
};

// Dashboard card: pending notes, overdue / today first, newest next
function dashCard(i) {
  const key = r => (r.Date || "") + " " + (r.Time || r.made_time || "");
  const rank = r => { const w = when(r); return w && w.late ? 0 : w && w.today ? 1 : 2; };
  const all = rows(SHEET).filter(r => r.ID && !isDone(r.Status)).sort((a, b) => rank(a) - rank(b) || key(b).localeCompare(key(a)));
  const shown = all.length > 5 ? all.slice(0, 4) : all, more = all.length - shown.length;   // 5 notes, or 4 + a "+N more" tile
  const late = all.filter(r => rank(r) === 0).length;
  return `<section class="card c12 snd" style="--i:${i}">
    <div class="snd-h"><h3>🗒 Sticky notes <span class="pill acc">${all.length}</span>${late ? `<span class="pill bad">${late} overdue</span>` : ""}</h3><a class="small" href="#notes">All notes →</a></div>
    ${composer()}
    ${shown.length ? `<div class="snboard">${shown.map(r => noteHTML(r, true)).join("")}${more > 0 ? `<a class="sn mini more sky" href="#notes" style="--rot:1.5deg"><i class="pin"></i><span>+${more} more</span></a>` : ""}</div>`
      : `<div class="snd-empty"><span class="big">🗒</span><b>Nothing stuck up</b><span class="tiny">Type above and press Enter — your quick reminders live here.</span></div>`}
  </section>`;
}

function bindBoard() {
  const q = $("#snq"), inp = $("#snqi");
  if (q && inp) {
    inp.oninput = () => { S.ui.snDraft = inp.value; };
    q.onsubmit = e => {
      e.preventDefault();
      const v = inp.value.trim();
      if (!v) { q.classList.remove("shake"); void q.offsetWidth; q.classList.add("shake"); inp.focus(); return; }
      S.ui.snDraft = "";
      upsert(SHEET, { ID: uid(), Note: v, Date: todayStr(), Time: "", Status: "Pending", Link: "", other: "", made_time: hm(new Date()) });
      toast("Note stuck 📌");
    };
  }
  $$("[data-sn-done]").forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.snDone, el = b.closest(".sn"), go = () => { upsert(SHEET, { ID: id, Status: "Done" }); toast("Note done ✓"); };
    if (REDUCED || !el) return go();
    b.disabled = true; el.classList.add("out"); setTimeout(go, 460);   // let it fly off, then save
  });
  $$("[data-sn-reopen]").forEach(b => b.onclick = e => { e.stopPropagation(); upsert(SHEET, { ID: b.dataset.snReopen, Status: "Pending" }); toast("Note reopened"); });
  $$(".sn[data-note]").forEach(el => {
    const open = () => openNoteForm(rows(SHEET).find(r => r.ID === el.dataset.note));
    el.onclick = e => { if (!e.target.closest("button,a")) open(); };
    el.onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); open(); } };
  });
  let n = 0;   // staggered drop-in for notes that weren't on screen yet
  $$(".sn").forEach(el => {
    const id = el.dataset.note || "more"; if (seen.has(id)) return; seen.add(id);
    el.style.setProperty("--d", (el.closest(".snd") ? 350 : 0) + Math.min(n++, 14) * 55 + "ms"); el.classList.add("pop");
  });
}
BIND.notes = () => {
  $$("[data-nf]").forEach(b => b.onclick = () => { S.ui.noteFilter = b.dataset.nf; render.force = true; render(); });
  $("#fab").onclick = () => openNoteForm();
  bindBoard();
};
window.UHNotes = { card: dashCard, bind: bindBoard };

// a sync / refresh re-draws the page: keep what the person is typing and where the cursor is
const _rn = render;
render = function () {
  const ae = document.activeElement, keep = ae && ae.id === "snqi" ? [ae.selectionStart, ae.selectionEnd] : null;
  _rn.apply(this, arguments);
  if (keep) { const n = $("#snqi"); if (n) { n.focus(); try { n.setSelectionRange(keep[0], keep[1]); } catch (e) { } } }
};
render.force = _rn.force;
})();

(() => {
"use strict";
const prevHome = VIEWS.home, prevBind = BIND.home;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REDUCED = matchMedia("(prefers-reduced-motion:reduce)").matches;
const pcol = p => p == null ? "var(--tx3)" : p < 80 ? "var(--bad)" : p < 90 ? "var(--warn)" : "var(--ok)";
let gid = 0;

// ───────────── palette for every chart in the app ─────────────
COLORS.splice(0, COLORS.length, "#5aa2ff", "#2fd39a", "#fbbf24", "#fb7185", "#22d3ee", "#a78bfa", "#ff7a59", "#f472b6", "#a3e635", "#60a5fa");
const SHINE = id => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;

// ───────────── chart primitives (no libraries → works offline) ─────────────
function ring(p, o = {}) {
  const s = o.size || 120, st = o.stroke || 10, r = (s - st) / 2, C = 2 * Math.PI * r, id = "rg" + (++gid), v = clamp(p || 0, 0, 100) / 100;
  return `<svg class="ring2" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.a || "#3b82f6"}"/><stop offset="1" stop-color="${o.b || "#22d3ee"}"/></linearGradient></defs>
    <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${st}"/>
    <circle class="arc" cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${st}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - v)}" style="--c:${C}" transform="rotate(-90 ${s / 2} ${s / 2})"/></svg>`;
}
function spark(vals, { color = "#5aa2ff", h = 46, w = 140 } = {}) {
  if (!vals.length) return "";
  const mx = Math.max(1, ...vals), X = i => vals.length > 1 ? i / (vals.length - 1) * w : w / 2, Y = v => h - 5 - (h - 12) * v / mx, id = "sp" + (++gid);
  const pts = vals.map((v, i) => [X(i), Y(v)]);
  let d = `M${pts[0][0]},${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".38"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path class="sfill" d="${d} L${w},${h} L0,${h} Z" fill="url(#${id})"/><path class="sline" pathLength="1" d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    <circle class="sdot" cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.8" fill="${color}"/></svg>`;
}
/** Modern replacements for the old helpers (same signatures, so Analytics / Attendance pages upgrade automatically). */
bars = function (items, { h = 150, slot = 46, bw = 26, ref, max, fmt = v => v } = {}) {
  const w = Math.max(items.length * slot + 20, 280), m = max || Math.max(1, ...items.map(i => i.v)), top = 18, bh = h - top - 22, sh = "sh" + (++gid);
  let s = `<svg class="ch" viewBox="0 0 ${w} ${h}" style="width:100%;min-width:${Math.min(w, 300)}px;height:auto"><defs>${SHINE(sh)}</defs>`;
  [0, .5, 1].forEach(g => { const y = top + bh * (1 - g); s += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)" ${g ? 'stroke-dasharray="2 5"' : ""}/>`; });
  if (ref != null) { const y = top + bh * (1 - ref / m); s += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="var(--warn)" stroke-dasharray="5 4" opacity=".9"/><text x="${w - 2}" y="${y - 4}" text-anchor="end" font-size="10" fill="var(--warn)">${ref}</text>`; }
  items.forEach((it, i) => {
    const x = 10 + i * slot + (slot - bw) / 2, vh = bh * it.v / m, y = top + bh - vh, hh = Math.max(vh, 2);
    s += `<g class="cbar" style="--i:${i}"><rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="${Math.min(7, bw / 2)}" fill="${it.c || "var(--acc)"}"/><rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="${Math.min(7, bw / 2)}" fill="url(#${sh})"/><title>${esc(it.l)}: ${it.v}</title></g>`;
    if (slot >= 34) s += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--tx2)">${fmt(it.v)}</text>`;
    s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle" font-size="${slot < 30 ? 8.5 : 10}" fill="var(--tx3)">${esc(it.l)}</text>`;
  });
  return `<div class="scrollx">${s}</svg></div>`;
};
donut = function (parts, center = "") {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, R = 56, C = 2 * Math.PI * R, live = parts.filter(p => p.v > 0), gap = live.length > 1 ? 3 : 0; let off = 0;
  const segs = live.map((p, i) => { const len = p.v / tot * C; const s = `<circle class="seg" style="--i:${i}" r="${R}" cx="80" cy="80" fill="none" stroke="${p.c}" stroke-width="16" stroke-linecap="butt" stroke-dasharray="${Math.max(0.5, len - gap)} ${C - len + gap}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${esc(p.l || "")}: ${esc(p.t ?? p.v)}</title></circle>`; off += len; return s; }).join("");
  return `<svg class="ch donut2" viewBox="0 0 160 160" style="width:150px;max-width:100%"><circle r="${R}" cx="80" cy="80" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="16"/>${segs}<text x="80" y="87" text-anchor="middle" fill="var(--tx)" font-size="22" font-weight="750" letter-spacing="-.5">${center}</text></svg>`;
};
lineChart = function (pts, { h = 150, ref } = {}) {
  const slot = 44, w = Math.max(pts.length * slot + 30, 280), top = 14, bh = h - top - 24, X = i => 24 + i * slot, Y = v => top + bh * (1 - v / 100), id = "lc" + (++gid);
  const valid = pts.map((p, i) => p.v == null ? null : [X(i), Y(p.v)]).filter(Boolean);
  let s = `<svg class="ch" viewBox="0 0 ${w} ${h}" style="width:100%;min-width:${Math.min(w, 300)}px;height:auto"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa2ff" stop-opacity=".35"/><stop offset="1" stop-color="#5aa2ff" stop-opacity="0"/></linearGradient></defs>`;
  [0, 50, 100].forEach(g => s += `<line x1="0" x2="${w}" y1="${Y(g)}" y2="${Y(g)}" stroke="rgba(255,255,255,.07)" stroke-dasharray="2 5"/><text x="2" y="${Y(g) - 3}" font-size="9" fill="var(--tx3)">${g}%</text>`);
  if (ref != null) s += `<line x1="0" x2="${w}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="var(--warn)" stroke-dasharray="5 4"/>`;
  if (valid.length) {
    let d = `M${valid[0][0]},${valid[0][1]}`; for (let i = 1; i < valid.length; i++) { const [x0, y0] = valid[i - 1], [x1, y1] = valid[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
    s += `<path class="sfill" d="${d} L${valid[valid.length - 1][0]},${top + bh} L${valid[0][0]},${top + bh} Z" fill="url(#${id})"/><path class="sline" pathLength="1" d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.6" stroke-linecap="round"/>` + valid.map((p, i) => `<circle class="sdot" style="--i:${i}" cx="${p[0]}" cy="${p[1]}" r="3.6" fill="var(--bg)" stroke="var(--acc)" stroke-width="2"/>`).join("");
  }
  pts.forEach((p, i) => s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="var(--tx3)">${esc(p.l)}</text>`);
  return `<div class="scrollx">${s}</svg></div>`;
};

// ───────────── small data helpers ─────────────
const name = () => { try { return (window.UniAI && UniAI.cfg().name) || "Lahiru"; } catch { return "Lahiru"; } };
const fmtH = h => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? " " + (m % 60) + "m" : ""}` : m + "m"; };
function sleepList() {
  const r = rows("Sleep"), loc = (load("uh_plus", {}) || {}).sleep || [];
  const list = (r.length ? r.map(x => ({ d: String(x.Date).slice(0, 10), h: Number(x.Hours) || 0 })) : loc.map(x => ({ d: x.d, h: Number(x.h) || 0 }))).filter(x => x.d && x.h > 0);
  return list.sort((a, b) => a.d.localeCompare(b.d));
}
const sleepGoal = () => Number(((load("uh_plus", {}) || {}).set || {}).sleepH) || Number((rows("PlusSettings")[0] || {})["Sleep Hours"]) || 8;
const kindColor = { lec: "var(--acc)", extra: "var(--ok)", exam: "var(--bad)", task: "var(--warn)", note: "var(--vio)" };
const kindLabel = { lec: "Lecture", extra: "Extra", exam: "Exam", task: "Task", note: "Note" };
const upDate = (a, b) => a.k.date - b.k.date;
function cdText(ms) {
  const m = Math.floor(Math.abs(ms) / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60;
  return ms < 0 ? "started" : d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : mi ? `${mi}m` : "now";
}

// ───────────── Home pieces ─────────────
function dayStrip(items, now) {
  const timed = items.filter(a => !a.noTime && a.t);
  if (!timed.length) return "";
  const ev = timed.map(a => { const s = a.t.getTime(); let e = a.end ? withTime(a.t, a.end).getTime() : s + (a.kind === "lec" || a.kind === "extra" ? 3600000 : 1800000); if (e <= s) e = s + 3600000; return { a, s, e }; }).sort((x, y) => x.s - y.s);
  const d0 = sod(now).getTime(), hr = t => (t - d0) / 3600000;
  const lo = Math.floor(Math.min(6, ...ev.map(x => hr(x.s)))), hi = Math.ceil(Math.max(22, ...ev.map(x => hr(x.e)))), span = hi - lo, lanes = [0, 0];
  const blocks = ev.map(x => { const ln = lanes[0] <= x.s ? 0 : 1; lanes[ln] = x.e; return `<i class="dl-b" style="left:${(hr(x.s) - lo) / span * 100}%;width:${Math.max(1.6, (hr(x.e) - hr(x.s)) / span * 100)}%;top:${ln * 17}px;--k:${kindColor[x.a.kind] || "var(--acc)"}" title="${esc(x.a.title)} · ${esc(fmtT(hm(x.a.t)))}"></i>`; }).join("");
  const ticks = []; for (let h = Math.ceil(lo / 3) * 3; h <= hi; h += 3) ticks.push(`<span style="left:${(h - lo) / span * 100}%">${h % 12 || 12}${h >= 12 && h < 24 ? "p" : "a"}</span>`);
  const nowPos = hr(now.getTime());
  return `<div class="dayline" data-lo="${lo}" data-span="${span}"><div class="dl-track">${blocks}${nowPos >= lo && nowPos <= hi ? `<b class="dl-now" style="left:${(nowPos - lo) / span * 100}%"></b>` : ""}</div><div class="dl-ticks">${ticks.join("")}</div></div>`;
}
function heroCard(now, today, tmr, i) {
  const hr = now.getHours(), greet = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
  const next = today.find(a => !a.noTime && a.t > now) || tmr.find(a => !a.noTime), sameDayNext = next && sameDay(next.t, now);
  const hol = holidaysOn(now, holidayMap()), noData = !Object.keys(S.data).length;
  return `<section class="card hero2 c8" style="--i:${i}">
    <div class="hchips"><span class="date">${esc(DAYS[now.getDay()])}, ${now.getDate()} ${esc(MONTHS[now.getMonth()])} ${now.getFullYear()}</span>${currentSem() ? `<span class="pill acc">${esc(currentSem())}</span>` : ""}${hol.length ? `<span class="pill bad">🎌 ${esc(hol[0])}</span>` : ""}</div>
    <h2>${greet}, ${esc(name())}</h2>
    ${noData ? `<div class="next"><div class="nem">👋</div><div class="nb"><div class="nt">Welcome to UniHelp</div><div class="ns">Connect your Google Sheet to load your timetable, tasks and exams.</div></div><a class="btn pri" href="#settings">Open settings</a></div>`
    : next ? `<div class="next"><div class="nem" style="--k:${kindColor[next.kind] || "var(--acc)"}">${next.emoji}</div><div class="nb"><div class="nt">${esc(next.title)}</div><div class="ns">${sameDayNext ? "Next up today" : "First up tomorrow"} · ${esc(fmtT(hm(next.t)))}${next.meta ? " · " + esc(next.meta) : ""}</div></div><div class="ncd"><b data-t="${next.t.getTime()}">${cdText(next.t - now)}</b><span>to go</span></div></div>`
    : `<div class="next"><div class="nem">🎉</div><div class="nb"><div class="nt">You're clear for now</div><div class="ns">Nothing else is scheduled — a good time to get ahead.</div></div></div>`}
    ${dayStrip(today, now)}
    <div class="hero-act"><button class="btn pri" id="qadd" type="button">＋ Quick add</button><a class="btn" href="#schedule">Open calendar</a></div></section>`;
}
function focusCard(fs, i) {
  const goal = S.settings.pomo.goal || 8, p = fs.todaySessions / goal * 100;
  return `<section class="card c4 focusnow" style="--i:${i}"><h3>Focus today<span class="sp"></span><a class="small" href="#analytics">Analytics</a></h3>
    <div class="fring">${ring(p, { size: 148, stroke: 12, a: "#ff7a59", b: "#fbbf24" })}<div class="fc"><b data-count="${fs.todayMin}">${fs.todayMin}</b><span>minutes</span></div></div>
    <div class="fmeta"><span><b>${fs.todaySessions}</b> of ${goal} sessions</span><span class="tiny">${fs.todaySessions >= goal ? "Goal reached 🎯" : `${goal - fs.todaySessions} to go`}</span></div>
    <a class="btn tom" href="#focus">▶ Start focus</a></section>`;
}
// Academic stress score for the next 7 days — same formula as the Plan page's "Academic stress" card
function stressNow(now) {
  let score = 0, ex = 0, dl = 0, tk = 0, ov = 0; const per = Array(7).fill(0);
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status)) return; const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date), t = norm(r.Type);
    if (n < 0) { if (n >= -14) { ov++; score += 2; } return; }
    if (n > 6 || t === "event") return;
    const near = n <= 1 ? 1.5 : n <= 3 ? 1.2 : 1, hi = r.Priority === "High" ? 1.3 : 1; let w;
    if (isExamType(r.Type)) { ex++; w = 6; } else if (["assignment", "report", "presentation"].includes(t)) { dl++; w = 3.5; } else if (["quiz", "tutorial", "practical", "lab"].includes(t)) { tk++; w = 2; } else { tk++; w = 1; }
    score += w * near * hi; per[n] += w * near * hi;
  });
  const lv = score < 6 ? ["Low", "😌", "var(--ok)", "#2fd39a"] : score < 13 ? ["Moderate", "🙂", "var(--warn)", "#fbbf24"] : score < 22 ? ["High", "😰", "var(--tomato)", "#ff7a59"] : ["Very high", "🤯", "var(--bad)", "#fb7185"];
  return { score, label: lv[0], emoji: lv[1], col: lv[2], hex: lv[3], ex, dl, tk, ov, per };
}
function kpiCards(now, i0) {
  const open = [], per = Array(7).fill(0); let over = 0, week = 0, exam = null;
  rows("Main Table").forEach(r => { if (!r.ID || isDone(r.Status)) return; open.push(r); const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date);
    if (n < 0) over++; else if (n <= 6) { per[n]++; week++; }
    if (n >= 0 && isExamType(r.Type) && (!exam || n < exam.n)) exam = { n, r }; });
  const fs = focusStats(), st = stressNow(now);
  const K = (cls, href, icon, col, label, val, small, sub, extra = "") => `<a class="card kpi2 c3 ${cls}" href="${href}" style="--i:${i0++};--t:${col}"><div class="kl"><span class="kico">${icon}</span>${label}</div><div class="kv">${val}${small ? `<small>${small}</small>` : ""}</div><div class="ks">${sub}</div>${extra}</a>`;
  return [
    K(over ? "warnk" : "", "#tasks", "✅", "var(--acc)", "Open tasks", `<span data-count="${open.length}">${open.length}</span>`, "", `${week} due this week${over ? ` · <b class="neg">${over} overdue</b>` : ""}`, spark(per, { color: "#5aa2ff" })),
    K(exam && exam.n <= 3 ? "crit" : "", "#schedule", "📝", "var(--bad)", "Next exam", exam ? (exam.n === 0 ? "Today" : `<span data-count="${exam.n}">${exam.n}</span>`) : "—", exam && exam.n ? (exam.n === 1 ? "day" : "days") : "", exam ? esc(exam.r.Name || subjName(exam.r.Subject)) : "No exams scheduled"),
    K("", "#focus", "🔥", "var(--tomato)", "Focus streak", `<span data-count="${fs.streak}">${fs.streak}</span>`, fs.streak === 1 ? "day" : "days", `${(fs.weekMin / 60).toFixed(1)} h in the last 7 days`),
    K(st.score >= 22 ? "crit" : st.score >= 13 ? "warnk" : "", "#plan", "🧠", st.col, "Academic stress", `<span class="kvs">${st.emoji} ${st.label}</span>`, "", st.ex || st.dl || st.tk || st.ov ? `${st.ex} exam · ${st.dl} deadline · ${st.tk} task${st.ov ? ` · <b class="neg">${st.ov} overdue</b>` : ""}` : "Light week ahead", st.per.some(v => v > 0) ? spark(st.per, { color: st.hex }) : "")
  ].join("");
}
function agendaCard(now, today, tmr, i) {
  const tab = S.ui.dayTab === "tomorrow" ? "tomorrow" : "today", list = tab === "today" ? today : tmr, day = tab === "today" ? now : new Date(now.getTime() + 864e5);
  const row = a => {
    const end = !a.noTime && a.end ? withTime(a.t, a.end) : null, isNow = tab === "today" && !a.noTime && a.t <= now && now < (end || new Date(a.t.getTime() + 36e5)), past = tab === "today" && !isNow && (a.noTime ? false : (end || a.t) < now);
    const time = a.noTime ? "All day" : fmtT(hm(a.t)), acts = a.sheet === "Main Table" ? `<div class="acts"><button class="btn sm" data-done="${esc(a.row.ID)}" title="Mark done">✓</button><button class="btn sm" data-focus="${esc(a.row.ID)}" title="Focus on this">▶</button></div>` : a.sheet === "Quick Note" ? `<div class="acts"><button class="btn sm" data-ndone="${esc(a.row.ID)}" title="Done">✓</button></div>` : "";
    return `<div class="tl-i ${isNow ? "now" : ""} ${past ? "past" : ""}" style="--k:${kindColor[a.kind] || "var(--acc)"}"><div class="tl-t">${esc(time)}${a.end && !a.noTime ? `<small>${esc(fmtT(a.end))}</small>` : ""}</div><div class="tl-n"><i></i></div>
      <div class="tl-b"><div class="tl-h"><span class="tt">${esc(a.title)}</span>${isNow ? `<span class="pill ok">Now</span>` : `<span class="kb">${kindLabel[a.kind] || ""}</span>`}</div>${a.meta ? `<div class="mt">${esc(a.meta)}</div>` : ""}</div>${acts}</div>`;
  };
  return `<section class="card c7" style="--i:${i}"><h3>Schedule<span class="sp"></span><div class="seg2" role="tablist"><button type="button" role="tab" data-dtab="today" class="${tab === "today" ? "on" : ""}">Today<i>${today.length}</i></button><button type="button" role="tab" data-dtab="tomorrow" class="${tab === "tomorrow" ? "on" : ""}">Tomorrow<i>${tmr.length}</i></button></div></h3>
    ${list.length ? `<div class="tl">${list.map(row).join("")}</div>` : `<div class="empty2"><div class="eic">🌤</div><b>Nothing scheduled ${tab === "today" ? "today" : "tomorrow"}</b><span>${esc(fmtD(day))} is open — a good slot for a focus session.</span><a class="btn sm" href="#focus">Start focus</a></div>`}</section>`;
}
function upcomingCard(now, i) {
  const up = [];
  rows("Main Table").forEach(r => { if (!r.ID || isDone(r.Status)) return; const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date), ex = isExamType(r.Type);
    if (n < 0) { if (n >= -45) up.push({ r, k, n, t: "over" }); } else if (ex ? n <= 30 : n <= 14) up.push({ r, k, n, t: ex ? "exam" : "due" }); });
  up.sort(upDate);
  const cnt = t => up.filter(x => x.t === t).length, F = ["all", "exam", "due", "over"], f = F.includes(S.ui.upF) ? S.ui.upF : "all", LB = { all: "All", exam: "Exams", due: "Due", over: "Overdue" };
  const chip = (c, n) => c === "all" || n ? `<button type="button" class="chip ${f === c ? "on" : ""} ${c === "over" ? "warn" : ""}" data-upf="${c}">${LB[c]}${c === "all" ? "" : ` <i>${n}</i>`}</button>` : "";
  const line = x => {
    const { r, k, n } = x, hot = x.t === "over" || n <= 1 || (x.t === "exam" && n <= 7), mid = !hot && (n <= 4 || x.t === "exam" && n <= 14);
    const cd = n < 0 ? `${-n}d late` : n === 0 ? (k.hasTime && k.date > now ? "in " + cdText(k.date - now) : "Today") : n === 1 ? "Tomorrow" : `${n} days`;
    return `<div class="up ${x.t}" data-ut="${x.t}"><div class="up-d"><b>${k.date.getDate()}</b><span>${esc(MONTHS[k.date.getMonth()])}</span></div>
      <div class="bd"><div class="tt">${typeEmoji(r.Type)} ${esc(r.Name || r.Type)}</div><div class="mt">${r.Subject ? esc(subjName(r.Subject)) + " · " : ""}${k.hasTime ? esc(fmtT(k.time)) : esc(DAYS[k.date.getDay()].slice(0, 3))}</div></div>
      <span class="up-c ${hot ? "red" : mid ? "org" : "grn"}" ${n === 0 && k.hasTime ? `data-due="${k.date.getTime()}"` : ""}>${cd}</span>
      <div class="acts"><button class="btn sm" data-done="${esc(r.ID)}" title="Mark done">✓</button><button class="btn sm" data-focus="${esc(r.ID)}" title="Study for this">▶</button></div></div>`;
  };
  const shown = up.slice(0, 14);
  return `<section class="card c5 upcard" style="--i:${i}" data-uf="${f}"><h3>Coming up<span class="sp"></span><a class="small" href="#tasks">All tasks</a></h3>
    <div class="chips" style="margin-bottom:6px">${chip("all", up.length)}${chip("exam", cnt("exam"))}${chip("due", cnt("due"))}${chip("over", cnt("over"))}</div>
    ${shown.length ? `<div class="uplist">${shown.map(line).join("")}</div>${up.length > shown.length ? `<div class="tiny" style="padding-top:8px">+${up.length - shown.length} more in Tasks</div>` : ""}` : `<div class="empty2"><div class="eic">🎉</div><b>All caught up</b><span>No exams, deadlines or overdue tasks.</span></div>`}</section>`;
}
function focusTrendCard(fs, i) {
  const goalMin = (S.settings.pomo.goal || 8) * (S.settings.pomo.focus || 25), items = fs.last7.map((x, j) => ({ l: DAYS[x.d.getDay()].slice(0, 1), v: x.min, tip: fmtD(x.d), today: j === 6 }));
  const mx = Math.max(goalMin * 1.1, ...items.map(x => x.v), 30), W = 300, H = 150, top = 16, bh = H - top - 22, slot = W / 7, bw = 24, sh = "fs" + (++gid), gr = "fg" + gid, gy = top + bh * (1 - goalMin / mx);
  let s = `<svg class="ch" viewBox="0 0 ${W} ${H}"><defs>${SHINE(sh)}<linearGradient id="${gr}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#ff5f8a"/></linearGradient></defs>`;
  [0, .5, 1].forEach(g => { const y = top + bh * (1 - g); s += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)" ${g ? 'stroke-dasharray="2 5"' : ""}/>`; });
  s += `<line x1="0" x2="${W}" y1="${gy}" y2="${gy}" stroke="var(--warn)" stroke-dasharray="5 4" opacity=".8"/><text x="${W - 2}" y="${gy - 4}" text-anchor="end" font-size="9.5" fill="var(--warn)">goal ${goalMin}m</text>`;
  items.forEach((it, j) => { const x = j * slot + (slot - bw) / 2, vh = bh * it.v / mx, y = top + bh - vh, hh = Math.max(vh, 2.5);
    s += `<g class="cbar ${it.today ? "tdy" : ""}" style="--i:${j}"><rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="7" fill="url(#${gr})" opacity="${it.today ? 1 : .72}"/><rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="7" fill="url(#${sh})"/><title>${esc(it.tip)}: ${it.v} min</title></g>`;
    if (it.v) s += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--tx2)">${it.v}</text>`;
    s += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="${it.today ? "var(--tx)" : "var(--tx3)"}" font-weight="${it.today ? 700 : 400}">${it.l}</text>`; });
  const prev = fs.weekMin; // same 7-day window total
  const best = items.reduce((b, x) => x.v > b.v ? x : b, { v: 0 });
  return `<section class="card c4" style="--i:${i}"><h3>Focus · last 7 days<span class="sp"></span><span class="tiny">${(prev / 60).toFixed(1)} h total</span></h3>${s}</svg>
    <div class="tiny">${best.v ? `Best day ${esc(best.tip)} · ${best.v} min` : "No sessions yet — start your first Pomodoro."}</div></section>`;
}
function taskProgressCard(now, i) {
  let done = 0, pend = 0, over = 0, lost = 0;
  rows("Main Table").forEach(r => { if (!r.ID) return; const n = norm(r.Status);
    if (/missed|cancel/.test(n)) { lost++; return; } if (isDone(r.Status)) { done++; return; }
    const k = mainKey(r); if (k && dayDiff(now, k.date) < 0) over++; else pend++; });
  const tot = done + pend + over + lost, pct = tot ? Math.round(done / tot * 100) : 0;
  const parts = [{ l: "Done", v: done, c: "#2fd39a" }, { l: "Pending", v: pend, c: "#5aa2ff" }, { l: "Overdue", v: over, c: "#fb7185" }, { l: "Missed / cancelled", v: lost, c: "#6e7a9b" }];
  return `<section class="card c4" style="--i:${i}"><h3>Task progress<span class="sp"></span><a class="small" href="#tasks">Open</a></h3>
    ${tot ? `<div class="dnrow">${donut(parts, pct + "%")}<div class="legend">${parts.map(p => `<div><i style="background:${p.c}"></i><span class="sp">${p.l}</span><b>${p.v}</b></div>`).join("")}</div></div><div class="tiny">${done} of ${tot} tasks completed</div>` : `<div class="empty2"><div class="eic">🗂</div><b>No tasks yet</b><span>Add one with Quick add.</span></div>`}</section>`;
}
function attendanceCard(i) {
  const att = attendanceStats(currentSem()), codes = Object.keys(att).filter(c => att[c].total).sort((a, b) => att[a].pct - att[b].pct); let P = 0, T = 0; codes.forEach(c => { P += att[c].present; T += att[c].total; });
  const ap = T ? P / T * 100 : null, low = codes.filter(c => att[c].pct < 80).length;
  const pill = v => { const need = v.pct < 80 ? Math.ceil((.8 * v.total - v.present) / .2 - 1e-9) : 0, skip = Math.max(0, Math.floor(v.present / .8 - v.total + 1e-9)); return need ? `<span class="pill bad">Attend ${need} in a row</span>` : skip === 0 ? `<span class="pill warn">Can't skip any</span>` : `<span class="pill ok">Can skip ${skip}</span>`; };
  return `<section class="card c4 attc" style="--i:${i}"><h3>Attendance<span class="sp"></span><a class="small" href="#attendance">Details</a></h3>
    ${codes.length ? `<div class="attrow"><div class="fring sm">${ring(ap, { size: 84, stroke: 9, a: ap < 80 ? "#fb7185" : "#2fd39a", b: ap < 80 ? "#fbbf24" : "#22d3ee" })}<div class="fc"><b>${ap.toFixed(0)}%</b></div></div>
      <div class="attsum"><b>${low ? `${low} subject${low === 1 ? "" : "s"} below 80%` : "All subjects on track"}</b><span class="tiny">${P} of ${T} lectures attended</span></div></div>
      <div class="arows">${codes.map((c, j) => { const v = att[c]; return `<div class="arow"><div class="an"><span>${esc(subjName(c))}</span><b style="color:${pcol(v.pct)}">${v.pct.toFixed(0)}%</b></div><div class="atrk"><i style="width:${v.pct}%;background:${pcol(v.pct)};--i:${j}"></i><u></u></div>${pill(v)}</div>`; }).join("")}</div>`
    : `<div class="empty2"><div class="eic">🎓</div><b>No attendance yet</b><span>Mark lectures from the Schedule page.</span></div>`}</section>`;
}

// ───────────── legacy cards we keep (AI message, what-to-study-now, alerts, semester timeline, month calendar) ─────────────
function legacy() {
  const t = document.createElement("template"); try { t.innerHTML = prevHome(); } catch (e) { return {}; }
  const q = s => t.content.querySelector(s), cards = [...t.content.querySelectorAll(".card")];
  const phase = cards.find(c => c.querySelector('a[href="#semcal"]') && !c.querySelector("h3 .sp") && !c.matches(".alertcard,.hero"));
  const cal = cards.find(c => c.querySelector(".mcal"));
  const prep = (e, cls, i) => { if (!e) return ""; e.removeAttribute("style"); e.classList.add(cls); e.style.setProperty("--i", i); return e.outerHTML; };
  return { alert: q(".alertcard"), now: q(".nowcard"), ai: q(".aidaily"), phase, cal, prep };
}

// ───────────── v10.2: Semester timeline + month calendar merged into one card, and a modern "Today's message" card ─────────────
// ───────────── v10.3: calendar views — Month (default) / Week / Day ─────────────
const CV = () => S.ui.calView || "month";
const calTabs = () => `<div class="cvtabs" role="tablist">${[["month", "Month"], ["week", "Week"], ["day", "Day"]].map(([k, l]) => `<button type="button" role="tab" aria-selected="${CV() === k}" class="${CV() === k ? "on" : ""}" data-cview="${k}">${l}</button>`).join("")}</div>`;
const calNav = title => `<div class="row"><button class="btn sm" data-cvn="-1" aria-label="Previous">‹</button><b class="sp" style="text-align:center;font-size:16px">${title}</b><button class="btn sm" data-cvt="1">Today</button><button class="btn sm" data-cvn="1" aria-label="Next">›</button></div>`;
const calAnchor = () => S.ui.calSel ? parseD(S.ui.calSel) : sod(new Date());
function calWeek() {
  const now = new Date(), a = sod(calAnchor()), start = new Date(a); start.setDate(a.getDate() - ((a.getDay() + 6) % 7));
  const end = new Date(start); end.setDate(start.getDate() + 6);
  const hmap = holidayMap(), fx = S.ui.cvFx; S.ui.cvFx = 0;
  const title = start.getMonth() === end.getMonth() ? `${MONTHS[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}` : `${MONTHS[start.getMonth()]} ${start.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
  let rowsH = "";
  for (let n = 0; n < 7; n++) {
    const d = new Date(start); d.setDate(start.getDate() + n);
    const items = agenda(d), hol = holidaysOn(d, hmap);
    const chips = items.map(x => `<span class="wk-i" style="--k:${kindColor[x.kind] || "var(--acc)"}" title="${esc(kindLabel[x.kind] || "")}">${x.noTime ? "" : `<b>${esc(fmtT(hm(x.t)))}</b>`}<span>${esc(x.title)}</span></span>`).join("");
    rowsH += `<div class="wk-r ${sameDay(d, now) ? "t" : ""} ${sameDay(d, a) ? "sel" : ""}" data-wday="${ymd(d)}" style="--n:${n}" tabindex="0" role="button" aria-label="Open ${esc(fmtD(d))}">
      <div class="wk-d"><span>${DAYS[d.getDay()].slice(0, 3)}</span><b>${d.getDate()}</b></div>
      <div class="wk-items">${hol.length ? `<span class="pill bad">🎌 ${esc(hol[0])}</span>` : ""}${chips || (hol.length ? "" : `<span class="wk-none">Free day</span>`)}</div></div>`;
  }
  return `${calNav(esc(title))}<div class="wk ${fx ? "fx" : ""}">${rowsH}</div>`;
}
function calDay() {
  const d = sod(calAnchor()), now = new Date(), items = agenda(d), hol = holidaysOn(d, holidayMap()), fx = S.ui.cvFx; S.ui.cvFx = 0;
  const rel = sameDay(d, now) ? " · Today" : sameDay(d, new Date(now.getTime() + 864e5)) ? " · Tomorrow" : "";
  return `${calNav(esc(fmtD(d) + ", " + d.getFullYear() + rel))}
    <div class="dv ${fx ? "fx" : ""}">${hol.map(h => `<span class="pill bad">🎌 ${esc(h)}</span>`).join(" ")}
    ${items.length ? items.map(x => itemRow(x)).join("") : `<div class="empty">Nothing on this day 🎉</div>`}</div>`;
}
function semCal(L, i) {
  const ph = L.phase, cal = L.cal; if (!ph && !cal) return "";
  let top = "";
  if (ph) {
    const bar = ph.querySelector(".stack");
    if (bar) {
      const head = ph.querySelector(".row"), kids = [...ph.children], leg = kids[2], nxt = kids[3], mk = kids[1] && kids[1].children[1];
      const sem = head ? (head.querySelector(".tiny") || {}).textContent || "" : "", ttl = head ? (head.querySelector(".bigres") || {}).textContent || "" : "";
      const left = mk ? parseFloat(mk.style.left) || 0 : 0;
      top = `<div class="sx-top"><div class="sx-head"><div><div class="sx-eye">📆 ${esc(sem || "Semester")}</div><div class="sx-title">${esc(ttl)}</div></div><a class="btn sm" href="#semcal">Edit plan</a></div>
        <div class="sx-bar"><div class="stack">${bar.innerHTML}</div><i class="sx-now" style="left:${left.toFixed(2)}%"></i></div>
        ${leg ? `<div class="sx-leg">${leg.innerHTML}</div>` : ""}${nxt ? `<div class="sx-next">${nxt.innerHTML}</div>` : ""}</div>`;
    } else top = `<div class="sx-top sx-setup">${ph.innerHTML}</div>`;
  }
  let body = "";
  if (cal) {
    const hl = cal.querySelector(".hlist");
    if (hl) {
      const h3 = hl.querySelector("h3"), n = hl.querySelectorAll(".hrow").length, d = document.createElement("details"), sm = document.createElement("summary");
      sm.textContent = (h3 ? h3.textContent : "🎌 Holidays") + (n ? ` · ${n}` : ""); if (h3) h3.remove(); d.className = "sx-hol"; if (S.ui.holOpen) d.open = true;
      d.appendChild(sm); while (hl.firstChild) d.appendChild(hl.firstChild); hl.replaceWith(d);
    }
    const cells = [...cal.querySelectorAll(".mcal .d")]; cells.forEach((c, n) => c.style.setProperty("--n", n));
    body = `<div class="sx-cal">${cal.innerHTML}</div>`;
  }
  if (cal) body = calTabs() + (CV() === "month" ? body : `<div class="sx-cal">${CV() === "week" ? calWeek() : calDay()}</div>`);
  return `<section class="card c8 semx ${L.now ? "sx2" : ""}" style="--i:${i}"><div class="mx-glow sx-glow"></div>${top}${top && body ? '<div class="sx-sep"></div>' : ""}${body}</section>`;
}
function msgCard(L, i) {
  const a = L.ai; if (!a) return "";
  const out = a.querySelector(".aiout"), acts = a.querySelector(".row.wrap"); if (out) [...out.children].forEach((k, n) => k.style.setProperty("--n", n));
  return `<section class="card c4 msgx" style="--i:${i}"><div class="mx-glow"></div>
    <div class="mx-h"><span class="mx-orb">✦</span><div><b>Today's message</b><small>${esc(fmtD(new Date()))} · AI Coach</small></div><a class="small" href="#coach">Open →</a></div>
    <div class="aiout mx-out">${out ? out.innerHTML : ""}</div>${acts ? `<div class="mx-acts">${acts.innerHTML}</div>` : ""}</section>`;
}

VIEWS.home = () => {
  const now = new Date(), today = agenda(now), tmr = agenda(new Date(now.getTime() + 864e5)), fs = focusStats(), L = legacy(), p = L.prep || (() => "");
  const msg = msgCard(L, 1);   // "Today's message" sits beside the hero card (same 4-column slot Focus used to have)
  let i = 0;
  return `<div class="hm2">
    ${heroCard(now, today, tmr, i++)}${msg || focusCard(fs, i++)}
    ${p(L.alert, "c12", i++)}
    ${kpiCards(now, i)}
    ${(i += 4, "")}${window.UHNotes ? UHNotes.card(i++) : ""}${agendaCard(now, today, tmr, i++)}${upcomingCard(now, i++)}
    ${focusTrendCard(fs, i++)}${taskProgressCard(now, i++)}${attendanceCard(i++)}
    ${semCal(L, i++)}${msg ? focusCard(fs, i++) : ""}${p(L.now, "c4", i++)}</div>`;
};
BIND.home = () => {
  try { prevBind(); } catch (e) { console.error(e); }
  try { if (window.UHNotes) UHNotes.bind(); } catch (e) { console.error(e); }
  $$(".sx-hol").forEach(d => d.ontoggle = () => { S.ui.holOpen = d.open; });
  const redo = () => { render.force = true; render(); };
  $$("[data-cview]").forEach(b => b.onclick = () => {
    const v = b.dataset.cview; if (v === CV()) return; S.ui.calView = v; S.ui.cvFx = 1;
    if (v === "month") { const a = S.ui.calSel && parseD(S.ui.calSel); if (a) S.ui.calMonth = ymd(a).slice(0, 7); }
    redo();
  });
  $$("[data-cvn]").forEach(b => b.onclick = () => { const a = calAnchor(); a.setDate(a.getDate() + (CV() === "week" ? 7 : 1) * Number(b.dataset.cvn)); S.ui.calSel = ymd(a); S.ui.calMonth = ymd(a).slice(0, 7); redo(); });
  $$("[data-cvt]").forEach(b => b.onclick = () => { S.ui.calSel = null; S.ui.calMonth = null; redo(); });
  $$("[data-wday]").forEach(b => { const go = () => { S.ui.calSel = b.dataset.wday; S.ui.calView = "day"; S.ui.cvFx = 1; redo(); };
    b.onclick = go; b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
  $$("[data-dtab]").forEach(b => b.onclick = () => { S.ui.dayTab = b.dataset.dtab; render.force = true; render(); });
  $$("[data-upf]").forEach(b => b.onclick = () => { S.ui.upF = b.dataset.upf; $$("[data-upf]").forEach(x => x.classList.toggle("on", x === b)); const c = b.closest(".upcard"); if (c) c.dataset.uf = S.ui.upF; });
};

// ───────────── motion: one entrance per page change, count-up numbers, live clocks ─────────────
function countUp(root) {
  if (REDUCED) return;
  $$("[data-count]", root).forEach(el => { const to = Number(el.dataset.count) || 0; if (!to) return; const t0 = performance.now(), D = 900;
    const step = t => { const k = clamp((t - t0) / D, 0, 1), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); }; el.textContent = 0; requestAnimationFrame(step); });
}
let lastRoute = null, animT = 0;
const _render = render;
render = function () {
  const r = route(), enter = r !== lastRoute; lastRoute = r;
  _render.apply(this, arguments);
  const v = $("#view"); if (!v) return;
  if (enter) { v.classList.remove("settled"); v.classList.add("anim"); clearTimeout(animT); animT = setTimeout(() => v.classList.remove("anim", "settled"), 2000); countUp(v); }
  else if (v.classList.contains("anim")) v.classList.add("settled");   // re-render during the entrance: snap, don't replay
};
render.force = _render.force;
setInterval(() => {
  const now = Date.now();
  $$("[data-t]").forEach(el => { const t = cdText(Number(el.dataset.t) - now); if (el.textContent !== t) el.textContent = t; });
  $$("[data-due]").forEach(el => { const ms = Number(el.dataset.due) - now, t = ms > 0 ? "in " + cdText(ms) : "Now"; if (el.textContent !== t) el.textContent = t; });
  $$(".dayline").forEach(d => { const lo = Number(d.dataset.lo), span = Number(d.dataset.span), n = new Date(), h = n.getHours() + n.getMinutes() / 60, m = $(".dl-now", d); if (m) m.style.left = clamp((h - lo) / span * 100, 0, 100) + "%"; });
}, 20000);

document.querySelector('meta[name="theme-color"]').setAttribute("content", "#060913");
render.force = true; render();
})();

/* ═════════════════ v10.1 — Tasks & Materials redesign (loads last) ═════════════════
 * Re-builds the Tasks and Materials pages. Keeps every hook the older files bind to
 * (data-edit / data-done / data-focus / data-files / data-qm / #mq / #ms / #msub / #dzpage / #fab …) so
 * uploads, attachments, viewer, edit forms and sync keep working untouched. */
(() => {
"use strict";
const prevMatBind = BIND.materials;

// ───────────── shared ─────────────
const TK_COL = { exam: "#fb7185", viva: "#fb7185", assignment: "#fbbf24", report: "#fbbf24", tutorial: "#5aa2ff", quiz: "#5aa2ff",
  presentation: "#a78bfa", practical: "#22d3ee", lab: "#22d3ee", event: "#2fd39a", "work shops": "#2fd39a" };
const tkCol = t => TK_COL[norm(t)] || "#8b97b8";
const PRI = { High: 0, Medium: 1, Low: 2 };
const sameCode = (a, b) => String(a || "").trim().toUpperCase() === String(b || "").trim().toUpperCase();
const subjCodeOf = v => { v = String(v || "").trim(); if (!v) return ""; if (subjMap()[v.toUpperCase()]) return v;
  const f = rows("Subject").find(s => norm(s.SubjectName) === norm(v)); return f ? String(f.SubjectCode).trim() : v; };
const dt = x => x.k ? x.k.date.getTime() : 9e15;
const isOverX = (x, now) => !isDone(x.r.Status) && x.k && (x.k.hasTime ? x.k.date < now : dayDiff(now, x.k.date) < 0);
const redo = () => { render.force = true; render(); };

// ═════════════════ TASKS ═════════════════
const SORTS = {
  date: (a, b) => dt(a) - dt(b),
  priority: (a, b) => ((PRI[a.r.Priority] ?? 3) - (PRI[b.r.Priority] ?? 3)) || dt(a) - dt(b),
  subject: (a, b) => subjName(a.r.Subject).localeCompare(subjName(b.r.Subject)) || dt(a) - dt(b),
  name: (a, b) => String(a.r.Name || "").localeCompare(String(b.r.Name || ""))
};
const SORT_LBL = { date: "Due date", priority: "Priority", subject: "Subject", name: "Name (A–Z)" };
const TK_FILTERS = ["pending", "week", "overdue", "done", "all"];

function tkScope() {
  const u = S.ui; let list = rows("Main Table").filter(r => r.ID).map(r => ({ r, k: mainKey(r) }));
  if (u.taskType) list = list.filter(x => norm(x.r.Type) === norm(u.taskType));
  if (u.taskSem) list = list.filter(x => u.taskSem === "__none" ? !String(x.r.Semester || "").trim() : String(x.r.Semester || "").trim() === u.taskSem);
  if (u.taskQ) { const q = u.taskQ.toLowerCase(); list = list.filter(x => [x.r.Name, x.r.Subject, subjName(x.r.Subject), x.r.Note, x.r.Location].join(" ").toLowerCase().includes(q)); }
  return list;
}
function tkPass(x, f, now) {
  const done = isDone(x.r.Status);
  if (f === "pending") return !done;
  if (f === "week") { if (done || !x.k) return false; const n = dayDiff(now, x.k.date); return n >= 0 && n <= 7; }
  if (f === "overdue") return !!isOverX(x, now);
  if (f === "done") return done;
  return true;
}
function tkGroups(list, sort, now) {
  const G = [], add = (key, label, items, tone) => { if (items.length) G.push({ key, label, items, tone }); };
  const cmp = SORTS[sort] || SORTS.date;
  const pend = list.filter(x => !isDone(x.r.Status)).sort(cmp);
  const done = list.filter(x => isDone(x.r.Status)).sort((a, b) => sort === "date" ? dt(b) - dt(a) : cmp(a, b));
  if (sort !== "date") { add("flat", "Sorted by " + SORT_LBL[sort].toLowerCase(), pend.concat(done)); return G; }
  const n = x => x.k ? dayDiff(now, x.k.date) : null;
  const over = pend.filter(x => isOverX(x, now)), rest = pend.filter(x => !isOverX(x, now));
  add("over", "Overdue", over, "red");
  add("today", "Today", rest.filter(x => n(x) === 0), "acc");
  add("tmr", "Tomorrow", rest.filter(x => n(x) === 1));
  add("week", "This week", rest.filter(x => n(x) >= 2 && n(x) <= 7));
  add("later", "Later", rest.filter(x => n(x) > 7));
  add("nodate", "No date", rest.filter(x => x.k === null));
  const byM = {};
  done.forEach(x => { const k = x.k ? ymd(x.k.date).slice(0, 7) : "none"; (byM[k] = byM[k] || []).push(x); });
  Object.keys(byM).sort().reverse().forEach(k => add("d" + k, k === "none" ? "Finished · no date" : `Finished · ${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`, byM[k], "ok"));
  return G;
}
function tkCard(x, now, mc) {
  const { r, k } = x, id = esc(r.ID), done = isDone(r.Status), n = k ? dayDiff(now, k.date) : null, over = !!isOverX(x, now), col = tkCol(r.Type);
  const files = window.UniFiles ? UniFiles.filesFor(r.ID).length : 0, code = subjCodeOf(r.Subject), mats = code ? (mc[code.toUpperCase()] || 0) : 0;
  let due = "";
  if (!done && k) {
    const cls = over ? "red" : n <= 2 ? "org" : n <= 7 ? "grn" : "gry";
    const lbl = over ? (n < 0 ? `${-n}d overdue` : "Overdue") : n === 0 ? (k.hasTime ? "Today " + fmtT(k.time) : "Due today") : n === 1 ? "Tomorrow" : `in ${n} days`;
    due = `<span class="tk-due ${cls}">${esc(lbl)}</span>`;
  }
  const meta = [r.Subject && subjName(r.Subject), k && k.hasTime && fmtT(k.time), r.Location && "📍 " + r.Location].filter(Boolean).map(esc).join(" · ");
  const st = norm(r.Status), showSt = st && st !== "pending";
  const dateBlock = k ? `<b>${k.date.getDate()}</b><span>${MONTHS[k.date.getMonth()]}</span><em>${DAYS[k.date.getDay()].slice(0, 3)}</em>` : `<b>–</b><span>No date</span>`;
  return `<article class="tk ${done ? "done" : ""} ${over ? "over" : ""}" data-edit="${id}" tabindex="0" style="--k:${col}">
    <div class="tk-d">${dateBlock}</div>
    <div class="tk-b"><div class="tk-h"><span class="tk-t">${typeEmoji(r.Type)} ${esc(r.Name || r.Type)}</span>${r.Priority === "High" ? '<span class="pill bad">High</span>' : r.Priority ? `<span class="pill warn">${esc(r.Priority)}</span>` : ""}</div>
      ${meta ? `<div class="tk-m">${meta}</div>` : ""}
      <div class="tk-p"><span class="tk-type">${esc(r.Type || "Task")}</span>${r["Exam Type"] ? `<span class="pill">${esc(r["Exam Type"])}</span>` : ""}${showSt ? statusPill(r.Status) : ""}${due}</div>
      <div class="tk-a">${done ? `<button class="btn sm" data-reopen="${id}" title="Mark as pending">↺ Reopen</button>`
        : `<button class="btn sm ok" data-done="${id}" title="Mark done">✓ Done</button><button class="btn sm" data-focus="${id}" title="Start a focus session">▶ Focus</button>`}
        ${files ? `<button class="btn sm" data-files="${id}" title="Attached files">📎 ${files}</button>` : ""}${mats ? `<button class="btn sm" data-qm="${esc(code)}" title="Study materials">📚 ${mats}</button>` : ""}</div></div>
    ${thumbOf(r)}</article>`;
}
VIEWS.tasks = () => {
  const u = S.ui, now = new Date(), f = TK_FILTERS.includes(u.taskFilter) ? u.taskFilter : "pending", sort = SORTS[u.taskSort] ? u.taskSort : "date";
  const scope = tkScope(), cnt = {}; TK_FILTERS.forEach(k => cnt[k] = scope.filter(x => tkPass(x, k, now)).length);
  const mc = {}; rows("Study_Materials").forEach(r => { if (r.Material_ID && r.Subject_Code) { const c = String(r.Subject_Code).trim().toUpperCase(); mc[c] = (mc[c] || 0) + 1; } });
  const list = scope.filter(x => tkPass(x, f, now)), G = tkGroups(list, sort, now), LIM = 10, open = u.tkOpen || (u.tkOpen = {});
  const taskSems = [...new Set([...semesters(), ...rows("Main Table").map(r => String(r.Semester || "").trim()).filter(Boolean)])].sort();
  const tile = (k, l, c) => `<button type="button" class="tkk ${k === "overdue" ? "red" : k === "done" ? "ok" : ""} ${f === k ? "on" : ""}" data-tf="${k}"><span>${l}</span><b>${cnt[k]}</b></button>`;
  const pct = cnt.all ? Math.round(cnt.done / cnt.all * 100) : 0, any = rows("Main Table").some(r => r.ID);
  return `<div class="tkhead">${tile("pending", "Pending")}${tile("week", "Next 7 days")}${tile("overdue", "Overdue")}${tile("done", "Finished")}${tile("all", "All")}</div>
  ${cnt.all ? `<div class="tkprog"><div class="bar"><i style="width:${pct}%"></i></div><span>${cnt.done} of ${cnt.all} completed · ${pct}%</span></div>` : ""}
  <div class="tkbar"><div class="srch"><input type="search" id="tq" placeholder="Search tasks, subjects…" value="${esc(u.taskQ)}"></div>
    <select id="tsem"><option value="">All semesters</option>${taskSems.map(s => `<option value="${esc(s)}" ${u.taskSem === s ? "selected" : ""}>${esc(s)}</option>`).join("")}<option value="__none" ${u.taskSem === "__none" ? "selected" : ""}>No semester</option></select>
    <select id="tt"><option value="">All types</option>${TYPES.map(t => `<option ${u.taskType === t ? "selected" : ""}>${t}</option>`).join("")}</select>
    <select id="tsort" title="Sort by">${Object.entries(SORT_LBL).map(([k, l]) => `<option value="${k}" ${sort === k ? "selected" : ""}>Sort: ${l}</option>`).join("")}</select>
    <button type="button" class="btn pri" id="tknew">＋ New</button></div>
  ${G.length ? G.map(g => { const all = open[f + g.key];
    return `<section class="tkg"><div class="tkg-h ${g.tone || ""}">${esc(g.label)}<i>${g.items.length}</i></div>
      <div class="tkgrid">${(all ? g.items : g.items.slice(0, LIM)).map(x => tkCard(x, now, mc)).join("")}</div>
      ${g.items.length > LIM ? `<button type="button" class="btn sm tkmore" data-tkmore="${esc(f + g.key)}">${all ? "Show less" : "Show all " + g.items.length}</button>` : ""}</section>`; }).join("")
    : `<div class="empty2 tkempty"><div class="eic">${any ? "🔍" : "🗂"}</div><b>${any ? "No tasks match these filters" : "No tasks yet"}</b>
        <span>${any ? "Try another filter or clear the search." : "Add your first task, exam or assignment."}</span>
        ${any ? `<button type="button" class="btn sm" id="tkclear">Clear filters</button>` : `<button type="button" class="btn pri sm" id="tknew2">＋ Add task</button>`}</div>`}
  <button class="fab" id="fab" title="Add">＋</button>`;
};
BIND.tasks = () => {
  bindItemActions();
  $$("[data-tf]").forEach(b => b.onclick = () => { S.ui.taskFilter = b.dataset.tf; redo(); });
  $("#tt").onchange = e => { S.ui.taskType = e.target.value; redo(); };
  $("#tsem").onchange = e => { S.ui.taskSem = e.target.value; redo(); };
  $("#tsort").onchange = e => { S.ui.taskSort = e.target.value; redo(); };
  $("#tq").oninput = e => { S.ui.taskQ = e.target.value; clearTimeout(BIND._q); BIND._q = setTimeout(() => { redo(); const i = $("#tq"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); };
  $$("[data-tkmore]").forEach(b => b.onclick = () => { const o = S.ui.tkOpen || (S.ui.tkOpen = {}); o[b.dataset.tkmore] = !o[b.dataset.tkmore]; redo(); });
  $$("[data-reopen]").forEach(b => b.onclick = e => { e.stopPropagation(); upsert("Main Table", { ID: b.dataset.reopen, Status: "Pending" }); toast("Moved back to pending"); });
  $$(".tk").forEach(c => c.onkeydown = e => { if (e.key === "Enter" && e.target === c) c.click(); });
  const nw = () => openTaskForm();
  ["#fab", "#tknew", "#tknew2"].forEach(s => { const el = $(s); if (el) el.onclick = nw; });
  const cl = $("#tkclear"); if (cl) cl.onclick = () => { Object.assign(S.ui, { taskQ: "", taskType: "", taskSem: "", taskFilter: "pending" }); redo(); };
};

// ═════════════════ MATERIALS ═════════════════
const MEXT = {}; const reg = (c, l, list) => list.split(" ").forEach(e => MEXT[e] = [l, c]);
reg("#fb7185", "PDF", "pdf"); reg("#5aa2ff", "DOC", "doc docx odt rtf"); reg("#2fd39a", "XLS", "xls xlsx ods"); reg("#2fd39a", "CSV", "csv");
reg("#ff7a59", "PPT", "ppt pptx odp"); reg("#a78bfa", "IMG", "jpg jpeg png gif webp heic svg"); reg("#8b97b8", "ZIP", "zip rar 7z");
reg("#a8b3d0", "TXT", "txt md"); reg("#f472b6", "VID", "mp4 mkv mov avi webm"); reg("#f472b6", "AUD", "mp3 m4a wav");
reg("#22d3ee", "</>", "py java js c cpp html css sql ipynb json"); reg("#22d3ee", "PKT", "pkt");
function matMeta(r) {
  const m = String(r.Document_Title || "").match(/\.([a-z0-9]{1,5})$/i) || String(r.File || "").match(/\.([a-z0-9]{1,5})(?:[?#]|$)/i), ext = m ? m[1].toLowerCase() : "";
  if (ext && MEXT[ext]) return MEXT[ext];
  if (ext) return [ext.toUpperCase(), "#8b97b8"];
  return r.File ? ["FILE", "#8b97b8"] : [CAT_EMOJI[r.Category || "Other"] || "📄", "#6e7a9b"];
}
const MSORT = { new: "Newest first", old: "Oldest first", name: "Name (A–Z)" };
const mCmp = { new: (a, b) => String(b.Upload_Date).localeCompare(String(a.Upload_Date)), old: (a, b) => String(a.Upload_Date).localeCompare(String(b.Upload_Date)),
  name: (a, b) => String(a.Document_Title || "").localeCompare(String(b.Document_Title || "")) };
function mCard(r, mode) {
  const c = r.Category || "Other", [lab, col] = matMeta(r), id = driveId(r.File), mid = esc(r.Material_ID);
  const tid = window.UniFiles ? UniFiles.taskIdOf(r) : "", t = tid ? rows("Main Table").find(x => String(x.ID) === tid) : null;
  const d = r.Upload_Date ? parseD(r.Upload_Date) : null, sub = [r.Lecturer_Name, d && fmtD(d)].filter(Boolean).map(esc).join(" · ");
  return `<article class="mc" data-mat="${mid}" tabindex="0" style="--k:${col}">
    <div class="mc-badge" ${r.File ? "" : 'title="No file attached"'}>${esc(lab)}</div>
    <div class="mc-b"><div class="mc-t">${esc(r.Document_Title || "Untitled")}</div>
      <div class="mc-m"><span class="pill acc">${CAT_EMOJI[c] || "📄"} ${esc(c)}</span>${mode !== "subject" && r.Subject_Code ? `<span class="pill">${esc(r.Subject_Code)}</span>` : ""}${t ? `<span class="pill from-task">📎 ${esc(t.Name || t.Type)}</span>` : ""}</div>
      ${sub ? `<div class="mc-s">${sub}</div>` : ""}</div>
    <div class="mc-a">${r.File ? `<button type="button" class="btn sm pri" data-view="${mid}">Open</button>` : `<span class="tiny mc-nof">No file attached</span>`}
      ${id ? `<a class="btn sm" href="https://drive.google.com/uc?export=download&id=${esc(id)}" target="_blank" rel="noopener" title="Download" aria-label="Download">⬇</a>` : ""}
      <button type="button" class="btn sm" data-matedit="${mid}" title="Edit" aria-label="Edit">✎</button></div></article>`;
}
VIEWS.materials = () => {
  const u = S.ui, q = (u.matQ || "").toLowerCase(), mode = u.matView || "subject", layout = u.matLayout === "list" ? "list" : "grid", sort = mCmp[u.matSort] ? u.matSort : "new", now = new Date();
  const all = rows("Study_Materials").filter(r => r.Material_ID);
  const list = all.filter(r => (!u.matSem || r.Semester === u.matSem) && (!u.matCat || (r.Category || "Other") === u.matCat) && (!u.matSub || r.Subject_Code === u.matSub)
    && (!q || [r.Document_Title, r.Subject_Code, r["Subject Name"], r.Category, r.Lecturer_Name].join(" ").toLowerCase().includes(q))).sort(mCmp[sort]);
  const cnt = {}; all.forEach(r => { const c = r.Category || "Other"; cnt[c] = (cnt[c] || 0) + 1; });
  const subjects = new Set(all.map(r => r.Subject_Code).filter(Boolean)).size;
  const week = all.filter(r => { const d = parseD(r.Upload_Date); if (!d) return false; const n = dayDiff(d, now); return n >= 0 && n <= 7; }).length;
  const used = new Set(all.map(r => driveId(r.File) || r.File)), oldImgs = rows("Main Table").filter(r => r.ID && r.Image && !used.has(driveId(r.Image) || r.Image)).length;
  const groups = {};
  list.forEach(r => { const c = r.Category || "Other"; const g = mode === "category" ? `${CAT_EMOJI[c] || "📄"} ${c}` : mode === "list" ? "All files" : (r.Subject_Code ? `${r.Subject_Code} — ${subjName(r.Subject_Code)}` : "General"); (groups[g] = groups[g] || []).push(r); });
  const entries = Object.entries(groups).sort(), closed = u.matClosed || (u.matClosed = {}), opened = u.matOpen || (u.matOpen = {}), LIM = layout === "list" ? 12 : 9;
  const chip = (v, l, n) => `<button type="button" class="chip ${(u.matCat || "") === v ? "on" : ""}" data-mc="${esc(v)}">${l}${n != null ? ` <i>${n}</i>` : ""}</button>`;
  const vb = (v, l) => `<button type="button" class="chip ${mode === v ? "on" : ""}" data-mv="${v}">${l}</button>`;
  const st = (l, v, i) => `<div class="mst"><b>${v}</b><span>${l}</span></div>`;
  return `${oldImgs ? `<div class="notice row wrap"><span class="sp">${oldImgs} older task image${oldImgs === 1 ? " is" : "s are"} not listed here yet.</span><button class="btn sm pri" id="impimg">Add to Materials</button></div>` : ""}
  <div class="mstats">${st("Files", all.length)}${st("Subjects", subjects)}${st("Categories", Object.keys(cnt).length)}${st("Added this week", week)}</div>
  <div class="dz page mdz" id="dzpage"><span class="mdz-i">📥</span><span><b>Upload files</b> <span class="tiny">drag &amp; drop several at once or tap · any format · up to 12 MB each</span></span></div>
  <div class="mbar"><div class="srch"><input type="search" id="mq" placeholder="Search materials…" value="${esc(u.matQ || "")}"></div>
    <select id="msub"><option value="">All subjects</option>${subjOptions().map(([c, l]) => `<option value="${esc(c)}" ${u.matSub === c ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <select id="ms"><option value="">All semesters</option>${semesters().map(s => `<option ${u.matSem === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
    <select id="msort" title="Sort by">${Object.entries(MSORT).map(([k, l]) => `<option value="${k}" ${sort === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <div class="seg2 mlay" role="group" aria-label="Layout"><button type="button" data-mlayout="grid" class="${layout === "grid" ? "on" : ""}" title="Cards" aria-label="Cards">▦</button><button type="button" data-mlayout="list" class="${layout === "list" ? "on" : ""}" title="Compact list" aria-label="List">☰</button></div></div>
  <div class="chips mchips">${chip("", "All", all.length)}${matCats().map(c => chip(c, `${CAT_EMOJI[c] || "📄"} ${esc(c)}`, cnt[c] || 0)).join("")}</div>
  <div class="chips mchips"><span class="tiny" style="align-self:center">Group by</span>${vb("subject", "Subject")}${vb("category", "Category")}${vb("list", "Flat list")}<span class="sp"></span><span class="tiny" style="align-self:center">${list.length} file${list.length === 1 ? "" : "s"}</span></div>
  ${entries.length ? entries.map(([g, l]) => { const shut = !!closed[g], more = !!opened["m" + g], single = mode === "list" && entries.length === 1;
    return `<section class="msec">${single ? "" : `<button type="button" class="msec-h ${shut ? "shut" : ""}" data-mcol="${esc(g)}" aria-expanded="${!shut}"><span class="chev">▾</span><span class="msec-n">${esc(g)}</span><i>${l.length}</i></button>`}
      <div class="${layout === "list" ? "mlist" : "mgrid"}" ${shut ? "hidden" : ""}>${(more ? l : l.slice(0, LIM)).map(r => mCard(r, mode)).join("")}${l.length > LIM ? `<button type="button" class="btn sm tkmore" data-mmore="${esc(g)}">${more ? "Show less" : "Show all " + l.length}</button>` : ""}</div></section>`; }).join("")
    : `<div class="empty2 tkempty"><div class="eic">📚</div><b>${all.length ? "No files match these filters" : "No study materials yet"}</b><span>${all.length ? "Try a different subject, category or search." : "Drop a file above to add your first one."}</span></div>`}
  <button class="fab" id="fab" title="Add material">＋</button>
  <button type="button" id="matup" hidden aria-hidden="true" tabindex="-1"></button><button type="button" id="matlink" hidden aria-hidden="true" tabindex="-1"></button>`;
};
BIND.materials = () => {
  prevMatBind();
  $("#msort").onchange = e => { S.ui.matSort = e.target.value; redo(); };
  $$("[data-mlayout]").forEach(b => b.onclick = () => { S.ui.matLayout = b.dataset.mlayout; redo(); });
  $$("[data-mcol]").forEach(b => b.onclick = () => { const g = b.dataset.mcol, c = S.ui.matClosed || (S.ui.matClosed = {}); c[g] = !c[g];
    b.classList.toggle("shut", c[g]); b.setAttribute("aria-expanded", String(!c[g])); const body = b.nextElementSibling; if (body) body.hidden = c[g]; });
  $$("[data-mmore]").forEach(b => b.onclick = () => { const o = S.ui.matOpen || (S.ui.matOpen = {}); o["m" + b.dataset.mmore] = !o["m" + b.dataset.mmore]; redo(); });
  $$(".mc").forEach(c => c.onkeydown = e => { if (e.key === "Enter" && e.target === c) c.click(); });
};

// one-time clean-up: hide the old "UI bind materials" error entries from the Sync log (the cause is fixed above)
try { const l = load(K.log, []), c = l.filter(x => !/UI bind materials: Cannot set properties of null/.test(String(x))); if (c.length !== l.length) save(K.log, c); } catch (e) { }

render.force = true; render();
})();
