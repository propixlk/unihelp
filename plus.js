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

// ═════════ storage ═════════
const PK = "uh_plus";
const P = Object.assign({ sleep: [], dist: [], pq: [], cur: "", auto: false, set: {} }, load(PK, {}) || {});
["sleep", "dist", "pq"].forEach(k => { if (!Array.isArray(P[k])) P[k] = []; });
P.set = Object.assign({ sleepH: 8, freeH: 3, wake: "06:00" }, P.set || {});
const saveP = () => save(PK, P);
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
function skipCard(sem) {
  const A = attSplit(sem);
  if (!A.all.t) return "";
  const up = {}; let uL = 0, uP = 0;
  for (let i = 0; i < 7; i++) agenda(startOfDay(i)).forEach(a => {
    if ((a.kind !== "lec" && a.kind !== "extra") || !a.row) return;
    const k = kindOf(a.row), c = String(a.row["Subject Code"] || "").trim().toUpperCase(); if (k === "P") uP++; else uL++;
    if (c) { up[c] = up[c] || { L: 0, P: 0 }; up[c][k]++; }
  });
  const line = (lbl, b) => `<div class="skiprow"><span>${lbl}</span><span class="sp"></span><b style="color:${pcol(pctOf(b))}">${b.t ? pctOf(b).toFixed(0) + "%" : "—"}</b>${skipPill(b)}</div>`;
  const subs = Object.keys(A.subj).sort((a, b) => (pctOf(A.subj[a].all) ?? 101) - (pctOf(A.subj[b].all) ?? 101));
  return `<div class="card"><h3>🎓 Can I skip? · 80% target</h3>
    ${line("📊 Combined", A.all)}${A.L.t ? line("📘 Lectures", A.L) : ""}${A.P.t ? line("🔬 Practicals", A.P) : ""}
    <div class="tiny" style="margin:6px 0 4px">Next 7 days: ${plural(uL, "lecture")}${uP ? " · " + plural(uP, "practical") : ""} scheduled${A.all.t && canSkip(A.all) != null && needRow(A.all) === 0 ? ` — you can miss up to ${canSkip(A.all)} in total` : ""}.</div>
    ${subs.map(c => { const x = A.subj[c], u = up[c.toUpperCase()];
      return `<div class="item"><div class="bd"><div class="row"><div class="tt sp">${esc(subjName(c))}</div><b style="color:${pcol(pctOf(x.all))}">${x.all.t ? pctOf(x.all).toFixed(0) + "%" : "—"}</b></div>
      <div class="bar" style="margin:6px 0 4px"><i style="width:${pctOf(x.all) ?? 0}%;background:${pcol(pctOf(x.all))}"></i></div>
      <div class="mt">${skipPill(x.all)}${u ? ` <span class="tiny">· next 7d: ${u.L ? u.L + "📘" : ""} ${u.P ? u.P + "🔬" : ""}</span>` : ""}</div>
      ${x.L.t && x.P.t ? `<div class="subline"><span>📘 ${pctOf(x.L).toFixed(0)}% · ${needRow(x.L) ? `<b style="color:var(--bad)">attend ${needRow(x.L)}</b>` : `skip ${canSkip(x.L)}`}</span><span>🔬 ${pctOf(x.P).toFixed(0)}% · ${needRow(x.P) ? `<b style="color:var(--bad)">attend ${needRow(x.P)}</b>` : `skip ${canSkip(x.P)}`}</span></div>` : ""}
      </div></div>`; }).join("")}
    <div class="tiny" style="margin-top:8px">Skipping adds a lecture you don't attend. “Can skip” = how many more you can miss and still stay ≥ 80%.</div></div>`;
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
  if (t.id === "slr" || t.id === "frr") { const v = parseFloat(t.value); if (t.id === "slr") { P.set.sleepH = v; $("#slv").textContent = v + " h"; } else { P.set.freeH = v; $("#frv").textContent = v + " h"; } saveP(); const cb = $("#capbody"); if (cb) cb.innerHTML = capBody(capacity(S.ui.capDay || 0)); }
  if (t.id === "wkt" && /^\d{2}:\d{2}$/.test(t.value)) { P.set.wake = t.value; saveP(); const cb = $("#capbody"); if (cb) cb.innerHTML = capBody(capacity(S.ui.capDay || 0)); }
});
document.addEventListener("change", e => { if (e.target && e.target.id === "pqauto") { P.auto = e.target.checked; saveP(); } });

// ═════════ routes ═════════
ROUTES.plan = ["🧭", "Planner"]; ROUTES.sleep = ["😴", "Sleep"];
SIDE.splice(SIDE.indexOf("focus") + 1, 0, "plan", "sleep");
VIEWS.more = () => `<div class="grid g3">${["coach", "plan", "sleep", "analytics", "attendance", "results", "materials", "notes", "people", "settings"].filter(r => ROUTES[r]).map(r => `<a class="card" href="#${r}" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:6px;align-items:flex-start">
  <span style="font-size:28px">${ROUTES[r][0]}</span><b>${ROUTES[r][1]}</b></a>`).join("")}</div>`;
VIEWS.plan = () => `<div class="grid g2">${nowCard(false)}${stressCard()}${capCard()}${deadlineCard(8)}</div>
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
  let h = _home().replace('<div class="tiles">', () => alertCard() + '<div class="tiles">');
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
    $$(".wday h4", view).forEach((h, i) => { if (h.querySelector(".bz")) return; const inf = dayInfo(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)); h.insertAdjacentHTML("beforeend", (badge(inf) || "") + clashBadge(inf)); });
  }
  $$(".mcal .d[data-day]", view).forEach(c => { const inf = dayInfo(parseD(c.dataset.day)); if (inf.level) c.classList.add(inf.level === 2 ? "heavy" : "busy"); });
  $$("h3", view).filter(h => h.textContent.trim().startsWith("📌") && !h.querySelector(".bz")).forEach(h => {
    const inf = dayInfo(S.ui.calSel ? parseD(S.ui.calSel) : now); h.insertAdjacentHTML("beforeend", " " + badge(inf) + clashBadge(inf));
    const c = h.closest(".card"); if (c && inf.clash.length) h.insertAdjacentHTML("afterend", clashLines(inf));
  });
}
const _render = render;
render = function () {
  _render.apply(this, arguments);
  try { const v = $("#view"); if (v) { injectMats(v); decorate(v); applyMore(v); } } catch (err) { console.error(err); }
};
render.force = !!_render.force;

buildNav(); render.force = true; render();
})();
