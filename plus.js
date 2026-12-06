/* UniHelp v7 add-on (loads after ai.js) — nothing in the older files is rewritten.
 *  1) ⚠️ Smart clash & overload alert (Home, Schedule week + calendar)
 *  2) 🎓 Attendance "Can skip X more" — combined + Lecture + Practical (Home + Attendance page)
 *  3) 🏵 Garden milestones: rare plants (7-day focus streaks) + garden stats
 *  4) 📚 One-click Study_Materials shortcut on lectures / tasks (matches Subject Code)
 *  5) ⌄ "See more" button on every long list
 *  6) 😴 Sleep tracker · 📵 Focus distraction log · ⏳ Deadline countdown widget · 🧠 Academic stress indicator
 *  7) ⏱ Study capacity calculator · 🧩 Pomodoro task list (add another task) · 🎯 What should I study now?
 * Local-only data (this device): uh_plus. */
(() => {
"use strict";

// ═════════ storage — everything syncs through the Google Sheet (works on every device) ═════════
const PK = "uh_plus";
const P = Object.assign({ sleep: [], dist: [], pq: [], cur: "", auto: false, set: {}, planL: [], breakL: [], mig: 0, ns: {}, ntf: {} }, load(PK, {}) || {});
["sleep", "dist", "pq", "planL", "breakL"].forEach(k => { if (!Array.isArray(P[k])) P[k] = []; });
P.set = Object.assign({ sleepH: 8, freeH: 3, wake: "06:00" }, P.set || {});
P.ns = Object.assign({ on: true, classes: true, deadlines: true, bedtime: true, daily: true, phase: true }, P.ns || {});
Object.assign(ID_FIELD, { Sleep: "ID", Distraction: "ID", PomoQueue: "ID", PlusSettings: "ID", "Semester Plan": "ID", "Break Weeks": "ID" });
const serverReady = () => !!(S.data.PlusSettings && S.data.PlusSettings.headers && S.data.PlusSettings.headers.length);   // true once the v5 Apps Script is deployed
const ymdhms = t => { const d = new Date(t); return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const sleepRow = x => ({ ID: "sl_" + x.d, Date: x.d, "Bed Time": x.bed, "Wake Time": x.wake, Hours: Math.round(x.h * 100) / 100, Quality: x.q || 3 });
const fromSleep = r => ({ d: String(r.Date).slice(0, 10), bed: String(r["Bed Time"] || "").slice(0, 5), wake: String(r["Wake Time"] || "").slice(0, 5), h: Number(r.Hours) || 0, q: Number(r.Quality) || 3 });
const distRow = x => { if (!x.id) x.id = "d" + x.t.toString(36) + Math.random().toString(36).slice(2, 5); return { ID: x.id, "Logged At": ymdhms(x.t), Date: ymd(new Date(x.t)), Type: DT[x.k] ? DT[x.k][1] : "Other", Task: x.task || "" }; };
const fromDist = r => ({ id: r.ID, t: new Date(String(r["Logged At"]).replace(" ", "T")).getTime() || 0, k: Math.max(0, DT.findIndex(d => d[1] === r.Type)), task: r.Task || "" });
const pqRow = x => { if (!x.s) x.s = Date.now(); return { ID: x.u, "Task ID": x.id || "", Name: x.name || "", Sessions: x.n || 0, Sort: x.s }; };
const fromPq = r => ({ u: r.ID, id: String(r["Task ID"] || "") || undefined, name: r.Name || "", n: Number(r.Sessions) || 0, s: Number(r.Sort) || 0 });
const setRow = () => ({ ID: "1", "Sleep Hours": P.set.sleepH, "Free Hours": P.set.freeH, "Wake Time": P.set.wake, "Auto Next": P.auto ? 1 : 0 });
function pushDiff(sheet, want) {
  const have = rows(sheet), hm = new Map(have.map(r => [String(r.ID), r])), wm = new Set(want.map(r => String(r.ID)));
  want.forEach(w => { const h0 = hm.get(String(w.ID)); if (!h0 || Object.keys(w).some(k => String(h0[k] ?? "") !== String(w[k] ?? ""))) upsert(sheet, w); });
  have.forEach(h0 => { if (!wm.has(String(h0.ID))) del(sheet, h0.ID); });
}
function saveP() {
  save(PK, P);
  if (!serverReady() || P.syncing) return;
  P.syncing = true;
  try { pushDiff("Sleep", P.sleep.map(sleepRow)); pushDiff("Distraction", P.dist.slice(-1000).map(distRow)); pushDiff("PomoQueue", P.pq.map(pqRow)); pushDiff("PlusSettings", [setRow()]); }
  finally { P.syncing = false; }
}
function hydrate() {            // sheet → memory (runs before every render)
  if (!serverReady() || P.syncing) return;
  if (!P.mig) { P.mig = 1; P.planL.forEach(r => upsert("Semester Plan", r)); P.breakL.forEach(r => upsert("Break Weeks", r)); P.planL = []; P.breakL = []; saveP(); return; }   // first time: push what this device already had
  P.sleep = rows("Sleep").map(fromSleep);
  P.dist = rows("Distraction").map(fromDist).sort((a, b) => a.t - b.t).slice(-1000);
  P.pq = rows("PomoQueue").map(fromPq).sort((a, b) => a.s - b.s);
  const st = rows("PlusSettings")[0];
  if (st) { const n = (v, d) => { const x = parseFloat(v); return isNaN(x) ? d : x; }; P.set.sleepH = n(st["Sleep Hours"], 8); P.set.freeH = n(st["Free Hours"], 3); P.set.wake = String(st["Wake Time"] || "06:00").slice(0, 5); P.auto = String(st["Auto Next"]) === "1"; }
  save(PK, P);
}
const redraw = () => { render.force = true; render(); };

// ═════════ helpers ═════════
const kindOf = r => /pract|lab/i.test(String((r && r.Type) || "")) ? "P" : "L";
const sameCode = (a, b) => String(a || "").trim().toUpperCase() === String(b || "").trim().toUpperCase();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const fmtHm = h => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? " " + (m % 60) + "m" : ""}` : `${m}m`; };
const hourLbl = h => `${fmtT(pad(h) + ":00")} – ${fmtT(pad((h + 1) % 24) + ":00")}`;
const subjCode = v => { v = String(v || "").trim(); if (!v) return ""; if (subjMap()[v.toUpperCase()]) return v;
  const f = rows("Subject").find(s => norm(s.SubjectName) === norm(v)); return f ? String(f.SubjectCode).trim() : v; };
const matsFor = code => code ? rows("Study_Materials").filter(r => r.Material_ID && sameCode(r.Subject_Code, code)) : [];
const startOfDay = (off = 0) => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + off); };
const argmax = arr => { let bi = -1, bv = 0; arr.forEach((v, i) => { if (v > bv) { bv = v; bi = i; } }); return bi; };

// time span of a timed agenda item, in ms: [start, end]
function ivOf(a) {
  if (!a || a.noTime) return null;
  if ((a.kind === "lec" || a.kind === "extra") && !(a.row && a.row["Start Time"])) return null;
  const s = a.t.getTime();
  if (a.kind === "lec" || a.kind === "extra") { let e = a.end ? withTime(a.t, a.end).getTime() : s + 36e5; if (!(e > s)) e = s + 36e5; return [s, e]; }
  if (a.kind === "exam") return [s, s + 72e5];
  return null;
}
function mergedMs(iv) {
  iv = iv.slice().sort((a, b) => a[0] - b[0]); let tot = 0, cs = null, ce = null;
  iv.forEach(([s, e]) => { if (cs === null) { cs = s; ce = e; } else if (s <= ce) ce = Math.max(ce, e); else { tot += ce - cs; cs = s; ce = e; } });
  return cs === null ? tot : tot + ce - cs;
}

// ═════════ 1. SMART CLASH & OVERLOAD ═════════
function dayInfo(date) {
  const it = agenda(date);
  const lec = it.filter(a => a.kind === "lec" || a.kind === "extra"), ex = it.filter(a => a.kind === "exam"), tk = it.filter(a => a.kind === "task");
  const extra = lec.filter(a => a.kind === "extra").length, non = ex.length + tk.length, items = lec.length + non;
  const iv = it.map(a => ({ a, v: ivOf(a) })).filter(x => x.v).sort((x, y) => x.v[0] - y.v[0]), clash = [];
  for (let i = 0; i < iv.length; i++) for (let j = i + 1; j < iv.length && iv[j].v[0] < iv[i].v[1]; j++) clash.push([iv[i].a, iv[j].a]);
  const pts = lec.length + ex.length * 4 + tk.length * 2 + extra * .5;
  let level = 0;
  if (non >= 2 || (non >= 1 && lec.length >= 2) || lec.length >= 5 || (extra >= 1 && non >= 1) || (extra >= 1 && lec.length >= 4)) level = 1;
  if (pts >= 9 || (ex.length >= 1 && non + lec.length >= 4)) level = 2;
  const detail = [lec.length && plural(lec.length, "lecture") + (extra ? ` (${extra} extra)` : ""), ex.length && plural(ex.length, "exam"), tk.length && plural(tk.length, "deadline")].filter(Boolean).join(" · ");
  return { items, level, clash, detail, lec, ex, tk };
}
const badge = inf => inf.level === 2 ? `<span class="pill bad bz">🔥 Overloaded — ${inf.items} items due</span>` : inf.level === 1 ? `<span class="pill warn bz">⚠️ Busy day — ${inf.items} items due</span>` : "";
const clashBadge = inf => inf.clash.length ? `<span class="pill bad bz">⛔ ${plural(inf.clash.length, "clash")}</span>` : "";
const clashLines = inf => inf.clash.map(([a, b]) => `<div class="clashline">⛔ ${esc(a.title)} (${esc(fmtT(hm(a.t)))}) overlaps ${esc(b.title)} (${esc(fmtT(hm(b.t)))})</div>`).join("");

function alertCard() {
  const list = [];
  for (let i = 0; i < 7; i++) { const d = startOfDay(i), inf = dayInfo(d); if (inf.level || inf.clash.length) list.push({ i, d, inf }); }
  if (!list.length) return "";
  const heavy = list.some(x => x.inf.level === 2 || x.inf.clash.length);
  return `<div class="card alertcard ${heavy ? "heavy" : ""}" style="margin-top:16px"><h3>🚨 Busy days ahead<span class="sp"></span><span class="tiny">next 7 days</span></h3>${list.map(({ i, d, inf }) =>
    `<div class="item"><div class="em">${inf.level === 2 ? "🔥" : inf.level === 1 ? "⚠️" : "⛔"}</div><div class="bd"><div class="tt">${esc(rel(i))} · ${esc(fmtD(d))}</div>
    <div class="mt">${esc(inf.detail)}</div>${clashLines(inf)}</div><div class="acts">${badge(inf)}</div></div>`).join("")}</div>`;
}

// ═════════ 2. ATTENDANCE — "Can skip X more" ═════════
function attSplit(sem) {
  const o = { all: { p: 0, t: 0 }, L: { p: 0, t: 0 }, P: { p: 0, t: 0 }, subj: {} };
  rows("Attendance").forEach(r => {
    if (sem && String(r.Semester || "").trim() !== sem) return;
    const c = String(r["Subject Code"] || "").trim(); if (!c) return;
    const s = norm(r.Status); if (s.includes("cancel")) return;
    const k = kindOf(r), ok = (s.includes("attend") && !s.includes("not")) || s.includes("present");
    const x = o.subj[c] = o.subj[c] || { all: { p: 0, t: 0 }, L: { p: 0, t: 0 }, P: { p: 0, t: 0 } };
    [x.all, x[k], o.all, o[k]].forEach(b => { b.t++; if (ok) b.p++; });
  });
  return o;
}
const pctOf = b => b.t ? b.p / b.t * 100 : null;
const canSkip = b => b.t ? Math.max(0, Math.floor(b.p / .8 - b.t + 1e-9)) : null;
const needRow = b => b.t && pctOf(b) < 80 ? Math.ceil((.8 * b.t - b.p) / .2 - 1e-9) : 0;
const skipPill = b => !b.t ? `<span class="pill">no data</span>` : needRow(b) ? `<span class="pill bad">Attend ${needRow(b)} in a row</span>`
  : canSkip(b) === 0 ? `<span class="pill warn">Can't skip any</span>` : `<span class="pill ok">Can skip ${canSkip(b)} more</span>`;
const pcol = p => p == null ? "var(--tx3)" : p < 80 ? "var(--bad)" : p < 90 ? "var(--warn)" : "var(--ok)";
function rateMap(sem, pl) {      // lectures per lecture-week, per subject+type (weekly timetable first, else learned from your attendance records)
  const o = {}, elapsed = Math.max(1, pl ? pl.weeks - remWeeks(pl) : (semWeek() || 1));
  const tt = rows("Timetable").filter(r => !sem || !r.Semester || String(r.Semester).trim() === sem);
  if (tt.length) tt.forEach(r => { const k = String(r["Subject Code"] || "").trim().toUpperCase() + "|" + kindOf(r); o[k] = (o[k] || 0) + 1; });
  else { rows("Attendance").forEach(r => { if ((sem && String(r.Semester || "").trim() !== sem) || norm(r.Status).includes("cancel")) return; const c = String(r["Subject Code"] || "").trim().toUpperCase(); if (c) { const k = c + "|" + kindOf(r); o[k] = (o[k] || 0) + 1; } }); Object.keys(o).forEach(k => { o[k] /= elapsed; }); }
  return o;
}
function futureExtra(sem) {
  const o = {}, t = sod(new Date()).getTime();
  rows("ExtraLec").forEach(r => { if (sem && r.Semester && String(r.Semester).trim() !== sem) return; const d = parseD(r.Day); if (!d || d.getTime() <= t) return; const k = String(r["Subject Code"] || "").trim().toUpperCase() + "|" + kindOf(r); o[k] = (o[k] || 0) + 1; });
  return o;
}
const projPill = (b, f) => {
  if (!b.t && !f) return `<span class="pill">no data</span>`;
  const tot = b.t + f, skip = Math.floor(tot * .2 + 1e-9) - (b.t - b.p), mx = tot ? (b.p + f) / tot * 100 : 0;
  if (!f) return pctOf(b) >= 80 ? `<span class="pill ok">Final ≥ 80% ✓</span>` : `<span class="pill bad">Final ${pctOf(b).toFixed(0)}% — below 80%</span>`;
  if (skip < 0) return `<span class="pill bad">Can't reach 80% (max ${mx.toFixed(0)}%)</span>`;
  if (skip === 0) return `<span class="pill warn">Attend all ~${f} left</span>`;
  return `<span class="pill ok">Can skip ${Math.min(skip, f)} of ~${f} left</span>`;
};
function skipCard(sem) {
  const A = attSplit(sem);
  if (!A.all.t) return "";
  const pl = semPlan(sem), rw = pl ? remWeeks(pl) : 0, rt = rateMap(sem, pl), ex = futureExtra(sem), fut = k => Math.round((rt[k] || 0) * rw) + (ex[k] || 0);
  const F = c => ({ L: fut(c.toUpperCase() + "|L"), P: fut(c.toUpperCase() + "|P") });
  let fL = 0, fP = 0; Object.keys(A.subj).forEach(c => { const f = F(c); fL += f.L; fP += f.P; });
  const ph = pl ? phaseOn(pl) : null;
  const line = (lbl, b, f) => `<div class="skiprow"><span>${lbl}</span><span class="sp"></span><b style="color:${pcol(pctOf(b))}">${b.t ? pctOf(b).toFixed(0) + "%" : "—"}</b>${projPill(b, f)}</div>`;
  const subs = Object.keys(A.subj).sort((a, b) => (pctOf(A.subj[a].all) ?? 101) - (pctOf(A.subj[b].all) ?? 101));
  return `<div class="card"><h3>🎓 Can I skip? · 80% target</h3>
    <div class="tiny" style="margin-bottom:6px">${pl ? `${ph.em} ${esc(ph.name)}${ph.week ? ` · lecture week ${ph.week}/${pl.weeks}` : ""} · ≈ ${rw < .05 ? "no" : rw.toFixed(1)} lecture weeks left` : "Set your semester dates to predict the rest of the semester"} ·
      <label>weeks <input type="number" id="swk" min="4" max="24" value="${pl ? pl.weeks : 14}" style="width:56px;padding:2px 6px"></label> <a href="#semcal">📆 edit</a></div>
    ${line("📊 Combined", A.all, fL + fP)}${A.L.t ? line("📘 Lectures", A.L, fL) : ""}${A.P.t ? line("🔬 Practicals", A.P, fP) : ""}
    ${subs.map(c => { const x = A.subj[c], f = F(c);
      return `<div class="item"><div class="bd"><div class="row"><div class="tt sp">${esc(subjName(c))}</div><b style="color:${pcol(pctOf(x.all))}">${x.all.t ? pctOf(x.all).toFixed(0) + "%" : "—"}</b></div>
      <div class="bar" style="margin:6px 0 4px"><i style="width:${pctOf(x.all) ?? 0}%;background:${pcol(pctOf(x.all))}"></i></div><div class="mt">${projPill(x.all, f.L + f.P)}</div>
      ${x.L.t && x.P.t ? `<div class="subline"><span>📘 ${pctOf(x.L).toFixed(0)}% · ${projPill(x.L, f.L).replace(/<[^>]+>/g, "")}</span><span>🔬 ${pctOf(x.P).toFixed(0)}% · ${projPill(x.P, f.P).replace(/<[^>]+>/g, "")}</span></div>` : ""}</div></div>`; }).join("")}
    <div class="tiny" style="margin-top:8px">Prediction = lectures so far + (lectures per week × lecture weeks left, breaks excluded) + extra lectures already booked. “Can skip” keeps you ≥ 80% at the end of the semester.</div></div>`;
}

// ═════════ 3. GARDEN MILESTONES ═════════
const RARE = ["🌺", "🪷", "🏵️", "🌻", "💐"];
function gardenStats() {
  const list = rows("Pomodoro").filter(r => norm(r.Type) === "focus"), byDay = {}, byHour = Array(24).fill(0), byWd = Array(7).fill(0);
  list.forEach(r => { const d = String(r.Date || "").slice(0, 10), m = Number(r.Minutes) || 0; if (!d || !m) return; byDay[d] = (byDay[d] || 0) + m;
    const h = parseInt(String(r["Start Time"] || "").slice(0, 2), 10); if (h >= 0 && h < 24) byHour[h] += m;
    const dt = parseD(d); if (dt) byWd[dt.getDay()] += m; });
  const days = Object.keys(byDay).sort(), runs = []; let run = 0, prev = null;
  days.forEach(d => { const c = parseD(d); if (prev && dayDiff(prev, c) === 1) run++; else { if (run) runs.push(run); run = 1; } prev = c; });
  if (run) runs.push(run);
  const rare = runs.reduce((a, l) => a + Math.floor(l / 7), 0), bd = days.reduce((b, d) => !b || byDay[d] > byDay[b] ? d : b, null);
  return { rare, longest: runs.length ? Math.max(...runs) : 0, bestDay: bd, bestMin: bd ? byDay[bd] : 0, favHour: argmax(byHour), bestWd: argmax(byWd), total: days.length };
}
function milestoneCard() {
  const g = gardenStats(), fs = focusStats(), cur = fs.streak, r7 = cur % 7, got = cur > 0 && r7 === 0;
  const prog = got ? 7 : r7, rare = Array.from({ length: g.rare }, (_, i) => `<span title="Rare plant #${i + 1} — a 7-day focus streak">${RARE[i % RARE.length]}</span>`).join("");
  return `<div class="card gardencard"><h3>🏵 Garden milestones<span class="sp"></span><span class="tiny">${g.rare} rare</span></h3>
    <div class="rare">${rare || `<span class="lk">🌺</span>`}${g.rare ? "" : `<span class="tiny" style="align-self:center;filter:none;margin-left:4px">Focus 7 days in a row to grow a rare plant</span>`}</div>
    <div class="bar"><i style="width:${prog / 7 * 100}%;background:linear-gradient(90deg,#f472b6,#fb7185)"></i></div>
    <div class="tiny" style="margin-top:5px">${got ? "🎉 Streak " + cur + " days — rare plant earned! 7 more days for the next one" : cur ? `🔥 Streak ${cur} day${cur === 1 ? "" : "s"} · ${7 - r7} more day${7 - r7 === 1 ? "" : "s"} → ${RARE[g.rare % RARE.length]} rare plant` : "Focus today to start a new streak"}</div>
    <div class="gstats"><div><span>🔥 Longest streak</span><b>${g.longest ? g.longest + " day" + (g.longest === 1 ? "" : "s") : "—"}</b></div>
      <div><span>📅 Longest focus day</span><b>${g.bestDay ? fmtHm(g.bestMin / 60) + " · " + esc(fmtD(parseD(g.bestDay))) : "—"}</b></div>
      <div><span>⏰ Favourite study hour</span><b>${g.favHour >= 0 ? hourLbl(g.favHour) : "—"}</b></div>
      <div><span>🗓 Best weekday</span><b>${g.bestWd >= 0 ? DAYS[g.bestWd] : "—"}</b></div></div></div>`;
}

// ═════════ 4. STUDY MATERIALS QUICK LINK ═════════
const qmBtn = code => { const n = matsFor(code).length; return n ? `<button class="btn sm qm" data-qm="${esc(code)}" title="Open study materials for ${esc(code)}">📚 ${n}</button>` : ""; };
function openMats(code) {
  const list = matsFor(code).sort((a, b) => String(b.Upload_Date).localeCompare(String(a.Upload_Date)));
  if (!list.length) { toast("No study materials for " + code + " yet"); return; }
  if (list.length === 1 && list[0].File) { openViewer(list[0]); return; }
  const sh = $("#sheet"); sh.classList.remove("wide");
  sh.innerHTML = `<div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1;min-width:0;overflow-wrap:anywhere">📚 ${esc(code)} — ${esc(subjName(code))}</h2><button class="btn sm" id="qmclose">✕</button></div>
    ${list.map(r => { const c = r.Category || "Other";
      return `<div class="item"><div class="em">${CAT_EMOJI[c] || "📄"}</div><div class="bd"><div class="tt">${esc(r.Document_Title)}</div><div class="mt"><span class="pill acc">${esc(c)}</span> ${r.Upload_Date ? esc(fmtD(parseD(r.Upload_Date))) : ""}</div></div>
      <div class="acts">${r.File ? `<button class="btn sm" data-qmopen="${esc(r.Material_ID)}">👁 Open</button>` : ""}</div></div>`; }).join("")}
    <div class="row" style="margin-top:12px"><button class="btn" id="qmall">All ${esc(code)} files in Materials →</button></div>`;
  $("#modal").classList.add("on");
  $("#qmclose").onclick = closeModal;
  $$("[data-qmopen]", sh).forEach(b => b.onclick = () => { const r = rows("Study_Materials").find(x => x.Material_ID === b.dataset.qmopen); if (r) openViewer(r); });
  $("#qmall").onclick = () => { S.ui.matSub = code; S.ui.matCat = ""; closeModal(); location.hash = "#materials"; render.force = true; render(); };
}
// lecture / extra-lecture rows in agenda lists get the 📚 button
const _ir = itemRow;
itemRow = (a, o) => {
  const h = _ir(a, o);
  if (!a || (a.kind !== "lec" && a.kind !== "extra") || !a.row) return h;
  const b = qmBtn(String(a.row["Subject Code"] || "").trim()); if (!b) return h;
  return h.replace(/<\/div>\s*$/, () => `<div class="acts">${b}</div></div>`);
};
function injectMats(view) {
  $$(".slot[data-tt]", view).forEach(el => { if (el.querySelector("[data-qm]")) return; const r = rows("Timetable").find(x => x.ID === el.dataset.tt); if (r) el.insertAdjacentHTML("beforeend", qmBtn(String(r["Subject Code"] || "").trim())); });
  $$(".item[data-ex]", view).forEach(el => { if (el.querySelector("[data-qm]")) return; const r = rows("ExtraLec").find(x => x.ID === el.dataset.ex); const b = r && qmBtn(String(r["Subject Code"] || "").trim());
    if (b) el.insertAdjacentHTML("beforeend", `<div class="acts">${b}</div>`); });
  $$(".item", view).forEach(el => {
    if (el.querySelector("[data-qm]")) return;
    const idEl = el.dataset.edit ? el : el.querySelector("[data-focus],[data-done]"), id = el.dataset.edit || el.dataset.pick || (idEl && (idEl.dataset.focus || idEl.dataset.done)); if (!id) return;
    const r = rows("Main Table").find(x => x.ID === id); if (!r) return;
    const b = qmBtn(subjCode(r.Subject)); if (!b) return;
    const acts = el.querySelector(".acts"); if (acts) acts.insertAdjacentHTML("afterbegin", b); else el.insertAdjacentHTML("beforeend", `<div class="acts">${b}</div>`);
  });
}

// ═════════ 5. SEE MORE ═════════
S.ui.more = S.ui.more || {};
function applyMore(view) {
  const r = route(), lim = r === "tasks" ? 12 : 6;
  $$(".card", view).forEach((card, ci) => {
    const items = [...card.children].filter(c => c.classList && c.classList.contains("item"));
    if (items.length <= lim + 1) return;
    const h = card.querySelector("h3"), key = r + ":" + (h ? h.textContent.replace(/[\d()·]+/g, "").trim().slice(0, 40) : "list" + ci);
    const hidden = items.slice(lim), btn = document.createElement("button");
    btn.className = "btn sm seemore"; btn.type = "button";
    const set = open => { hidden.forEach(i => i.classList.toggle("xhide", !open)); btn.textContent = open ? "⌃ Show less" : `⌄ See more (${hidden.length})`; };
    set(!!S.ui.more[key]);
    btn.onclick = e => { e.stopPropagation(); S.ui.more[key] = !S.ui.more[key]; set(S.ui.more[key]); };
    items[items.length - 1].insertAdjacentElement("afterend", btn);
  });
}

// ═════════ 6a. DEADLINE COUNTDOWN WIDGET ═════════
function deadlines(max = 8) {
  const now = Date.now(), out = [];
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status) || norm(r.Type) === "event") return;
    const k = mainKey(r); if (!k) return;
    const exam = isExamType(r.Type); let t = k.date.getTime();
    if (!k.hasTime && !exam) t = new Date(k.date.getFullYear(), k.date.getMonth(), k.date.getDate(), 23, 59, 59).getTime();   // date-only deadline → end of that day
    if (t < now) return; out.push({ r, t, exam });
  });
  return out.sort((a, b) => a.t - b.t).slice(0, max);
}
const fmtCd = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400); return (d ? d + "d " : "") + `${pad(Math.floor(s % 86400 / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; };
const cdCls = ms => ms < 48 * 36e5 ? "red" : ms < 7 * 864e5 ? "org" : "grn";
function deadlineCard(max = 8) {
  const L = deadlines(max);
  return `<div class="card"><h3>⏳ Deadline countdown<span class="sp"></span><span class="tiny">live</span></h3>${L.length ? L.map(({ r, t, exam }) =>
    `<div class="item cdrow"><div class="em">${typeEmoji(r.Type)}</div><div class="bd"><div class="tt">${esc(r.Name || r.Type)}</div>
    <div class="mt">${exam ? "📝 " : ""}${esc(fmtD(new Date(t)))}${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div></div>
    <div style="text-align:right"><div class="cd ${cdCls(t - Date.now())}" data-cd="${t}">${fmtCd(t - Date.now())}</div></div>
    <div class="acts"><button class="btn sm" data-focus="${esc(r.ID)}" title="Focus on this">▶</button></div></div>`).join("") : `<div class="empty">No upcoming deadlines 🎉</div>`}</div>`;
}
setInterval(() => $$("[data-cd]").forEach(el => { const ms = Number(el.dataset.cd) - Date.now(); const t = ms <= 0 ? "now" : fmtCd(ms); if (el.textContent !== t) el.textContent = t; el.className = "cd " + cdCls(ms); }), 1000);

// ═════════ 6b. ACADEMIC STRESS INDICATOR ═════════
function stress() {
  const now = new Date(); let score = 0, ex = 0, dl = 0, tk = 0, ov = 0; const per = Array(7).fill(0);
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status)) return; const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date), t = norm(r.Type);
    if (n < 0) { if (n >= -14) { ov++; score += 2; } return; }
    if (n > 6 || t === "event") return;
    const near = n <= 1 ? 1.5 : n <= 3 ? 1.2 : 1, hi = r.Priority === "High" ? 1.3 : 1; let w;
    if (isExamType(r.Type)) { ex++; w = 6; } else if (["assignment", "report", "presentation"].includes(t)) { dl++; w = 3.5; } else if (["quiz", "tutorial", "practical", "lab"].includes(t)) { tk++; w = 2; } else { tk++; w = 1; }
    score += w * near * hi; per[n] += w * near * hi;
  });
  const lv = score < 6 ? ["Low", "😌", "green", "var(--ok)"] : score < 13 ? ["Moderate", "🙂", "tom", "var(--warn)"] : score < 22 ? ["High", "😰", "red", "var(--tomato)"] : ["Very high", "🤯", "red", "var(--bad)"];
  const bi = argmax(per), advice = [];
  if (ex) advice.push(`📝 ${plural(ex, "exam")} in the next 7 days — start with the exam subject.`);
  if (ov) advice.push(`⚠️ ${plural(ov, "overdue task")} — clear the smallest one first to lower the pressure.`);
  if (dl) advice.push(`📋 ${plural(dl, "assignment/report")} due soon — break each into 25-minute Pomodoro steps.`);
  if (bi >= 0) advice.push(`📆 Busiest day: ${bi === 0 ? "today" : DAYS[startOfDay(bi).getDay()]}. Do the hardest task earlier in the week.`);
  const sl = P.sleep.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 3); if (sl.length && sl.reduce((a, x) => a + x.h, 0) / sl.length < P.set.sleepH - 1) advice.push("😴 You're short on sleep — protect tonight's sleep; it helps memory and mood.");
  if (!advice.length) advice.push("✅ A light week. A great time to get ahead or revise.");
  return { score, pct: Math.min(100, score / 30 * 100), label: lv[0], emoji: lv[1], cls: lv[2], col: lv[3], ex, dl, tk, ov, per, advice, sub: `${ex} exam · ${dl} deadline · ${tk} task${ov ? " · " + ov + " overdue" : ""}` };
}
function stressCard() {
  const s = stress(), mx = Math.max(6, ...s.per);
  return `<div class="card"><h3>🧠 Academic stress · next 7 days</h3><div class="row"><div class="bigres">${s.emoji} ${s.label}</div><div class="sp"></div><div class="tiny">score ${s.score.toFixed(0)}</div></div>
    <div class="meter"><i style="width:${s.pct}%;background:${s.col}"></i></div><div class="tiny">${esc(s.sub)}</div>
    <div class="bars7" style="height:90px">${s.per.map((v, i) => `<div class="b" title="${v.toFixed(0)} workload"><i style="height:${Math.max(3, v / mx * 85)}%;background:${v > 8 ? "var(--bad)" : v > 4 ? "var(--warn)" : "var(--ok)"}"></i><span>${i === 0 ? "Now" : DAYS[startOfDay(i).getDay()].slice(0, 2)}</span></div>`).join("")}</div>
    <div class="insights">${s.advice.map(a => `<div>${esc(a)}</div>`).join("")}</div>
    <div class="tiny" style="margin-top:8px">Counts exams, assignments, quizzes/tutorials, other tasks (closer + High priority = heavier) and overdue items.</div></div>`;
}

// ═════════ 7a. STUDY CAPACITY ═════════
function capacity(off) {
  const set = P.set, now = new Date(), base = startOfDay(off), [wh, wm] = String(set.wake || "06:00").split(":").map(Number);
  const wakeAt = new Date(base); wakeAt.setHours(wh || 0, wm || 0, 0, 0);
  const awake = Math.max(1, 24 - set.sleepH) * 36e5, bedAt = new Date(wakeAt.getTime() + awake), from = off === 0 && now > wakeAt ? now : wakeAt;
  const winMs = Math.max(0, bedAt - from);
  const lecMs = mergedMs(agenda(base).filter(a => a.kind === "lec" || a.kind === "extra").map(ivOf).filter(Boolean).map(([s, e]) => [Math.max(s, from.getTime()), Math.min(e, bedAt.getTime())]).filter(([s, e]) => e > s));
  const freeMs = Math.min(Math.max(0, winMs - lecMs), set.freeH * 36e5 * (winMs / awake)), availMs = Math.max(0, winMs - lecMs - freeMs);
  const p = S.settings.pomo, eff = p.focus / (p.focus + p.short), studyMs = availMs * eff;
  return { off, wakeAt, bedAt, from, winH: winMs / 36e5, lecH: lecMs / 36e5, freeH: freeMs / 36e5, restH: (availMs - studyMs) / 36e5, studyH: studyMs / 36e5, sessions: Math.floor(studyMs / 60000 / p.focus), pf: p.focus, ps: p.short, done: off === 0 ? focusStats().todayMin : 0 };
}
function capBody(c) {
  const tot = Math.max(.01, c.winH), seg = (h, col) => `<i style="width:${h / tot * 100}%;background:${col}"></i>`;
  const row = (col, l, v, neg) => `<div class="crow"><span class="dot2" style="background:${col}"></span>${l}<b>${neg ? "− " : ""}${fmtHm(v)}</b></div>`;
  return `<div class="stack">${seg(c.lecH, "#5b8cff")}${seg(c.freeH, "#f472b6")}${seg(c.restH, "#2dd4bf")}${seg(c.studyH, "#34d399")}</div>
    ${row("rgba(255,255,255,.35)", c.off === 0 ? "🕒 Awake time left today" : "🕒 Awake time", c.winH)}${row("#5b8cff", "📘 Lectures & practicals", c.lecH, 1)}${row("#f472b6", "🎈 Free time", c.freeH, 1)}${row("#2dd4bf", `☕ Rest breaks (${c.pf}/${c.ps} Pomodoro)`, c.restH, 1)}
    <div class="row" style="margin-top:10px"><div><div class="tiny">REALISTIC STUDY TIME</div><div class="bigres" style="color:var(--ok)">${fmtHm(c.studyH)}</div></div><div class="sp"></div><div style="text-align:right"><div style="font-weight:700">≈ ${c.sessions} 🍅</div><div class="tiny">${c.pf}-min sessions</div></div></div>
    ${c.off === 0 ? `<div class="tiny" style="margin-top:6px">Already studied today: ${c.done} min · bedtime ≈ ${esc(fmtT(hm(c.bedAt)))}</div>` : `<div class="tiny" style="margin-top:6px">Wake ${esc(fmtT(hm(c.wakeAt)))} → bedtime ≈ ${esc(fmtT(hm(c.bedAt)))}</div>`}`;
}
function capCard() {
  const d = S.ui.capDay || 0, c = capacity(d);
  return `<div class="card"><h3>⏱ Study capacity calculator</h3>
    <div class="chips"><button class="chip ${d === 0 ? "on" : ""}" data-px="capday:0">Today</button><button class="chip ${d === 1 ? "on" : ""}" data-px="capday:1">Tomorrow</button></div>
    <div class="sliderlbl"><span>😴 Sleep</span><b id="slv">${P.set.sleepH} h</b></div><input type="range" id="slr" min="4" max="12" step="0.5" value="${P.set.sleepH}">
    <div class="sliderlbl" style="margin-top:10px"><span>🎈 Free time (meals, family, phone…)</span><b id="frv">${P.set.freeH} h</b></div><input type="range" id="frr" min="0" max="10" step="0.5" value="${P.set.freeH}">
    <label class="f" style="margin-top:10px"><span>⏰ Wake-up time</span><input type="time" id="wkt" value="${esc(P.set.wake)}"></label>
    <div id="capbody">${capBody(c)}</div></div>`;
}

// ═════════ 7b. WHAT SHOULD I STUDY NOW? ═════════
const EFFORT = { exam: 90, viva: 60, assignment: 90, report: 90, presentation: 60, tutorial: 45, quiz: 30, practical: 60, lab: 60, "work shops": 45, other: 30 };
const methodFor = m => m >= 85 ? "🧠 Deep work · 90/20" : m >= 45 ? "📘 Study block · 50/10" : m >= 22 ? "🍅 Pomodoro · 25/5" : "⚡ Quick sprint · 15/3";
function studyNow() {
  const now = new Date(), cap = capacity(0);
  const lec = agenda(now).filter(a => a.kind === "lec" || a.kind === "extra").map(ivOf).filter(Boolean).sort((x, y) => x[0] - y[0]);
  let start = now.getTime(), inClass = false; lec.forEach(v => { if (v[0] <= start && start < v[1]) { inClass = true; start = v[1]; } });
  const next = lec.find(v => v[0] > start), end = next ? next[0] - 10 * 60000 : cap.bedAt.getTime(), free = Math.max(0, Math.floor((end - start) / 60000));
  const late = now.getTime() >= cap.bedAt.getTime(), usable = Math.min(free, 180), cand = [];
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status)) return; const t = norm(r.Type); if (t === "event") return; const k = mainKey(r); if (!k) return;
    const hrs = (k.date - now) / 36e5, days = dayDiff(now, k.date); if (days > 30) return;
    const exam = isExamType(r.Type), urg = hrs < 0 ? 80 + Math.min(20, -hrs / 24) : 60 / (1 + hrs / 24);
    const tw = exam ? (days <= 21 ? 1.3 : .7) : ["assignment", "report"].includes(t) ? 1.2 : t === "presentation" ? 1.1 : t === "quiz" ? 1.15 : t === "tutorial" ? 1 : .85;
    const pw = r.Priority === "High" ? 1.3 : r.Priority === "Medium" ? 1.1 : 1, effort = EFFORT[t] || 30;
    const fit = usable >= effort ? 1 : usable >= effort * .5 ? .9 : usable >= 20 ? .75 : .5, sb = usable < 25 && effort <= 30 ? 1.2 : 1;
    const block = usable >= 15 ? Math.max(15, Math.min(effort, Math.floor(usable / 5) * 5)) : 0;
    const why = [hrs < 0 ? `🔴 Overdue ${-days}d` : days === 0 ? `⏰ Due today${k.hasTime ? " " + fmtT(k.time) : ""}` : hrs < 48 ? `⏰ Due in ${Math.max(1, Math.round(hrs))}h` : `📅 Due ${rel(days)}`,
      r.Priority === "High" ? "🔥 High priority" : "", exam ? "📝 Exam" : "", block ? (block >= effort ? "✅ fits your free time" : `🧩 start with a ${block}-min block`) : ""].filter(Boolean);
    cand.push({ r, why, block, effort, score: urg * tw * pw * fit * sb });
  });
  cand.sort((a, b) => b.score - a.score);
  return { inClass, start, free, next, late, bed: cap.bedAt, list: cand.slice(0, 3) };
}
function nowCard(compact) {
  const s = studyNow(), top = s.list[0], gap = s.late ? "It's past your bedtime — rest 😴" : s.inClass ? `In class until ${fmtT(hm(new Date(s.start)))}` + (s.next ? ` · then ${fmtHm(s.free / 60)} free` : "")
    : `${fmtHm(s.free / 60)} free ${s.next ? "until your next class at " + fmtT(hm(new Date(s.next[0]))) : "until bedtime"}`;
  const one = (c, big) => `<div class="${big ? "nowtop" : "item"}"><div class="em">${typeEmoji(c.r.Type)}</div><div class="bd"><div class="tt" ${big ? 'style="font-size:17px"' : ""}>${esc(c.r.Name || c.r.Type)}</div>
    <div class="mt">${c.r.Subject ? esc(subjName(c.r.Subject)) + " · " : ""}${c.block ? methodFor(c.block) + " · " + c.block + " min" : methodFor(c.effort)}</div><div class="why">${c.why.map(esc).join(" · ")}</div></div>
    <div class="acts"><button class="btn ${big ? "tom" : "sm"}" data-px="snow:${esc(c.r.ID)}">▶ ${big ? "Start" : ""}</button></div></div>`;
  return `<div class="card nowcard"><h3>🎯 What should I study now?<span class="sp"></span>${compact ? `<a class="small" href="#plan">More</a>` : ""}</h3><div class="tiny" style="margin-bottom:10px">⏳ ${esc(gap)}</div>
    ${top ? one(top, true) + (compact ? "" : s.list.slice(1).map(c => one(c, false)).join("")) : `<div class="empty">No pending tasks 🎉 — review today's notes or get ahead on your next exam.</div>`}</div>`;
}

// ═════════ 6c. SLEEP TRACKER ═════════
const QL = ["😫", "😕", "😐", "🙂", "🤩"];
const sleepSorted = () => P.sleep.slice().sort((a, b) => b.d.localeCompare(a.d));
const lastSleep = () => sleepSorted()[0] || null;
const mins = t => { const m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
function sleepCard() {
  const all = sleepSorted(), today = todayStr(), last = all[0], tg = P.set.sleepH;
  const seven = Array.from({ length: 7 }, (_, i) => { const d = startOfDay(i - 6), e = P.sleep.find(x => x.d === ymd(d)); return { d, h: e ? e.h : 0 }; });
  const logged = seven.filter(x => x.h), avg = logged.length ? logged.reduce((a, x) => a + x.h, 0) / logged.length : null, debt = logged.reduce((a, x) => a + Math.max(0, tg - x.h), 0);
  const beds = all.slice(0, 7).map(x => { let m = mins(x.bed); if (m === null) return null; return m < 720 ? m + 1440 : m; }).filter(v => v !== null);
  let spread = null; if (beds.length > 2) { const mu = beds.reduce((a, v) => a + v, 0) / beds.length; spread = Math.round(Math.sqrt(beds.reduce((a, v) => a + (v - mu) ** 2, 0) / beds.length)); }
  const tip = avg === null ? "Log your first night below 👇" : avg >= tg ? "✅ You're meeting your sleep goal — great for memory and focus." : avg >= tg - 1 ? "🙂 Almost there — try going to bed 20–30 minutes earlier." : "😴 You're short on sleep. Tonight, put your phone away 30 minutes before bed.";
  return `<div class="grid g2">
  <div class="card"><h3>😴 Log your sleep</h3>
    <div class="fgrid"><label class="f"><span>Woke up on (date)</span><input type="date" id="sld" value="${today}"></label>
      <label class="f"><span>Sleep goal (hours)</span><input type="number" id="slg" min="4" max="12" step="0.5" value="${tg}"></label>
      <label class="f"><span>🌙 Went to bed</span><input type="time" id="slb" value="${last ? esc(last.bed) : "23:00"}"></label>
      <label class="f"><span>☀️ Woke up</span><input type="time" id="slw" value="${last ? esc(last.wake) : "06:00"}"></label></div>
    <div class="tiny" style="margin-bottom:6px">How rested do you feel?</div><div class="rate" id="slq">${QL.map((e, i) => `<button type="button" data-px="slq:${i + 1}" class="${(S.ui.slq || 4) === i + 1 ? "on" : ""}">${e}</button>`).join("")}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-px="sleepsave">💾 Save</button><span class="tiny" id="slhint"></span></div></div>
  <div class="card"><h3>📊 Last 7 days<span class="sp"></span><span class="tiny">${avg !== null ? "avg " + fmtHm(avg) : ""}</span></h3>
    <div class="bars7">${seven.map(x => `<div class="b" title="${x.h ? fmtHm(x.h) : "not logged"}"><i style="height:${Math.max(3, x.h / 10 * 100)}%;background:${!x.h ? "rgba(255,255,255,.15)" : x.h >= tg ? "var(--ok)" : x.h >= tg - 1 ? "var(--warn)" : "var(--bad)"}"></i><span>${DAYS[x.d.getDay()].slice(0, 2)}</span></div>`).join("")}</div>
    <div class="gstats"><div><span>Average</span><b>${avg !== null ? fmtHm(avg) : "—"}</b></div><div><span>Sleep debt (7 days)</span><b style="color:${debt > 3 ? "var(--bad)" : "inherit"}">${logged.length ? fmtHm(debt) : "—"}</b></div>
      <div><span>Bedtime consistency</span><b>${spread !== null ? "± " + spread + " min" : "—"}</b></div><div><span>Last night</span><b>${last ? fmtHm(last.h) + " " + QL[(last.q || 3) - 1] : "—"}</b></div></div>
    <div class="insights"><div>${tip}</div></div></div>
  <div class="card"><h3>🕘 History<span class="sp"></span><span class="tiny">${all.length}</span></h3>${all.map(x => `<div class="item"><div class="em">${QL[(x.q || 3) - 1]}</div><div class="bd"><div class="tt">${fmtHm(x.h)}</div>
    <div class="mt">${esc(fmtD(parseD(x.d)))} · 🌙 ${esc(fmtT(x.bed))} → ☀️ ${esc(fmtT(x.wake))}</div></div><div class="acts"><button class="btn sm" data-px="sleepdel:${esc(x.d)}">🗑</button></div></div>`).join("") || `<div class="empty">No sleep logged yet</div>`}
    <div class="tiny" style="margin-top:8px">Saved on this device only.</div></div></div>`;
}

// ═════════ 6d. FOCUS DISTRACTION LOG ═════════
const DT = [["📱", "Phone"], ["💬", "Chats"], ["🌐", "Browsing"], ["🧠", "Mind wandering"], ["🔊", "Noise"], ["👥", "People"], ["😴", "Tired"], ["🍔", "Hungry"]];
const distOn = d => P.dist.filter(x => ymd(new Date(x.t)) === d);
function distCard() {
  const today = distOn(todayStr()), wk = P.dist.filter(x => x.t >= Date.now() - 7 * 864e5), st = T.st, live = (st.running || st.remaining != null) && st.startedAt ? P.dist.filter(x => x.t >= st.startedAt).length : 0;
  const by = DT.map((d, i) => [d, wk.filter(x => x.k === i).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 4), mx = by.length ? by[0][1] : 1;
  const hrs = Array(24).fill(0); wk.forEach(x => { hrs[new Date(x.t).getHours()]++; }); const ph = argmax(hrs), fmin = focusStats().weekMin;
  return `<div class="card"><h3>📵 Distraction log<span class="sp"></span><span class="tiny">today ${today.length}${live ? " · this session " + live : ""}</span></h3>
    <div class="dgrid">${DT.map(([e, n], i) => `<button type="button" class="dbtn" data-px="dist:${i}"><span>${e}</span>${n}</button>`).join("")}</div>
    <div class="tiny" style="margin-top:8px">Tap whenever you get distracted — noticing is the first step. No judgement 🙂</div>
    ${by.length ? `<div style="margin-top:10px">${by.map(([[e, n], c]) => `<div class="drow"><span class="nm">${e} ${n}</span><div class="dbar"><i style="width:${c / mx * 100}%"></i></div><b>${c}</b></div>`).join("")}</div>
      <div class="tiny" style="margin-top:8px">Last 7 days: ${wk.length} · peak hour ${ph >= 0 ? hourLbl(ph) : "—"}${fmin >= 30 ? ` · ${(wk.length / (fmin / 60)).toFixed(1)} per focus hour` : ""}</div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-px="distundo">↩ Undo last</button></div>` : ""}</div>`;
}

// ═════════ 7c. POMODORO TASK LIST (add another task) ═════════
const curQ = () => P.pq.find(x => x.id ? T.st.taskId === x.id : (!T.st.taskId && P.cur === x.u));
const manualCur = () => { const q = curQ(); return q && !q.id ? q : null; };
function selectQ(x) { if (x.id) { T.linkTask(x.id); P.cur = ""; } else { T.linkTask(""); P.cur = x.u; } saveP(); }
function advanceQ() {
  const i = P.pq.indexOf(curQ()), n = P.pq.slice(i + 1).find(Boolean);
  if (n) { selectQ(n); toast("▶ Next task: " + (n.id ? ((rows("Main Table").find(r => r.ID === n.id) || {}).Name || "") : n.name)); } else if (i >= 0) toast("🎉 You've finished your Pomodoro task list");
}
function pqCard() {
  const before = P.pq.length;
  P.pq = P.pq.filter(x => !x.id || (() => { const r = rows("Main Table").find(t => t.ID === x.id); return r && !isDone(r.Status); })());
  if (P.pq.length !== before) saveP();
  const inQ = new Set(P.pq.filter(x => x.id).map(x => x.id)), cur = curQ();
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status) && !inQ.has(r.ID)).map(r => ({ r, k: mainKey(r) })).sort((a, b) => (a.k ? a.k.date : 9e15) - (b.k ? b.k.date : 9e15));
  return `<div class="card pqcard"><h3>🧩 Pomodoro task list<span class="sp"></span><span class="tiny">${P.pq.length}</span></h3>
    ${P.pq.map((x, i) => { const r = x.id ? rows("Main Table").find(t => t.ID === x.id) : null, k = r && mainKey(r), name = r ? r.Name : x.name;
      return `<div class="item ${cur === x ? "on" : ""}" data-px="pqsel:${i}"><div class="em">${r ? typeEmoji(r.Type) : "✍️"}</div><div class="bd"><div class="tt">${esc(name)}</div>
      <div class="mt">${cur === x ? "▶ working on this · " : ""}${r ? (k ? esc(rel(dayDiff(new Date(), k.date))) + " · " : "") + esc(subjName(r.Subject)) : "Added manually"}${x.n ? ` · 🍅 ×${x.n}` : ""}</div></div>
      <div class="acts"><button class="btn sm" data-px="pqdone:${i}" title="Finished">✓</button><button class="btn sm" data-px="pqrm:${i}" title="Remove">✕</button></div></div>`; }).join("")
      || `<div class="tiny">Add the tasks you want to work on today. Tap one to make it the current Pomodoro task.</div>`}
    <div class="addrow"><select id="pqsel"><option value="">＋ Add from my tasks…</option>${pend.slice(0, 40).map(({ r }) => `<option value="${esc(r.ID)}">${typeEmoji(r.Type)} ${esc(r.Name)}</option>`).join("")}</select><button class="btn sm" data-px="pqadd">Add</button></div>
    <div class="addrow"><input type="text" id="pqman" maxlength="80" placeholder="✍️ Or type any task…"><button class="btn sm" data-px="pqmadd">Add</button></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-px="pqnext">⏭ Next task</button><span class="sp"></span>
      <label class="tiny row" style="gap:6px;cursor:pointer"><input type="checkbox" id="pqauto" ${P.auto ? "checked" : ""} style="width:auto"> auto-move after each session</label></div></div>`;
}
const _qq = queue;
queue = op => {
  if (op && op.type === "pomodoro" && op.row) {
    const c = curQ(); if (c) { c.n = (c.n || 0) + 1; if (!c.id && !op.row["Task Name"] && !op.row["Task ID"]) op.row["Task Name"] = c.name; saveP(); }
    if (P.auto && c) advanceQ();
  }
  return _qq(op);
};
// manual task name shows under the timer when no goal / linked task is set
const _tk2 = tick;
tick = () => { _tk2(); try {
  const m = manualCur(); if (!m || T.st.mode !== "focus") return;
  const sub = $("#tsub"); if (sub && sub.textContent === MODE_LABEL.focus) sub.textContent = "🎯 " + m.name;
  const z = $("#zentask"); if (z && !z.textContent && $("#zen").classList.contains("on")) z.textContent = "🎯 " + m.name;
} catch { } };

// ═════════ actions (one delegated listener) ═════════
// 📚 buttons: capture phase, so the row's own click (edit form / slot editor) never fires
document.addEventListener("click", e => {
  const q = e.target.closest && e.target.closest("[data-qm]");
  if (q) { e.stopPropagation(); e.preventDefault(); openMats(q.dataset.qm); }
}, true);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-px]"); if (!b) return;
  const [a, ...rest] = b.dataset.px.split(":"), arg = rest.join(":");
  if (a === "snow") { T.linkTask(arg); P.cur = ""; saveP(); toast("🎯 Linked — press ▶ when you're ready"); location.hash = "#focus"; render.force = true; render(); return; }
  if (a === "capday") { S.ui.capDay = Number(arg); redraw(); return; }
  if (a === "slq") { S.ui.slq = Number(arg); $$("#slq button").forEach(x => x.classList.toggle("on", x === b)); return; }
  if (a === "sleepsave") {
    const d = $("#sld").value, bed = $("#slb").value, wake = $("#slw").value, g = parseFloat($("#slg").value);
    if (!d || mins(bed) === null || mins(wake) === null) return toast("Pick the date and both times");
    const h = ((mins(wake) - mins(bed) + 1440) % 1440) / 60; if (!h) return toast("Bed and wake times can't be the same");
    if (g >= 4 && g <= 12) P.set.sleepH = g;
    P.sleep = P.sleep.filter(x => x.d !== d); P.sleep.push({ d, bed, wake, h, q: S.ui.slq || 4 }); P.sleep = sleepSorted().slice(0, 400); saveP(); toast(`😴 Saved · ${fmtHm(h)}`); redraw(); return;
  }
  if (a === "sleepdel") { if (confirm("Delete this sleep record?")) { P.sleep = P.sleep.filter(x => x.d !== arg); saveP(); redraw(); } return; }
  if (a === "dist") { const t = T.task(), c = curQ(); P.dist.push({ t: Date.now(), k: Number(arg), task: t ? t.Name : c ? c.name : "" }); P.dist = P.dist.slice(-1000); saveP(); toast(`${DT[arg][0]} ${DT[arg][1]} logged`); redraw(); return; }
  if (a === "distundo") { P.dist.pop(); saveP(); redraw(); return; }
  if (a === "pqsel") { if (e.target.closest("button") && e.target.closest("button") !== b) return; const x = P.pq[Number(arg)]; if (x) { selectQ(x); redraw(); } return; }
  if (a === "pqdone" || a === "pqrm") {
    e.stopPropagation(); const i = Number(arg), x = P.pq[i]; if (!x) return;
    P.pq.splice(i, 1); if (x.id && T.st.taskId === x.id && a === "pqdone") { /* keep link until reset */ } saveP();
    if (a === "pqdone" && x.id) markDone(x.id); else redraw(); return;
  }
  if (a === "pqnext") { advanceQ(); redraw(); return; }
  if (a === "pqadd") { const s = $("#pqsel"); if (!s || !s.value) return toast("Pick a task first"); if (!P.pq.some(x => x.id === s.value)) P.pq.push({ u: uid(), id: s.value }); saveP(); if (!T.st.taskId && !curQ()) selectQ(P.pq[P.pq.length - 1]); redraw(); return; }
  if (a === "pqmadd") { addManual(); return; }
});
function addManual() {
  const i = $("#pqman"), v = i && i.value.trim(); if (!v) return;
  const x = { u: uid(), name: v.slice(0, 80) }; P.pq.push(x); saveP(); if (!T.st.taskId && !curQ()) selectQ(x); redraw();
  setTimeout(() => { const n = $("#pqman"); if (n) n.focus(); }, 0);
}
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "pqman") { e.preventDefault(); addManual(); } });
document.addEventListener("input", e => {
  const t = e.target; if (!t || !t.id) return;
  const live = () => { const cb = $("#capbody"); if (cb) cb.innerHTML = capBody(capacity(S.ui.capDay || 0)); };
  if (t.id === "slr" || t.id === "frr") { const v = parseFloat(t.value); if (t.id === "slr") { P.set.sleepH = v; $("#slv").textContent = v + " h"; } else { P.set.freeH = v; $("#frv").textContent = v + " h"; } save(PK, P); live(); }
  if (t.id === "wkt" && /^\d{2}:\d{2}$/.test(t.value)) { P.set.wake = t.value; save(PK, P); live(); }
});
document.addEventListener("change", e => {
  const t = e.target; if (!t || !t.id) return;
  if (t.id === "pqauto") { P.auto = t.checked; saveP(); }
  if (["slr", "frr", "wkt"].includes(t.id)) saveP();
  if (t.id === "swk") { const sem = currentSem(), pl = semPlan(sem); if (pl) { const f = planForm(pl); f.weeks = Math.max(4, Math.min(24, parseInt(t.value, 10) || 14)); savePlanRow(sem, f); toast("Lecture weeks → " + f.weeks); redraw(); } }
});

// ═════════ routes ═════════
ROUTES.plan = ["🧭", "Planner"]; ROUTES.sleep = ["😴", "Sleep"];
SIDE.splice(SIDE.indexOf("focus") + 1, 0, "plan", "sleep");
VIEWS.more = () => `<div class="grid g3">${["coach", "plan", "semcal", "sleep", "analytics", "attendance", "results", "materials", "notes", "people", "settings"].filter(r => ROUTES[r]).map(r => `<a class="card" href="#${r}" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:6px;align-items:flex-start">
  <span style="font-size:28px">${ROUTES[r][0]}</span><b>${ROUTES[r][1]}</b></a>`).join("")}</div>`;
VIEWS.plan = () => `${phaseCard()}<div class="grid g2" style="margin-top:16px">${nowCard(false)}${stressCard()}${capCard()}${deadlineCard(8)}${notifCard()}</div>
  <div class="row wrap" style="margin-top:16px;gap:8px"><a class="btn" href="#sleep">😴 Sleep tracker</a><a class="btn" href="#focus">🍅 Focus</a><a class="btn" href="#attendance">🎓 Attendance</a></div>`;
BIND.plan = () => bindItemActions();
VIEWS.sleep = sleepCard;
BIND.sleep = () => { };

// Home
const _home = VIEWS.home, _bindHome = BIND.home;
VIEWS.home = () => {
  const st = stress(), cp = capacity(0), sl = lastSleep(), dc = distOn(todayStr()).length;
  const tiles = `<div class="tiles"><a class="tile ${st.cls}" href="#plan"><span>🧠 Stress · 7 days</span><b>${st.emoji} ${st.label}</b><i>${esc(st.sub)}</i></a>
    <a class="tile" href="#sleep"><span>😴 Sleep</span><b>${sl ? fmtHm(sl.h) : "—"}</b><i>${sl ? "last night · goal " + P.set.sleepH + "h" : "log last night"}</i></a>
    <a class="tile green" href="#plan"><span>⏱ Study capacity</span><b>${fmtHm(cp.studyH)}</b><i>${cp.sessions} × ${cp.pf}-min sessions left</i></a>
    <a class="tile ${dc >= 6 ? "red" : ""}" href="#focus"><span>📵 Distractions</span><b>${dc}</b><i>logged today</i></a></div>`;
  const calMark = '<div class="card" style="margin-top:16px"><div class="row" style="margin-bottom:12px"><button class="btn sm" data-cm="-1">';
  let h = _home().replace('<div class="tiles">', () => phaseCard() + alertCard() + '<div class="tiles">');
  h = h.includes(calMark) ? h.replace(calMark, () => tiles + `<div class="grid g2" style="margin-top:16px">${nowCard(true)}${deadlineCard(8)}</div>` + calMark) : h;
  const tm = '<div class="card"><h3>🌙 Tomorrow';
  return h.includes(tm) ? h.replace(tm, () => skipCard(currentSem()) + tm) : h;
};
BIND.home = () => { _bindHome(); };

// Attendance page
const _att = VIEWS.attendance, byS = '<div class="card"><h3>📊 By subject';
VIEWS.attendance = () => { const h = _att(); return h.includes(byS) ? h.replace(byS, () => skipCard(S.ui.attSem || currentSem()) + byS) : h; };

// Focus page
const _foc = VIEWS.focus, colEnd = '</div><div class="grid" style="align-content:start">', lastMark = '<div class="card"><h3>📈 Last 7 days';
VIEWS.focus = () => {
  let h = _foc();
  if (h.includes(colEnd)) h = h.replace(colEnd, () => pqCard() + distCard() + colEnd);
  if (h.includes(lastMark)) h = h.replace(lastMark, () => milestoneCard() + lastMark);
  return h;
};

// ═════════ after every render ═════════
function decorate(view) {
  const r = route(), now = new Date();
  if (r === "schedule") {
    const mon = startOfDay(-((now.getDay() + 6) % 7));
    $$(".wday h4", view).forEach((h, i) => { if (h.querySelector(".bz")) return; const inf = dayInfo(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)); const cb = (inf.level ? `<span class="pill ${inf.level === 2 ? "bad" : "warn"} bz" title="${inf.level === 2 ? "Overloaded" : "Busy day"} — ${inf.items} items due">${inf.level === 2 ? "🔥" : "⚠️"} ${inf.items}</span>` : "") + (inf.clash.length ? `<span class="pill bad bz" title="${plural(inf.clash.length, "clash")}">⛔ ${inf.clash.length}</span>` : "");
      h.insertAdjacentHTML("beforeend", cb); });
  }
  $$(".mcal .d[data-day]", view).forEach(c => { const inf = dayInfo(parseD(c.dataset.day)); if (inf.level) c.classList.add(inf.level === 2 ? "heavy" : "busy"); });
  $$("h3", view).filter(h => h.textContent.trim().startsWith("📌") && !h.querySelector(".bz")).forEach(h => {
    const inf = dayInfo(S.ui.calSel ? parseD(S.ui.calSel) : now); h.insertAdjacentHTML("beforeend", " " + badge(inf) + clashBadge(inf));
    const c = h.closest(".card"); if (c && inf.clash.length) h.insertAdjacentHTML("afterend", clashLines(inf));
  });
}
const _render = render;
render = function () {
  try { hydrate(); } catch (err) { console.error(err); }
  _render.apply(this, arguments);
  try { const v = $("#view"); if (v) { injectMats(v); injectTaskFiles(v); decorate(v); applyMore(v); } } catch (err) { console.error(err); }
};
render.force = !!_render.force;

// ═════════ 📆 SEMESTER CALENDAR  (14 lecture weeks → study leave → exams → vacation; every part editable) ═════════
const num = (v, d) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const planRows = () => serverReady() ? rows("Semester Plan") : P.planL;
const breakRows = () => serverReady() ? rows("Break Weeks") : P.breakL;
const PHC = { "Lectures": "#5b8cff", "Study Leave": "#fbbf24", "Exams": "#fb7185", "Vacation": "#34d399", "Break week": "#f472b6" };
let _pcSig = "", _pcVal = null;
function semPlan(sem = currentSem()) {
  const sig = JSON.stringify([sem, planRows(), breakRows(), rows("AtSettings")[0]]);
  if (sig === _pcSig) return _pcVal;
  _pcSig = sig; _pcVal = null;
  const row = planRows().find(r => String(r.Semester || "").trim() === sem) || null, at = rows("AtSettings")[0];
  const start = parseD(row ? row["Lecture Start"] : at && at["Semester Start Date"]); if (!start) return null;
  const nz = (k, d) => row ? num(row[k], d) : d;
  const weeks = Math.max(1, nz("Lecture Weeks", 14)), sl = Math.max(0, nz("Study Leave Weeks", 1)), ex = Math.max(0, nz("Exam Weeks", 2)), vac = Math.max(0, nz("Vacation Weeks", 4));
  const br = breakRows().filter(r => !String(r.Semester || "").trim() || String(r.Semester).trim() === sem).map(r => ({ id: r.ID, from: parseD(r.From), to: parseD(r.To || r.From), reason: r.Reason || "" })).filter(b => b.from && b.to);
  const weekList = []; let n = 0, k = 0;
  while (n < weeks && k < 60) {            // a week that is ≥ 4 days inside a break is skipped and does not count as a lecture week
    const s = addDays(start, 7 * k), e = addDays(s, 6);
    const off = br.reduce((a, b) => a + Math.max(0, dayDiff(b.from > s ? b.from : s, b.to < e ? b.to : e) + 1), 0);
    if (off >= 4) weekList.push({ s, e, n: null, brk: true }); else { n++; weekList.push({ s, e, n }); }
    k++;
  }
  const lecEnd = weekList[weekList.length - 1].e, ov = key => row && row[key] ? parseD(row[key]) : null;
  const slS = ov("Study Leave Start") || addDays(lecEnd, 1), slE = addDays(slS, sl * 7 - 1);
  const exS = ov("Exam Start") || addDays(slE, 1), exE = addDays(exS, ex * 7 - 1);
  const vS = ov("Vacation Start") || addDays(exE, 1), nx = ov("Next Semester Start"), vE = nx ? addDays(nx, -1) : addDays(vS, vac * 7 - 1);
  const phases = [{ name: "Lectures", em: "📘", s: start, e: lecEnd }, sl && { name: "Study Leave", em: "📖", s: slS, e: slE }, ex && { name: "Exams", em: "📝", s: exS, e: exE }, vac && { name: "Vacation", em: "🏖️", s: vS, e: vE }].filter(Boolean);
  return (_pcVal = { sem, row, start, weeks, weekList, lecEnd, phases, breaks: br, custom: !!row, nextStart: addDays(vE, 1), breakWeeks: weekList.filter(w => w.brk).length });
}
function phaseOn(pl, d = new Date()) {
  const t = sod(d).getTime();
  if (t < pl.start.getTime()) return { name: "Before semester", em: "⏳" };
  const p = pl.phases.find(p => t >= p.s.getTime() && t <= p.e.getTime());
  if (!p) return { name: "Between semesters", em: "⏭" };
  if (p.name !== "Lectures") return p;
  const w = pl.weekList.find(w => t >= w.s.getTime() && t <= w.e.getTime());
  return w && w.brk ? { name: "Break week", em: "🎌", s: w.s, e: w.e } : { ...p, week: w && w.n };
}
function remWeeks(pl, d = new Date()) {
  const t = sod(d).getTime(); let r = 0;
  pl.weekList.forEach(w => { if (w.brk) return; if (w.s.getTime() > t) r += 1; else if (w.e.getTime() >= t) r += (w.e.getTime() - t) / 864e5 / 7; });
  return r;
}
// lecture-week number that follows your calendar (break weeks are skipped); outside the lecture period the app's old rule is kept
const _sw = semWeek;
semWeek = (date = new Date()) => {
  try { const pl = semPlan(), t = sod(date).getTime();
    if (pl && t >= pl.start.getTime() && t <= pl.lecEnd.getTime()) { let last = null;
      for (const w of pl.weekList) { if (w.s.getTime() > t) break; if (!w.brk) last = w.n; if (t <= w.e.getTime()) return w.brk ? last : w.n; } } } catch { }
  return _sw(date);
};
// weekly timetable classes do not exist during study leave / exams / vacation / break weeks (extra lectures still do)
const _ag = agenda;
agenda = d => { const r = _ag(d); try { const pl = semPlan(); if (pl && phaseOn(pl, d).name !== "Lectures") return r.filter(a => a.kind !== "lec"); } catch { } return r; };

function planForm(pl) {
  const r = (pl && pl.row) || {};
  return { start: pl ? ymd(pl.start) : "", weeks: pl ? pl.weeks : 14, sl: num(r["Study Leave Weeks"], 1), ex: num(r["Exam Weeks"], 2), vac: num(r["Vacation Weeks"], 4),
    slS: r["Study Leave Start"] ? String(r["Study Leave Start"]).slice(0, 10) : "", exS: r["Exam Start"] ? String(r["Exam Start"]).slice(0, 10) : "", vS: r["Vacation Start"] ? String(r["Vacation Start"]).slice(0, 10) : "", nx: r["Next Semester Start"] ? String(r["Next Semester Start"]).slice(0, 10) : "" };
}
function putSheet(sheet, row, localKey) {
  if (serverReady()) upsert(sheet, row);
  else { P[localKey] = P[localKey].filter(x => x.ID !== row.ID).concat([row]); save(PK, P); render.force = true; render(); }
}
function savePlanRow(sem, f) {
  const ex = planRows().find(r => String(r.Semester || "").trim() === sem), id = ex ? ex.ID : "sp_" + sem.replace(/\W+/g, "").toLowerCase();
  putSheet("Semester Plan", { ID: id, Semester: sem, "Lecture Start": f.start, "Lecture Weeks": f.weeks, "Study Leave Weeks": f.sl, "Exam Weeks": f.ex, "Vacation Weeks": f.vac,
    "Study Leave Start": f.slS || "", "Exam Start": f.exS || "", "Vacation Start": f.vS || "", "Next Semester Start": f.nx || "" }, "planL");
  const at = rows("AtSettings")[0], pl = semPlan(sem);   // keep the old "Semester Start Date / Skipped Weeks" cells in step (older app copies + Telegram use them)
  upsert("AtSettings", { ID: at ? String(at.ID) : "1", "Semester Start Date": f.start, "Skipped Weeks Count": pl ? pl.breakWeeks : 0 });
}
const readPlan = () => { const g = id => (($("#" + id) || {}).value || "").trim(); return { start: g("scst"), weeks: Math.max(4, Math.min(24, parseInt(g("scw"), 10) || 14)), sl: Math.max(0, Math.min(8, num(g("scsl"), 1))), ex: Math.max(0, Math.min(8, num(g("scex"), 2))), vac: Math.max(0, Math.min(16, num(g("scvac"), 4))), slS: g("scslS"), exS: g("scexS"), vS: g("scvS"), nx: g("scnx") }; };
const nextSemName = s => /(\d+)\s*$/.test(s) ? s.replace(/(\d+)\s*$/, m => String(parseInt(m, 10) + 1).padStart(m.length, "0")) : s + " 2";

function phaseBar(pl) {
  const t0 = pl.start.getTime(), t1 = pl.phases[pl.phases.length - 1].e.getTime(), span = Math.max(1, t1 - t0), now = Math.min(t1, Math.max(t0, Date.now()));
  return `<div style="position:relative;margin:12px 0 6px"><div class="stack" style="height:14px;margin:0">${pl.phases.map(p => `<i title="${esc(p.name)}" style="width:${(p.e.getTime() - p.s.getTime() + 864e5) / (span + 864e5) * 100}%;background:${PHC[p.name]}"></i>`).join("")}</div>
    <div style="position:absolute;top:-4px;left:${(now - t0) / span * 100}%;width:3px;height:22px;background:#fff;border-radius:2px;box-shadow:0 0 8px #fff"></div></div>
    <div class="tiny" style="display:flex;flex-wrap:wrap;gap:4px 12px">${pl.phases.map(p => `<span><span class="dot2" style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${PHC[p.name]}"></span> ${p.em} ${esc(p.name)} ${esc(fmtD(p.s))} → ${esc(fmtD(p.e))}</span>`).join("")}</div>`;
}
function phaseCard() {
  const pl = semPlan();
  if (!pl) return `<div class="card" style="margin-top:16px"><h3>📆 Semester calendar</h3><div class="tiny" style="margin-bottom:8px">Add your first lecture day to unlock week-by-week planning and attendance predictions.</div><a class="btn pri sm" href="#semcal">Set up</a></div>`;
  const ph = phaseOn(pl), t = sod(new Date()).getTime(), nextP = pl.phases.find(p => p.s.getTime() > t), left = d => Math.round((d.getTime() - t) / 864e5);
  const head = ph.name === "Lectures" ? `Lecture week ${ph.week}/${pl.weeks}` : ph.name === "Break week" ? "Break week — no lectures" : ph.name;
  const nxt = nextP ? `${nextP.em} ${nextP.name} starts in ${left(nextP.s)} day${left(nextP.s) === 1 ? "" : "s"} (${fmtD(nextP.s)})` : ph.name === "Vacation" ? `Vacation ends ${fmtD(ph.e)} — next semester ≈ ${fmtD(pl.nextStart)}` : `Semester ended ${fmtD(pl.phases[pl.phases.length - 1].e)}`;
  return `<div class="card" style="margin-top:16px"><div class="row"><div><div class="tiny">${esc(pl.sem)}</div><div class="bigres" style="font-size:22px">${ph.em} ${esc(head)}</div></div><div class="sp"></div><a class="btn sm" href="#semcal">📆 Edit</a></div>
    ${phaseBar(pl)}<div class="tiny" style="margin-top:6px">${esc(nxt)}${pl.breakWeeks ? ` · ${pl.breakWeeks} break week${pl.breakWeeks === 1 ? "" : "s"} added` : ""}</div></div>`;
}
function semcalView() {
  const sem = currentSem() || "Semester", pl = semPlan(sem), f = planForm(pl), brks = pl ? pl.breaks : breakRows().map(r => ({ id: r.ID, from: parseD(r.From), to: parseD(r.To || r.From), reason: r.Reason })).filter(b => b.from);
  const inp = (id, lbl, v, ex = "") => `<label class="f"><span>${lbl}</span><input id="${id}" ${ex} value="${esc(v)}"></label>`;
  return `<div class="grid g2"><div class="card"><h3>📆 ${esc(sem)} — dates</h3>
    <div class="tiny" style="margin-bottom:8px">Pattern: <b>${f.weeks} lecture weeks → study leave → exams → vacation</b>. Change any number or date — attendance prediction, reminders, Telegram and the timetable follow it.${serverReady() ? "" : " <span style='color:var(--warn)'>(Deploy the v5 Apps Script to sync this to your other devices.)</span>"}</div>
    <div class="fgrid">${inp("scst", "First lecture day", f.start, 'type="date"')}${inp("scw", "Lecture weeks", f.weeks, 'type="number" min="4" max="24"')}
    ${inp("scsl", "Study leave (weeks)", f.sl, 'type="number" min="0" max="8" step="0.5"')}${inp("scex", "Exam period (weeks)", f.ex, 'type="number" min="0" max="8" step="0.5"')}${inp("scvac", "Vacation (weeks)", f.vac, 'type="number" min="0" max="16"')}</div>
    <details style="margin-top:8px"><summary class="small">Exact dates (only if the university announced them)</summary><div class="fgrid" style="margin-top:8px">${inp("scslS", "Study leave starts", f.slS, 'type="date"')}${inp("scexS", "Exams start", f.exS, 'type="date"')}${inp("scvS", "Vacation starts", f.vS, 'type="date"')}${inp("scnx", "Next semester starts", f.nx, 'type="date"')}</div></details>
    <div class="row wrap" style="margin-top:12px"><button class="btn pri" data-px="plansave">💾 Save</button>${pl ? `<button class="btn" data-px="startnext">⏭ Start ${esc(nextSemName(sem))}</button>` : ""}</div></div>
  <div class="card"><h3>🗓 Timeline</h3>${pl ? phaseBar(pl) + `<div style="margin-top:10px">${pl.phases.map(p => `<div class="item"><div class="em">${p.em}</div><div class="bd"><div class="tt">${esc(p.name)}</div><div class="mt">${esc(fmtD(p.s))} → ${esc(fmtD(p.e))} · ${Math.round((p.e - p.s + 864e5) / 864e5 / 7 * 10) / 10} wk${p.name === "Lectures" ? ` (${pl.weeks} lecture + ${pl.breakWeeks} break)` : ""}</div></div></div>`).join("")}</div>` : `<div class="empty">Enter the first lecture day, then press Save</div>`}</div>
  <div class="card"><h3>🎌 Unexpected holidays / break weeks</h3><div class="tiny" style="margin-bottom:8px">Add any period with no lectures (strike, festival, closure…). If it covers 4+ days of a week, that week does not count as a lecture week and the whole plan shifts later.</div>
    ${brks.map(b => `<div class="item"><div class="em">🎌</div><div class="bd"><div class="tt">${esc(fmtD(b.from))} → ${esc(fmtD(b.to))}</div><div class="mt">${esc(b.reason || "")}</div></div><div class="acts"><button class="btn sm" data-px="bkdel:${esc(b.id)}">🗑</button></div></div>`).join("") || `<div class="tiny">None added</div>`}
    <div class="fgrid" style="margin-top:10px">${inp("bkf", "From", "", 'type="date"')}${inp("bkt", "To", "", 'type="date"')}${inp("bkr", "Reason", "", 'type="text" maxlength="60" placeholder="e.g. Vesak holidays"')}</div><button class="btn sm" data-px="bkadd">＋ Add</button></div>
  ${notifCard()}</div>`;
}

// ═════════ 🔔 IN-APP NOTIFICATIONS (shown by your phone / PC like a normal app) ═════════
const NTF = [["classes", "📘 Lectures (15 min before + starting)"], ["deadlines", "⏳ Deadlines & exams (1 day, 3 hours)"], ["daily", "☀️ Morning summary (busy-day warning)"], ["bedtime", "😴 Bedtime wind-down"], ["phase", "📆 Semester phase changes"]];
function notifCard() {
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  return `<div class="card"><h3>🔔 Notifications</h3><div class="tiny" style="margin-bottom:8px">${perm === "granted" ? "✅ Allowed on this device" : perm === "denied" ? "⛔ Blocked — allow notifications for this site in your browser settings" : perm === "unsupported" ? "Not supported in this browser" : "Allow notifications to get reminders"}.
    They appear while the app is open or running in the background. For reminders when the app is fully closed, the Telegram bot keeps working.</div>
    <div class="row wrap" style="margin-bottom:8px">${perm !== "granted" && perm !== "unsupported" ? `<button class="btn pri sm" data-px="ntfon">Enable</button>` : ""}<button class="btn sm" data-px="ntftest">🔔 Send test</button></div>
    ${NTF.map(([k, l]) => `<label class="row" style="gap:10px;padding:6px 0;cursor:pointer"><input type="checkbox" data-ntf="${k}" ${P.ns[k] ? "checked" : ""} style="width:auto"><span>${l}</span></label>`).join("")}</div>`;
}
async function pushNote(title, body, o = {}) {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const opt = { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: o.tag || "unihelp", renotify: false, vibrate: [120, 60, 120], data: { route: o.route || "home" }, timestamp: Date.now() };
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.showNotification(title, opt); else new Notification(title, opt); return true; } catch { return false; }
}
function once(key) { const n = Date.now(); Object.keys(P.ntf).forEach(k => { if (n - P.ntf[k] > 3 * 864e5) delete P.ntf[k]; }); if (P.ntf[key]) return false; P.ntf[key] = n; save(PK, P); return true; }
function cancelledToday(code) { const t = todayStr(); return rows("Attendance").some(r => String(r.Date).slice(0, 10) === t && sameCode(r["Subject Code"], code) && norm(r.Status).includes("cancel")); }
function notifTick() {
  if (!P.ns.on || !("Notification" in window) || Notification.permission !== "granted") return;
  const now = Date.now(), d0 = new Date(), day = ymd(d0), hr = d0.getHours() + d0.getMinutes() / 60;
  if (P.ns.classes) agenda(d0).filter(a => (a.kind === "lec" || a.kind === "extra") && ivOf(a)).forEach(a => {
    const [s, e] = ivOf(a), m = (s - now) / 60000, code = String(a.row["Subject Code"] || ""), id = (a.row.ID || code) + day; if (cancelledToday(code)) return;
    const att = (attSplit(currentSem()).subj[code] || {}).all, pc = att && att.t ? pctOf(att) : null, tail = [a.row.Location ? "📍 " + a.row.Location : "", pc !== null ? `🎓 ${pc.toFixed(0)}%${pc < 80 ? " ⚠️ attend!" : ""}` : ""].filter(Boolean).join(" · ");
    if (m <= 15 && m > 2 && once("c15_" + id)) pushNote(`📘 ${subjName(code)} · in ${Math.round(m)} min`, `${fmtT(hm(new Date(s)))}–${fmtT(hm(new Date(e)))}${tail ? "\n" + tail : ""}`, { tag: "c" + id, route: "schedule" });
    else if (m <= 2 && m > -5 && once("c0_" + id)) pushNote(`🚨 ${subjName(code)} — starting now`, tail || fmtT(hm(new Date(s))), { tag: "c" + id, route: "schedule" });
  });
  if (P.ns.deadlines) deadlines(12).forEach(({ r, t, exam }) => {
    const h = (t - now) / 36e5, nm = r.Name || r.Type, sub = r.Subject ? subjName(r.Subject) : "";
    if (h <= 24 && h > 4 && once("d24_" + r.ID)) pushNote(`${exam ? "📝" : "⏳"} ${nm} — due tomorrow`, `${fmtD(new Date(t))} ${fmtT(hm(new Date(t)))}${sub ? "\n📚 " + sub : ""}`, { tag: "d" + r.ID, route: "tasks" });
    else if (h <= 3 && h > 0 && once("d3_" + r.ID)) pushNote(`🔥 ${nm} — in ${h < 1 ? Math.round(h * 60) + " min" : Math.round(h) + " h"}`, sub || "Time to focus", { tag: "d" + r.ID, route: "focus" });
  });
  if (P.ns.daily && hr >= 7 && hr < 11 && once("daily_" + day)) { const inf = dayInfo(d0), pl = semPlan(), ph = pl && phaseOn(pl);
    if (inf.items) pushNote(`${inf.level ? (inf.level === 2 ? "🔥 Overloaded day" : "⚠️ Busy day") : "☀️ Good morning"} — ${plural(inf.items, "item")}`, inf.detail + (inf.clash.length ? `\n⛔ ${plural(inf.clash.length, "clash")}` : "") + (ph && ph.week ? `\n📆 Week ${ph.week}/${pl.weeks}` : ""), { tag: "daily", route: "home" }); }
  if (P.ns.bedtime) { const c = capacity(0); if (now >= c.bedAt.getTime() - 30 * 6e4 && now < c.bedAt.getTime() && once("bed_" + day)) pushNote("😴 Wind down", `Bedtime ≈ ${fmtT(hm(c.bedAt))} — screens off, tomorrow's you says thanks`, { tag: "bed", route: "sleep" }); }
  if (P.ns.phase && hr >= 7.5) { const pl = semPlan(); if (pl) { const p = pl.phases.find(p => ymd(p.s) === day); if (p && once("ph_" + p.name + day)) pushNote(`${p.em} ${p.name} starts today`, `${fmtD(p.s)} → ${fmtD(p.e)}`, { tag: "phase", route: "semcal" }); } }
}
setInterval(() => { try { notifTick(); } catch (e) { console.error(e); } }, 30000); setTimeout(() => { try { notifTick(); } catch { } }, 4000);
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.route) location.hash = "#" + e.data.route; });

