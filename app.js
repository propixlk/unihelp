/* UniHelp PWA — offline-first university planner + Pomodoro.
 * Data lives in localStorage; changes go to an "outbox" and are pushed to the
 * Google Apps Script Web App (your Google Sheet) whenever you're online. */
"use strict";

// ───────────────────────── storage & state ─────────────────────────
const K = { data: "uh_data", outbox: "uh_outbox", settings: "uh_settings", timer: "uh_timer", log: "uh_log" };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Storage full!"); } };

const DEFAULT_SETTINGS = {
  apiUrl: "", apiKey: "", lastSync: null,
  pomo: { focus: 25, short: 5, long: 15, longEvery: 4, autoBreak: true, autoFocus: false, goal: 8,
          notifyTg: true, chime: true, ambient: "off", volume: 0.35, wakeLock: true }
};
const S = {
  data: load(K.data, {}),
  outbox: load(K.outbox, []),
  settings: Object.assign({}, DEFAULT_SETTINGS, load(K.settings, {})),
  syncing: false, syncErr: "",
  ui: { taskFilter: "pending", taskType: "", taskQ: "", schedTab: "week", calMonth: null, calSel: null,
        attSem: null, matQ: "", matSem: "", noteFilter: "pending" }
};
S.settings.pomo = Object.assign({}, DEFAULT_SETTINGS.pomo, S.settings.pomo || {});
const persistSettings = () => save(K.settings, S.settings);

const ID_FIELD = { "Main Table": "ID", "Subject": "SubjectCode", "Teacher": "ID", "Timetable": "ID", "ExtraLec": "ID",
  "Attendance": "Attendance ID", "Results": "Result ID", "Study_Materials": "Material_ID", "AtSettings": "ID",
  "SemSettings": "ID", "Quick Note": "ID", "Pomodoro": "ID" };

// ───────────────────────── utils ─────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, "0")).join("");
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const todayStr = () => ymd(new Date());
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseD(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}
function withTime(d, t) {
  const x = new Date(d);
  const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
  if (m) x.setHours(+m[1], +m[2], 0, 0);
  return x;
}
function fmtT(t) {
  const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}
