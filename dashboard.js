/* UniHelp v10 — "Midnight Atlas" dashboard layer (loads after unihelp.js).
 * • Replaces the Home page with one clean dashboard where every number appears exactly once.
 * • Modern SVG charts (rings, gradient bars, area lines, donut, day strip) that also upgrade Analytics / Attendance charts.
 * • One orchestrated entrance per page change, count-up numbers, live countdowns. Respects "reduce motion".
 * Nothing here touches sync, Pomodoro, PIN lock or Telegram logic. */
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
function kpiCards(now, i0) {
  const open = [], per = Array(7).fill(0); let over = 0, week = 0, exam = null;
  rows("Main Table").forEach(r => { if (!r.ID || isDone(r.Status)) return; open.push(r); const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date);
    if (n < 0) over++; else if (n <= 6) { per[n]++; week++; }
    if (n >= 0 && isExamType(r.Type) && (!exam || n < exam.n)) exam = { n, r }; });
  const fs = focusStats(), sl = sleepList(), last = sl[sl.length - 1], goal = sleepGoal(), sl7 = sl.slice(-7), avg = sl7.length ? sl7.reduce((a, x) => a + x.h, 0) / sl7.length : null;
  const K = (cls, href, icon, col, label, val, small, sub, extra = "") => `<a class="card kpi2 c3 ${cls}" href="${href}" style="--i:${i0++};--t:${col}"><div class="kl"><span class="kico">${icon}</span>${label}</div><div class="kv">${val}${small ? `<small>${small}</small>` : ""}</div><div class="ks">${sub}</div>${extra}</a>`;
  return [
    K(over ? "warnk" : "", "#tasks", "✅", "var(--acc)", "Open tasks", `<span data-count="${open.length}">${open.length}</span>`, "", `${week} due this week${over ? ` · <b class="neg">${over} overdue</b>` : ""}`, spark(per, { color: "#5aa2ff" })),
    K(exam && exam.n <= 3 ? "crit" : "", "#schedule", "📝", "var(--bad)", "Next exam", exam ? (exam.n === 0 ? "Today" : `<span data-count="${exam.n}">${exam.n}</span>`) : "—", exam && exam.n ? (exam.n === 1 ? "day" : "days") : "", exam ? esc(exam.r.Name || subjName(exam.r.Subject)) : "No exams scheduled"),
    K("", "#focus", "🔥", "var(--tomato)", "Focus streak", `<span data-count="${fs.streak}">${fs.streak}</span>`, fs.streak === 1 ? "day" : "days", `${(fs.weekMin / 60).toFixed(1)} h in the last 7 days`),
    K(last && last.h < goal - 1 ? "warnk" : "", "#sleep", "😴", "var(--vio)", "Sleep", last ? fmtH(last.h) : "—", "", last ? `Goal ${goal} h${avg !== null ? " · avg " + avg.toFixed(1) + " h" : ""}` : "Log last night", sl7.length > 1 ? spark(sl7.map(x => x.h), { color: "#a78bfa" }) : "")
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

VIEWS.home = () => {
  const now = new Date(), today = agenda(now), tmr = agenda(new Date(now.getTime() + 864e5)), fs = focusStats(), L = legacy(), p = L.prep || (() => "");
  let i = 0;
  return `<div class="hm2">
    ${heroCard(now, today, tmr, i++)}${focusCard(fs, i++)}
    ${p(L.alert, "c12", i++)}
    ${kpiCards(now, i)}
    ${(i += 4, "")}${agendaCard(now, today, tmr, i++)}${upcomingCard(now, i++)}
    ${focusTrendCard(fs, i++)}${taskProgressCard(now, i++)}${attendanceCard(i++)}
    ${p(L.phase, "c4", i++)}${p(L.now, "c4", i++)}${p(L.ai, "c4", i++)}
    ${p(L.cal, "c12", i++)}</div>`;
};
BIND.home = () => {
  try { prevBind(); } catch (e) { console.error(e); }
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