// delegated clicks for the new cards
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-px]"); if (!b) return;
  const [a, ...rest] = b.dataset.px.split(":"), arg = rest.join(":"), sem = currentSem() || "Semester";
  if (a === "plansave") { const f = readPlan(); if (!f.start) return toast("Pick the first lecture day"); savePlanRow(sem, f); toast("📆 Calendar saved"); redraw(); }
  else if (a === "bkadd") { const f = ($("#bkf") || {}).value, t = ($("#bkt") || {}).value || f; if (!f) return toast("Pick the first day"); putSheet("Break Weeks", { ID: "bw_" + uid(), Semester: sem, From: f, To: t, Reason: (($("#bkr") || {}).value || "").trim() }, "breakL"); toast("🎌 Break added — plan shifted"); redraw(); }
  else if (a === "bkdel") { if (serverReady()) del("Break Weeks", arg); else { P.breakL = P.breakL.filter(x => x.ID !== arg); save(PK, P); } redraw(); }
  else if (a === "startnext") { const pl = semPlan(sem); if (!pl) return; const nm = nextSemName(sem); if (!confirm(`Start ${nm} on ${fmtD(pl.nextStart)}?\nSame 14-week pattern is copied — you can edit it after.`)) return;
    const f = planForm(pl); f.start = ymd(pl.nextStart); f.slS = f.exS = f.vS = f.nx = ""; savePlanRow(nm, f);
    const sr = rows("SemSettings")[0]; upsert("SemSettings", { ID: sr ? String(sr.ID) : "1", Current_Semester: nm, Semester_Status: "Active" }); toast("⏭ " + nm + " started"); redraw(); }
  else if (a === "ntfon") { Notification.requestPermission().then(r => { toast(r === "granted" ? "Notifications on ✓" : "Permission not given"); redraw(); }); }
  else if (a === "ntftest") { if (Notification.permission !== "granted") return toast("Enable notifications first"); pushNote("✅ UniHelp notifications work", "You will get lecture, deadline and bedtime reminders here.", { tag: "test", route: "home" }); }
});
document.addEventListener("change", e => { const k = e.target && e.target.dataset && e.target.dataset.ntf; if (k) { P.ns[k] = e.target.checked; save(PK, P); } });