const fmtD = d => d ? `${DAYS[d.getDay()].slice(0, 3)}, ${MONTHS[d.getMonth()]} ${d.getDate()}` : "";
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayDiff = (a, b) => Math.round((sod(b) - sod(a)) / 86400000);
const sameDay = (a, b) => a && b && ymd(a) === ymd(b);
function rel(n) { return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n < 0 ? `${-n}d overdue` : `in ${n} days`; }
function countdown(ms) {
  const neg = ms < 0, a = Math.abs(ms), m = Math.floor(a / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  const s = d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`;
  return neg ? `${s} ago` : `in ${s}`;
}
const norm = s => String(s || "").toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
const isDone = s => { const n = norm(s); if (/\b(not|un)\s?done\b|pending/.test(n)) return false; return ["done", "completed", "cancel", "missed"].some(f => n.includes(f)); };
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2200); }

// ───────────────────────── data accessors ─────────────────────────
const rows = name => (S.data[name] && S.data[name].rows) || [];
const TYPE_EMOJI = { exam: "📝", event: "🎯", tutorial: "📖", assignment: "📋", workshop: "🔧", "work shops": "🔧", practical: "🔬",
  quiz: "❓", presentation: "🎤", lab: "🧪", report: "📄" };
const typeEmoji = t => TYPE_EMOJI[norm(t)] || "📌";
const TYPES = ["Exam", "Assignment", "Tutorial", "Event", "Work Shops", "Practical", "Quiz", "Presentation", "Lab", "Report"];
const STATUSES = ["Pending", "Done ✅", "Missed ❕", "Canceled ❌", "Postponed ⏳"];
const DEADLINE_TYPES = ["assignment", "tutorial", "presentation", "report"];
const GRADES = { "A+": 4.0, "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0, "C-": 1.7, "D+": 1.3, "D": 1.0, "E": 0.0 };

function subjMap() {
  const m = {};
  rows("Subject").forEach(r => { if (r.SubjectCode) m[String(r.SubjectCode).trim().toUpperCase()] = r; });
  return m;
}
const subjName = code => { const s = subjMap()[String(code || "").trim().toUpperCase()]; return s ? s.SubjectName : (code || ""); };
const teacherById = id => rows("Teacher").find(t => String(t.ID) === String(id));
const currentSem = () => { const r = rows("SemSettings")[0]; return r ? String(r.Current_Semester || "").trim() : ""; };
const semesters = () => [...new Set(rows("Subject").map(r => r.Semester).filter(Boolean))];
function semWeek(date = new Date()) {
  const r = rows("AtSettings")[0];
  const st = r && parseD(r["Semester Start Date"]);
  if (!st || date < st) return null;
  const w = Math.floor((sod(date) - sod(st)) / (7 * 86400000)) + 1 - (Number(r["Skipped Weeks Count"]) || 0);
  return w > 0 ? w : null;
}
function mainKey(r) {
  const dl = DEADLINE_TYPES.includes(norm(r.Type));
  const ds = dl ? (r["Due Date"] || r["Start Date"]) : (r["Start Date"] || r["Due Date"]);
  const ts = dl ? (r["Due Time"] || r["Start Time"]) : (r["Start Time"] || r["Due Time"]);
  const d = parseD(ds);
  if (!d) return null;
  return { date: ts ? withTime(d, ts) : withTime(d, "08:00"), hasTime: !!ts, time: ts };
}
function statusPill(s) {
  const n = norm(s);
  const cls = n.includes("done") || n.includes("complet") ? "ok" : n.includes("missed") || n.includes("cancel") ? "bad" : n.includes("postpon") ? "warn" : "acc";
  return `<span class="pill ${cls}">${esc(s || "Pending")}</span>`;
}

/** Everything on a date: [{t:Date, kind, emoji, title, meta, ref}] */
function agenda(date) {
  const sem = currentSem(), out = [], day = DAYS[date.getDay()];
  rows("Timetable").forEach(r => {
    if (String(r["Day of Week"] || "").trim() !== day || !r["Start Time"]) return;
    if (sem && r.Semester && String(r.Semester).trim() !== sem) return;
    const t = teacherById(r.Lecturer);
    out.push({ t: withTime(date, r["Start Time"]), end: r["End Time"], kind: "lec", emoji: "🕐", title: subjName(r["Subject Code"]) || r["Subject Name"],
      meta: [r["Subject Code"], r.Location && "📍 " + r.Location, t && "👨‍🏫 " + t.Name].filter(Boolean).join(" · "), sheet: "Timetable", row: r });
  });
  rows("ExtraLec").forEach(r => {
    const d = parseD(r.Day);
    if (!sameDay(d, date)) return;
    out.push({ t: withTime(date, r["Start Time"] || "00:00"), end: r["End Time"], kind: "extra", emoji: "🆕", title: (subjName(r["Subject Code"]) || r["Subject Name"]) + " (Extra)",
      meta: [r["Subject Code"], r.Location && "📍 " + String(r.Location).slice(0, 80)].filter(Boolean).join(" · "), sheet: "ExtraLec", row: r });
  });
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status)) return;
    const k = mainKey(r);
    if (!k || !sameDay(k.date, date)) return;
    out.push({ t: k.hasTime ? k.date : sod(date), noTime: !k.hasTime, kind: isExamType(r.Type) ? "exam" : "task", emoji: typeEmoji(r.Type), title: r.Name || r.Type,
      meta: [r.Subject && subjName(r.Subject), r.Location && "📍 " + r.Location].filter(Boolean).join(" · "), sheet: "Main Table", row: r });
  });
  rows("Quick Note").forEach(r => {
    if (!r.ID || isDone(r.Status)) return;
    const d = parseD(r.Date);
    if (!sameDay(d, date)) return;
    out.push({ t: r.Time ? withTime(date, r.Time) : sod(date), noTime: !r.Time, kind: "note", emoji: "🗒", title: r.Note, meta: r.other || "", sheet: "Quick Note", row: r });
  });
  return out.sort((a, b) => a.t - b.t);
}

function attendanceStats(sem) {
  const m = {};
  rows("Attendance").forEach(r => {
    if (sem && String(r.Semester || "").trim() !== sem) return;
    const c = String(r["Subject Code"] || "").trim();
    if (!c) return;
    m[c] = m[c] || { present: 0, total: 0, canceled: 0 };
    const s = norm(r.Status);
    if (s.includes("cancel")) { m[c].canceled++; return; }
    m[c].total++;
    if ((s.includes("attend") && !s.includes("not")) || s.includes("present")) m[c].present++;
  });
  Object.values(m).forEach(v => v.pct = v.total ? v.present / v.total * 100 : null);
  return m;
}

// ───────────────────────── outbox & sync ─────────────────────────
function applyLocal(op) {
  const name = op.type === "pomodoro" ? "Pomodoro" : op.sheet;
  if (!S.data[name]) S.data[name] = { headers: Object.keys(op.row || {}), rows: [] };
  const idf = ID_FIELD[name], list = S.data[name].rows;
  const id = op.type === "delete" ? op.id : op.row[idf];
  const i = list.findIndex(r => String(r[idf]) === String(id));
  if (op.type === "delete") { if (i >= 0) list.splice(i, 1); }
  else if (i >= 0) list[i] = Object.assign({}, list[i], op.row);
  else list.push(Object.assign({}, op.row));
}
function queue(op) {
  op.opId = uid() + Date.now().toString(36);
  if (PROTECTED.includes(op.sheet) && S.settings.pin) op.pinHash = S.settings.pin.hash;
  if (op.type === "delete") op.row = { [ID_FIELD[op.sheet]]: op.id };
  S.outbox.push(op);
  applyLocal(op);
  save(K.outbox, S.outbox); save(K.data, S.data);
  syncSoon();
  render();
}
const upsert = (sheet, row) => { snapBefore(sheet, row[ID_FIELD[sheet]], "edit"); queue({ type: "upsert", sheet, row }); };
const del = (sheet, id) => { snapBefore(sheet, id, "delete"); queue({ type: "delete", sheet, id }); };

let _syncT;
function syncSoon(ms = 1500) { clearTimeout(_syncT); _syncT = setTimeout(sync, ms); }

async function sync(manual) {
  const st = S.settings;
  if (S.syncing) return;
  if (!st.apiUrl || !st.apiKey) { if (manual) { toast("Set your Apps Script URL & key in Settings"); location.hash = "#settings"; } updSync(); return; }
  if (!navigator.onLine) { if (manual) toast("You're offline — changes are saved and will sync later"); updSync(); return; }
  S.syncing = true; S.syncErr = ""; updSync();
  const sent = S.outbox.slice();
  try {
    const res = await fetch(st.apiUrl, { method: "POST", redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ key: st.apiKey, ops: sent, pull: true }) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || "Server error");
    const okIds = new Set(), failed = {};
    (j.results || []).forEach(r => r.ok ? okIds.add(r.opId) : (failed[r.opId] = r.error));
    S.outbox = S.outbox.filter(o => {
      if (okIds.has(o.opId)) return false;
      if (failed[o.opId]) { o.tries = (o.tries || 0) + 1; o.err = failed[o.opId];
        if (o.type === "pomodoro") { o.type = "upsert"; o.sheet = "Pomodoro"; delete o.notify; delete o.endedAt; o.tries = 0; o.opId = uid() + Date.now().toString(36); logErr(`Focus session re-sent as a normal row (server said: ${o.err})`); return true; }
        if (o.tries >= 5) { logErr(`Dropped change (${o.sheet || o.type}): ${o.err}`); return false; } }
      return true;
    });
    if (j.data) { mergeServer(j.data); S.outbox.forEach(applyLocal); }
    st.lastSync = new Date().toISOString();
    save(K.outbox, S.outbox); save(K.data, S.data); persistSettings();
    if (manual) toast("Synced ✓");
  } catch (e) {
    S.syncErr = (e instanceof TypeError) ? "Google did not answer with JSON (Apps Script error or access). Open your URL + ?action=ping in a browser tab, and check Apps Script → Executions." : (e.message || String(e));
    if (manual) toast("Sync failed: " + S.syncErr);
  } finally {
    S.syncing = false; updSync(); render();
  }
}
function logErr(m) { const l = load(K.log, []); l.unshift(new Date().toLocaleString() + " — " + m); save(K.log, l.slice(0, 30)); }
function updSync() {
  const dot = $("#syncdot"), tx = $("#synctxt"), n = S.outbox.length;
  dot.className = "dot " + (S.syncing ? "busy" : !navigator.onLine ? "off" : S.syncErr ? "err" : S.settings.apiUrl ? "ok" : "off");
  tx.textContent = S.syncing ? "Syncing…" : !navigator.onLine ? `Offline${n ? ` · ${n} queued` : ""}`
    : !S.settings.apiUrl ? "Not connected" : S.syncErr ? "Sync error" : n ? `${n} pending` : S.settings.lastSync ? "Synced " + agoShort(S.settings.lastSync) : "Ready";
  $("#syncbtn").title = S.syncErr || "Sync now";
}
function agoShort(iso) { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "now" : m < 60 ? m + "m ago" : m < 1440 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago"; }

// ───────────────────────── routing ─────────────────────────
const ROUTES = {
  home: ["🏠", "Home"], tasks: ["✅", "Tasks"], schedule: ["📅", "Schedule"], focus: ["🍅", "Focus"],
  attendance: ["🎓", "Attendance"], results: ["🏆", "Results"], materials: ["📚", "Materials"], notes: ["🗒", "Notes"],
  people: ["👨‍🏫", "Subjects & Lecturers"], settings: ["⚙️", "Settings"], more: ["☰", "More"]
};
const SIDE = ["home", "tasks", "schedule", "focus", "attendance", "results", "materials", "notes", "people", "settings"];
const BOTTOM = ["home", "tasks", "schedule", "focus", "more"];
const route = () => (location.hash.slice(1) || "home").split("?")[0];
function buildNav() {
  $("#sidenav").innerHTML = SIDE.map(r => `<a href="#${r}" data-r="${r}"><span class="ic">${ROUTES[r][0]}</span>${ROUTES[r][1]}</a>`).join("");
  $("#bnav").innerHTML = BOTTOM.map(r => `<a href="#${r}" data-r="${r}"><span class="ic">${ROUTES[r][0]}</span>${ROUTES[r][1]}</a>`).join("");
}
function render() {
  const r = ROUTES[route()] ? route() : "home";
  $$("[data-r]").forEach(a => a.classList.toggle("on", a.dataset.r === r || (r !== "home" && !BOTTOM.includes(r) && a.dataset.r === "more" )));
  $("#title").textContent = ROUTES[r][1];
  const v = $("#view");
  v.dataset.r = r;
  const ae = document.activeElement;
  if (r === "focus" && !render.force && ae && ae.closest && ae.closest("#view select, #view input")) { tick(); return; } // don't yank an open dropdown
  try { v.innerHTML = VIEWS[r](); } catch (err) { console.error(err); logErr("UI " + r + ": " + (err.message || err)); v.innerHTML = errCard(err); }
  try { if (BIND[r]) BIND[r](); } catch (err) { console.error(err); logErr("UI bind " + r + ": " + (err.message || err)); }
  render.force = false;
  $("#sideinfo").innerHTML = `${esc(currentSem() || "")}${semWeek() ? " · Week " + semWeek() : ""}`;
  updSync(); updMini();
}
window.addEventListener("hashchange", () => { render.force = true; render(); window.scrollTo(0, 0); });

// ───────────────────────── views ─────────────────────────
const VIEWS = {}, BIND = {};

function itemRow(a, opts = {}) {
  const time = a.noTime ? "All day" : fmtT(hm(a.t)) + (a.end ? "–" + fmtT(a.end) : "");
  return `<div class="item"><div class="em">${a.emoji}</div><div class="bd"><div class="tt">${esc(a.title)}</div>
    <div class="mt">${esc(time)}${a.meta ? " · " + esc(a.meta) : ""}</div></div>${thumbOf(a.row)}
    ${a.sheet === "Main Table" ? `<div class="acts"><button class="btn sm" data-done="${esc(a.row.ID)}" title="Mark done">✓</button><button class="btn sm" data-focus="${esc(a.row.ID)}" title="Focus on this">▶</button></div>` : ""}
    ${a.sheet === "Quick Note" ? `<div class="acts"><button class="btn sm" data-ndone="${esc(a.row.ID)}">✓</button></div>` : ""}
  </div>`;
}

VIEWS.home = () => {
  const now = new Date(), hr = now.getHours();
  const greet = 
  hr < 5  ? "Good night Lahiru" :
  hr < 12 ? "Good morning Lahiru" : 
  hr < 17 ? "Good afternoon Lahiru" : 
  hr < 21 ? "Good evening Lahiru" : 
  "Good night Lahiru";
  const today = agenda(now), tmr = agenda(new Date(now.getTime() + 86400000));
  const upcomingToday = today.filter(a => a.noTime || a.t > now - 10 * 60000);
  const next = today.find(a => !a.noTime && a.t > now) || tmr.find(a => !a.noTime);
  const exams = [], due = [], overdue = [];
  rows("Main Table").forEach(r => {
    if (!r.ID || isDone(r.Status)) return;
    const k = mainKey(r); if (!k) return;
    const n = dayDiff(now, k.date);
    if (n < 0) { if (n >= -45) overdue.push({ r, k, n }); }
    else if (isExamType(r.Type)) { if (n <= 30) exams.push({ r, k, n }); }
    else if (n <= 7) due.push({ r, k, n });
  });
  [exams, due, overdue].forEach(l => l.sort((a, b) => a.k.date - b.k.date));
  const fs = focusStats();
  const att = attendanceStats(currentSem());
  const low = Object.entries(att).filter(([, v]) => v.pct !== null && v.pct < 80);
  const noData = !Object.keys(S.data).length;
  const wk = semWeek();
  return `
  ${noData ? `<div class="card hero" style="margin-bottom:16px"><div class="big" style="font-size:22px">👋 Welcome to UniHelp</div>
    <p class="muted">Connect your Google Sheet to load your timetable, tasks, exams and attendance. Everything then works offline too.</p>
    <a class="btn pri" href="#settings">Open Settings →</a></div>` : ""}
  <div class="grid g2">
    <div class="card hero">
      <div class="muted small">${esc(fmtD(now))} · ${esc(currentSem() || "")}${wk ? " · Week " + wk : ""}</div>
      <div class="big" style="margin:4px 0 14px">${greet}!</div>
      ${next ? `<div class="small muted">NEXT UP</div><div class="row" style="margin-top:4px"><div class="em" style="font-size:26px">${next.emoji}</div>
        <div class="sp"><div style="font-weight:700;font-size:17px">${esc(next.title)}</div><div class="small muted">${esc(fmtD(next.t))} ${esc(fmtT(hm(next.t)))} · ${countdown(next.t - now)}</div></div></div>`
        : `<div class="muted">Nothing else scheduled today 🎉</div>`}
      <div class="row wrap" style="margin-top:16px;gap:8px"><a class="btn tom" href="#focus">🍅 Start focus</a><button class="btn" id="qadd">＋ Quick add</button></div>
    </div>
    <div class="card"><h3>🍅 Focus today<span class="sp"></span><a class="small" href="#focus">Open</a></h3>
      <div class="row"><div class="big">${fs.todayMin}<span class="muted" style="font-size:16px;font-weight:500"> min</span></div><div class="sp"></div>
      <div style="text-align:right"><div style="font-weight:700">${fs.todaySessions}/${S.settings.pomo.goal}</div><div class="tiny">sessions goal</div></div></div>
      <div class="bar" style="margin:12px 0 8px"><i style="width:${Math.min(100, fs.todaySessions / S.settings.pomo.goal * 100)}%;background:var(--tomato)"></i></div>
      <div class="tiny">🔥 ${fs.streak} day streak · ${Math.round(fs.weekMin / 6) / 10} h this week</div>
    </div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>📅 Today (${upcomingToday.length})</h3>${upcomingToday.length ? upcomingToday.map(a => itemRow(a)).join("") : `<div class="empty">No more classes or tasks today</div>`}</div>
    <div class="card"><h3>📝 Exam countdown</h3>${exams.length ? exams.map(({ r, k, n }) => `
      <div class="item"><div class="countbox ${n <= 2 ? "red" : n <= 7 ? "org" : ""}"><b>${n}</b><span>${n === 1 ? "day" : "days"}</span></div>
      <div class="bd"><div class="tt">${esc(r.Name)}</div><div class="mt">${esc(subjName(r.Subject))} · ${esc(fmtD(k.date))}${k.hasTime ? " " + esc(fmtT(k.time)) : ""}${r.Location ? " · 📍" + esc(r.Location) : ""}</div></div>
      ${thumbOf(r)}<div class="acts"><button class="btn sm" data-focus="${esc(r.ID)}" title="Study for this">▶</button></div></div>`).join("") : `<div class="empty">No exams in the next 30 days 🎉</div>`}</div>
    <div class="card"><h3>⏰ Due in 7 days (${due.length})</h3>${due.length ? due.map(({ r, k, n }) => `
      <div class="item"><div class="em">${typeEmoji(r.Type)}</div><div class="bd"><div class="tt">${esc(r.Name)}</div>
      <div class="mt">${esc(rel(n))} · ${esc(fmtD(k.date))}${k.hasTime ? " " + esc(fmtT(k.time)) : ""}${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div></div>
      <div class="acts"><button class="btn sm" data-done="${esc(r.ID)}">✓</button><button class="btn sm" data-focus="${esc(r.ID)}">▶</button></div></div>`).join("") : `<div class="empty">Nothing due this week</div>`}</div>
    ${overdue.length ? `<div class="card"><h3 style="color:var(--bad)">⚠️ Overdue — still Pending (${overdue.length})</h3>${overdue.map(({ r, k, n }) => `
      <div class="item"><div class="em">${typeEmoji(r.Type)}</div><div class="bd"><div class="tt">${esc(r.Name)}</div><div class="mt">${esc(rel(n))} · ${esc(fmtD(k.date))}</div></div>
      <div class="acts"><button class="btn sm" data-done="${esc(r.ID)}">✓ Done</button><button class="btn sm" data-edit="${esc(r.ID)}">✎</button></div></div>`).join("")}</div>` : ""}
    ${low.length ? `<div class="card"><h3>🎓 Attendance below 80%</h3>${low.map(([c, v]) => `<div class="item"><div class="em">⚠️</div><div class="bd"><div class="tt">${esc(subjName(c))}</div>
      <div class="bar" style="margin-top:6px"><i style="width:${v.pct}%;background:var(--warn)"></i></div><div class="mt">${v.present}/${v.total} · ${v.pct.toFixed(0)}%</div></div></div>`).join("")}</div>` : ""}
    <div class="card"><h3>🌙 Tomorrow (${tmr.length})</h3>${tmr.length ? tmr.map(a => itemRow(a)).join("") : `<div class="empty">Nothing scheduled</div>`}</div>
  </div>`;
};
BIND.home = () => { bindItemActions(); $("#qadd").onclick = () => openTaskForm(); };

function bindItemActions(root = document) {
  $$("[data-done]", root).forEach(b => b.onclick = e => { e.stopPropagation(); markDone(b.dataset.done); });
  $$("[data-focus]", root).forEach(b => b.onclick = e => { e.stopPropagation(); T.linkTask(b.dataset.focus); location.hash = "#focus"; });
  $$("[data-edit]", root).forEach(b => b.onclick = e => { e.stopPropagation(); openTaskForm(rows("Main Table").find(r => r.ID === b.dataset.edit)); });
  $$("[data-ndone]", root).forEach(b => b.onclick = e => { e.stopPropagation(); upsert("Quick Note", { ID: b.dataset.ndone, Status: "Done" }); toast("Note done ✓"); });
}
function markDone(id) { upsert("Main Table", { ID: id, Status: "Done ✅" }); toast("Marked done ✅"); }

// ── Tasks
VIEWS.tasks = () => {
  const u = S.ui, now = new Date();
  let list = rows("Main Table").filter(r => r.ID).map(r => ({ r, k: mainKey(r) }));
  if (u.taskType) list = list.filter(x => norm(x.r.Type) === norm(u.taskType));
  if (u.taskSem) list = list.filter(x => u.taskSem === "__none" ? !String(x.r.Semester || "").trim() : String(x.r.Semester || "").trim() === u.taskSem);
  if (u.taskQ) { const q = u.taskQ.toLowerCase(); list = list.filter(x => [x.r.Name, x.r.Subject, subjName(x.r.Subject), x.r.Note, x.r.Location].join(" ").toLowerCase().includes(q)); }
  if (u.taskFilter === "pending") list = list.filter(x => !isDone(x.r.Status));
  if (u.taskFilter === "overdue") list = list.filter(x => !isDone(x.r.Status) && x.k && x.k.date < now);
  if (u.taskFilter === "done") list = list.filter(x => isDone(x.r.Status));
  const asc = u.taskFilter === "pending" || u.taskFilter === "overdue";
  list.sort((a, b) => ((a.k ? a.k.date : 9e15) - (b.k ? b.k.date : 9e15)) * (asc ? 1 : -1));
  const chip = (v, l) => `<button class="chip ${u.taskFilter === v ? "on" : ""}" data-tf="${v}">${l}</button>`;
  const taskSems = [...new Set([...semesters(), ...rows("Main Table").map(r => String(r.Semester || "").trim()).filter(Boolean)])].sort();
  return `<div class="row wrap" style="margin-bottom:12px"><input type="search" id="tq" placeholder="🔍 Search tasks, subjects…" value="${esc(u.taskQ)}" style="flex:1;min-width:200px">
    <select id="tsem" style="width:auto"><option value="">All semesters</option>${taskSems.map(s => `<option value="${esc(s)}" ${u.taskSem === s ? "selected" : ""}>${esc(s)}</option>`).join("")}<option value="__none" ${u.taskSem === "__none" ? "selected" : ""}>No semester</option></select>
    <select id="tt" style="width:auto"><option value="">All types</option>${TYPES.map(t => `<option ${u.taskType === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
  <div class="chips">${chip("pending", "Pending")}${chip("overdue", "Overdue")}${chip("done", "Finished")}${chip("all", "All")}</div>
  <div class="card">${list.length ? list.map(({ r, k }) => {
    const n = k ? dayDiff(now, k.date) : null;
    return `<div class="item" data-edit="${esc(r.ID)}" style="cursor:pointer"><div class="em">${typeEmoji(r.Type)}</div><div class="bd">
      <div class="tt">${esc(r.Name || r.Type)} ${r.Priority === "High" ? '<span class="pill bad">High</span>' : r.Priority ? `<span class="pill warn">${esc(r.Priority)}</span>` : ""}</div>
      <div class="mt">${k ? esc(fmtD(k.date)) + (k.hasTime ? " " + esc(fmtT(k.time)) : "") + (!isDone(r.Status) ? ` · <b style="color:${n < 0 ? "var(--bad)" : n <= 2 ? "var(--warn)" : "inherit"}">${esc(rel(n))}</b>` : "") : "No date"}
      ${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}${r.Location ? " · 📍" + esc(r.Location) : ""}</div>
      <div style="margin-top:4px">${statusPill(r.Status)} <span class="pill">${esc(r.Type || "")}</span></div></div>${thumbOf(r)}
      ${!isDone(r.Status) ? `<div class="acts"><button class="btn sm" data-done="${esc(r.ID)}">✓</button><button class="btn sm" data-focus="${esc(r.ID)}">▶</button></div>` : ""}</div>`;
  }).join("") : `<div class="empty">No items here</div>`}</div>
  <button class="fab" id="fab" title="Add">＋</button>`;
};
BIND.tasks = () => {
  bindItemActions();
  $$("[data-tf]").forEach(b => b.onclick = () => { S.ui.taskFilter = b.dataset.tf; render.force = true; render(); });
  $("#tt").onchange = e => { S.ui.taskType = e.target.value; render.force = true; render(); };
  $("#tsem").onchange = e => { S.ui.taskSem = e.target.value; render.force = true; render(); };
  $("#tq").oninput = e => { S.ui.taskQ = e.target.value; clearTimeout(BIND._q); BIND._q = setTimeout(() => { render.force = true; render(); const i = $("#tq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $("#fab").onclick = () => openTaskForm();
};

// ── Generic form
function subjOptions(semFilter) {
  return rows("Subject").filter(s => !semFilter || s.Semester === semFilter).map(s => [s.SubjectCode, `${s.SubjectCode} — ${s.SubjectName}`]);
}
function openForm({ title, sheet, row, fields, onDelete, extraBtns = "" }) {
  const isNew = !row;
  const idf = ID_FIELD[sheet];
  row = Object.assign({}, row || {});
  const f = fd => {
    const v = row[fd.k] ?? (isNew ? (typeof fd.def === "function" ? fd.def() : fd.def) ?? "" : "");
    const cls = fd.full ? "f full" : "f";
    let inp;
    if (fd.type === "select") {
      const opts = typeof fd.options === "function" ? fd.options() : fd.options;
      inp = `<select name="${esc(fd.k)}"><option value=""></option>${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lab)}</option>`; }).join("")}
        ${v && !opts.some(o => String(Array.isArray(o) ? o[0] : o) === String(v)) ? `<option selected value="${esc(v)}">${esc(v)}</option>` : ""}</select>`;
    } else if (fd.type === "textarea") inp = `<textarea name="${esc(fd.k)}">${esc(v)}</textarea>`;
    else inp = `<input type="${fd.type || "text"}" name="${esc(fd.k)}" value="${esc(v)}" ${fd.req ? "required" : ""} ${fd.ro && !isNew ? "readonly" : ""} ${fd.step ? `step="${fd.step}"` : ""}>`;
    return `<label class="${cls}"><span>${esc(fd.label || fd.k)}</span>${inp}</label>`;
  };
  $("#sheet").innerHTML = `<h2>${esc(title)}</h2><form id="frm"><div class="fgrid">${fields.map(f).join("")}</div>
    <div class="row wrap" style="margin-top:8px">${!isNew && onDelete !== false ? `<button type="button" class="btn dan" id="fdel">🗑 Delete</button>` : ""}${extraBtns}<span class="sp"></span>
    <button type="button" class="btn" id="fcan">Cancel</button><button class="btn pri">Save</button></div></form>`;
  $("#modal").classList.add("on");
  const form = $("#frm");
  fields.forEach(fd => fd.onChange && form.elements[fd.k].addEventListener("change", () => fd.onChange(form)));
  $("#fcan").onclick = closeModal;
  if ($("#fdel")) $("#fdel").onclick = () => { if (confirm("Delete this item?")) { del(sheet, row[idf]); closeModal(); toast("Deleted"); } };
  form.onsubmit = e => {
    e.preventDefault();
    const out = { [idf]: row[idf] || uid() };
    fields.forEach(fd => { let v = form.elements[fd.k].value; if (fd.type === "number" && v !== "") v = Number(v); out[fd.k] = v; });
    upsert(sheet, out); closeModal(); toast("Saved ✓");
  };
  return form;
}
function closeModal() { $("#modal").classList.remove("on"); $("#sheet").classList.remove("wide"); $("#sheet").onkeydown = null; $("#sheet").innerHTML = ""; }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });

function openTaskForm(row) {
  const form = openForm({
    title: row ? "Edit item" : "New task / exam / event", sheet: "Main Table", row,
    extraBtns: row && !isDone(row.Status) ? `<button type="button" class="btn" id="ffocus">▶ Focus</button>` : "",
    fields: [
      { k: "Type", type: "select", options: TYPES, def: "Assignment" },
      { k: "Status", type: "select", options: STATUSES, def: "Pending" },
      { k: "Name", full: true, req: true },
      { k: "Subject", type: "select", options: () => subjOptions(), full: true },
      { k: "Start Date", type: "date" }, { k: "Start Time", type: "time" },
      { k: "Due Date", type: "date" }, { k: "Due Time", type: "time" },
      { k: "Priority", type: "select", options: ["High", "Medium", "Low"] },
      { k: "Exam Type", type: "select", options: ["Mid Semester", "End Semester", "Quiz", "Practical", "Viva"] },
      { k: "Location" }, { k: "Semester", type: "select", options: () => semesters(), def: currentSem },
      { k: "Image", label: "Image / poster link (filled automatically)", type: "url", full: true }, { k: "Link", type: "url", full: true }, { k: "Note", type: "textarea", full: true }
    ]
  });
  addImageDrop(form);
  form.elements.Name.focus();
  if ($("#ffocus")) $("#ffocus").onclick = () => { closeModal(); T.linkTask(row.ID); location.hash = "#focus"; };
}

// ── Schedule
VIEWS.schedule = () => {
  const u = S.ui, sem = currentSem(), now = new Date();
  const tab = (v, l) => `<button class="chip ${u.schedTab === v ? "on" : ""}" data-st="${v}">${l}</button>`;
  let body = "";
  if (u.schedTab === "week") {
    const tt = rows("Timetable").filter(r => r.ID && (!sem || !r.Semester || r.Semester === sem));
    const order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    body = `<div class="row" style="margin-bottom:10px"><div class="muted small sp">Weekly timetable · ${esc(sem)} — tap a class to edit</div><button class="btn sm pri" id="addtt">＋ Add class</button></div>
    ${tt.length ? "" : `<div class="card empty" style="margin-bottom:12px">Your Timetable is empty. Add your weekly lectures so you get Telegram reminders 30 min before each one.</div>`}
    <div class="week">${order.map(d => `<div class="wday ${DAYS[now.getDay()] === d ? "today" : ""}"><h4>${d.slice(0, 3)}</h4>${tt.filter(r => r["Day of Week"] === d)
      .sort((a, b) => String(a["Start Time"]).localeCompare(String(b["Start Time"]))).map(r => `<div class="slot" data-tt="${esc(r.ID)}"><b>${esc(subjName(r["Subject Code"]) || r["Subject Name"])}</b>
      ${esc(fmtT(r["Start Time"]))}–${esc(fmtT(r["End Time"]))}<br><span class="tiny">${esc(r.Location || "")}</span></div>`).join("") || '<div class="tiny">—</div>'}</div>`).join("")}</div>`;
  } else if (u.schedTab === "extra") {
    const ex = rows("ExtraLec").filter(r => r.ID).map(r => ({ r, d: parseD(r.Day) })).sort((a, b) => (b.d || 0) - (a.d || 0));
    body = `<div class="row" style="margin-bottom:10px"><div class="muted small sp">Extra / rescheduled lectures</div><button class="btn sm pri" id="addex">＋ Add extra lecture</button></div>
    <div class="card">${ex.length ? ex.map(({ r, d }) => `<div class="item" data-ex="${esc(r.ID)}" style="cursor:pointer;${d && d < sod(now) ? "opacity:.55" : ""}"><div class="em">🆕</div><div class="bd">
      <div class="tt">${esc(subjName(r["Subject Code"]) || r["Subject Name"])}</div><div class="mt">${esc(fmtD(d))} · ${esc(fmtT(r["Start Time"]))}–${esc(fmtT(r["End Time"]))} · ${esc(rel(dayDiff(now, d)))}</div>
      ${r.Location ? `<div class="mt">📍 ${esc(String(r.Location).slice(0, 140))}</div>` : ""}</div></div>`).join("") : `<div class="empty">No extra lectures</div>`}</div>`;
  } else {
    const base = u.calMonth ? parseD(u.calMonth + "-01") : new Date(now.getFullYear(), now.getMonth(), 1);
    const first = new Date(base.getFullYear(), base.getMonth(), 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const sel = u.calSel ? parseD(u.calSel) : now;
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const items = agenda(d).filter(a => a.kind !== "lec");
      cells += `<div class="d ${d.getMonth() !== base.getMonth() ? "o" : ""} ${sameDay(d, now) ? "t" : ""} ${sameDay(d, sel) ? "sel" : ""}" data-day="${ymd(d)}">${d.getDate()}
        <div class="dots">${items.slice(0, 6).map(a => `<i class="${a.kind === "exam" ? "ex" : a.kind === "task" ? "dl" : ""}"></i>`).join("")}</div></div>`;
    }
    const selItems = agenda(sel);
    body = `<div class="grid g2"><div class="card"><div class="row" style="margin-bottom:10px"><button class="btn sm" data-cm="-1">‹</button>
      <b class="sp" style="text-align:center">${MONTHS[base.getMonth()]} ${base.getFullYear()}</b><button class="btn sm" data-cm="1">›</button></div>
      <div class="cal">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<div class="hd">${x}</div>`).join("")}${cells}</div>
      <div class="tiny" style="margin-top:8px">🔴 exam · 🟠 task/deadline · 🔵 lecture/note</div></div>
      <div class="card"><h3>${esc(fmtD(sel))}</h3>${selItems.length ? selItems.map(a => itemRow(a)).join("") : `<div class="empty">Nothing on this day</div>`}</div></div>`;
  }
  return `<div class="chips">${tab("week", "Weekly timetable")}${tab("extra", "Extra lectures")}${tab("cal", "Calendar")}</div>${body}`;
};
function openTTForm(row) {
  openForm({ title: row ? "Edit class" : "Add weekly class", sheet: "Timetable", row, fields: [
    { k: "Subject Code", type: "select", options: () => subjOptions(currentSem()).length ? subjOptions(currentSem()) : subjOptions(), full: true,
      onChange: f => { f.elements["Subject Name"].value = subjName(f.elements["Subject Code"].value); } },
    { k: "Subject Name", full: true },
    { k: "Day of Week", type: "select", options: DAYS.slice(1).concat("Sunday"), def: DAYS[new Date().getDay()] },
    { k: "Location" }, { k: "Start Time", type: "time", req: true }, { k: "End Time", type: "time" },
    { k: "Lecturer", type: "select", options: () => rows("Teacher").map(t => [t.ID, `${t.Name} (${t.Subject})`]) },
    { k: "Semester", type: "select", options: () => semesters(), def: currentSem },
    { k: "Note", type: "textarea", full: true }] });
}
function openExForm(row) {
  openForm({ title: row ? "Edit extra lecture" : "Add extra lecture", sheet: "ExtraLec", row, fields: [
    { k: "Subject Code", type: "select", options: () => subjOptions(), full: true, onChange: f => { f.elements["Subject Name"].value = subjName(f.elements["Subject Code"].value); } },
    { k: "Subject Name", full: true }, { k: "Day", type: "date", req: true, def: todayStr },
    { k: "Semester", type: "select", options: () => semesters(), def: currentSem },
    { k: "Start Time", type: "time", req: true }, { k: "End Time", type: "time" },
    { k: "Location", type: "textarea", full: true }] });
}
BIND.schedule = () => {
  bindItemActions();
  $$("[data-st]").forEach(b => b.onclick = () => { S.ui.schedTab = b.dataset.st; render.force = true; render(); });
  $$("[data-tt]").forEach(b => b.onclick = () => openTTForm(rows("Timetable").find(r => r.ID === b.dataset.tt)));
  $$("[data-ex]").forEach(b => b.onclick = () => openExForm(rows("ExtraLec").find(r => r.ID === b.dataset.ex)));
  $("#addtt") && ($("#addtt").onclick = () => openTTForm());
  $("#addex") && ($("#addex").onclick = () => openExForm());
  $$("[data-day]").forEach(b => b.onclick = () => { S.ui.calSel = b.dataset.day; render.force = true; render(); });
  $$("[data-cm]").forEach(b => b.onclick = () => {
    const base = S.ui.calMonth ? parseD(S.ui.calMonth + "-01") : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    base.setMonth(base.getMonth() + Number(b.dataset.cm)); S.ui.calMonth = ymd(base).slice(0, 7); render.force = true; render();
  });
};

// ── Attendance
VIEWS.attendance = () => {
  const sem = S.ui.attSem || currentSem(), now = new Date();
  const st = attendanceStats(sem);
  const subs = rows("Subject").filter(s => s.Semester === sem);
  const codes = [...new Set([...subs.map(s => s.SubjectCode), ...Object.keys(st)])];
  const todayCodes = [...new Set(agenda(now).filter(a => a.kind === "lec" || a.kind === "extra").map(a => a.row["Subject Code"]))];
  const markCodes = todayCodes.length ? todayCodes : codes;
  const marked = c => rows("Attendance").find(r => r.Date === todayStr() && r["Subject Code"] === c);
  let tp = 0, tt = 0; Object.values(st).forEach(v => { tp += v.present; tt += v.total; });
  const recent = rows("Attendance").filter(r => r.Semester === sem).sort((a, b) => String(b.Date).localeCompare(String(a.Date))).slice(0, 20);
  return `<div class="row wrap" style="margin-bottom:14px"><select id="asem" style="width:auto">${semesters().map(s => `<option ${s === sem ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
    <div class="sp"></div><div class="pill ${tt && tp / tt < .8 ? "bad" : "ok"}" style="font-size:14px;padding:6px 12px">Overall ${tt ? (tp / tt * 100).toFixed(1) : "—"}%</div></div>
  <div class="grid g2">
    <div class="card"><h3>✍️ Mark today — ${esc(fmtD(now))}${semWeek() ? " · Week " + semWeek() : ""}</h3>
      ${!todayCodes.length ? `<div class="tiny" style="margin-bottom:6px">No classes in today's timetable — showing all ${esc(sem)} subjects.</div>` : ""}
      ${markCodes.map(c => { const m = marked(c); return `<div class="item"><div class="bd"><div class="tt">${esc(subjName(c))}</div><div class="mt">${esc(c)} ${m ? "· " + statusPill(m.Status) : ""}</div></div>
        <div class="acts"><button class="btn sm" data-att="${esc(c)}|Attended" title="Attended">✅</button><button class="btn sm" data-att="${esc(c)}|Not Attended" title="Not attended">❌</button><button class="btn sm" data-att="${esc(c)}|Canceled" title="Lecture canceled">🚫</button></div></div>`; }).join("") || `<div class="empty">No subjects for this semester</div>`}
      <div class="tiny" style="margin-top:8px">Tip: marking 🚫 Canceled <b>before</b> a lecture stops its Telegram reminders and sends a "Lecture Cancelled" notice.</div></div>
    <div class="card"><h3>📊 By subject</h3>${codes.map(c => { const v = st[c] || { present: 0, total: 0, pct: null, canceled: 0 }; const p = v.pct ?? 0;
      return `<div class="item"><div class="bd"><div class="row"><div class="tt sp">${esc(subjName(c))}</div><b style="color:${v.pct === null ? "var(--tx3)" : p < 80 ? "var(--bad)" : "var(--ok)"}">${v.pct === null ? "—" : p.toFixed(0) + "%"}</b></div>
      <div class="bar" style="margin:6px 0 4px"><i style="width:${p}%;background:${p < 80 ? "var(--warn)" : "var(--ok)"}"></i></div>
      <div class="mt">${v.present}/${v.total} attended${v.canceled ? ` · ${v.canceled} canceled` : ""}${v.total && p < 80 ? ` · need ${Math.max(0, Math.ceil((0.8 * v.total - v.present) / 0.2))} more in a row for 80%` : ""}</div></div></div>`; }).join("") || `<div class="empty">No data</div>`}</div>
    <div class="card"><h3>🕘 Recent records</h3>${recent.map(r => `<div class="item"><div class="bd"><div class="tt">${esc(subjName(r["Subject Code"]))}</div><div class="mt">${esc(fmtD(parseD(r.Date)))}${r["Semester Week"] ? " · Week " + esc(r["Semester Week"]) : ""} · ${statusPill(r.Status)}</div></div>
      <div class="acts"><button class="btn sm" data-adel="${esc(r["Attendance ID"])}">🗑</button></div></div>`).join("") || `<div class="empty">No records</div>`}</div>
  </div>`;
};
BIND.attendance = () => {
  $("#asem").onchange = e => { S.ui.attSem = e.target.value; render.force = true; render(); };
  $$("[data-att]").forEach(b => b.onclick = () => {
    const [code, status] = b.dataset.att.split("|");
    const ex = rows("Attendance").find(r => r.Date === todayStr() && r["Subject Code"] === code);
    upsert("Attendance", { "Attendance ID": ex ? ex["Attendance ID"] : uid(), Date: todayStr(), "Subject Code": code, Status: status,
      "Semester Week": semWeek() || "", Semester: S.ui.attSem || currentSem() });
    toast(`${subjName(code)}: ${status}`);
  });
  $$("[data-adel]").forEach(b => b.onclick = () => { if (confirm("Delete this record?")) del("Attendance", b.dataset.adel); });
};

// ── Results
VIEWS.results = () => {
  const sm = subjMap(), bySem = {};
  let P = 0, C = 0;
  rows("Results").filter(r => r["Result ID"]).forEach(r => {
    const cr = Number((sm[String(r["Subject Code"]).toUpperCase()] || {}).Credits) || 0, gp = Number(r["Grade Point"]) || 0;
    const s = r.Semester || "—"; bySem[s] = bySem[s] || { P: 0, C: 0, list: [] };
    bySem[s].list.push({ r, cr, gp });
    if (cr > 0) { bySem[s].P += gp * cr; bySem[s].C += cr; P += gp * cr; C += cr; }
  });
  return `<div class="grid g3" style="margin-bottom:16px"><div class="card hero"><div class="muted small">Cumulative GPA</div><div class="big">${C ? (P / C).toFixed(2) : "—"}</div><div class="tiny">${C} GPA credits</div></div>
    ${Object.entries(bySem).sort().map(([s, v]) => `<div class="card"><div class="muted small">${esc(s)}</div><div class="big" style="font-size:28px">${v.C ? (v.P / v.C).toFixed(2) : "—"}</div><div class="tiny">${v.list.length} subjects</div></div>`).join("")}</div>
  <div class="card">${Object.entries(bySem).sort().map(([s, v]) => `<h3>${esc(s)}</h3>${v.list.map(({ r, cr, gp }) => `<div class="item" data-res="${esc(r["Result ID"])}" style="cursor:pointer">
    <div class="countbox"><b>${esc(r.Grade)}</b><span>${gp.toFixed(1)}</span></div><div class="bd"><div class="tt">${esc(r["Subject Name"] || subjName(r["Subject Code"]))}</div>
    <div class="mt">${esc(r["Subject Code"])} · ${cr ? cr + " credits" : "non-GPA"}</div></div></div>`).join("")}`).join("") || `<div class="empty">No results yet</div>`}</div>
  <button class="fab" id="fab">＋</button>`;
};
function openResForm(row) {
  openForm({ title: row ? "Edit result" : "Add result", sheet: "Results", row, fields: [
    { k: "Subject Code", type: "select", options: () => subjOptions(), full: true,
      onChange: f => { f.elements["Subject Name"].value = subjName(f.elements["Subject Code"].value); const s = subjMap()[f.elements["Subject Code"].value.toUpperCase()]; if (s) f.elements.Semester.value = s.Semester; } },
    { k: "Subject Name", full: true },
    { k: "Grade", type: "select", options: Object.keys(GRADES), onChange: f => { f.elements["Grade Point"].value = GRADES[f.elements.Grade.value] ?? ""; } },
    { k: "Grade Point", type: "number", step: "0.1" },
    { k: "Semester", type: "select", options: () => semesters(), full: true }] });
}
BIND.results = () => {
  $$("[data-res]").forEach(b => b.onclick = () => openResForm(rows("Results").find(r => r["Result ID"] === b.dataset.res)));
  $("#fab").onclick = () => openResForm();
};

// ── Materials
VIEWS.materials = () => {
  const u = S.ui, q = u.matQ.toLowerCase();
  let list = rows("Study_Materials").filter(r => r.Material_ID);
  if (u.matSem) list = list.filter(r => r.Semester === u.matSem);
  if (q) list = list.filter(r => [r.Document_Title, r.Subject_Code, r["Subject Name"], r.Category, r.Lecturer_Name].join(" ").toLowerCase().includes(q));
  const groups = {};
  list.forEach(r => { const g = r.Subject_Code ? `${r.Subject_Code} — ${subjName(r.Subject_Code)}` : "General"; (groups[g] = groups[g] || []).push(r); });
  return `<div class="row wrap" style="margin-bottom:14px"><input type="search" id="mq" placeholder="🔍 Search materials…" value="${esc(u.matQ)}" style="flex:1;min-width:200px">
    <select id="ms" style="width:auto"><option value="">All semesters</option>${semesters().map(s => `<option ${u.matSem === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></div>
  <div class="grid g2">${Object.entries(groups).sort().map(([g, l]) => `<div class="card"><h3>📘 ${esc(g)} <span class="sp"></span>${l.length}</h3>${l.sort((a, b) => String(b.Upload_Date).localeCompare(String(a.Upload_Date))).map(r => {
    const link = /^https?:/i.test(r.File || "") ? r.File : "";
    return `<div class="item" data-mat="${esc(r.Material_ID)}" style="cursor:pointer"><div class="em">📄</div><div class="bd"><div class="tt">${esc(r.Document_Title)}</div>
      <div class="mt"><span class="pill">${esc(r.Category || "Other")}</span> ${esc(r.Lecturer_Name || "")} ${r.Upload_Date ? "· " + esc(fmtD(parseD(r.Upload_Date))) : ""}</div></div>
      ${link ? `<div class="acts"><a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">Open</a></div>` : ""}</div>`; }).join("")}</div>`).join("") || `<div class="card empty">No materials</div>`}</div>
  <div class="tiny" style="margin-top:10px">Files uploaded through AppSheet are stored in your Google Drive "UNILOG_Files" folder. To open from here, put a Google Drive share link in the File field.</div>
  <button class="fab" id="fab">＋</button>`;
};
// ── Notes
VIEWS.notes = () => {
  const f = S.ui.noteFilter;
  let list = rows("Quick Note").filter(r => r.ID);
  if (f === "pending") list = list.filter(r => !isDone(r.Status));
  list.sort((a, b) => String(b.Date || "").localeCompare(String(a.Date || "")));
  return `<div class="chips"><button class="chip ${f === "pending" ? "on" : ""}" data-nf="pending">Pending</button><button class="chip ${f === "all" ? "on" : ""}" data-nf="all">All</button></div>
  <div class="card">${list.map(r => `<div class="item" data-note="${esc(r.ID)}" style="cursor:pointer"><div class="em">🗒</div><div class="bd"><div class="tt">${esc(r.Note)}</div>
    <div class="mt">${r.Date ? esc(fmtD(parseD(r.Date))) : ""} ${r.Time ? esc(fmtT(r.Time)) : ""} ${statusPill(r.Status || "Pending")}</div>
    ${r.other ? `<div class="mt" style="white-space:pre-wrap">${esc(String(r.other).slice(0, 200))}</div>` : ""}${r.Link ? `<a class="small" href="${esc(r.Link)}" target="_blank" rel="noopener">🔗 Link</a>` : ""}</div>
    ${!isDone(r.Status) ? `<div class="acts"><button class="btn sm" data-ndone="${esc(r.ID)}">✓</button></div>` : ""}</div>`).join("") || `<div class="empty">No notes</div>`}</div>
  <div class="tiny" style="margin-top:10px">Notes with a date & time get Telegram reminders 30 min before and on time. You can also send <b>/note text</b> to your bot.</div>
  <button class="fab" id="fab">＋</button>`;
};
function openNoteForm(row) {
  openForm({ title: row ? "Edit note" : "Quick note", sheet: "Quick Note", row, fields: [
    { k: "Note", full: true, req: true }, { k: "Date", type: "date", def: todayStr }, { k: "Time", type: "time" },
    { k: "Status", type: "select", options: ["Pending", "Done"], def: "Pending" }, { k: "Link", type: "url" },
    { k: "other", label: "Details", type: "textarea", full: true }, { k: "made_time", label: "Created", type: "time", def: () => hm(new Date()) }] });
}
BIND.notes = () => {
  bindItemActions();
  $$("[data-nf]").forEach(b => b.onclick = () => { S.ui.noteFilter = b.dataset.nf; render.force = true; render(); });
  $$("[data-note]").forEach(b => b.onclick = e => { if (e.target.closest("button,a")) return; openNoteForm(rows("Quick Note").find(r => r.ID === b.dataset.note)); });
  $("#fab").onclick = () => openNoteForm();
};

// ── Subjects & lecturers
VIEWS.people = () => {
  const sem = currentSem();
  const subs = rows("Subject");
  const bySem = {}; subs.forEach(s => (bySem[s.Semester] = bySem[s.Semester] || []).push(s));
  return `<div class="grid g2"><div class="card"><h3>👨‍🏫 Lecturers</h3>${rows("Teacher").filter(t => t.ID).map(t => `<div class="item"><div class="em">👤</div><div class="bd">
    <div class="tt">${esc(t.Name)}</div><div class="mt">${esc(subjName(t.Subject))} (${esc(t.Subject)})</div>
    <div class="row wrap" style="margin-top:6px;gap:6px">${String(t.Contact || "").split("/").map(x => x.trim()).filter(Boolean).map(p => `<a class="btn sm" href="tel:${esc(p.replace(/\s/g, ""))}">📞 ${esc(p)}</a>`).join("")}
    ${t.Email ? `<a class="btn sm" href="mailto:${esc(t.Email)}">✉️ Email</a>` : ""}</div></div></div>`).join("") || `<div class="empty">No lecturers</div>`}</div>
  <div class="card"><h3>📚 Subjects</h3>${Object.entries(bySem).map(([s, l]) => `<div class="small muted" style="margin:10px 0 4px;font-weight:700">${esc(s)} ${s === sem ? '<span class="pill acc">current</span>' : ""}</div>
    ${l.map(x => `<div class="item"><div class="bd"><div class="tt">${esc(x.SubjectName)}</div><div class="mt">${esc(x.SubjectCode)} · ${esc(x.Credits)} credits · ${esc(x.Year)} year</div></div></div>`).join("")}`).join("") || `<div class="empty">No subjects</div>`}</div></div>`;
};

// ── More (mobile)
VIEWS.more = () => `<div class="grid g3">${["attendance", "results", "materials", "notes", "people", "settings"].map(r => `<a class="card" href="#${r}" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:14px">
  <span style="font-size:28px">${ROUTES[r][0]}</span><b>${ROUTES[r][1]}</b></a>`).join("")}</div>`;

// ── Settings
VIEWS.settings = () => {
  const s = S.settings, p = s.pomo, sem = rows("SemSettings")[0] || {}, at = rows("AtSettings")[0] || {};
  const log = load(K.log, []);
  return `<div class="grid g2">
  <div class="card"><h3>☁️ Google Sheet connection</h3>
    <label class="f"><span>Apps Script Web App URL (ends with /exec)</span><input type="url" id="sUrl" value="${esc(s.apiUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <label class="f"><span>API key (same as API_KEY in UniHelp_v4.gs)</span><input type="password" id="sKey" value="${esc(s.apiKey)}"></label>
    <div class="row wrap"><button class="btn pri" id="sSave">Save & sync</button><button class="btn" id="sTest">Test connection</button></div>
    <div class="tiny" style="margin-top:10px">Last sync: ${s.lastSync ? esc(new Date(s.lastSync).toLocaleString()) : "never"} · Queued changes: ${S.outbox.length}${S.syncErr ? `<br><span style="color:var(--bad)">Error: ${esc(S.syncErr)}</span>` : ""}</div></div>
  <div class="card"><h3>🏫 Semester</h3>
    <label class="f"><span>Current semester</span><select id="sSem">${semesters().map(x => `<option ${x === sem.Current_Semester ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
    <label class="f"><span>Semester start date (for week numbers)</span><input type="date" id="sStart" value="${esc(at["Semester Start Date"] || "")}"></label>
    <label class="f"><span>Skipped weeks (holidays, strikes…)</span><input type="number" id="sSkip" value="${esc(at["Skipped Weeks Count"] || 0)}" min="0"></label>
    <button class="btn" id="sSemSave">Save semester</button></div>
  <div class="card"><h3>🍅 Pomodoro</h3><div class="fgrid">
    <label class="f"><span>Focus (min)</span><input type="number" id="pF" value="${p.focus}" min="1" max="180"></label>
    <label class="f"><span>Short break</span><input type="number" id="pS" value="${p.short}" min="1" max="60"></label>
    <label class="f"><span>Long break</span><input type="number" id="pL" value="${p.long}" min="1" max="90"></label>
    <label class="f"><span>Long break every</span><input type="number" id="pE" value="${p.longEvery}" min="2" max="10"></label>
    <label class="f full"><span>Daily goal (sessions)</span><input type="number" id="pG" value="${p.goal}" min="1" max="30"></label></div>
    ${[["pAB", "autoBreak", "Auto-start breaks"], ["pAF", "autoFocus", "Auto-start next focus"], ["pTG", "notifyTg", "Telegram message when a focus session ends"], ["pCH", "chime", "Play chime at the end"], ["pWL", "wakeLock", "Keep screen on while timer runs"]]
      .map(([id, k, l]) => `<label class="switch"><span>${l}</span><input type="checkbox" id="${id}" ${p[k] ? "checked" : ""}></label>`).join("")}
    <button class="btn pri" id="pSave" style="margin-top:8px">Save Pomodoro settings</button></div>
  <div class="card"><h3>🔔 Device</h3>
    <p class="small muted">Phone/PC notifications for the Focus timer. Class & exam reminders come through Telegram, so they work even when this app is closed.</p>
    <button class="btn" id="sNotif">${"Notification" in window && Notification.permission === "granted" ? "✅ Notifications enabled" : "Enable notifications"}</button>
    <h3 style="margin-top:18px">💾 Backup</h3><div class="row wrap"><button class="btn" id="sExp">Export JSON backup</button><button class="btn dan" id="sReset">Clear local data</button></div>
    ${log.length ? `<h3 style="margin-top:18px">⚠️ Sync log</h3><div class="tiny" style="white-space:pre-wrap">${esc(log.join("\n"))}</div>` : ""}
    <div class="tiny" style="margin-top:14px">UniHelp v6.4.2 · works offline · data: your Google Sheet</div></div>
  </div>`;
};
BIND.settings = () => {
  $("#sSave").onclick = () => { S.settings.apiUrl = $("#sUrl").value.trim(); S.settings.apiKey = $("#sKey").value.trim(); persistSettings(); sync(true); };
  $("#sTest").onclick = async () => {
    const url = $("#sUrl").value.trim();
    if (!url) return toast("Paste the URL first");
    try { const r = await fetch(url + (url.includes("?") ? "&" : "?") + "action=ping"); const j = await r.json(); toast(j.ok ? "✅ Connected to UniHelp v" + j.version : "Server replied but not OK"); }
    catch (e) { toast("❌ Can't reach it: " + e.message); }
  };
  $("#sSemSave").onclick = () => {
    const sm = rows("SemSettings")[0], at = rows("AtSettings")[0];
    upsert("SemSettings", { ID: sm ? sm.ID : 1, Current_Semester: $("#sSem").value, Semester_Status: "Active" });
    upsert("AtSettings", { ID: at ? at.ID : 1, "Semester Start Date": $("#sStart").value, "Skipped Weeks Count": Number($("#sSkip").value) || 0 });
    toast("Semester saved");
  };
  $("#pSave").onclick = () => {
    const p = S.settings.pomo, n = (id, d) => Math.max(1, Number($(id).value) || d);
    Object.assign(p, { focus: n("#pF", 25), short: n("#pS", 5), long: n("#pL", 15), longEvery: Math.max(2, n("#pE", 4)), goal: n("#pG", 8),
      autoBreak: $("#pAB").checked, autoFocus: $("#pAF").checked, notifyTg: $("#pTG").checked, chime: $("#pCH").checked, wakeLock: $("#pWL").checked });
    persistSettings(); if (!T.st.running) T.reset(); toast("Saved");
  };
  $("#sNotif").onclick = async () => { if (!("Notification" in window)) return toast("Not supported on this browser"); const r = await Notification.requestPermission(); toast(r === "granted" ? "Notifications on" : "Permission denied"); render.force = true; render(); };
  $("#sExp").onclick = () => {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), data: S.data, outbox: S.outbox }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `unihelp-backup-${todayStr()}.json`; a.click();
  };
  $("#sReset").onclick = () => {
    if (S.outbox.length && !confirm(`${S.outbox.length} changes are not synced yet and will be LOST. Continue?`)) return;
    if (!confirm("Clear all local data? (Your Google Sheet is not touched.)")) return;
    localStorage.removeItem(K.data); localStorage.removeItem(K.outbox); S.data = {}; S.outbox = []; render.force = true; render(); toast("Cleared — sync to reload");
  };
};

// ═════════════════════════ POMODORO ENGINE ═════════════════════════
function focusStats() {
  const list = rows("Pomodoro").filter(r => norm(r.Type) === "focus");
  const today = todayStr(), byDay = {}, bySubj = {};
  const weekAgo = ymd(new Date(Date.now() - 6 * 86400000));
  list.forEach(r => {
    const d = String(r.Date || "").slice(0, 10), m = Number(r.Minutes) || 0;
    byDay[d] = byDay[d] || { min: 0, n: 0 }; byDay[d].min += m; byDay[d].n++;
    if (d >= weekAgo) { const k = r.Subject ? subjName(r.Subject) : (r["Task Name"] || "General"); bySubj[k] = (bySubj[k] || 0) + m; }
  });
  let streak = 0; const d = new Date();
  if (!byDay[ymd(d)]) d.setDate(d.getDate() - 1);
  while (byDay[ymd(d)]) { streak++; d.setDate(d.getDate() - 1); }
  const last7 = []; for (let i = 6; i >= 0; i--) { const x = new Date(Date.now() - i * 86400000); last7.push({ d: x, min: (byDay[ymd(x)] || {}).min || 0 }); }
  return { todayMin: (byDay[today] || {}).min || 0, todaySessions: (byDay[today] || {}).n || 0, weekMin: last7.reduce((a, b) => a + b.min, 0), streak, last7, bySubj,
    todayList: list.filter(r => String(r.Date).slice(0, 10) === today).sort((a, b) => String(b["Start Time"]).localeCompare(String(a["Start Time"]))) };
}

const T = {
  st: Object.assign({ mode: "focus", running: false, endAt: 0, remaining: null, total: null, cycle: 0, taskId: "", startedAt: 0 }, load(K.timer, {})),
  dur(mode) { const p = S.settings.pomo; return (mode === "focus" ? p.focus : mode === "short" ? p.short : p.long) * 60; },
  persist() { save(K.timer, T.st); },
  left() { return T.st.running ? Math.max(0, (T.st.endAt - Date.now()) / 1000) : (T.st.remaining ?? T.dur(T.st.mode)); },
  start() {
    const st = T.st;
    if (st.running) return;
    const rem = st.remaining ?? T.dur(st.mode);
    st.total = st.total ?? T.dur(st.mode);
    if (!st.startedAt || st.remaining === null || st.remaining === undefined) st.startedAt = Date.now();
    st.endAt = Date.now() + rem * 1000; st.running = true; T.persist(); AMB.resume(); T.wake(true); T.tickNow();
  },
  pause() { const st = T.st; if (!st.running) return; st.remaining = T.left(); st.running = false; T.persist(); T.wake(false); AMB.stop(); T.tickNow(); },
  toggle() { T.st.running ? T.pause() : T.start(); },
  reset() { Object.assign(T.st, { running: false, remaining: null, total: null, startedAt: 0 }); T.persist(); T.wake(false); AMB.stop(); T.tickNow(); },
  setMode(m) { Object.assign(T.st, { mode: m, running: false, remaining: null, total: null, startedAt: 0 }); T.persist(); T.wake(false); T.tickNow(); },
  skip() { T.advance(false); },
  linkTask(id) { T.st.taskId = id || ""; T.persist(); },
  task() { return rows("Main Table").find(r => r.ID === T.st.taskId); },
  complete() {
    const st = T.st, p = S.settings.pomo;
    if (T._completing || !st.running) return;
    T._completing = true;
    st.running = false; T.persist(); // stop tick() from re-triggering while we log
    try {
    if (st.mode === "focus") {
      const mins = Math.max(1, Math.round((st.total || T.dur("focus")) / 60));
      const t = T.task(), started = new Date(st.startedAt || (st.endAt - mins * 60000));
      queue({ type: "pomodoro", sheet: "Pomodoro", notify: p.notifyTg, endedAt: new Date(st.endAt || Date.now()).toISOString(), row: {
        ID: uid(), Date: ymd(started), "Start Time": hm(started), Minutes: mins, Type: "Focus",
        "Task ID": t ? t.ID : "", "Task Name": t ? t.Name : "", Subject: t ? (t.Subject || "") : "", Note: "" } });
      st.cycle = (st.cycle || 0) + 1;
      notify("🍅 Focus complete!", `${mins} min done${t ? " — " + t.Name : ""}. Time for a break.`);
    } else notify("☕ Break over", "Ready for the next focus session?");
    if (p.chime) chime(st.mode === "focus" ? 3 : 2);
    } finally { T._completing = false; }
    T.advance(true);
  },
  advance(auto) {
    const st = T.st, p = S.settings.pomo;
    const next = st.mode === "focus" ? ((st.cycle % p.longEvery === 0 && st.cycle > 0) ? "long" : "short") : "focus";
    if (st.mode === "long" ) st.cycle = 0;
    Object.assign(st, { mode: next, running: false, remaining: null, total: null, startedAt: 0 });
    T.persist();
    if (auto && ((next === "focus" && p.autoFocus) || (next !== "focus" && p.autoBreak))) T.start();
    else { T.wake(false); AMB.stop(); T.tickNow(); }
    render.force = route() === "focus"; render();
  },
  _wl: null,
  async wake(on) {
    try {
      if (on && S.settings.pomo.wakeLock && "wakeLock" in navigator) { if (T._wl && !T._wl.released) return; T._wl = await navigator.wakeLock.request("screen"); }
      else if (!on && T._wl) { T._wl.release(); T._wl = null; }
    } catch { }
  },
  tickNow() { tick(); }
};
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && T.st.running) T.wake(true); });

function fmtClock(sec) { sec = Math.ceil(sec); return `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`; }
const MODE_LABEL = { focus: "Focus", short: "Short break", long: "Long break" };
function tick() {
  if (T.st.running && Date.now() >= T.st.endAt) { T.complete(); return; }
  const left = T.left(), total = T.st.total || T.dur(T.st.mode);
  const clock = fmtClock(left);
  document.title = T.st.running ? `${clock} · ${MODE_LABEL[T.st.mode]} — UniHelp` : "UniHelp";
  const ring = $("#ringprog");
  if (ring) {
    const C = 2 * Math.PI * 140;
    ring.style.strokeDashoffset = C * (left / total);
    $("#tclock").textContent = clock;
    $("#tplay").textContent = T.st.running ? "❚❚" : "▶";
  }
  $("#zentime").textContent = clock; $("#zenmode").textContent = MODE_LABEL[T.st.mode];
  updMini();
}
setInterval(() => tick(), 250);
function updMini() {
  const m = $("#minitimer");
  const show = (T.st.running || (T.st.remaining !== null && T.st.remaining !== undefined)) && route() !== "focus";
  m.style.display = show ? "flex" : "none";
  if (show) { m.textContent = `${T.st.mode === "focus" ? "🍅" : "☕"} ${fmtClock(T.left())}${T.st.running ? "" : " ❚❚"}`; m.classList.toggle("brk", T.st.mode !== "focus"); }
}
$("#minitimer").onclick = () => location.hash = "#focus";

// sounds (generated — no downloads needed, works offline)
let AC;
const ac = () => (AC = AC || new (window.AudioContext || window.webkitAudioContext)());
function chime(n = 3) {
  try {
    const c = ac(); const t0 = c.currentTime;
    for (let i = 0; i < n; i++) {
      [880, 1318.5].forEach((f, j) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f;
        const t = t0 + i * 0.55 + j * 0.12; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.2);
      });
    }
  } catch { }
}
const AMB = {
  node: null, gain: null, extra: [],
  types: { off: "Off", rain: "🌧 Rain", brown: "🌊 Brown noise", pink: "🌸 Pink noise", white: "📻 White noise", clock: "⏱ Ticking clock" },
  set(type) { S.settings.pomo.ambient = type; persistSettings(); this.stop(); if (type !== "off") this.play(type); },
  resume() { if (S.settings.pomo.ambient !== "off" && !this.node) this.play(S.settings.pomo.ambient); },
  vol(v) { S.settings.pomo.volume = v; persistSettings(); if (this.gain) this.gain.gain.value = v; },
  stop() { try { this.node && this.node.stop(); } catch { } this.extra.forEach(x => { try { x.stop ? x.stop() : x.disconnect(); } catch { } }); this.node = null; this.extra = []; },
  play(type) {
    const c = ac(); c.resume();
    this.gain = c.createGain(); this.gain.gain.value = S.settings.pomo.volume; this.gain.connect(c.destination);
    if (type === "clock") {
      const len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < 600; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 90);
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3000; src.connect(bp).connect(this.gain); src.start(); this.node = src; return;
    }
    const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === "white") d[i] = w * 0.5;
      else if (type === "brown" || type === "rain") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; }
    }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    if (type === "rain") {
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 400;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6000;
      // pink layer for "drops"
      const len2 = c.sampleRate * 2, b2f = c.createBuffer(1, len2, c.sampleRate), e = b2f.getChannelData(0);
      for (let i = 0; i < len2; i++) e[i] = Math.random() < 0.0008 ? (Math.random() * 2 - 1) : e[i - 1] * 0.93 || 0;
      const drops = c.createBufferSource(); drops.buffer = b2f; drops.loop = true; const dg = c.createGain(); dg.gain.value = 0.5;
      drops.connect(dg).connect(this.gain); drops.start(); this.extra.push(drops);
      src.connect(hp).connect(lp).connect(this.gain);
    } else src.connect(this.gain);
    src.start(); this.node = src;
  }
};

async function notify(title, body) {
  toast(title);
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(title, { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "unihelp-timer", renotify: true, vibrate: [200, 100, 200] });
    else new Notification(title, { body, icon: "icons/icon-192.png" });
  } catch { }
}

VIEWS.focus = () => {
  const st = T.st, p = S.settings.pomo, fs = focusStats(), t = T.task();
  const C = 2 * Math.PI * 140;
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status)).map(r => ({ r, k: mainKey(r) })).sort((a, b) => (a.k ? a.k.date : 9e15) - (b.k ? b.k.date : 9e15)).slice(0, 12);
  const max7 = Math.max(30, ...fs.last7.map(x => x.min));
  return `<div class="focuswrap">
  <div class="card timercard ${st.mode !== "focus" ? "brk" : ""}" id="tcard">
    <div class="modes">${["focus", "short", "long"].map(m => `<button data-mode="${m}" class="${st.mode === m ? "on" : ""}">${MODE_LABEL[m]}</button>`).join("")}</div>
    <div class="ring"><svg viewBox="0 0 300 300"><circle class="trk" cx="150" cy="150" r="140" fill="none" stroke-width="10"/>
      <circle id="ringprog" class="prog" cx="150" cy="150" r="140" fill="none" stroke-width="10" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
      <div class="lbl"><div class="time" id="tclock">${fmtClock(T.left())}</div><div class="sub" id="tsub">${t ? "🎯 " + esc(t.Name) : MODE_LABEL[st.mode]}</div></div></div>
    <div class="tctl"><button class="btn ic" id="treset" title="Reset (R)">↺</button><button class="tbig" id="tplay" title="Start/Pause (Space)">▶</button><button class="btn ic" id="tskip" title="Skip (S)">⏭</button></div>
    <div class="cycles" title="Sessions in this set">${Array.from({ length: p.longEvery }, (_, i) => `<i class="${i < (st.mode === "long" ? p.longEvery : st.cycle % p.longEvery) ? "f" : ""}"></i>`).join("")}</div>
    <div class="tasklink"><select id="tlink"><option value="">🎯 What are you working on? (optional)</option>${pend.map(({ r }) => `<option value="${esc(r.ID)}" ${r.ID === st.taskId ? "selected" : ""}>${typeEmoji(r.Type)} ${esc(r.Name)}</option>`).join("")}</select></div>
    <div class="row wrap" style="margin-top:14px;gap:8px;justify-content:center">
      <select id="amb" style="width:auto">${Object.entries(AMB.types).map(([k, v]) => `<option value="${k}" ${p.ambient === k ? "selected" : ""}>${k === "off" ? "🔇 Ambient: Off" : v}</option>`).join("")}</select>
      <input type="range" id="vol" min="0" max="1" step="0.05" value="${p.volume}" style="width:110px;accent-color:var(--tomato)" title="Volume">
      <button class="btn sm" id="tzen" title="Zen mode (F)">⛶ Zen</button></div>
    <div class="tiny" style="margin-top:12px"><span class="kbd">Space</span> start/pause · <span class="kbd">R</span> reset · <span class="kbd">S</span> skip · <span class="kbd">F</span> zen</div>
  </div>
  <div class="grid" style="align-content:start">
    <div class="card"><h3>📊 Today</h3><div class="grid g3" style="grid-template-columns:repeat(3,1fr);gap:8px">
      <div><div class="big" style="font-size:26px">${fs.todaySessions}<span class="muted" style="font-size:14px">/${p.goal}</span></div><div class="tiny">sessions</div></div>
      <div><div class="big" style="font-size:26px">${fs.todayMin}</div><div class="tiny">minutes</div></div>
      <div><div class="big" style="font-size:26px">🔥${fs.streak}</div><div class="tiny">day streak</div></div></div>
      <div class="bar" style="margin-top:12px"><i style="width:${Math.min(100, fs.todaySessions / p.goal * 100)}%;background:var(--tomato)"></i></div></div>
    <div class="card"><h3>📈 Last 7 days · ${Math.round(fs.weekMin / 6) / 10} h</h3><div class="bars7">${fs.last7.map(x => `<div class="b" title="${x.min} min"><i style="height:${x.min / max7 * 85}%"></i><span>${DAYS[x.d.getDay()].slice(0, 2)}</span></div>`).join("")}</div>
      ${Object.keys(fs.bySubj).length ? `<div style="margin-top:12px">${Object.entries(fs.bySubj).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `<div class="row small" style="padding:3px 0"><span class="sp">${esc(k)}</span><b>${v} min</b></div>`).join("")}</div>` : ""}</div>
    <div class="card list-sel"><h3>🎯 Pick a task<span class="sp"></span><button class="btn sm" id="tadd">＋</button></h3>${pend.slice(0, 7).map(({ r, k }) => `<div class="item ${r.ID === st.taskId ? "on" : ""}" data-pick="${esc(r.ID)}"><div class="em">${typeEmoji(r.Type)}</div>
      <div class="bd"><div class="tt">${esc(r.Name)}</div><div class="mt">${k ? esc(rel(dayDiff(new Date(), k.date))) : ""}${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div></div>
      <div class="acts"><button class="btn sm" data-done="${esc(r.ID)}">✓</button></div></div>`).join("") || `<div class="empty">No pending tasks 🎉</div>`}</div>
    <div class="card"><h3>🕘 Today's sessions</h3>${fs.todayList.map(r => `<div class="item"><div class="em">🍅</div><div class="bd"><div class="tt">${esc(r["Task Name"] || "Focus")}</div><div class="mt">${esc(fmtT(r["Start Time"]))} · ${esc(r.Minutes)} min</div></div></div>`).join("") || `<div class="empty">No sessions yet — press ▶ to start</div>`}</div>
  </div></div>`;
};
BIND.focus = () => {
  bindItemActions();
  $("#tplay").onclick = () => T.toggle();
  $("#treset").onclick = () => T.reset();
  $("#tskip").onclick = () => T.skip();
  $$("[data-mode]").forEach(b => b.onclick = () => { if (T.st.running && !confirm("Timer is running. Switch mode?")) return; T.setMode(b.dataset.mode); render.force = true; render(); });
  $("#tlink").onchange = e => { T.linkTask(e.target.value); render.force = true; render(); };
  $$("[data-pick]").forEach(b => b.onclick = e => { if (e.target.closest("button")) return; T.linkTask(T.st.taskId === b.dataset.pick ? "" : b.dataset.pick); render.force = true; render(); });
  $("#amb").onchange = e => AMB.set(e.target.value);
  $("#vol").oninput = e => AMB.vol(Number(e.target.value));
  $("#tzen").onclick = zen;
  $("#tadd").onclick = () => openTaskForm();
  tick();
};
function zen(on) {
  const z = $("#zen"), show = typeof on === "boolean" ? on : !z.classList.contains("on");
  z.classList.toggle("on", show);
  const t = T.task(); $("#zentask").textContent = t ? "🎯 " + t.Name : "";
  try { if (show) document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) document.exitFullscreen(); } catch { }
}
$("#zenplay").onclick = () => T.toggle();
$("#zenexit").onclick = () => zen(false);
// ⌨ Timer keys are OFF on purpose: Space / R / S used to pause, reset or skip the session whenever a key was
// pressed by accident (Space = page scroll, Ctrl+R = refresh, Ctrl+S = save…). Only the on-screen buttons
// (mouse / touch) control the timer now. F = zen and Esc = leave zen stay, but never with Ctrl/Alt/⌘ or key-repeat.
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest("input,textarea,select,[contenteditable]") || $("#modal").classList.contains("on")) return;
  const onFocus = route() === "focus" || $("#zen").classList.contains("on");
  if (!onFocus) return;
  if (e.key === "f" || e.key === "F") zen();
  else if (e.key === "Escape") zen(false);
});

