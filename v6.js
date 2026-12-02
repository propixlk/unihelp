/* UniHelp v6 add-on (loads after app.js)
 *  1) Lecture vs Practical — separate in timetable, extra lectures and attendance
 *  2) 🌱 Grow-plant focus mode (no clock) + garden
 * Needs a "Type" column on Timetable / ExtraLec / Attendance — the updated UniHelp_v4.gs adds it automatically. */
(() => {
"use strict";

// ═════════ 1. LECTURE / PRACTICAL ═════════
const kind = r => /pract|lab/i.test(String((r && r.Type) || "")) ? "P" : "L";   // empty Type = Lecture
const KL = { L: "Lecture", P: "Practical" }, KE = { L: "📘", P: "🔬" };
const sameCode = (a, b) => String(a || "").trim().toUpperCase() === String(b || "").trim().toUpperCase();
const hasP = c => ["Timetable", "ExtraLec", "Attendance"].some(n => rows(n).some(r => sameCode(r["Subject Code"], c) && kind(r) === "P"));
const isAtt = s => { s = norm(s); return (s.includes("attend") && !s.includes("not")) || s.includes("present"); };
const pill = k => `<span class="pill ${k === "P" ? "warn" : "acc"}">${KE[k]} ${KL[k]}</span>`;
const colr = p => p == null ? "var(--tx3)" : p < 80 ? "var(--bad)" : p < 90 ? "var(--warn)" : "var(--ok)";

// today / calendar items get a Practical label
const _ag = agenda;
agenda = d => _ag(d).map(a => (a.kind === "lec" || a.kind === "extra") && kind(a.row) === "P"
  ? { ...a, emoji: "🔬", title: a.title.replace(/ \(Extra\)$/, "") + " · Practical" + (a.kind === "extra" ? " (Extra)" : "") } : a);

// "CODE·P" / "CODE·L" resolve to "Name (Practical)" / "Name (Lecture)" so charts show proper names
const _sm = subjMap;
subjMap = () => { const m = _sm(); Object.keys(m).forEach(k => { const n = m[k].SubjectName;
  m[k + "·P"] = { ...m[k], SubjectName: n + " (Practical)" }; m[k + "·L"] = { ...m[k], SubjectName: n + " (Lecture)" }; }); return m; };

// Home keeps the combined per-subject numbers; the Attendance page asks for the split version
const _as = attendanceStats; let SPLIT = false;
attendanceStats = sem => SPLIT ? splitStats(sem) : _as(sem);
function splitStats(sem) {
  const m = {}, hp = {}, P = c => hp[c] ?? (hp[c] = hasP(c));
  rows("Attendance").forEach(r => {
    if (sem && String(r.Semester || "").trim() !== sem) return;
    const c = String(r["Subject Code"] || "").trim(); if (!c) return;
    const k = kind(r) === "P" ? c + "·P" : P(c) ? c + "·L" : c, s = norm(r.Status), o = m[k] = m[k] || { present: 0, total: 0, canceled: 0 };
    if (s.includes("cancel")) { o.canceled++; return; }
    o.total++; if (isAtt(s)) o.present++;
  });
  Object.values(m).forEach(v => v.pct = v.total ? v.present / v.total * 100 : null);
  return m;
}

// timetable + extra lecture forms get a Type field
const dayOpts = () => DAYS.slice(1).concat("Sunday");
const subjChange = f => { f.elements["Subject Name"].value = subjName(f.elements["Subject Code"].value); };
openTTForm = row => openForm({ title: row ? "Edit class" : "Add weekly class", sheet: "Timetable", row: row && { ...row, Type: KL[kind(row)] }, fields: [
  { k: "Subject Code", type: "select", full: true, options: () => subjOptions(currentSem()).length ? subjOptions(currentSem()) : subjOptions(), onChange: subjChange },
  { k: "Subject Name", full: true },
  { k: "Type", label: "Type (Lecture / Practical)", type: "select", options: ["Lecture", "Practical"], def: "Lecture", full: true },
  { k: "Day of Week", type: "select", options: dayOpts, def: () => DAYS[new Date().getDay()] }, { k: "Location" },
  { k: "Start Time", type: "time", req: true }, { k: "End Time", type: "time" },
  { k: "Lecturer", type: "select", options: () => rows("Teacher").map(t => [t.ID, `${t.Name} (${t.Subject})`]) },
  { k: "Semester", type: "select", options: () => semesters(), def: currentSem }, { k: "Note", type: "textarea", full: true }] });
openExForm = row => openForm({ title: row ? "Edit extra class" : "Add extra class", sheet: "ExtraLec", row: row && { ...row, Type: KL[kind(row)] }, fields: [
  { k: "Subject Code", type: "select", options: () => subjOptions(), full: true, onChange: subjChange }, { k: "Subject Name", full: true },
  { k: "Type", type: "select", options: ["Lecture", "Practical"], def: "Lecture" }, { k: "Day", type: "date", req: true, def: todayStr },
  { k: "Semester", type: "select", options: () => semesters(), def: currentSem },
  { k: "Start Time", type: "time", req: true }, { k: "End Time", type: "time" }, { k: "Location", type: "textarea", full: true }] });

const _bs = BIND.schedule;
BIND.schedule = () => {
  _bs();
  $$("[data-tt]").forEach(el => { const r = rows("Timetable").find(x => x.ID === el.dataset.tt); if (r && kind(r) === "P") { el.classList.add("prac"); el.insertAdjacentHTML("afterbegin", pill("P") + " "); } });
  $$("[data-ex]").forEach(el => { const r = rows("ExtraLec").find(x => x.ID === el.dataset.ex), t = $(".tt", el); if (r && kind(r) === "P" && t) t.insertAdjacentHTML("afterbegin", pill("P") + " "); });
};

// attendance: one record per date + subject + type
const recOn = (d, c, k) => rows("Attendance").find(r => String(r.Date).slice(0, 10) === d && sameCode(r["Subject Code"], c) && kind(r) === k);
function markAtt(c, k, status, d = todayStr(), sem = currentSem()) {
  const ex = recOn(d, c, k);
  upsert("Attendance", { "Attendance ID": ex ? ex["Attendance ID"] : uid(), Date: d, "Subject Code": c, Type: KL[k], Status: status, "Semester Week": semWeek(parseD(d)) || "", Semester: sem });
}
const attRow = (k, v) => { v = v || { present: 0, total: 0, canceled: 0, pct: null }; const p = v.pct ?? 0;
  return `<div class="row" style="margin-top:8px">${pill(k)}<span class="sp"></span><b style="color:${colr(v.pct)}">${v.pct == null ? "—" : p.toFixed(0) + "%"}</b></div>
  <div class="bar" style="margin:5px 0 3px"><i style="width:${p}%;background:${colr(v.pct)}"></i></div>
  <div class="mt">${v.present}/${v.total} attended${v.canceled ? ` · ${v.canceled} canceled` : ""}${v.total && p < 80 ? ` · attend ${Math.max(0, Math.ceil((0.8 * v.total - v.present) / 0.2))} in a row to reach 80%` : ""}</div>`; };

VIEWS.attendance = () => {
  const t = S.ui.attTab || "mark", sem = S.ui.attSem || currentSem(), now = new Date();
  const tabs = `<div class="chips"><button class="chip ${t === "mark" ? "on" : ""}" data-at="mark">✍️ Mark</button><button class="chip ${t === "analysis" ? "on" : ""}" data-at="analysis">📊 Analysis</button></div>`;
  if (t === "analysis") { SPLIT = true; try { return tabs + attAnalysis(sem); } finally { SPLIT = false; } }
  const st = splitStats(sem), seen = new Set(), comb = _as(sem);
  const today = agenda(now).filter(a => (a.kind === "lec" || a.kind === "extra") && a.row["Subject Code"]).filter(a => {
    const key = String(a.row["Subject Code"]).trim().toUpperCase() + kind(a.row); return seen.has(key) ? false : (seen.add(key), true); });
  let P = 0, Tt = 0; Object.values(comb).forEach(v => { P += v.present; Tt += v.total; });
  const subs = [...new Set([...rows("Subject").filter(s => s.SubjectCode && s.Semester === sem).map(s => String(s.SubjectCode).trim()), ...Object.keys(comb)])];
  const recent = rows("Attendance").filter(r => r["Attendance ID"] && String(r.Semester || "").trim() === sem).sort((a, b) => String(b.Date).localeCompare(String(a.Date))).slice(0, 25);
  const wk = semWeek();
  return tabs + `<div class="row wrap" style="margin-bottom:14px"><select id="asem" style="width:auto">${semesters().map(s => `<option ${s === sem ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
    <div class="sp"></div><div class="pill ${Tt && P / Tt < .8 ? "bad" : "ok"}" style="font-size:14px;padding:6px 12px">Overall ${Tt ? (P / Tt * 100).toFixed(1) : "—"}%</div></div>
  <div class="grid g2">
    <div class="card"><h3>✍️ Today — ${esc(fmtD(now))}${wk ? " · Week " + wk : ""}</h3>
      ${today.map(a => { const c = String(a.row["Subject Code"]).trim(), k = kind(a.row), m = recOn(todayStr(), c, k);
        return `<div class="item"><div class="em">${KE[k]}</div><div class="bd"><div class="tt">${esc(subjName(c))}</div><div class="mt">${pill(k)} ${esc(fmtT(hm(a.t)))}${a.end ? "–" + esc(fmtT(a.end)) : ""} ${m ? statusPill(m.Status) : ""}</div></div>
        <div class="acts"><button class="btn sm" data-att="${esc(c)}|${k}|Attended" title="Attended">✅</button><button class="btn sm" data-att="${esc(c)}|${k}|Not Attended" title="Not attended">❌</button><button class="btn sm" data-att="${esc(c)}|${k}|Canceled" title="Canceled">🚫</button></div></div>`; }).join("")
        || `<div class="empty">No lectures or practicals in today's timetable 🎉</div>`}
      <div class="row wrap" style="margin-top:10px"><button class="btn pri" id="aadd">＋ Add missed day</button></div>
      <div class="tiny" style="margin-top:8px">Missed marking a day? Use “Add missed day” to record any past date. Marking 🚫 Canceled <b>before</b> a class stops its Telegram reminders.</div></div>
    <div class="card"><h3>📊 By subject</h3>${subs.map(c => { const p = hasP(c);
      return `<div class="item"><div class="bd"><div class="tt">${esc(subjName(c))}</div>${attRow("L", st[p ? c + "·L" : c])}${p ? attRow("P", st[c + "·P"]) : ""}</div></div>`; }).join("") || `<div class="empty">No subjects for this semester</div>`}</div>
    <div class="card"><h3>🕘 Recent records</h3>${recent.map(r => `<div class="item"><div class="bd"><div class="tt">${esc(subjName(r["Subject Code"]))}</div>
      <div class="mt">${esc(fmtD(parseD(r.Date)))}${r["Semester Week"] ? " · Week " + esc(r["Semester Week"]) : ""} · ${pill(kind(r))} ${statusPill(r.Status)}</div></div>
      <div class="acts"><button class="btn sm" data-aedit="${esc(r["Attendance ID"])}">✎</button><button class="btn sm" data-adel="${esc(r["Attendance ID"])}">🗑</button></div></div>`).join("") || `<div class="empty">No records</div>`}</div>
  </div>`;
};
function openAttForm(row) {
  const ok = f => { const c = f.elements["Subject Code"].value, ty = f.elements.Type, allow = !c || hasP(c);   // Practical only for subjects that have one
    [...ty.options].forEach(o => { o.disabled = o.value === "Practical" && !allow; }); if (!allow && ty.value === "Practical") ty.value = "Lecture"; };
  const form = openForm({ title: row ? "Edit attendance record" : "Add missed / past attendance", sheet: "Attendance", onDelete: false, row: row && { ...row, Type: KL[kind(row)] }, fields: [
    { k: "Date", type: "date", req: true, def: todayStr, onChange: f => { f.elements["Semester Week"].value = semWeek(parseD(f.elements.Date.value)) || ""; } },
    { k: "Subject Code", label: "Subject", type: "select", full: true, onChange: ok, options: () => subjOptions(S.ui.attSem || currentSem()).length ? subjOptions(S.ui.attSem || currentSem()) : subjOptions() },
    { k: "Type", type: "select", options: ["Lecture", "Practical"], def: "Lecture" },
    { k: "Status", type: "select", options: ["Attended", "Not Attended", "Canceled"], def: "Attended" },
    { k: "Semester", type: "select", options: () => semesters(), def: () => S.ui.attSem || currentSem() },
    { k: "Semester Week", type: "number", def: () => semWeek() || "" }] });
  ok(form);
  if (!row) form.addEventListener("submit", e => {
    const d = form.elements.Date.value, c = form.elements["Subject Code"].value, k = form.elements.Type.value === "Practical" ? "P" : "L";
    if (c && recOn(d, c, k)) { e.preventDefault(); e.stopImmediatePropagation(); toast("Already recorded for that day — edit it from Recent records"); } }, true);
}
BIND.attendance = () => {
  const re = () => { render.force = true; render(); };
  $$("[data-at]").forEach(b => b.onclick = () => { S.ui.attTab = b.dataset.at; re(); });
  $("#asem").onchange = e => { S.ui.attSem = e.target.value; re(); };
  $$("[data-att]").forEach(b => b.onclick = () => { const [c, k, s] = b.dataset.att.split("|"); markAtt(c, k, s); toast(`${subjName(c)} · ${KL[k]}: ${s}`); });
  $$("[data-adel]").forEach(b => b.onclick = () => { if (confirm("Delete this record?")) del("Attendance", b.dataset.adel); });
  $$("[data-aedit]").forEach(b => b.onclick = () => openAttForm(rows("Attendance").find(r => r["Attendance ID"] === b.dataset.aedit)));
  if ($("#aadd")) $("#aadd").onclick = () => openAttForm();
};

// ═════════ 2. 🌱 GROW-PLANT FOCUS MODE ═════════
const plantOn = () => S.settings.pomo.style === "plant" && T.st.mode === "focus";
const WK = "uh_wilt";
const stageOf = p => p < .08 ? "🌰 Planting the seed…" : p < .25 ? "🌱 Sprouting" : p < .5 ? "🌿 Growing strong" : p < .75 ? "🍃 Leafing out" : p < .97 ? "🌷 Budding…" : "🌸 In full bloom!";

function plantSVG(p) {
  const g = (a, b) => Math.min(1, Math.max(0, (p - a) / (b - a))), base = 194, H = 10 + 132 * Math.pow(p, .85), top = base - H, f = n => n.toFixed(1);
  let s = `<svg viewBox="0 0 200 240" role="img" aria-label="Growing plant"><circle cx="100" cy="120" r="${64 + p * 28}" fill="#34d399" fill-opacity="${(.05 + .09 * p).toFixed(3)}"/>`
    + `<path d="M62 198h76l-9 36H71z" fill="#c9693f"/><rect x="56" y="190" width="88" height="13" rx="6" fill="#e0825a"/><ellipse cx="100" cy="192" rx="38" ry="5" fill="#4a3322"/>`;
  if (p < .07) s += `<ellipse cx="100" cy="190" rx="10" ry="4" fill="#6b4a30"/>`;
  s += `<path d="M100 ${base} C90 ${f(base - H * .35)} 110 ${f(base - H * .7)} 100 ${f(top)}" stroke="#2fb67a" stroke-width="${f(3 + p * 4)}" fill="none" stroke-linecap="round"/>`;
  for (let k = 0; k < 6; k++) {
    const sz = g(.1 + k * .11, .26 + k * .11); if (sz <= 0) continue;
    const side = k % 2 ? 1 : -1, y = base - H * (.2 + .13 * k), sc = sz * (1 - k * .05);
    s += `<g transform="translate(100 ${f(y)}) scale(${(side * sc).toFixed(3)} ${sc.toFixed(3)}) rotate(-25)"><path d="M0 0C14-20 44-18 54 0 40 16 14 14 0 0Z" fill="${k % 2 ? "#3ecf8e" : "#27a971"}"/></g>`;
  }
  const bl = g(.7, 1);
  if (bl > 0) {
    s += `<g transform="translate(100 ${f(top)}) scale(${(.35 + .65 * bl).toFixed(3)})">`;
    if (p < .94) s += `<ellipse rx="9" ry="13" cy="-9" fill="#ff8fb3"/><path d="M-10-3Q0 8 10-3" fill="#2fb67a"/>`;
    else { for (let i = 0; i < 8; i++) s += `<ellipse rx="8" ry="17" cy="-17" fill="#ff8fb3" transform="rotate(${i * 45})"/>`; s += `<circle r="9" fill="#ffd166"/>`; }
    s += "</g>";
  }
  return s + "</svg>";
}
// The garden keeps its OWN record of planted sessions (uh_garden = session IDs), so plants survive a sync even if the
// sheet / server does not give the "Note" column back. A plant = a focus row with the 🌱 note OR a remembered ID.
const GK = "uh_garden";
function plants() {
  const ids = new Set((load(GK, []) || []).map(String));
  return rows("Pomodoro").filter(r => norm(r.Type) === "focus" && (/plant/i.test(String(r.Note || "")) || ids.has(String(r.ID))))
    .sort((a, b) => (String(b.Date) + String(b["Start Time"])).localeCompare(String(a.Date) + String(a["Start Time"])));
}
window.UniGarden = { count: () => plants().length };
function garden() {
  const pl = plants(), w = (load(WK, []) || []), em = m => m >= 45 ? "🌳" : m >= 25 ? "🌸" : "🌱";
  return `<div class="card gardencard"><h3>🪴 My garden<span class="sp"></span><span class="tiny">${pl.length} grown · ${w.length} 🥀 withered</span>${w.length ? `<button class="btn sm" id="gclear" title="Clear the withered counter">🧹</button>` : ""}</h3>${pl.length
    ? `<div class="garden">${pl.slice(0, 60).map(r => `<span title="${esc(fmtD(parseD(r.Date)))} · ${esc(r.Minutes)} min">${em(Number(r.Minutes) || 0)}</span>`).join("")}</div>
       <div class="tiny" style="margin-top:8px">🌱 under 25 min · 🌸 25–44 min · 🌳 45+ min${pl.length > 60 ? ` · showing latest 60` : ""}</div>`
    : `<div class="empty">Switch to 🌱 Grow plant and finish a session to plant your first flower</div>`}</div>`;
}

const _vf = VIEWS.focus;
VIEWS.focus = () => {
  const on = plantOn(), sty = S.settings.pomo.style === "plant";
  const sw = `<div class="styleSw"><button data-pstyle="timer" class="${sty ? "" : "on"}">⏱ Timer</button><button data-pstyle="plant" class="${sty ? "on" : ""}">🌱 Grow plant</button></div>`;
  return _vf().replace('<div class="modes">', () => sw + '<div class="modes">')
    .replace('class="card timercard', () => 'class="card timercard' + (on ? " plant" : ""))
    .replace('<div class="lbl">', () => '<div class="plantbox" id="plantbox"></div><div class="lbl">')
    .replace('<div class="tctl">', () => '<div class="stage" id="pstage"></div><div class="tctl">')
    .replace('<div class="card"><h3>📈 Last 7 days', () => garden() + '<div class="card"><h3>📈 Last 7 days');
};
const _bf = BIND.focus;
BIND.focus = () => { _bf(); $$("[data-pstyle]").forEach(b => b.onclick = () => { S.settings.pomo.style = b.dataset.pstyle; persistSettings(); render.force = true; render(); });
  const gc = $("#gclear"); if (gc) gc.onclick = () => { if (confirm("Clear the 🥀 withered counter?")) { save(WK, []); render.force = true; render(); } }; };

// zen overlay gets its own plant
$("#zentime").insertAdjacentHTML("beforebegin", '<div class="plantbox zp" id="zenplant"></div>');

// grow the plant on every tick; hide the clock everywhere while growing
const _tk = tick;
tick = () => {
  _tk();
  const on = plantOn(); document.body.classList.toggle("plantmode", on);
  if (!on) return;
  document.title = "🌱 Growing — UniHelp";
  const p = Math.min(1, Math.max(0, 1 - T.left() / (T.st.total || T.dur("focus")))), key = String(Math.round(p * 300)), lb = stageOf(p);
  [$("#plantbox"), $("#zenplant")].forEach(b => { if (b && b.dataset.p !== key) { b.dataset.p = key; b.innerHTML = plantSVG(p); } });
  [$("#pstage"), $("#zenmode")].forEach(e => { if (e && e.textContent !== lb) e.textContent = lb; });
};
const _um = updMini;
updMini = () => { _um(); const m = $("#minitimer"); if (plantOn() && m.style.display !== "none") m.textContent = "🌱 Growing" + (T.st.running ? "…" : " ❚❚"); };
const _nf = notify;
notify = (t, b) => _nf(plantOn() ? "🌸 Your plant is fully grown!" : t, b);
const _qu = queue;
queue = op => {
  if (op.type === "pomodoro" && S.settings.pomo.style === "plant" && op.row) {
    op.row.Note = "🌱 Plant";
    const g = load(GK, []) || []; g.push(String(op.row.ID)); save(GK, g.slice(-500));
  }
  return _qu(op);
};

// giving up a growing plant (reset / skip / switch mode) withers it
function wilt() {
  const st = T.st; if (!plantOn() || !(st.running || st.remaining != null)) return;
  const done = (st.total || T.dur("focus")) - T.left(); if (done < 60) return;
  const l = load(WK, []); l.unshift({ d: todayStr(), m: Math.round(done / 60) }); save(WK, l.slice(0, 200)); toast("🥀 Your plant withered");
}
["reset", "setMode"].forEach(n => { const o = T[n]; T[n] = (...a) => { if (route() === "focus" || $("#zen").classList.contains("on")) wilt(); return o(...a); }; });
const _adv = T.advance; T.advance = auto => { if (!auto) wilt(); return _adv(auto); };

render.force = true; render();
})();