ROUTES.semcal = ["📆", "Semester"]; VIEWS.semcal = semcalView; BIND.semcal = () => { };
SIDE.splice(SIDE.indexOf("plan") + 1, 0, "semcal");

// ═════════ 📎 TASK FILES — any format, many at once; they also appear in Materials ═════════
CAT_EMOJI["Task Files"] = "📎";
const fileIcon = n => ({ pdf: "📕", doc: "📘", docx: "📘", ppt: "📙", pptx: "📙", xls: "📗", xlsx: "📗", csv: "📗", zip: "🗜", rar: "🗜", "7z": "🗜", txt: "📄", md: "📄", png: "🖼", jpg: "🖼", jpeg: "🖼", gif: "🖼", webp: "🖼", mp4: "🎞", mp3: "🎵", py: "🧩", java: "🧩", js: "🧩" })[String(n).split("?")[0].split(".").pop().toLowerCase()] || "📎";
const taskFiles = (id, name) => rows("Study_Materials").filter(r => r.Material_ID && (r["Task ID"] ? r["Task ID"] === id : (r.Task && name && r.Task === name)));
function addAttachDrop(form, row) {
  const lab = form.elements.Link.closest("label"), box = document.createElement("div"); box.className = "dz full attbox";
  box.innerHTML = `<div class="attdz">📎 <b>Attach files</b> — PDF, Word, PowerPoint, Excel, images, zip…<br><span class="tiny">Drop many at once or tap to choose · up to 12 MB each · they also show in Materials</span></div><div class="attlist small"></div><input type="file" multiple hidden>`;
  lab.parentNode.insertBefore(box, lab);
  const inp = $("input[type=file]", box), list = $(".attlist", box), pending = [];
  const draw = () => {
    const ex = row ? taskFiles(row.ID, row.Name) : [];
    list.innerHTML = ex.map(m => `<div class="attrow"><span>${fileIcon(m.Document_Title)}</span><a href="${esc(m.File)}" target="_blank" rel="noopener">${esc(m.Document_Title)}</a><button type="button" class="btn sm dan" data-rm="${esc(m.Material_ID)}" title="Remove">✕</button></div>`).join("")
      + pending.map(p => `<div class="attrow"><span>${p.state === "ok" ? "✅" : p.state === "err" ? "❌" : "⏳"}</span><span>${fileIcon(p.name)} ${esc(p.name)}</span><span class="tiny" style="color:${p.state === "err" ? "var(--bad)" : "inherit"}">${esc(p.msg || "")}</span></div>`).join("");
    $$("[data-rm]", list).forEach(b => b.onclick = e => { e.stopPropagation(); if (confirm("Remove this file from the task and from Materials?")) { del("Study_Materials", b.dataset.rm); draw(); } });
  };
  const handle = async files => {
    files = [...files]; let n = 0;
    for (const f of files) {
      const p = { name: f.name, state: "up", msg: `uploading ${++n}/${files.length}…` }; pending.push(p); draw();
      try { const up = await uploadFile(/^image\//.test(f.type) && f.size > 1.5e6 ? await shrinkImage(f) : f); p.url = up.url; p.state = "ok"; p.msg = "";
        if (/^image\//.test(f.type) && !form.elements.Image.value) form.elements.Image.value = up.url; }
      catch (e) { p.state = "err"; p.msg = e.message; }
      draw();
    }
  };
  box.onclick = e => { if (e.target.closest("button,a") || e.target === inp) return; inp.click(); };
  inp.onchange = () => { handle(inp.files); inp.value = ""; };
  box.ondragover = e => { e.preventDefault(); box.classList.add("over"); }; box.ondragleave = () => box.classList.remove("over");
  box.ondrop = e => { e.preventDefault(); e.stopPropagation(); box.classList.remove("over"); handle(e.dataTransfer.files); };
  const orig = form.onsubmit;
  form.onsubmit = e => {
    if (pending.some(p => p.state === "up")) { e.preventDefault(); return toast("⏳ Wait — files are still uploading"); }
    const before = new Set(rows("Main Table").map(r => r.ID)), name = form.elements.Name.value, subj = form.elements.Subject.value, sem = form.elements.Semester.value, ok = pending.filter(p => p.state === "ok");
    orig(e);
    const id = row ? row.ID : (rows("Main Table").find(r => !before.has(r.ID)) || {}).ID;
    if (!id || !ok.length) return;
    ok.forEach(p => upsert("Study_Materials", { Material_ID: uid(), Document_Title: p.name, Subject_Code: subj, "Subject Name": subj ? subjName(subj) : "", Category: "Task Files", File: p.url, Semester: sem || currentSem(), Upload_Date: todayStr(), Task: name, "Task ID": id }));
    toast(`📎 ${ok.length} file${ok.length === 1 ? "" : "s"} saved to the task and Materials`);
  };
  draw();
}
const _otf = openTaskForm;
openTaskForm = row => { _otf(row); try { addAttachDrop($("#frm"), row); } catch (e) { console.error(e); } };
function openTaskFiles(id) {
  const t = rows("Main Table").find(r => r.ID === id), list = taskFiles(id, t && t.Name); if (!list.length) return toast("No files on this task");
  const sh = $("#sheet"); sh.classList.remove("wide");
  sh.innerHTML = `<div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1;min-width:0;overflow-wrap:anywhere">📎 ${esc(t ? t.Name : "Task files")}</h2><button class="btn sm" id="tfclose">✕</button></div>
    ${list.map(r => `<div class="item"><div class="em">${fileIcon(r.Document_Title)}</div><div class="bd"><div class="tt">${esc(r.Document_Title)}</div><div class="mt">${r.Upload_Date ? esc(fmtD(parseD(r.Upload_Date))) : ""}</div></div><div class="acts"><button class="btn sm" data-tfopen="${esc(r.Material_ID)}">👁 Open</button></div></div>`).join("")}
    <div class="row" style="margin-top:12px"><button class="btn" id="tfall">All files in Materials →</button></div>`;
  $("#modal").classList.add("on"); $("#tfclose").onclick = closeModal;
  $$("[data-tfopen]", sh).forEach(b => b.onclick = () => { const r = rows("Study_Materials").find(x => x.Material_ID === b.dataset.tfopen); if (r) openViewer(r); });
  $("#tfall").onclick = () => { S.ui.matCat = "Task Files"; S.ui.matSub = ""; closeModal(); location.hash = "#materials"; render.force = true; render(); };
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-tfiles]"); if (b) { e.stopPropagation(); e.preventDefault(); openTaskFiles(b.dataset.tfiles); } }, true);
function injectTaskFiles(view) {
  $$(".item", view).forEach(el => {
    if (el.querySelector("[data-tfiles]")) return;
    const idEl = el.dataset.edit ? el : el.querySelector("[data-focus],[data-done],[data-edit]"), id = el.dataset.edit || (idEl && (idEl.dataset.focus || idEl.dataset.done || idEl.dataset.edit)); if (!id) return;
    const t = rows("Main Table").find(r => r.ID === id); if (!t) return; const n = taskFiles(id, t.Name).length; if (!n) return;
    const b = `<button class="btn sm" data-tfiles="${esc(id)}" title="${n} attached file${n === 1 ? "" : "s"}">📎 ${n}</button>`, acts = el.querySelector(".acts");
    if (acts) acts.insertAdjacentHTML("afterbegin", b); else el.insertAdjacentHTML("beforeend", `<div class="acts">${b}</div>`);
  });
  if (route() === "materials") $$("[data-mat]", view).forEach(el => { if (el.querySelector(".fromtask")) return; const r = rows("Study_Materials").find(x => x.Material_ID === el.dataset.mat); if (r && r.Task) { const mt = el.querySelector(".mt") || el.querySelector(".bd"); if (mt) mt.insertAdjacentHTML("beforeend", ` <span class="pill fromtask" title="Attached to a task">📋 ${esc(r.Task)}</span>`); } });
}

// ═════════ readable summaries for the AI (so it can answer about Planner, Sleep, Semester, Focus) ═════════
const sleepText = () => { const s = P.sleep.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 14); if (!s.length) return "SLEEP: nothing logged yet (the student can log it in Sleep).";
  const avg = s.reduce((a, x) => a + x.h, 0) / s.length; return `SLEEP (goal ${P.set.sleepH} h, wake ${P.set.wake}): avg ${avg.toFixed(1)} h over ${s.length} nights\n` + s.map(x => `${x.d}: ${x.bed}→${x.wake} = ${x.h.toFixed(1)} h (rest ${x.q}/5)`).join("\n"); };
const focusText = () => { const g = gardenStats(), wk = P.dist.filter(x => x.t > Date.now() - 7 * 864e5), by = {}; wk.forEach(x => { const n = DT[x.k] ? DT[x.k][1] : "Other"; by[n] = (by[n] || 0) + 1; });
  return `GARDEN: ${g.rare} rare plants, longest streak ${g.longest} days, best day ${g.bestDay || "-"} (${g.bestMin} min), favourite study hour ${g.favHour >= 0 ? hourLbl(g.favHour) : "-"}\nDISTRACTIONS last 7 days: ${wk.length} (${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + v).join(", ") || "none"})\nPOMODORO TASK LIST: ${P.pq.map(x => x.name || (rows("Main Table").find(r => r.ID === x.id) || {}).Name).join("; ") || "empty"}`; };
const stressText = () => { const s = stress(); return `STRESS (next 7 days): ${s.label} (score ${s.score.toFixed(0)}) — ${s.sub}. ${s.advice.join(" ")}`; };
const capText = () => [0, 1].map(d => { const c = capacity(d); return `${d ? "TOMORROW" : "TODAY"} study capacity: ${fmtHm(c.studyH)} realistic (${fmtHm(c.winH)} awake, lectures ${fmtHm(c.lecH)}, free ${fmtHm(c.freeH)}, breaks ${fmtHm(c.restH)}; sleep goal ${P.set.sleepH} h)`; }).join("\n");
const nowText = () => { const s = studyNow(); return `WHAT TO STUDY NOW: ${s.late ? "past bedtime" : s.inClass ? "in class" : fmtHm(s.free / 60) + " free"}\n` + (s.list.map((c, i) => `${i + 1}. ${c.r.Name} (${c.why.join(", ")})`).join("\n") || "no pending tasks"); };
window.UniPlus = {
  phaseNow: () => { const pl = semPlan(); if (!pl) return "no semester calendar set"; const ph = phaseOn(pl); return `${currentSem()}: ${ph.name}${ph.week ? " — lecture week " + ph.week + "/" + pl.weeks : ""}`; },
  planText: () => { const pl = semPlan(); if (!pl) return "Not set yet (the student can set it in Semester)."; return `${pl.sem}: ` + pl.phases.map(p => `${p.name} ${fmtD(p.s)}→${fmtD(p.e)}`).join(" | ") + ` | lecture weeks ${pl.weeks}, remaining ≈ ${remWeeks(pl).toFixed(1)}` + (pl.breaks.length ? " | breaks: " + pl.breaks.map(b => `${fmtD(b.from)}→${fmtD(b.to)} ${b.reason || ""}`).join("; ") : "") + ` | today: ${phaseOn(pl).name}`; },
  attText: () => { const sem = currentSem(), A = attSplit(sem), pl = semPlan(sem), rw = pl ? remWeeks(pl) : 0, rt = rateMap(sem, pl), ex = futureExtra(sem);
    return "PREDICTION to end of semester (80% target): " + Object.keys(A.subj).map(c => { const k = c.toUpperCase(), f = Math.round(((rt[k + "|L"] || 0) + (rt[k + "|P"] || 0)) * rw) + (ex[k + "|L"] || 0) + (ex[k + "|P"] || 0); return `${subjName(c)}: ${projPill(A.subj[c].all, f).replace(/<[^>]+>/g, "")}`; }).join("; "); },
  sleepText, focusText, stressText, capText, nowText
};


buildNav(); render.force = true; render();
})();

(() => { const _s = VIEWS.settings; VIEWS.settings = () => `<div class="card" style="margin-bottom:16px"><h3>📆 Semester calendar</h3><div class="tiny" style="margin-bottom:8px">14 lecture weeks → study leave → exams → vacation. Edit dates, lecture weeks and break weeks.</div><a class="btn pri" href="#semcal">Edit semester dates</a></div>` + _s(); })();
render.force = true; render();