// ═════════════════════════ v5 UPGRADE ═════════════════════════
const PROTECTED = ["Subject", "Teacher", "SemSettings", "AtSettings"];
TYPES.push("Viva", "Other");
Object.assign(TYPE_EMOJI, { viva: "🗣", other: "📎" });
function isExamType(t) { return ["exam", "viva"].includes(norm(t)); }

// ── robust data handling (fixes "tasks missing after refresh")
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
function fixCell(v) {
  if (typeof v !== "string" || !ISO_Z.test(v)) return v;
  const d = new Date(v); if (isNaN(d)) return v;
  if (d.getFullYear() < 1901) return hm(d);                         // time-only cell (Sheets stores it on 1899-12-30)
  if (d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0) return ymd(d);   // date-only cell
  return `${ymd(d)} ${hm(d)}`;
}
function normalizeData(d) {
  const o = {};
  Object.keys(d || {}).forEach(name => {
    const sh = d[name] || {}, idf = ID_FIELD[name];
    o[name] = { headers: sh.headers || [], rows: (sh.rows || []).map(r => { Object.keys(r).forEach(k => { r[k] = fixCell(r[k]); }); if (idf && r[idf] !== undefined && r[idf] !== null) r[idf] = String(r[idf]).trim(); return r; }) };
  });
  return o;
}
function mergeServer(d) {
  d = normalizeData(d);
  if (!(d["Holidays"] && d["Holidays"].rows.length) && rows("Holidays").length) d["Holidays"] = S.data["Holidays"]; // keep cached holidays if the server could not fetch them
  const local = rows("Main Table").length, srv = (d["Main Table"] || { rows: [] }).rows.length;
  if (local > 3 && srv === 0) { S.syncErr = "Server returned an empty Main Table — kept your local copy"; delete d["Main Table"]; S.data = Object.assign({}, S.data, d); return; }
  Object.keys(S.data).forEach(n => { if (!d[n] && rows(n).length) d[n] = S.data[n]; });
  S.data = d;
}
S.data = normalizeData(S.data);
function errCard(err) {
  return `<div class="card"><h3 style="color:var(--bad)">⚠️ Something went wrong on this page</h3><p class="small muted">${esc((err && err.message) || err)}</p>
  <div class="row wrap"><button class="btn pri" onclick="location.reload()">Reload</button><a class="btn" href="#home">Home</a></div>
  <div class="tiny" style="margin-top:8px">Your data is safe (stored on this device and in your Google Sheet).</div></div>`;
}
window.addEventListener("dragover", e => e.preventDefault());
window.addEventListener("drop", e => e.preventDefault());

// ── SVG chart helpers (no libraries → works offline)
const COLORS = ["#7c8cff", "#3ecf8e", "#f5b042", "#ff5d6c", "#3ecfb8", "#c084fc", "#ff6b57", "#60a5fa", "#f472b6", "#a3e635"];
function donut(parts, center = "") {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, R = 60, C = 2 * Math.PI * R; let off = 0;
  const segs = parts.filter(p => p.v > 0).map(p => { const len = p.v / tot * C; const s = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${p.c}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"/>`; off += len; return s; }).join("");
  return `<svg viewBox="0 0 160 160" style="width:150px;max-width:100%"><circle r="${R}" cx="80" cy="80" fill="none" stroke="var(--card2)" stroke-width="22"/>${segs}<text x="80" y="87" text-anchor="middle" fill="var(--tx)" font-size="22" font-weight="800">${center}</text></svg>`;
}
function legend(parts) { return `<div class="legend">${parts.map(p => `<div><i style="background:${p.c}"></i><span class="sp">${esc(p.l)}</span><b>${esc(p.t ?? p.v)}</b></div>`).join("")}</div>`; }
function bars(items, { h = 150, slot = 46, bw = 26, ref, max, fmt = v => v } = {}) {
  const w = Math.max(items.length * slot + 20, 280), m = max || Math.max(1, ...items.map(i => i.v)), top = 18, bh = h - top - 22;
  let s = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;min-width:${Math.min(w, 300)}px;height:auto">`;
  if (ref != null) { const y = top + bh * (1 - ref / m); s += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="var(--warn)" stroke-dasharray="4 4"/><text x="${w - 2}" y="${y - 3}" text-anchor="end" font-size="10" fill="var(--warn)">${ref}</text>`; }
  items.forEach((it, i) => { const x = 10 + i * slot + (slot - bw) / 2, vh = bh * it.v / m, y = top + bh - vh;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(vh, 1.5)}" rx="4" fill="${it.c || "var(--acc)"}"><title>${esc(it.l)}: ${it.v}</title></rect>`;
    if (slot >= 34) s += `<text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle" font-size="10" fill="var(--tx2)">${fmt(it.v)}</text>`;
    s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle" font-size="${slot < 30 ? 8.5 : 10}" fill="var(--tx3)">${esc(it.l)}</text>`; });
  return `<div class="scrollx">${s}</svg></div>`;
}
function lineChart(pts, { h = 150, ref } = {}) {
  const slot = 44, w = Math.max(pts.length * slot + 30, 280), top = 14, bh = h - top - 24, X = i => 24 + i * slot, Y = v => top + bh * (1 - v / 100);
  const valid = pts.map((p, i) => p.v == null ? null : [X(i), Y(p.v)]).filter(Boolean);
  let s = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;min-width:${Math.min(w, 300)}px;height:auto">`;
  [0, 50, 100].forEach(g => s += `<line x1="0" x2="${w}" y1="${Y(g)}" y2="${Y(g)}" stroke="var(--line)"/><text x="2" y="${Y(g) - 2}" font-size="9" fill="var(--tx3)">${g}%</text>`);
  if (ref != null) s += `<line x1="0" x2="${w}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="var(--warn)" stroke-dasharray="4 4"/>`;
  if (valid.length) s += `<polyline points="${valid.map(p => p.join(",")).join(" ")}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>` + valid.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--acc)"/>`).join("");
  pts.forEach((p, i) => s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="var(--tx3)">${esc(p.l)}</text>`);
  return `<div class="scrollx">${s}</svg></div>`;
}

// ── colored calendar (Home + Schedule)
// ── Sri Lanka public holidays (synced from the Google holiday calendar by the Apps Script; fixed-date fallback)
const FIXED_HOL = { "01-15": "Tamil Thai Pongal Day", "02-04": "National Independence Day", "04-13": "Day prior to Sinhala & Tamil New Year", "04-14": "Sinhala & Tamil New Year Day", "05-01": "May Day", "12-25": "Christmas Day" };
function holidayMap() { const m = {}; rows("Holidays").forEach(r => { const k = String(r.Date || "").slice(0, 10); if (k && r.Name) (m[k] = m[k] || []).push(String(r.Name)); }); return m; }
function holidaysOn(d, m) { const k = ymd(d); if (m[k]) return m[k]; if (!Object.keys(m).length && FIXED_HOL[k.slice(5)]) return [FIXED_HOL[k.slice(5)]]; return []; }
function calHTML() {
  const hmap = holidayMap();
  const u = S.ui, now = new Date(), base = u.calMonth ? parseD(u.calMonth + "-01") : new Date(now.getFullYear(), now.getMonth(), 1);
  const first = new Date(base.getFullYear(), base.getMonth(), 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const sel = u.calSel ? parseD(u.calSel) : now; let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); if (i >= 35 && d.getMonth() !== base.getMonth()) break;
    const items = agenda(d), by = k => items.filter(a => a.kind === k);
    const ex = by("exam"), tk = by("task"), xe = by("extra"), nt = by("note"), lc = by("lec");
    const k = ex.length ? "exam" : tk.length ? "task" : xe.length ? "extra" : nt.length ? "note" : lc.length ? "lec" : "";
    const chips = [...ex.map(a => ["exam", a.title]), ...tk.map(a => ["task", a.title]), ...xe.map(a => ["extra", a.title]), ...nt.map(a => ["note", a.title])];
    const shown = chips.slice(0, 2).map(([c, t]) => `<span class="ev ${c}">${esc(t)}</span>`).join("") + (chips.length > 2 ? `<span class="ev more">+${chips.length - 2}</span>` : "") + (lc.length ? `<span class="ev lec">🕐 ${lc.length}</span>` : "");
    const dots = ["exam", "task", "extra", "note", "lec"].filter(c => by(c).length).map(c => `<i class="${c}"></i>`).join("");
    cells += `<div class="d ${k ? "k-" + k : ""} ${d.getMonth() !== base.getMonth() ? "o" : ""} ${sameDay(d, now) ? "t" : ""} ${sameDay(d, sel) ? "sel" : ""}" data-day="${ymd(d)}"><span class="n">${d.getDate()}</span>${holidaysOn(d, hmap).length ? `<em class="hq" title="${esc(holidaysOn(d, hmap).join(", "))}"></em>` : ""}${shown}<div class="dots">${dots}</div></div>`;
  }
  const selItems = agenda(sel), monthHols = [];
  for (let d = new Date(base.getFullYear(), base.getMonth(), 1); d.getMonth() === base.getMonth(); d.setDate(d.getDate() + 1)) holidaysOn(d, hmap).forEach(n => monthHols.push([new Date(d), n]));
  return `<div class="card" style="margin-top:16px"><div class="row" style="margin-bottom:12px"><button class="btn sm" data-cm="-1">‹</button><b class="sp" style="text-align:center;font-size:16px">${MONTHS[base.getMonth()]} ${base.getFullYear()}</b>
    <button class="btn sm" data-ctoday="1">Today</button><button class="btn sm" data-cm="1">›</button></div>
    <div class="mcal">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<div class="hd">${x}</div>`).join("")}${cells}</div>
    <div class="clegend"><span><i class="exam"></i>Exam / Viva</span><span><i class="task"></i>Task / deadline</span><span><i class="extra"></i>Extra lecture</span><span><i class="note"></i>Note</span><span><i class="lec"></i>Lectures</span><span><em class="hq"></em>Holiday</span></div>
    <div class="hlist"><h3>🎌 Sri Lanka holidays — ${MONTHS[base.getMonth()]} ${base.getFullYear()}</h3>${monthHols.length ? monthHols.map(([d, n]) => `<div class="hrow"><em class="hq"></em><b>${d.getDate()} ${DAYS[d.getDay()].slice(0, 3)}</b><span>${esc(n)}</span></div>`).join("") : `<div class="tiny">No public holidays this month</div>`}
      ${Object.keys(hmap).length ? "" : `<div class="tiny" style="margin-top:6px">Showing fixed-date holidays only. Sync once (with the updated Apps Script) to load Poya days and all other holidays.</div>`}</div>
    <h3 style="margin:16px 0 4px">📌 ${esc(fmtD(sel))}${holidaysOn(sel, hmap).map(n => ` <span class="pill bad">🎌 ${esc(n)}</span>`).join("")}</h3>${selItems.length ? selItems.map(a => itemRow(a)).join("") : `<div class="empty">Nothing on this day</div>`}</div>`;
}
function bindCal() {
  $$("[data-day]").forEach(b => b.onclick = () => { S.ui.calSel = b.dataset.day; render.force = true; render(); });
  $$("[data-cm]").forEach(b => b.onclick = () => { const base = S.ui.calMonth ? parseD(S.ui.calMonth + "-01") : new Date(new Date().getFullYear(), new Date().getMonth(), 1); base.setMonth(base.getMonth() + Number(b.dataset.cm)); S.ui.calMonth = ymd(base).slice(0, 7); render.force = true; render(); });
  $$("[data-ctoday]").forEach(b => b.onclick = () => { S.ui.calMonth = null; S.ui.calSel = null; render.force = true; render(); });
}
const _home = VIEWS.home, _bindHome = BIND.home;
VIEWS.home = () => {
  const h = _home(), now = new Date(), sem = currentSem();
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status)).length;
  let nx = null; rows("Main Table").forEach(r => { if (!r.ID || isDone(r.Status) || !isExamType(r.Type)) return; const k = mainKey(r); if (!k) return; const n = dayDiff(now, k.date); if (n >= 0 && (!nx || n < nx.n)) nx = { n, r }; });
  const att = attendanceStats(sem); let P = 0, Tt = 0; Object.values(att).forEach(v => { P += v.present; Tt += v.total; });
  const ap = Tt ? P / Tt * 100 : null, fs = focusStats();
  const tiles = `<div class="tiles"><a class="tile" href="#tasks"><span>✅ Pending</span><b>${pend}</b><i>tasks open</i></a>
   <a class="tile ${nx && nx.n <= 7 ? "red" : ""}" href="#schedule"><span>📝 Next exam</span><b>${nx ? nx.n + "d" : "—"}</b><i>${nx ? esc(nx.r.Name || "") : "none soon"}</i></a>
   <a class="tile wide" href="#attendance"><div class="row"><span>🎓 Attendance · ${esc(sem)}</span><span class="sp"></span><b class="ap" style="color:${ap === null ? "var(--tx3)" : ap < 80 ? "var(--bad)" : ap < 90 ? "var(--warn)" : "var(--ok)"}">${ap === null ? "—" : ap.toFixed(0) + "%"}</b></div>
   <div class="hbars">${Object.keys(att).filter(c => att[c].total).map(c => ({ c, p: att[c].pct })).sort((x, y) => x.p - y.p).map(x => `<div class="hb"><span class="hn">${esc(subjName(x.c))}</span><div class="hbar"><i style="width:${x.p}%;background:${x.p < 80 ? "var(--bad)" : x.p < 90 ? "var(--warn)" : "var(--ok)"}"></i><u></u></div><b>${x.p.toFixed(0)}%</b></div>`).join("") || `<i>No attendance records yet</i>`}</div></a></div>`;
  return h.replace('<div class="grid g2" style="margin-top:16px">', tiles + calHTML() + '<div class="grid g2" style="margin-top:16px">');
};
BIND.home = () => { _bindHome(); bindCal(); };
const _sched = VIEWS.schedule, _bindSched = BIND.schedule;
VIEWS.schedule = () => { const old = _sched(); if (S.ui.schedTab !== "cal") return old; return old.slice(0, old.indexOf("</div>") + 6) + calHTML(); };
BIND.schedule = () => { _bindSched(); bindCal(); };

// ═════════ MATERIALS (categories, drag & drop upload to Drive, in-app viewer) ═════════
const MAT_CATS = ["Note", "Practical", "Paper", "Answer", "Assignment", "Tutorial", "References", "Other"];
const CAT_EMOJI = { Note: "📝", Practical: "🔬", Paper: "📃", Answer: "✅", Assignment: "📋", Tutorial: "📖", References: "📚", Other: "📎" };
const matCats = () => [...new Set([...MAT_CATS, ...rows("Study_Materials").map(r => r.Category).filter(Boolean)])];
const driveId = u => { const m = String(u || "").match(/\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/); return m ? (m[1] || m[2]) : ""; };

async function uploadFile(file) {
  const st = S.settings;
  if (!st.apiUrl || !st.apiKey) throw new Error("Connect your Google Sheet in Settings first");
  if (!navigator.onLine) throw new Error("You're offline — uploads need internet");
  if (file.size > 12 * 1024 * 1024) throw new Error("File too large (max 12 MB)");
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(new Error("Could not read the file")); r.readAsDataURL(file); });
  let j;
  try {
    const resp = await fetch(st.apiUrl, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ key: st.apiKey, pull: false, ops: [{ opId: "up" + uid(), type: "upload", fileName: file.name, mime: file.type || "application/octet-stream", data }] }) });
    const txt = await resp.text();
    try { j = JSON.parse(txt); } catch { throw new Error("Server did not answer with JSON — in Apps Script run testDrive (Allow access), then Deploy → New version"); }
  } catch (e) {
    if (e instanceof TypeError) throw new Error("Could not reach the server (blocked / timed out). Check internet; if it persists re-deploy the Apps Script with a New version and approve Drive access");
    throw e;
  }
  if (!j.ok) throw new Error(j.error || "Upload failed");
  const r0 = (j.results || [])[0];
  if (!r0 || !r0.ok) throw new Error(/Sheet not allowed/.test((r0 && r0.error) || "") ? "Your Apps Script is missing the upload feature — paste the new UniHelp_v4.gs and deploy a New version" : ((r0 && r0.error) || "Upload failed"));
  if (!r0.url) throw new Error("Upload finished but no file link came back — deploy the new UniHelp_v4.gs");
  return r0;
}
function openViewer(r) {
  const url = r.File || "", id = driveId(url), src = id ? `https://drive.google.com/file/d/${id}/preview` : url;
  $("#sheet").classList.add("wide");
  $("#sheet").innerHTML = `<div class="row wrap" style="margin-bottom:10px"><h2 style="margin:0;flex:1;min-width:0;overflow-wrap:anywhere">${esc(r.Document_Title || "Document")}</h2>
    <a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">↗ New tab</a>${id ? `<a class="btn sm" href="https://drive.google.com/uc?export=download&id=${esc(id)}" target="_blank" rel="noopener">⬇ Download</a>` : ""}<button class="btn sm" id="vclose">✕</button></div>
    <iframe class="viewer" src="${esc(src)}" allow="autoplay" referrerpolicy="no-referrer"></iframe>
    <div class="tiny" style="margin-top:6px">Preview needs internet and being signed in to the Google account that owns the file. If it stays blank, use “New tab”.</div>`;
  $("#modal").classList.add("on"); $("#vclose").onclick = closeModal;
}
VIEWS.materials = () => {
  const u = S.ui, q = (u.matQ || "").toLowerCase(), mode = u.matView || "subject";
  const all = rows("Study_Materials").filter(r => r.Material_ID);
  const list = all.filter(r => (!u.matSem || r.Semester === u.matSem) && (!u.matCat || (r.Category || "Other") === u.matCat) && (!u.matSub || r.Subject_Code === u.matSub)
    && (!q || [r.Document_Title, r.Subject_Code, r["Subject Name"], r.Category, r.Lecturer_Name].join(" ").toLowerCase().includes(q)));
  const cnt = {}; all.forEach(r => { const c = r.Category || "Other"; cnt[c] = (cnt[c] || 0) + 1; });
  const chip = (v, l, n) => `<button class="chip ${(u.matCat || "") === v ? "on" : ""}" data-mc="${esc(v)}">${l}${n != null ? ` <span class="tiny">${n}</span>` : ""}</button>`;
  const groups = {};
  list.forEach(r => { const c = r.Category || "Other";
    const g = mode === "category" ? `${CAT_EMOJI[c] || "📄"} ${c}` : mode === "list" ? "All files" : (r.Subject_Code ? `${r.Subject_Code} — ${subjName(r.Subject_Code)}` : "General"); (groups[g] = groups[g] || []).push(r); });
  const item = r => { const c = r.Category || "Other";
    return `<div class="item" data-mat="${esc(r.Material_ID)}" style="cursor:pointer"><div class="em">${CAT_EMOJI[c] || "📄"}</div><div class="bd"><div class="tt">${esc(r.Document_Title)}</div>
    <div class="mt"><span class="pill acc">${esc(c)}</span> ${r.Subject_Code && mode !== "subject" ? `<span class="pill">${esc(r.Subject_Code)}</span> ` : ""}${esc(r.Lecturer_Name || "")} ${r.Upload_Date ? "· " + esc(fmtD(parseD(r.Upload_Date))) : ""}</div></div>
    <div class="acts">${r.File ? `<button class="btn sm" data-view="${esc(r.Material_ID)}">👁 Open</button>` : ""}<button class="btn sm" data-matedit="${esc(r.Material_ID)}">✎</button></div></div>`; };
  const vb = (v, l) => `<button class="chip ${mode === v ? "on" : ""}" data-mv="${v}">${l}</button>`;
  return `<div class="dz page" id="dzpage"><div>📥 <b>Drag & drop a file here</b> to upload<br><span class="tiny">PDF · Word · PowerPoint · images · up to 12 MB — saved to your Google Drive automatically</span></div></div>
  <div class="row wrap" style="margin-bottom:12px"><input type="search" id="mq" placeholder="🔍 Search materials…" value="${esc(u.matQ || "")}" style="flex:1;min-width:180px">
    <select id="msub" style="width:auto"><option value="">All subjects</option>${subjOptions().map(([c, l]) => `<option value="${esc(c)}" ${u.matSub === c ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <select id="ms" style="width:auto"><option value="">All semesters</option>${semesters().map(s => `<option ${u.matSem === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></div>
  <div class="chips">${chip("", "All", all.length)}${matCats().map(c => chip(c, `${CAT_EMOJI[c] || "📄"} ${esc(c)}`, cnt[c] || 0)).join("")}</div>
  <div class="chips"><span class="tiny" style="align-self:center">Group by</span>${vb("subject", "Subject")}${vb("category", "Category")}${vb("list", "Flat list")}<span class="sp"></span><span class="tiny" style="align-self:center">${list.length} file${list.length === 1 ? "" : "s"}</span></div>
  <div class="grid g2">${Object.entries(groups).sort().map(([g, l]) => `<div class="card"><h3>${esc(g)} <span class="sp"></span>${l.length}</h3>${l.sort((a, b) => String(b.Upload_Date).localeCompare(String(a.Upload_Date))).map(item).join("")}</div>`).join("") || `<div class="card empty">No materials yet — drop a file above 👆</div>`}</div>
  <button class="fab" id="fab" title="Add material">＋</button>`;
};
function openMatForm(row, dropFile) {
  const form = openForm({ title: row ? "Edit material" : "Add study material", sheet: "Study_Materials", row, fields: [
    { k: "Document_Title", label: "Title", full: true, req: true },
    { k: "Subject_Code", label: "Subject", type: "select", options: () => subjOptions(), full: true, onChange: f => { f.elements["Subject Name"].value = subjName(f.elements.Subject_Code.value); } },
    { k: "Subject Name", full: true },
    { k: "Category", type: "select", options: () => [...matCats(), ["__new", "＋ New category…"]], def: "Note",
      onChange: f => { const s = f.elements.Category; if (s.value !== "__new") return; const n = (prompt("New category name") || "").trim();
        if (!n) { s.value = "Note"; return; } const o = document.createElement("option"); o.value = o.textContent = n; s.appendChild(o); s.value = n; } },
    { k: "Lecturer_Name", label: "Lecturer" }, { k: "Semester", type: "select", options: () => semesters(), def: currentSem },
    { k: "Upload_Date", label: "Date", type: "date", def: todayStr },
    { k: "File", label: "File link (filled automatically after upload)", type: "url", full: true }] });
  const lab = form.elements.File.closest("label"), dz = document.createElement("div");
  dz.className = "dz full";
  dz.innerHTML = `<div>📥 <b>Drag & drop a file here</b> or tap to choose<br><span class="tiny">PDF, Word, PowerPoint, images… (max 12 MB)</span></div><div class="dzs small"></div><input type="file" hidden>`;
  lab.parentNode.insertBefore(dz, lab);
  const inp = $("input[type=file]", dz), stx = $(".dzs", dz);
  if (row && row.File) stx.innerHTML = `Current file attached ✓ (drop a new one to replace)`;
  const handle = async file => {
    if (!file) return; dz.classList.add("busy"); stx.textContent = `⏳ Uploading ${file.name}…`;
    try {
      const r = await uploadFile(file);
      form.elements.File.value = r.url;
      if (!form.elements.Document_Title.value) form.elements.Document_Title.value = file.name.replace(/\.[^.]+$/, "");
      stx.textContent = `✅ Uploaded: ${file.name} — now press Save`;
    } catch (e) { stx.innerHTML = `<span style="color:var(--bad)">❌ ${esc(e.message)}</span>`; }
    dz.classList.remove("busy");
  };
  dz.onclick = e => { if (e.target !== inp) inp.click(); };
  inp.onchange = () => handle(inp.files[0]);
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); };
  dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("over"); handle(e.dataTransfer.files[0]); };
  if (dropFile) handle(dropFile);
}
BIND.materials = () => {
  const re = () => { render.force = true; render(); };
  $("#mq").oninput = e => { S.ui.matQ = e.target.value; clearTimeout(BIND._m); BIND._m = setTimeout(() => { re(); const i = $("#mq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $("#ms").onchange = e => { S.ui.matSem = e.target.value; re(); };
  $("#msub").onchange = e => { S.ui.matSub = e.target.value; re(); };
  $$("[data-mc]").forEach(b => b.onclick = () => { S.ui.matCat = b.dataset.mc; re(); });
  $$("[data-mv]").forEach(b => b.onclick = () => { S.ui.matView = b.dataset.mv; re(); });
  const byId = id => rows("Study_Materials").find(r => r.Material_ID === id);
  $$("[data-mat]").forEach(b => b.onclick = e => { if (e.target.closest("button,a")) return; const r = byId(b.dataset.mat); r.File ? openViewer(r) : openMatForm(r); });
  $$("[data-view]").forEach(b => b.onclick = () => openViewer(byId(b.dataset.view)));
  $$("[data-matedit]").forEach(b => b.onclick = () => openMatForm(byId(b.dataset.matedit)));
  $("#fab").onclick = () => openMatForm();
  const dz = $("#dzpage");
  dz.onclick = () => openMatForm();
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); };
  dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) openMatForm(null, f); };
  const v = $("#view"); v.ondragover = e => e.preventDefault(); v.ondrop = e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) openMatForm(null, f); };
};

// ═════════ PROTECTION (PIN lock, undo history) ═════════
const G = { until: 0, fail: 0 };
const pinHash = async p => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("unihelp:" + p)))].map(b => b.toString(16).padStart(2, "0")).join("");
function askPin(title, desc, repeat) {
  return new Promise(res => {
    $("#sheet").classList.remove("wide");
    $("#sheet").innerHTML = `<h2>🔒 ${esc(title)}</h2><p class="small muted">${esc(desc || "")}</p>
      <label class="f"><span>PIN (4–8 digits)</span><input type="password" inputmode="numeric" id="gp1" autocomplete="off" maxlength="8"></label>
      ${repeat ? `<label class="f"><span>Repeat PIN</span><input type="password" inputmode="numeric" id="gp2" autocomplete="off" maxlength="8"></label>` : ""}
      <div class="row"><span class="sp"></span><button class="btn" id="gc">Cancel</button><button class="btn pri" id="go">OK</button></div>`;
    $("#modal").classList.add("on"); setTimeout(() => $("#gp1") && $("#gp1").focus(), 50);
    const ok = () => { const a = $("#gp1").value; if (!/^\d{4,8}$/.test(a)) return toast("PIN must be 4–8 digits"); if (repeat && a !== $("#gp2").value) return toast("PINs don't match"); res(a); };
    $("#go").onclick = ok; $("#gc").onclick = () => { closeModal(); res(null); };
    $("#sheet").onkeydown = e => { if (e.key === "Enter") ok(); };
  });
}
async function guard(why) {
  if (Date.now() < G.until) { G.until = Date.now() + 3e5; return true; }
  const lk = Number(load("uh_lock", 0)); if (Date.now() < lk) { toast(`Locked. Try again in ${Math.ceil((lk - Date.now()) / 1000)}s`); return false; }
  if (!S.settings.pin) {
    const p = await askPin("Create an edit PIN", `${why}. Choose a PIN — it protects subjects, lecturers and settings from accidental or unwanted changes.`, true);
    if (!p) return false;
    S.settings.pin = { hash: await pinHash(p) }; persistSettings(); G.until = Date.now() + 3e5; closeModal(); toast("PIN set 🔒"); return true;
  }
  for (;;) {
    const p = await askPin("Enter PIN", why, false); if (p === null) return false;
    if (await pinHash(p) === S.settings.pin.hash) { G.fail = 0; G.until = Date.now() + 3e5; closeModal(); return true; }
    if (++G.fail >= 5) { save("uh_lock", Date.now() + 120000); G.fail = 0; closeModal(); toast("Too many wrong PINs — locked for 2 minutes"); return false; }
    toast(`Wrong PIN (${5 - G.fail} tries left)`);
  }
}
function snapBefore(sheet, id, action) {
  if (!PROTECTED.includes(sheet)) return;
  const old = rows(sheet).find(r => String(r[ID_FIELD[sheet]]) === String(id)); if (!old) return;
  const t = load("uh_trash", []); t.unshift({ sheet, row: Object.assign({}, old), id: String(id), action, ts: Date.now() }); save("uh_trash", t.slice(0, 60));
}
const typed = what => (prompt(`${what}\nType DELETE to confirm`) || "").trim() === "DELETE";

// ── Subjects & Lecturers (editable, PIN-protected)
VIEWS.people = () => {
  const sem = currentSem(), bySem = {};
  rows("Subject").filter(s => s.SubjectCode).forEach(s => (bySem[s.Semester || "—"] = bySem[s.Semester || "—"] || []).push(s));
  const use = c => rows("Main Table").filter(r => String(r.Subject).toUpperCase() === String(c).toUpperCase()).length;
  return `<div class="notice">${Date.now() < G.until ? "🔓 Editing unlocked — auto-locks after 5 min of inactivity" : "🔒 Protected — a PIN is needed to add, edit or delete"}</div>
  <div class="grid g2"><div class="card"><h3>👨‍🏫 Lecturers<span class="sp"></span><button class="btn sm pri" id="atea">＋ Add</button></h3>${rows("Teacher").filter(t => t.ID).map(t => `<div class="item"><div class="em">👤</div><div class="bd">
    <div class="tt">${esc(t.Name)}</div><div class="mt">${esc(subjName(t.Subject))} (${esc(t.Subject)})</div>
    <div class="row wrap" style="margin-top:6px;gap:6px">${String(t.Contact || "").split("/").map(x => x.trim()).filter(Boolean).map(p => `<a class="btn sm" href="tel:${esc(p.replace(/\s/g, ""))}">📞 ${esc(p)}</a>`).join("")}
    ${t.Email ? `<a class="btn sm" href="mailto:${esc(t.Email)}">✉️ Email</a>` : ""}</div></div><div class="acts"><button class="btn sm" data-etea="${esc(t.ID)}">✎</button></div></div>`).join("") || `<div class="empty">No lecturers</div>`}</div>
  <div class="card"><h3>📚 Subjects<span class="sp"></span><button class="btn sm pri" id="asub">＋ Add</button></h3>${Object.entries(bySem).map(([s, l]) => `<div class="small muted" style="margin:10px 0 4px;font-weight:700">${esc(s)} ${s === sem ? '<span class="pill acc">current</span>' : ""}</div>
    ${l.map(x => `<div class="item"><div class="bd"><div class="tt">${esc(x.SubjectName)}</div><div class="mt">${esc(x.SubjectCode)} · ${esc(x.Credits)} credits · ${esc(x.Year)} year · ${use(x.SubjectCode)} tasks</div></div><div class="acts"><button class="btn sm" data-esub="${esc(x.SubjectCode)}">✎</button></div></div>`).join("")}`).join("") || `<div class="empty">No subjects</div>`}</div></div>`;
};
function openSubjectForm(row) {
  const form = openForm({ title: row ? "Edit subject" : "Add subject", sheet: "Subject", row, onDelete: false,
    extraBtns: row ? `<button type="button" class="btn dan" id="xdel">🗑 Delete</button>` : "",
    fields: [{ k: "SubjectCode", label: "Subject code (cannot be changed later)", req: true, ro: true, full: true }, { k: "SubjectName", label: "Subject name", req: true, full: true },
      { k: "Credits", type: "number", step: "0.5" }, { k: "Semester", def: currentSem }, { k: "Year" }] });
  if (!row) form.addEventListener("submit", e => { if (subjMap()[form.elements.SubjectCode.value.trim().toUpperCase()]) { e.preventDefault(); e.stopImmediatePropagation(); toast("That subject code already exists"); } }, true);
  if (row && $("#xdel")) $("#xdel").onclick = () => {
    const c = String(row.SubjectCode).toUpperCase(), u = (n, f) => rows(n).filter(r => String(r[f]).toUpperCase() === c).length;
    const n = u("Main Table", "Subject") + u("Timetable", "Subject Code") + u("ExtraLec", "Subject Code") + u("Attendance", "Subject Code") + u("Results", "Subject Code") + u("Teacher", "Subject");
    if (n) return alert(`Cannot delete: ${n} records still use this subject (tasks, timetable, attendance, results or lecturers). Remove or move them first.`);
    if (typed(`Delete subject ${row.SubjectCode}?`)) { del("Subject", row.SubjectCode); closeModal(); toast("Deleted (see Settings → Change history)"); }
  };
}
function openTeacherForm(row) {
  openForm({ title: row ? "Edit lecturer" : "Add lecturer", sheet: "Teacher", row, onDelete: false,
    extraBtns: row ? `<button type="button" class="btn dan" id="xdel">🗑 Delete</button>` : "",
    fields: [{ k: "Name", req: true, full: true }, { k: "Subject", type: "select", options: () => subjOptions(), full: true }, { k: "Contact", label: "Phone (use / between numbers)" }, { k: "Email" }] });
  if (row && $("#xdel")) $("#xdel").onclick = () => {
    const n = rows("Timetable").filter(r => String(r.Lecturer) === String(row.ID)).length;
    if (n) return alert(`Cannot delete: ${n} timetable classes use this lecturer. Change them first.`);
    if (typed(`Delete lecturer ${row.Name}?`)) { del("Teacher", row.ID); closeModal(); toast("Deleted"); }
  };
}
BIND.people = () => {
  const go = (why, fn) => async () => { if (await guard(why)) fn(); };
  $("#asub").onclick = go("Add subject", () => openSubjectForm());
  $("#atea").onclick = go("Add lecturer", () => openTeacherForm());
  $$("[data-esub]").forEach(b => b.onclick = go("Edit subject", () => openSubjectForm(rows("Subject").find(s => s.SubjectCode === b.dataset.esub))));
  $$("[data-etea]").forEach(b => b.onclick = go("Edit lecturer", () => openTeacherForm(rows("Teacher").find(t => String(t.ID) === b.dataset.etea))));
};

// ── Settings (protected parts + history)
const _setV = VIEWS.settings, _setB = BIND.settings;
VIEWS.settings = () => {
  const t = load("uh_trash", []).slice(0, 12);
  const extra = `<div class="card"><h3>🔒 Protection</h3><p class="small muted">A PIN is required to change subjects, lecturers, semester and the Google connection. Every protected change is saved in the history below so you can undo it.</p>
    <div class="row wrap"><button class="btn pri" id="pinSet">${S.settings.pin ? "Change PIN" : "Set PIN"}</button><button class="btn" id="pinLock">🔒 Lock now</button></div>
    <h3 style="margin-top:18px">♻️ Change history</h3>${t.length ? t.map((x, i) => `<div class="item"><div class="bd"><div class="tt">${esc(x.row.SubjectName || x.row.Name || x.row.Current_Semester || x.id)}</div>
      <div class="mt">${esc(x.sheet)} · ${esc(x.action)} · ${esc(new Date(x.ts).toLocaleString())}</div></div><div class="acts"><button class="btn sm" data-restore="${i}">Restore</button></div></div>`).join("") : `<div class="empty">No protected changes yet</div>`}</div>`;
  return _setV().replace(/<\/div>\s*$/, extra + "</div>");
};
BIND.settings = () => {
  _setB();
  const oReset = $("#sReset").onclick;
  $("#sSave").onclick = async () => {
    const u = $("#sUrl").value.trim(), k = $("#sKey").value.trim();
    if (S.settings.apiUrl && (u !== S.settings.apiUrl || k !== S.settings.apiKey) && !(await guard("Changing the Google connection"))) return;
    S.settings.apiUrl = u; S.settings.apiKey = k; persistSettings(); sync(true);
  };
  $("#sSemSave").onclick = async () => {
    const sem = $("#sSem").value, st = $("#sStart").value, sk = Number($("#sSkip").value) || 0;
    if (!(await guard("Changing semester settings"))) return;
    const a = rows("SemSettings")[0], b = rows("AtSettings")[0];
    upsert("SemSettings", { ID: a ? a.ID : 1, Current_Semester: sem, Semester_Status: "Active" });
    upsert("AtSettings", { ID: b ? b.ID : 1, "Semester Start Date": st, "Skipped Weeks Count": sk }); toast("Semester saved");
  };
  $("#sReset").onclick = async () => { if (await guard("Clearing local data")) { closeModal(); oReset(); } };
  $("#pinLock").onclick = () => { G.until = 0; toast("Locked 🔒"); };
  $("#pinSet").onclick = async () => {
    if (S.settings.pin && !(await guard("Change PIN"))) return;
    const p = await askPin("New PIN", "Choose a new 4–8 digit PIN. (If you use the server-side PIN, update it there too.)", true); if (!p) return;
    S.settings.pin = { hash: await pinHash(p) }; persistSettings(); closeModal(); toast("PIN updated"); render.force = true; render();
  };
  $$("[data-restore]").forEach(b => b.onclick = async () => {
    if (!(await guard("Restore previous version"))) return;
    const x = load("uh_trash", [])[Number(b.dataset.restore)]; if (!x) return; closeModal(); upsert(x.sheet, x.row); toast("Restored ✓");
  });
};

// ═════════ ATTENDANCE ANALYSIS ═════════
function attAnalysis(sem) {
  const isAtt = s => { s = norm(s); return (s.includes("attend") && !s.includes("not")) || s.includes("present"); };
  const st = attendanceStats(sem); let P = 0, T = 0, CN = 0; Object.values(st).forEach(v => { P += v.present; T += v.total; CN += v.canceled; });
  const pct = T ? P / T * 100 : null;
  const sub = Object.keys(st).filter(c => st[c].total || st[c].canceled).map(c => { const v = st[c];
    return { c, v, p: v.pct, canMiss: v.total ? Math.max(0, Math.floor(v.present / 0.8 - v.total + 1e-9)) : 0, need: v.total && v.pct < 80 ? Math.ceil((0.8 * v.total - v.present) / 0.2) : 0 }; }).sort((a, b) => (a.p ?? 101) - (b.p ?? 101));
  const recs = rows("Attendance").filter(r => String(r.Semester || "").trim() === sem && r["Subject Code"] && !norm(r.Status).includes("cancel"));
  const wd = Array.from({ length: 7 }, () => ({ a: 0, m: 0 })), wk = {};
  recs.forEach(r => { const d = parseD(r.Date), a = isAtt(r.Status); if (d) wd[d.getDay()][a ? "a" : "m"]++;
    const w = Number(r["Semester Week"]) || (d && semWeek(d)) || 0; if (!w) return; (wk[w] = wk[w] || { p: 0, t: 0 }); wk[w].t++; if (a) wk[w].p++; });
  const weeks = Object.keys(wk).map(Number).sort((a, b) => a - b); let cp = 0, ct = 0;
  const cum = weeks.map(w => { cp += wk[w].p; ct += wk[w].t; return { l: "W" + w, v: cp / ct * 100 }; });
  const weekly = weeks.map(w => ({ l: "W" + w, v: Math.round(wk[w].p / wk[w].t * 100), c: wk[w].p / wk[w].t < .8 ? "var(--bad)" : "var(--ok)" }));
  const order = [1, 2, 3, 4, 5, 6, 0], missed = order.map(i => ({ l: DAYS[i].slice(0, 3), v: wd[i].m, c: "var(--bad)" }));
  const worstDay = missed.reduce((b, x) => x.v > (b ? b.v : 0) ? x : b, null);
  const colr = p => p === null ? "var(--tx3)" : p < 80 ? "var(--bad)" : p < 90 ? "var(--warn)" : "var(--ok)";
  const parts = [{ l: "Attended", v: P, c: "var(--ok)" }, { l: "Absent", v: T - P, c: "var(--bad)" }, { l: "Canceled", v: CN, c: "var(--tx3)" }];
  const low = sub.filter(x => x.p !== null && x.p < 80);
  const insights = [pct !== null && (pct >= 80 ? `✅ Overall ${pct.toFixed(1)}% — above the 80% line.` : `⚠️ Overall ${pct.toFixed(1)}% — below 80%.`),
    low.length && `🔻 Below 80%: ${low.map(x => esc(subjName(x.c))).join(", ")}.`, worstDay && `📆 You miss most lectures on ${worstDay.l}days (${worstDay.v}).`,
    sub[0] && sub[0].p !== null && `📉 Lowest subject: ${esc(subjName(sub[0].c))} (${sub[0].p.toFixed(0)}%).`].filter(Boolean);
  return `<div class="row wrap" style="margin-bottom:14px"><select id="asem" style="width:auto">${semesters().map(s => `<option ${s === sem ? "selected" : ""}>${esc(s)}</option>`).join("")}</select><div class="sp"></div>
    <div class="pill ${pct !== null && pct < 80 ? "bad" : "ok"}" style="font-size:14px;padding:6px 12px">Overall ${pct !== null ? pct.toFixed(1) : "—"}%</div></div>
  <div class="grid g2">
    <div class="card"><h3>🎯 Overview</h3><div class="row wrap" style="gap:18px;justify-content:center">${donut(parts, pct !== null ? pct.toFixed(0) + "%" : "—")}${legend(parts.map(p => ({ ...p, t: p.v })))}</div>
      ${insights.length ? `<div class="insights">${insights.map(i => `<div>${i}</div>`).join("")}</div>` : ""}</div>
    <div class="card"><h3>📊 Attendance by subject</h3>${sub.length ? bars(sub.map(x => ({ l: x.c, v: Math.round(x.p ?? 0), c: colr(x.p) })), { max: 100, ref: 80, fmt: v => v + "%" }) : `<div class="empty">No data</div>`}</div>
    <div class="card"><h3>📈 Cumulative trend by week</h3>${cum.length ? lineChart(cum, { ref: 80 }) : `<div class="empty">Needs “Semester Week” data</div>`}</div>
    <div class="card"><h3>📅 Weekly attendance %</h3>${weekly.length ? bars(weekly, { max: 100, ref: 80, fmt: v => v + "%" }) : `<div class="empty">No data</div>`}</div>
    <div class="card"><h3>🚫 Lectures missed by weekday</h3>${recs.length ? bars(missed, { fmt: v => v }) : `<div class="empty">No data</div>`}</div>
    <div class="card"><h3>🧮 How many can I skip?</h3>${sub.length ? sub.map(x => `<div class="item"><div class="bd"><div class="row"><div class="tt sp">${esc(subjName(x.c))}</div><b style="color:${colr(x.p)}">${x.p === null ? "—" : x.p.toFixed(0) + "%"}</b></div>
      <div class="bar" style="margin:6px 0 4px"><i style="width:${x.p ?? 0}%;background:${colr(x.p)}"></i></div>
      <div class="mt">${x.v.present}/${x.v.total} attended · ${x.need ? `<b style="color:var(--bad)">attend ${x.need} in a row to reach 80%</b>` : `can miss <b>${x.canMiss}</b> more and stay ≥ 80%`}</div></div></div>`).join("") : `<div class="empty">No data</div>`}</div>
  </div>`;
}
const _att = VIEWS.attendance, _bindAtt = BIND.attendance;
VIEWS.attendance = () => { const t = S.ui.attTab || "mark";
  return `<div class="chips"><button class="chip ${t === "mark" ? "on" : ""}" data-at="mark">✍️ Mark</button><button class="chip ${t === "analysis" ? "on" : ""}" data-at="analysis">📊 Analysis</button></div>` + (t === "mark" ? _att() : attAnalysis(S.ui.attSem || currentSem())); };
BIND.attendance = () => { $$("[data-at]").forEach(b => b.onclick = () => { S.ui.attTab = b.dataset.at; render.force = true; render(); }); _bindAtt(); };

// ═════════ FOCUS ANALYTICS ═════════
ROUTES.analytics = ["📈", "Analytics"]; SIDE.splice(4, 0, "analytics");
VIEWS.analytics = () => {
  const R = S.ui.anRange === undefined ? 30 : S.ui.anRange, now = new Date(), goal = S.settings.pomo.goal, mins = r => Number(r.Minutes) || 0;
  const all = rows("Pomodoro").filter(r => norm(r.Type) === "focus" && r.Date);
  const from = R ? ymd(new Date(Date.now() - (R - 1) * 864e5)) : "";
  const list = all.filter(r => !from || String(r.Date).slice(0, 10) >= from);
  const tot = list.reduce((a, r) => a + mins(r), 0), n = list.length;
  const byDay = {}; list.forEach(r => { const d = String(r.Date).slice(0, 10); (byDay[d] = byDay[d] || { m: 0, n: 0 }); byDay[d].m += mins(r); byDay[d].n++; });
  const keys = Object.keys(byDay).sort();
  const span = R || (keys.length ? Math.max(1, dayDiff(parseD(keys[0]), now) + 1) : 1);
  const best = keys.reduce((b, k) => (!b || byDay[k].m > byDay[b].m ? k : b), null);
  const goalDays = keys.filter(k => byDay[k].n >= goal).length;
  const hrs = Array(24).fill(0); list.forEach(r => { const h = parseInt(String(r["Start Time"] || "").slice(0, 2), 10); if (h >= 0 && h < 24) hrs[h] += mins(r); });
  const wd = Array(7).fill(0); list.forEach(r => { const d = parseD(r.Date); if (d) wd[d.getDay()] += mins(r); });
  const bySubj = {}, byTask = {}; list.forEach(r => { const k = r.Subject ? subjName(r.Subject) : "General"; bySubj[k] = (bySubj[k] || 0) + mins(r); if (r["Task Name"]) byTask[r["Task Name"]] = (byTask[r["Task Name"]] || 0) + mins(r); });
  let trend;
  if (R === 7 || R === 30) trend = Array.from({ length: R }, (_, i) => { const d = new Date(Date.now() - (R - 1 - i) * 864e5); return { l: R === 7 ? DAYS[d.getDay()].slice(0, 2) : String(d.getDate()), v: (byDay[ymd(d)] || {}).m || 0, c: "var(--tomato)" }; });
  else { const wk = R === 90 ? 13 : 26; trend = Array.from({ length: wk }, (_, i) => { const end = new Date(Date.now() - (wk - 1 - i) * 7 * 864e5); let s = 0; for (let j = 0; j < 7; j++) s += (byDay[ymd(new Date(end.getTime() - j * 864e5))] || {}).m || 0; return { l: `${end.getMonth() + 1}/${end.getDate()}`, v: s, c: "var(--tomato)" }; }); }
  const dayAll = {}; all.forEach(r => { const d = String(r.Date).slice(0, 10); dayAll[d] = (dayAll[d] || 0) + mins(r); });
  const startW = new Date(now); startW.setDate(now.getDate() - ((now.getDay() + 6) % 7) - 77); let hm = "";
  for (let i = 0; i < 84; i++) { const d = new Date(startW); d.setDate(startW.getDate() + i); const v = dayAll[ymd(d)] || 0, fut = d > now;
    hm += `<i title="${esc(fmtD(d))}: ${v} min" style="${fut ? "opacity:.15;" : ""}background:${v ? `rgba(255,107,87,${(0.2 + 0.8 * Math.min(1, v / 120)).toFixed(2)})` : "var(--card2)"}"></i>`; }
  const sumDays = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += dayAll[ymd(new Date(Date.now() - i * 864e5))] || 0; return s; };
  const tw = sumDays(0, 7), lw = sumDays(7, 14), delta = lw ? Math.round((tw - lw) / lw * 100) : null;
  const subjParts = Object.entries(bySubj).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v], i) => ({ l: k, v, c: COLORS[i % COLORS.length], t: v + " min" }));
  const peakH = hrs.indexOf(Math.max(...hrs)), hh = h => `${h % 12 || 12}${h >= 12 ? "p" : "a"}`;
  const hourItems = Array.from({ length: 24 }, (_, h) => ({ l: hh(h), v: hrs[h], c: "var(--acc)" })).slice(5, 24).concat([{ l: hh(0), v: hrs[0], c: "var(--acc)" }, { l: hh(1), v: hrs[1], c: "var(--acc)" }, { l: hh(2), v: hrs[2], c: "var(--acc)" }, { l: hh(3), v: hrs[3], c: "var(--acc)" }, { l: hh(4), v: hrs[4], c: "var(--acc)" }]);
  const fs = focusStats(), rc = v => `<button class="chip ${R === v ? "on" : ""}" data-ar="${v}">${v ? v + " days" : "All time"}</button>`;
  const log = list.slice().sort((a, b) => (String(b.Date) + String(b["Start Time"])).localeCompare(String(a.Date) + String(a["Start Time"]))).slice(0, 15);
  return `<div class="chips">${rc(7)}${rc(30)}${rc(90)}${rc(0)}<span class="sp"></span><a class="btn sm tom" href="#focus">🍅 Open timer</a></div>
  <div class="kpis"><div><b>${(tot / 60).toFixed(1)}h</b><span>total focus</span></div><div><b>${n}</b><span>sessions</span></div><div><b>${Math.round(tot / span)}m</b><span>avg / day</span></div>
    <div><b>${n ? Math.round(tot / n) : 0}m</b><span>avg session</span></div><div><b>🔥${fs.streak}</b><span>day streak</span></div><div><b>${goalDays}</b><span>days hit goal (${goal})</span></div></div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>📊 ${R === 7 || R === 30 ? "Minutes per day" : "Minutes per week"}</h3>${bars(trend, R === 30 ? { slot: 22, bw: 14 } : {})}${best ? `<div class="tiny">Best day: ${esc(fmtD(parseD(best)))} · ${byDay[best].m} min</div>` : ""}</div>
    <div class="card"><h3>📈 This week vs last week</h3><div class="big">${tw} <span class="muted" style="font-size:15px">min</span></div>
      <div class="small" style="margin:4px 0 12px;color:${delta === null ? "var(--tx2)" : delta >= 0 ? "var(--ok)" : "var(--bad)"}">${delta === null ? "No data for last week" : (delta >= 0 ? "▲ " : "▼ ") + Math.abs(delta) + "% vs last week (" + lw + " min)"}</div>
      ${bars([{ l: "Last wk", v: lw, c: "var(--card2)" }, { l: "This wk", v: tw, c: "var(--tomato)" }], { h: 110, slot: 80, bw: 40 })}</div>
    <div class="card"><h3>🗓 Last 12 weeks heatmap</h3><div class="hm">${hm}</div><div class="tiny" style="margin-top:6px">Mon→Sun per column · darker = more minutes</div></div>
    <div class="card"><h3>🕐 Best time of day</h3>${n ? bars(hourItems, { h: 130, slot: 26, bw: 16, fmt: () => "" }) : `<div class="empty">No data</div>`}${n ? `<div class="tiny">Most productive hour: ${hh(peakH)} (${hrs[peakH]} min)</div>` : ""}</div>
    <div class="card"><h3>📆 By weekday</h3>${bars([1, 2, 3, 4, 5, 6, 0].map(i => ({ l: DAYS[i].slice(0, 3), v: wd[i], c: "var(--break)" })), { h: 130 })}</div>
    <div class="card"><h3>📚 By subject</h3>${subjParts.length ? `<div class="row wrap" style="gap:18px;justify-content:center">${donut(subjParts, (tot / 60).toFixed(1) + "h")}${legend(subjParts)}</div>` : `<div class="empty">Link sessions to tasks to see subjects</div>`}</div>
    <div class="card"><h3>🎯 Top tasks</h3>${Object.entries(byTask).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `<div class="row small" style="padding:5px 0"><span class="sp">${esc(k)}</span><b>${v} min</b></div>`).join("") || `<div class="empty">No task-linked sessions yet</div>`}</div>
    <div class="card"><h3>🕘 Recent sessions</h3>${log.map(r => `<div class="item"><div class="em">🍅</div><div class="bd"><div class="tt">${esc(r["Task Name"] || "Focus")}</div><div class="mt">${esc(fmtD(parseD(r.Date)))} ${esc(fmtT(r["Start Time"]))} · ${esc(r.Minutes)} min${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div></div>
      <div class="acts"><button class="btn sm" data-pdel="${esc(r.ID)}">🗑</button></div></div>`).join("") || `<div class="empty">No sessions in this range</div>`}</div>
  </div>`;
};
BIND.analytics = () => {
  $$("[data-ar]").forEach(b => b.onclick = () => { S.ui.anRange = Number(b.dataset.ar); render.force = true; render(); });
  $$("[data-pdel]").forEach(b => b.onclick = () => { if (confirm("Delete this session?")) del("Pomodoro", b.dataset.pdel); });
};
const _focus = VIEWS.focus;
VIEWS.focus = () => _focus().replace("<h3>📊 Today</h3>", '<h3>📊 Today<span class="sp"></span><a class="small" href="#analytics">Full analytics →</a></h3>');
VIEWS.more = () => `<div class="grid g3">${["analytics", "attendance", "results", "materials", "notes", "people", "settings"].map(r => `<a class="card" href="#${r}" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:14px">
  <span style="font-size:28px">${ROUTES[r][0]}</span><b>${ROUTES[r][1]}</b></a>`).join("")}</div>`;


// ═════════ IMAGES on tasks / events (thumbnail) ═════════
const imgUrl = (u, w) => { const id = driveId(u); return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w${w}` : String(u || ""); };
const thumbOf = r => r && r.Image ? `<img class="thumb" loading="lazy" data-img="${esc(r.Image)}" src="${esc(imgUrl(r.Image, 240))}" alt="" onerror="this.style.display='none'">` : "";
function openImage(u) {
  $("#sheet").classList.add("wide");
  $("#sheet").innerHTML = `<div class="row wrap" style="margin-bottom:10px"><span class="sp"></span><a class="btn sm" href="${esc(driveId(u) ? "https://drive.google.com/file/d/" + driveId(u) + "/view" : u)}" target="_blank" rel="noopener">↗ Open original</a><button class="btn sm" id="vclose">✕ Close</button></div>
    <div style="text-align:center"><img src="${esc(imgUrl(u, 1600))}" alt="" style="max-width:100%;max-height:78vh;max-height:78dvh;border-radius:12px"></div>`;
  $("#modal").classList.add("on"); $("#vclose").onclick = closeModal;
}
document.addEventListener("click", e => { const t = e.target.closest && e.target.closest("[data-img]"); if (t) { e.stopPropagation(); e.preventDefault(); openImage(t.dataset.img); } }, true);
async function shrinkImage(file, max = 1280) {
  try {
    const bmp = await createImageBitmap(file), s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (blob) return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) { }
  return file;
}
function addImageDrop(form) {
  const lab = form.elements.Image.closest("label"), dz = document.createElement("div");
  dz.className = "dz full";
  dz.innerHTML = `<div>🖼 <b>Add image</b> — drag & drop, or tap to choose / take a photo<br><span class="tiny">Resized automatically · shown as a thumbnail</span></div><div class="dzp"></div><div class="dzs small"></div><input type="file" accept="image/*" hidden>`;
  lab.parentNode.insertBefore(dz, lab);
  const inp = $("input[type=file]", dz), prev = $(".dzp", dz), stx = $(".dzs", dz);
  const show = () => { const v = form.elements.Image.value;
    prev.innerHTML = v ? `<div class="prevbox"><img class="thumb big" src="${esc(imgUrl(v, 480))}" alt="" onerror="this.style.display='none'"><button type="button" class="btn sm dan" id="imgrm">Remove image</button></div>` : "";
    const b = $("#imgrm", dz); if (b) b.onclick = e => { e.stopPropagation(); form.elements.Image.value = ""; show(); }; };
  const handle = async f => {
    if (!f || !/^image\//.test(f.type)) { stx.textContent = "Please choose an image file"; return; }
    dz.classList.add("busy"); stx.textContent = "⏳ Uploading…";
    try { const r = await uploadFile(await shrinkImage(f)); form.elements.Image.value = r.url; stx.textContent = "✅ Uploaded — press Save"; show(); }
    catch (e) { stx.innerHTML = `<span style="color:var(--bad)">❌ ${esc(e.message)}</span>`; }
    dz.classList.remove("busy");
  };
  dz.onclick = e => { if (e.target.closest("button") || e.target === inp) return; inp.click(); };
  inp.onchange = () => handle(inp.files[0]);
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("over"); handle(e.dataTransfer.files[0]); };
  show();
}


// ───────────────────────── boot ─────────────────────────
$("#syncbtn").onclick = () => sync(true);
window.addEventListener("online", () => { updSync(); sync(); });
window.addEventListener("offline", updSync);
setInterval(() => sync(), 3 * 60 * 1000);
setInterval(() => { if (route() === "home") { render.force = true; render(); } }, 60 * 1000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sync(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { });
// finished while the app was closed?
if (T.st.running && Date.now() >= T.st.endAt) setTimeout(() => { if (T.st.running && Date.now() >= T.st.endAt) T.complete(); }, 500);
buildNav(); render.force = true; render(); sync();
