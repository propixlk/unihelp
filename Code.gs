/**
 * ╔════════════════════════════════════════════════════════════════════╗
 * ║  UniHelp  — Sync API + Telegram Bot (professional messages)   ║       ║
 * ╚════════════════════════════════════════════════════════════════════╝
 *  NEW IN
 *  • Semester calendar: 14 lecture weeks → study leave → exams → vacation (editable in the app,
 *    stored in the "Semester Plan" + "Break Weeks" sheets). Lecture reminders stop automatically
 *    outside lecture weeks; every message shows "Week 6/14" or the current phase.
 *  • Professional Telegram messages: one consistent card layout, status badges, quote blocks,
 *    inline buttons (✅ Mark done · 📌 Pending · 🎓 Attendance …) and a command menu.
 *  • New sync sheets (auto-created): Semester Plan · Break Weeks · Sleep · Distraction · PomoQueue ·
 *    PlusSettings — so every device (Windows, Android, any browser) sees the same data.
 *  • Attendance prediction ("can skip X of ~N left") shared by /att, the daily digest and the weekly review.
 *  • Weekly review (Sunday evening), phase-change alerts, exam-week countdowns.
 *
 *  SETUP (Sinhala guide provided separately):
 *   1. Fill the 4 CONFIG values below.   2. Project Settings → Time zone (GMT+05:30) Colombo.
 *   3. Run setupTriggers() once and approve.   4. Deploy → Manage deployments → ✏ → New version → Deploy.
 */

// ── CONFIG ────────────────────────────────────────────────────────────────────
const BOT_TOKEN      = "7601161221:AAEeI_IR-qC1r3j7iTB5l_MkFvhxRX5UyCQ";     // from @BotFather  (make a NEW one if the old one was ever shared)
const CHAT_ID        = "-1002484664740";
const SPREADSHEET_ID = "12dFfug8hBBOZ0IdxtMzYj2ZpB87g_zBikeEoWdE3PV0";
const API_KEY        = "unihelpv2"; // must be identical in the app → Settings
const ATTENDANCE_WARN_PCT = 80;
const DIGEST_HOUR = 6, DIGEST_MINUTE = 0;      // morning digest
const EVENING_HOUR = 20;                        // tomorrow preview
const WEEKLY_DAY = 0, WEEKLY_HOUR = 18;         // weekly review: Sunday 18:00 (0 = Sunday)
const EXAM_LOOKAHEAD_DAYS = 14, DEADLINE_LOOKAHEAD_DAYS = 7;
const POMO_NOTIFY_MAX_AGE_MIN = 20;
const DEFAULT_WEEKS = { lecture: 14, studyLeave: 1, exam: 2, vacation: 4 };

const SYNC_SHEETS = {
  "Main Table": "ID", "Subject": "SubjectCode", "Teacher": "ID", "Timetable": "ID", "ExtraLec": "ID",
  "Attendance": "Attendance ID", "Results": "Result ID", "Assessment Results": "ID", "Study_Materials": "Material_ID", "AtSettings": "ID",
  "SemSettings": "ID", "Quick Note": "ID", "Pomodoro": "ID",
  "Semester Plan": "ID", "Break Weeks": "ID", "Sleep": "ID", "Distraction": "ID", "PomoQueue": "ID", "PlusSettings": "ID"
};
const AUTO_CREATE_SHEETS = {
  "Pomodoro": ["ID", "Date", "Start Time", "Minutes", "Type", "Task ID", "Task Name", "Subject", "Note"],
  "Semester Plan": ["ID", "Semester", "Lecture Start", "Lecture Weeks", "Study Leave Weeks", "Exam Weeks", "Vacation Weeks", "Study Leave Start", "Exam Start", "Vacation Start", "Next Semester Start"],
  "Break Weeks": ["ID", "Semester", "From", "To", "Reason"],
  "Sleep": ["ID", "Date", "Bed Time", "Wake Time", "Hours", "Quality"],
  "Distraction": ["ID", "Logged At", "Date", "Type", "Task"],
  "PomoQueue": ["ID", "Task ID", "Name", "Sessions", "Sort"],
  "PlusSettings": ["ID", "Sleep Hours", "Free Hours", "Wake Time", "Auto Next"],
  "Assessment Results": ["ID", "Subject Code", "Subject Name", "Category", "Title", "Score", "Max Score", "Grade", "Date", "Semester", "Note"]
};
const NUMERIC_HEADERS = ["Credits", "Grade Point", "Semester Week", "Minutes", "Skipped Weeks Count", "Lecture Weeks", "Study Leave Weeks", "Exam Weeks", "Vacation Weeks", "Hours", "Quality", "Sessions", "Sort", "Sleep Hours", "Free Hours", "Auto Next", "Score", "Max Score"];
const PULL_CUTOFF_DAYS = { "Pomodoro": 90, "Distraction": 90, "Sleep": 200 };   // keeps the sync payload small
const EXTRA_COLUMNS = { "Timetable": ["Type"], "ExtraLec": ["Type"], "Attendance": ["Type"], "Main Table": ["Image"], "Study_Materials": ["Task ID"] };   // "Task ID" links attached task files to their task

const TYPE_EMOJI = { "exam": "📝", "event": "🎯", "tutorial": "📖", "assignment": "📋", "workshop": "🔧", "work shops": "🔧", "practical": "🔬", "quiz": "❓", "presentation": "🎤", "lab": "🧪", "report": "📄", "default": "📌" };
const DEADLINE_TYPES = ["assignment", "tutorial", "presentation", "report"];
const DONE_STATUS_FRAGMENTS = ["done", "completed", "cancel", "missed"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ── TRIGGERS ──────────────────────────────────────────────────────────────────
function setupTriggers() {
  const owned = ["mainLoop", "sendMonthlySummary", "cleanOldProperties"];
  ScriptApp.getProjectTriggers()
    .filter(t => owned.includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("mainLoop").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("sendMonthlySummary").timeBased().onMonthDay(1).atHour(8).create();
  ScriptApp.newTrigger("cleanOldProperties").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  ensureAutoSheets(SpreadsheetApp.openById(SPREADSHEET_ID), true);
  try { mailEnsureTrigger_(); } catch (e) { Logger.log("mail trigger: " + e); }
  try { setBotMenu(); } catch (e) { Logger.log("menu: " + e); }
  Logger.log("✅ UniHelp v12.5 ready: mainLoop + mailLoop every 5 min · monthly summary · weekly cleanup · bot menu set.");
}
/** RUN THIS ONCE in the Apps Script editor (▶ Run → authorizeAll → Allow). It asks for every permission the web app needs
 *  (Sheets, external requests, Drive, Gmail). Without it the /exec URL returns a Google error page and the app's Sync fails. */
function authorizeAll() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID); ensureAutoSheets(ss, true);
  const out = ["Sheets ✅ (" + ss.getName() + ")"];
  try { const l = fetchHolidayIcs(); out.push("External requests ✅ (" + l.length + " holidays)"); } catch (e) { out.push("External requests ⚠ " + e); }
  try { DriveApp.getFoldersByName(UPLOAD_FOLDER).hasNext(); out.push("Drive ✅"); } catch (e) { out.push("Drive ⚠ " + e); }
  try { GmailApp.getInboxUnreadCount(); out.push("Gmail ✅"); } catch (e) { out.push("Gmail ⚠ " + e); }
  try { Gmail.Users.Messages.list("me", { maxResults: 1 }); out.push("Gmail API service ✅"); } catch (e) { out.push("Gmail API service ⚠ (Services → + → Gmail API) " + e); }
  try { ScriptApp.getProjectTriggers(); out.push("Triggers ✅"); } catch (e) { out.push("Triggers ⚠ " + e); }
  Logger.log(out.join("\n") + "\nNow: Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy.");
}
function testTelegram() { sendCardMessage(card({ icon: "✅", title: "UNIHELP v5 CONNECTED", head: "Everything is working", rows: ["🤖 Send /menu to open the quick menu", "📆 Send /plan for your semester calendar"] }), menuKeyboard()); }
/** Registers the "/" command list in Telegram (runs once from setupTriggers). */
function setBotMenu() {
  tgCall("setMyCommands", { commands: [
    { command: "menu", description: "Quick menu" }, { command: "today", description: "Today's digest" }, { command: "tomorrow", description: "Tomorrow's agenda" },
    { command: "week", description: "Next 7 days" }, { command: "pending", description: "Open tasks (with IDs)" }, { command: "exams", description: "Exam & deadline countdown" },
    { command: "att", description: "Attendance + can-skip prediction" }, { command: "plan", description: "Semester calendar" }, { command: "focus", description: "Pomodoro stats" },
    { command: "sleep", description: "Sleep summary" }, { command: "gpa", description: "Results & GPA" }, { command: "done", description: "/done ID — mark finished" }, { command: "note", description: "/note text — quick note" }, { command: "help", description: "All commands" }] });
}

// ── MAIN LOOP (every 5 minutes) ───────────────────────────────────────────────
function mainLoop() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID), ctx = buildCtx(ss);
  [
    () => processTelegramUpdates(ctx), () => processTaskReminders(ctx), () => processTimetableReminders(ctx), () => processExtraLecReminders(ctx),
    () => processStatusChanges(ctx), () => processStudyMaterials(ctx), () => processQuickNotes(ctx), () => processPhaseAlerts(ctx),
    () => maybeSendMorningDigest(ctx), () => maybeSendEveningPreview(ctx), () => maybeSendWeeklyReview(ctx)
  ].forEach(fn => { try { fn(); } catch (e) { Logger.log("mainLoop step error: " + (e.stack || e)); } });
}

// ══════════════════════════════════════════════════════════════════════════════
//  CONTEXT + SEMESTER CALENDAR + ATTENDANCE PREDICTION
// ══════════════════════════════════════════════════════════════════════════════
function buildCtx(ss) {
  const now = new Date(), subjectMap = buildSubjectMap(ss), teacherMap = buildTeacherMap(ss), currentSem = getCurrentSemester(ss);
  const plan = semesterPlan(ss, currentSem), phase = plan ? phaseOn(plan, now) : null;
  return { ss, now, subjectMap, teacherMap, teachersBySubject: buildTeachersBySubjectMap(ss, teacherMap), currentSem, plan, phase,
    attToday: buildAttendanceTodayMap(ss, now), att: attendancePrediction(ss, currentSem, plan, now), taskFiles: buildTaskFiles(ss) };
}
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / 86400000); }
function nz(row, key, def) { const n = row ? parseFloat(row[key]) : NaN; return isNaN(n) ? def : n; }

/** {sem,start,weeks,weekList,lecEnd,phases[],breaks[]} — same algorithm as the app's Semester calendar. */
function semesterPlan(ss, sem) {
  const row = getSheetData(ss, "Semester Plan").find(r => String(r["Semester"] || "").trim() === sem) || null, at = getSheetData(ss, "AtSettings")[0];
  const start = parseExcelDate(row ? row["Lecture Start"] : at && at["Semester Start Date"]);
  if (!start) return null;
  const s0 = startOfDay(start), weeks = Math.max(1, nz(row, "Lecture Weeks", DEFAULT_WEEKS.lecture)), sl = Math.max(0, nz(row, "Study Leave Weeks", DEFAULT_WEEKS.studyLeave)),
        ex = Math.max(0, nz(row, "Exam Weeks", DEFAULT_WEEKS.exam)), vac = Math.max(0, nz(row, "Vacation Weeks", DEFAULT_WEEKS.vacation));
  const breaks = getSheetData(ss, "Break Weeks").filter(r => !String(r["Semester"] || "").trim() || String(r["Semester"]).trim() === sem)
    .map(r => ({ from: startOfDay(parseExcelDate(r["From"]) || 0), to: startOfDay(parseExcelDate(r["To"] || r["From"]) || 0), reason: r["Reason"] || "" })).filter(b => b.from.getFullYear() > 1971);
  const weekList = []; let n = 0, k = 0;
  while (n < weeks && k < 60) {
    const s = addDays(s0, 7 * k), e = addDays(s, 6);
    const off = breaks.reduce((a, b) => a + Math.max(0, daysBetween(b.from > s ? b.from : s, b.to < e ? b.to : e) + 1), 0);
    if (off >= 4) weekList.push({ s, e, n: null, brk: true }); else { n++; weekList.push({ s, e, n }); }
    k++;
  }
  const lecEnd = weekList[weekList.length - 1].e, ov = key => row && row[key] ? startOfDay(parseExcelDate(row[key])) : null;
  const slS = ov("Study Leave Start") || addDays(lecEnd, 1), slE = addDays(slS, sl * 7 - 1), exS = ov("Exam Start") || addDays(slE, 1), exE = addDays(exS, ex * 7 - 1);
  const vS = ov("Vacation Start") || addDays(exE, 1), nx = ov("Next Semester Start"), vE = nx ? addDays(nx, -1) : addDays(vS, vac * 7 - 1);
  const phases = [{ name: "Lectures", em: "📘", s: s0, e: lecEnd }, sl && { name: "Study Leave", em: "📖", s: slS, e: slE }, ex && { name: "Exams", em: "📝", s: exS, e: exE }, vac && { name: "Vacation", em: "🏖️", s: vS, e: vE }].filter(Boolean);
  return { sem, start: s0, weeks, weekList, lecEnd, phases, breaks, nextStart: addDays(vE, 1) };
}
function phaseOn(plan, d) {
  const t = startOfDay(d).getTime();
  if (t < plan.start.getTime()) return { name: "Before semester", em: "⏳", lectures: false };
  const p = plan.phases.find(p => t >= p.s.getTime() && t <= p.e.getTime());
  if (!p) return { name: "Between semesters", em: "⏭", lectures: false };
  if (p.name !== "Lectures") return Object.assign({ lectures: false }, p);
  const w = plan.weekList.find(w => t >= w.s.getTime() && t <= w.e.getTime());
  return w && w.brk ? { name: "Break week", em: "🎌", lectures: false, s: w.s, e: w.e } : Object.assign({ lectures: true, week: w && w.n }, p);
}
function remainingWeeks(plan, d) {
  const t = startOfDay(d).getTime(); let r = 0;
  plan.weekList.forEach(w => { if (w.brk) return; if (w.s.getTime() > t) r += 1; else if (w.e.getTime() >= t) r += (w.e.getTime() - t) / 86400000 / 7; });
  return r;
}
function lecturesAllowedOn(ctx, date) { return !ctx.plan || phaseOn(ctx.plan, date).lectures; }
function phaseLabel(ctx, date) {
  if (!ctx.plan) return ctx.currentSem || "";
  const ph = phaseOn(ctx.plan, date || ctx.now);
  return `${ctx.currentSem} · ${ph.lectures && ph.week ? "Week " + ph.week + "/" + ctx.plan.weeks : ph.name}`;
}

/** code → {present,total,pct,future,skip,mustAttend,reachable}; also _all, _L, _P totals. Counts cancelled classes as "not held". */
function attendancePrediction(ss, sem, plan, now) {
  const out = {}, tt = getSheetData(ss, "Timetable").filter(r => !sem || !r["Semester"] || String(r["Semester"]).trim() === sem);
  const kindOf = r => /pract|lab/i.test(String(r["Type"] || "")) ? "P" : "L";
  const rows = getSheetData(ss, "Attendance").filter(r => !sem || String(r["Semester"] || "").trim() === sem);
  const rw = plan ? remainingWeeks(plan, now) : 0, elapsed = Math.max(1, plan ? plan.weeks - rw : 1), tcount = {}, rcount = {};
  tt.forEach(r => { const k = normCode(r["Subject Code"]) + "|" + kindOf(r); tcount[k] = (tcount[k] || 0) + 1; });
  const bucket = (code) => out[code] = out[code] || { present: 0, total: 0, L: { p: 0, t: 0 }, P: { p: 0, t: 0 }, future: 0 };
  rows.forEach(r => {
    const code = normCode(r["Subject Code"]); if (!code) return;
    const st = normText(r["Status"]); if (st.includes("cancel")) return;
    const b = bucket(code), k = kindOf(r), ok = (st.includes("attend") && !st.includes("not")) || st.includes("present");
    b.total++; b[k].t++; if (ok) { b.present++; b[k].p++; }
    rcount[code + "|" + k] = (rcount[code + "|" + k] || 0) + 1;
  });
  const today = startOfDay(now).getTime();
  getSheetData(ss, "ExtraLec").forEach(r => { const d = parseExcelDate(r["Day"]); if (!d || startOfDay(d).getTime() <= today) return; if (sem && r["Semester"] && String(r["Semester"]).trim() !== sem) return;
    const code = normCode(r["Subject Code"]); if (code) bucket(code).future++; });
  Object.keys(out).forEach(code => {
    const b = out[code]; b.pct = b.total ? b.present / b.total * 100 : null;
    ["L", "P"].forEach(k => { const key = code + "|" + k, rate = tt.length ? (tcount[key] || 0) : (rcount[key] || 0) / elapsed; b.future += Math.round(rate * rw); });
    const tot = b.total + b.future, allowed = Math.floor(tot * (1 - ATTENDANCE_WARN_PCT / 100) + 1e-9), used = b.total - b.present;
    b.skip = allowed - used; b.reachable = b.skip >= 0; b.maxPct = tot ? (b.present + b.future) / tot * 100 : null;
  });
  return out;
}
function skipText(v) {
  if (!v || !v.total) return "no data";
  if (!v.future) return v.pct >= ATTENDANCE_WARN_PCT ? "final ≥ 80% ✅" : `final ${v.pct.toFixed(0)}% ❌`;
  if (v.skip < 0) return `can't reach 80% (max ${v.maxPct.toFixed(0)}%) ❌`;
  if (v.skip === 0) return `attend all ~${v.future} left ⚠️`;
  return `can skip ${Math.min(v.skip, v.future)} of ~${v.future} left ✅`;
}

/** Task ID → [{title,url}] for files attached to tasks in the app (stored in Study_Materials with a "Task ID"). */
function buildTaskFiles(ss) {
  const m = {}; getSheetData(ss, "Study_Materials").forEach(r => { const id = String(r["Task ID"] || "").trim(); if (id && r["File"]) (m[id] = m[id] || []).push({ title: String(r["Document_Title"] || "file"), url: String(r["File"]) }); });
  return m;
}

// ══════════════════════════════════════════════════════════════════════════════
//  MESSAGE DESIGN — one card layout for everything
// ══════════════════════════════════════════════════════════════════════════════
const LINE = "━━━━━━━━━━━━━━━━━━";
/** card({icon,title,tag,head,sub,rows[],note,foot}) — title/tag are plain text; head/sub/rows/note are HTML (use h() on data). */
function card(o) {
  const out = [`${o.icon} <b>${h(o.title)}</b>${o.tag ? "  <code>" + h(o.tag) + "</code>" : ""}`, LINE];
  if (o.head) out.push(`<b>${o.head}</b>`);
  if (o.sub) out.push(`<i>${o.sub}</i>`);
  const rows = (o.rows || []).filter(Boolean);
  if (rows.length) out.push(o.head || o.sub ? "" : "", ...rows);
  if (o.note) out.push("", `<blockquote>${o.note}</blockquote>`);
  out.push("", `<i>${o.foot ? o.foot : "UniHelp"}</i>`);
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
const foot = ctx => "UniHelp · " + h(phaseLabel(ctx));
function kb(rows) { return { inline_keyboard: rows.map(r => r.map(b => ({ text: b[0], callback_data: b[1] }))) }; }
function menuKeyboard() { return kb([[["📅 Today", "cmd:today"], ["🌙 Tomorrow", "cmd:tomorrow"]], [["📌 Pending", "cmd:pending"], ["🎓 Attendance", "cmd:att"]], [["📝 Exams", "cmd:exams"], ["📆 Semester", "cmd:plan"]]]); }
const taskKeyboard = id => kb([[["✅ Mark done", "done:" + id], ["📌 Pending", "cmd:pending"]]]);
const lectureKeyboard = () => kb([[["🎓 Attendance", "cmd:att"], ["📅 Today", "cmd:today"]]]);
function fmtDay(d) { return Utilities.formatDate(d, TZ(), "EEE, MMM d"); }
function fmtLong(d) { return Utilities.formatDate(d, TZ(), "EEEE, d MMMM yyyy"); }
function fmtClock(d) { return Utilities.formatDate(d, TZ(), "h:mm a"); }
function TZ() { return Session.getScriptTimeZone() || "Asia/Colombo"; }
function bar(p, n) { n = n || 10; const f = Math.max(0, Math.min(n, Math.round((p || 0) / 100 * n))); return "▓".repeat(f) + "░".repeat(n - f); }

// ── per-item helpers ──────────────────────────────────────────────────────────
function subjectLabel(ctx, code, fallback) { const c = normCode(code), s = ctx.subjectMap[c]; return s && s.name ? s.name : (fallback || code || "Unknown subject"); }
function lecturerText(ctx, row, code) {
  const id = String(row["Lecturer"] || "").trim();
  if (id && ctx.teacherMap[id]) return formatTeacherList([ctx.teacherMap[id]]);
  if (id) return id;
  return code && ctx.teachersBySubject[normCode(code)] ? formatTeacherList(ctx.teachersBySubject[normCode(code)]) : "";
}
function attLine(ctx, code) {
  const v = ctx.att[normCode(code)]; if (!v || !v.total) return "";
  return `🎓 Attendance <b>${v.pct.toFixed(0)}%</b> ${bar(v.pct, 8)}\n      ↳ ${h(skipText(v))}`;
}

// ══════════════════════════════════════════════════════════════════════════════
//  TASKS / EXAMS / DEADLINES
// ══════════════════════════════════════════════════════════════════════════════
const WIN = { "7d": "1 WEEK TO GO", "30m": "IN 30 MINUTES", "0m": "STARTING NOW" };
function winLabel(ctx, k, w) { if (WIN[w]) return WIN[w]; const n = daysBetween(ctx.now, k.date); return n <= 0 ? "DUE TODAY" : n === 1 ? "DUE TOMORROW" : n + " DAYS LEFT"; }
function mainKeyDate(row) {
  const t = normText(row["Type"]), dl = DEADLINE_TYPES.indexOf(t) >= 0;
  const dRaw = dl ? (row["Due Date"] || row["Start Date"]) : (row["Start Date"] || row["Due Date"]), tRaw = dl ? (row["Due Time"] || row["Start Time"]) : (row["Start Time"] || row["Due Time"]);
  if (!dRaw) return null; const d = parseExcelDate(dRaw); if (!d) return null;
  let has = !!tRaw; if (has) { applyTimeToDate(d, tRaw); if (d.getHours() === 0 && d.getMinutes() === 0) has = false; }   // 00:00 = "no time entered"
  if (!has) d.setHours(8, 0, 0, 0);
  return { date: d, hasTime: has, deadline: dl, endRaw: dl || !has ? "" : (row["Due Time"] || row["End Time"] || "") };
}
function isDoneStatus(s) { const n = normText(s); return DONE_STATUS_FRAGMENTS.some(f => n.indexOf(f) >= 0); }
function taskFilesLine(ctx, row) {
  const f = (ctx.taskFiles || {})[String(row["ID"] || "").trim()]; if (!f || !f.length) return "";
  return `📎 <b>${f.length} file${f.length === 1 ? "" : "s"}</b>: ` + f.slice(0, 3).map(x => `<a href="${h(x.url)}">${h(truncate(x.title, 28))}</a>`).join(" · ") + (f.length > 3 ? ` +${f.length - 3} more` : "");
}
function taskCard(ctx, row, k, label, icon) {
  const code = row["Subject"], tn = normText(row["Type"]), diff = k.date.getTime() - ctx.now.getTime();
  const when = `${fmtDay(k.date)}${k.hasTime ? " · " + fmtClock(k.date) + (k.endRaw && !isMidnight(k.endRaw) ? " – " + formatTimeStr(k.endRaw) : "") : ""}`;
  return card({ icon: icon || TYPE_EMOJI[tn] || TYPE_EMOJI["default"], title: `${row["Type"] || "Item"} · ${label}`.toUpperCase(),
    head: h(row["Name"] || row["Type"] || "Untitled"), sub: code ? h(code + " — " + subjectLabel(ctx, code)) : "",
    rows: [`📅 <b>${h(when)}</b>  (${h(formatCountdown(diff))})`, row["Location"] ? `📍 ${h(row["Location"])}` : "", lecturerText(ctx, row, code) ? `👨‍🏫 ${h(lecturerText(ctx, row, code))}` : "",
      row["Exam Type"] ? `🗂 ${h(row["Exam Type"])}` : "", row["Priority"] ? `⚡ Priority: <b>${h(row["Priority"])}</b>` : "", row["Link"] ? `🔗 ${h(row["Link"])}` : "", taskFilesLine(ctx, row)],
    note: row["Note"] ? h(truncate(row["Note"], 220)) : "", foot: foot(ctx) });
}
function processTaskReminders(ctx) {
  const props = PropertiesService.getScriptProperties(), msgs = [], now = ctx.now;
  getSheetData(ctx.ss, "Main Table").forEach(row => {
    const id = String(row["ID"] || "").trim(); if (!id) return;
    const k = mainKeyDate(row); if (!k) return;
    const diffMs = k.date.getTime() - now.getTime(), hrs = diffMs / 3600000, mins = diffMs / 60000, st = normText(row["Status"]), tn = normText(row["Type"]);
    if (st.indexOf("cancel") >= 0 || st.indexOf("missed") >= 0) {
      const label = st.indexOf("cancel") >= 0 ? "Cancelled" : "Missed", key = `stchg_${id}_${label.toLowerCase()}`;
      if (hrs > -72 && !props.getProperty(key)) msgs.push({ text: taskCard(ctx, row, k, label, label === "Cancelled" ? "🚫" : "❕"), key });
      else if (hrs <= -72) { props.setProperty(key, "1"); props.setProperty("_ts_" + key, String(Date.now())); }
      return;
    }
    if (isDoneStatus(row["Status"])) return;
    const add = (w, key) => { if (!props.getProperty(key)) msgs.push({ text: taskCard(ctx, row, k, winLabel(ctx, k, w)), key, markup: taskKeyboard(id) }); };
    if ((tn === "exam" || tn === "practical" || row["Priority"]) && hrs <= 168 && hrs > 120) add("7d", `7d_${id}`);
    if (hrs <= 72 && hrs > 48) add("3d", `3d_${id}`);
    if (hrs <= 48 && hrs > 24) add("2d", `2d_${id}`);
    if (hrs <= 24 && hrs > 4) add("1d", `1d_${id}`);
    if (isSameDay(now, k.date) && hrs <= 4) add("today", `today_${id}`);
    if (k.hasTime) { if (mins <= 30 && mins > 10) add("30m", `30m_${id}`); if (mins <= 10 && mins > -15) add("0m", `0m_${id}`); }
  });
  sendBatch(msgs, props);
}
function processStatusChanges(ctx) {
  const props = PropertiesService.getScriptProperties(), msgs = [];
  getSheetData(ctx.ss, "Main Table").forEach(row => {
    const id = String(row["ID"] || "").trim(); if (!id) return;
    const cur = String(row["Status"] || "").trim(), key = "laststatus_" + id, prev = props.getProperty(key);
    if (prev === null) { props.setProperty(key, cur); return; }
    if (prev === cur) return;
    const n = normText(cur), icon = n.indexOf("cancel") >= 0 ? "🚫" : n.indexOf("missed") >= 0 ? "❕" : (n.indexOf("done") >= 0 || n.indexOf("completed") >= 0) ? "✅" : n.indexOf("pending") >= 0 ? "⏳" : "🔄";
    msgs.push({ text: card({ icon, title: "STATUS CHANGED", head: h(row["Name"] || row["Type"] || "Untitled"), sub: row["Subject"] ? h(subjectLabel(ctx, row["Subject"])) : "",
      rows: [`${h(prev || "(none)")}  ➜  <b>${h(cur || "(cleared)")}</b>`], foot: foot(ctx) }), key: null });
    props.setProperty(key, cur);
  });
  msgs.forEach(m => sendTelegramMessage(m.text));
}

// ══════════════════════════════════════════════════════════════════════════════
//  LECTURES  (weekly timetable only inside lecture weeks; extra lectures always)
// ══════════════════════════════════════════════════════════════════════════════
function lectureCard(ctx, row, startRaw, extra, label, icon) {
  const code = row["Subject Code"], tn = /pract|lab/i.test(String(row["Type"] || "")), start = parseTimeStr(startRaw, ctx.now), diff = start.getTime() - ctx.now.getTime();
  return card({ icon: icon || (tn ? "🔬" : "📘"), title: `${extra ? "Extra " : ""}${tn ? "Practical" : "Lecture"} · ${label}`.toUpperCase(),
    head: h(subjectLabel(ctx, code, row["Subject Name"])), sub: h((code || "") + (extra ? " · extra session" : "")),
    rows: [`🕘 <b>${formatTimeStr(startRaw)}${row["End Time"] ? " – " + formatTimeStr(row["End Time"]) : ""}</b>  (${h(formatCountdown(diff))})`,
      row["Location"] ? `📍 ${h(truncate(row["Location"], 120))}` : "", lecturerText(ctx, row, code) ? `👨‍🏫 ${h(lecturerText(ctx, row, code))}` : "", attLine(ctx, code)],
    note: row["Note"] ? h(truncate(row["Note"], 200)) : "", foot: foot(ctx) });
}
function isMidnight(raw) { const d = new Date(2000, 0, 1); applyTimeToDate(d, raw); return d.getHours() === 0 && d.getMinutes() === 0; }
function overrideFor(ctx, row) { const o = ctx.attToday[normCode(row["Subject Code"])]; return o && o.norm.indexOf("attend") < 0 && o.norm.indexOf("present") < 0 ? o : null; }
function lectureReminders(ctx, data, extra) {
  const props = PropertiesService.getScriptProperties(), msgs = [], now = ctx.now, dateKey = simpleDate(now), today = DAY_NAMES[now.getDay()];
  data.forEach(row => {
    const tRaw = row["Start Time"]; if (!tRaw || isMidnight(tRaw)) return;   // no real start time → nothing to remind
    if (ctx.currentSem && row["Semester"] && String(row["Semester"]).trim() !== ctx.currentSem) return;
    if (extra) { const d = parseExcelDate(row["Day"]); if (!d || !isSameDay(now, d)) return; }
    else { if (String(row["Day of Week"] || "").trim() !== today) return; if (!lecturesAllowedOn(ctx, now)) return; }
    const id = String(row["ID"] || "").trim(), diffMin = (parseTimeStr(tRaw, now).getTime() - now.getTime()) / 60000, p = (extra ? "EL_" : "TT_");
    const o = overrideFor(ctx, row);
    if (o) { const lab = o.norm.indexOf("cancel") >= 0 ? "CANCELLED" : o.norm.indexOf("pending") >= 0 ? "STATUS: PENDING" : o.status.toUpperCase(), key = `${p}att_${id}_${dateKey}_${o.norm}`;
      if (!props.getProperty(key)) msgs.push({ text: lectureCard(ctx, row, tRaw, extra, lab, o.norm.indexOf("cancel") >= 0 ? "🚫" : "❓"), key }); return; }
    if (diffMin <= 30 && diffMin > 10 && !props.getProperty(`${p}30m_${id}_${dateKey}`)) msgs.push({ text: lectureCard(ctx, row, tRaw, extra, "IN ~30 MIN"), key: `${p}30m_${id}_${dateKey}`, markup: lectureKeyboard() });
    if (diffMin <= 10 && diffMin > -10 && !props.getProperty(`${p}5m_${id}_${dateKey}`)) msgs.push({ text: lectureCard(ctx, row, tRaw, extra, "STARTING NOW", "🚨"), key: `${p}5m_${id}_${dateKey}`, markup: lectureKeyboard() });
  });
  sendBatch(msgs, props);
}
function processTimetableReminders(ctx) { lectureReminders(ctx, getSheetData(ctx.ss, "Timetable"), false); }
function processExtraLecReminders(ctx) { lectureReminders(ctx, getSheetData(ctx.ss, "ExtraLec"), true); }

function processStudyMaterials(ctx) {
  const props = PropertiesService.getScriptProperties(), msgs = [];
  getSheetData(ctx.ss, "Study_Materials").forEach(row => {
    const id = String(row["Material_ID"] || "").trim(), key = "mat_" + id; if (!id || props.getProperty(key)) return;
    if (String(row["Task ID"] || "").trim()) { props.setProperty(key, "1"); props.setProperty("_ts_" + key, String(Date.now())); return; }   // files attached to a task are shown on that task's reminder, not announced one by one
    msgs.push({ text: card({ icon: "📥", title: "NEW STUDY MATERIAL", head: h(row["Document_Title"] || "Untitled"), sub: row["Subject_Code"] ? h(row["Subject_Code"] + " — " + subjectLabel(ctx, row["Subject_Code"], row["Subject Name"])) : "",
      rows: [row["Category"] ? `🗂 ${h(row["Category"])}` : "", row["Lecturer_Name"] ? `👨‍🏫 ${h(row["Lecturer_Name"])}` : "", row["Semester"] ? `🏫 ${h(row["Semester"])}` : ""], foot: foot(ctx) }), key });
  });
  sendBatch(msgs, props);
}
function processQuickNotes(ctx) {
  const props = PropertiesService.getScriptProperties(), msgs = [], now = ctx.now;
  getSheetData(ctx.ss, "Quick Note").forEach(r => {
    const id = String(r["ID"] || "").trim(); if (!id || isDoneStatus(r["Status"])) return;
    const d = parseExcelDate(r["Date"]); if (!d) return;
    const mk = (label, icon) => card({ icon, title: "NOTE REMINDER · " + label, head: h(r["Note"] || "Note"), rows: [r["Link"] ? `🔗 ${h(r["Link"])}` : "", r["Time"] ? `⏰ ${formatTimeStr(r["Time"])}` : ""], note: r["other"] ? h(truncate(r["other"], 200)) : "", foot: foot(ctx) });
    if (r["Time"]) { applyTimeToDate(d, r["Time"]); const m = (d - now) / 60000;
      if (m <= 30 && m > 10 && !props.getProperty("qn30_" + id)) msgs.push({ text: mk("IN 30 MIN", "⏳"), key: "qn30_" + id });
      if (m <= 10 && m > -15 && !props.getProperty("qn0_" + id)) msgs.push({ text: mk("NOW", "🔔"), key: "qn0_" + id });
    } else if (isSameDay(d, now) && reachedTime(now, 8, 0) && !props.getProperty("qnday_" + id)) msgs.push({ text: mk("TODAY", "🔔"), key: "qnday_" + id });
  });
  sendBatch(msgs, props);
}

// ══════════════════════════════════════════════════════════════════════════════
//  SEMESTER PHASE ALERTS
// ══════════════════════════════════════════════════════════════════════════════
function processPhaseAlerts(ctx) {
  const plan = ctx.plan; if (!plan || !reachedTime(ctx.now, 7, 30)) return;
  const props = PropertiesService.getScriptProperties(), msgs = [], today = startOfDay(ctx.now), sem = ctx.currentSem;
  const risk = () => Object.keys(ctx.att).filter(c => ctx.att[c].total && !ctx.att[c].reachable || (ctx.att[c].pct !== null && ctx.att[c].pct < ATTENDANCE_WARN_PCT)).map(c => `⚠️ ${h(subjectLabel(ctx, c))}: <b>${ctx.att[c].pct.toFixed(0)}%</b> — ${h(skipText(ctx.att[c]))}`);
  plan.phases.forEach(p => {
    const d = daysBetween(today, p.s), key = `phase_${sem}_${p.name}`;
    if (d === 0 && !props.getProperty(key)) {
      const rows = [`📅 <b>${h(fmtDay(p.s))} → ${h(fmtDay(p.e))}</b>`];
      if (p.name === "Study Leave" || p.name === "Vacation") { const r = risk(); rows.push(r.length ? "" : "🎓 Attendance is on track ✅", r.length ? "<b>Final attendance watch</b>" : "", ...r); }
      if (p.name === "Exams") plan.phases.length && rows.push("🍀 Good luck! Use /exams to see your timetable.");
      if (p.name === "Vacation") rows.push(`⏭ Next semester ≈ <b>${h(fmtDay(plan.nextStart))}</b>`);
      msgs.push({ text: card({ icon: p.em, title: `${p.name} begins`, head: h(p.name === "Lectures" ? "Lectures start" : p.name), rows, foot: foot(ctx) }), key, markup: menuKeyboard() });
    }
    if (p.name === "Exams" && d === 7 && !props.getProperty(key + "_7d")) msgs.push({ text: card({ icon: "📝", title: "Exams in 7 days", head: h("Exam period starts " + fmtDay(p.s)), rows: ["📖 Study leave helps — plan with /exams", ...risk().slice(0, 4)], foot: foot(ctx) }), key: key + "_7d" });
  });
  plan.weekList.forEach(w => {
    if (daysBetween(today, w.s) !== 0) return;
    const key = `week_${sem}_${w.n || "brk"}_${simpleDate(w.s)}`;
    if (w.brk && !props.getProperty(key)) msgs.push({ text: card({ icon: "🎌", title: "Break week", head: "No lectures this week", rows: [`📅 ${h(fmtDay(w.s))} → ${h(fmtDay(w.e))}`, "⏭ The 14-week plan shifts later automatically"], foot: foot(ctx) }), key });
    else if (w.n && [1, Math.ceil(plan.weeks / 2), plan.weeks].indexOf(w.n) >= 0 && !props.getProperty(key)) msgs.push({ text: card({ icon: "📘", title: `Lecture week ${w.n} of ${plan.weeks}`, head: w.n === 1 ? "A new semester begins 🚀" : w.n === plan.weeks ? "Final lecture week 🏁" : "Halfway there 🎯",
      rows: [`📅 ${h(fmtDay(w.s))} → ${h(fmtDay(w.e))}`, ...risk().slice(0, 5)], foot: foot(ctx) }), key, markup: menuKeyboard() });
  });
  sendBatch(msgs, props);
}

// ══════════════════════════════════════════════════════════════════════════════
//  AGENDA · MORNING DIGEST · EVENING PREVIEW · WEEKLY REVIEW · MONTHLY SUMMARY
// ══════════════════════════════════════════════════════════════════════════════
/** Everything on a date → {sched[], due[], notes[]} of {sort, html}. Weekly timetable rows only appear inside lecture weeks. */
function agendaForDate(ctx, date) {
  const out = { sched: [], due: [], notes: [] }, day = DAY_NAMES[date.getDay()];
  const add = (list, sort, html) => list.push({ sort, html });
  const row = (r, extra) => { const code = r["Subject Code"], t = teacherOf(ctx, r), prac = /pract|lab/i.test(String(r["Type"] || ""));
    return `${extra ? "🆕" : prac ? "🔬" : "🕘"} <b>${isMidnight(r["Start Time"]) ? "Time TBA" : formatTimeStr(r["Start Time"]) + (r["End Time"] && !isMidnight(r["End Time"]) ? "–" + formatTimeStr(r["End Time"]) : "")}</b>  ${h(subjectLabel(ctx, code, r["Subject Name"]))}${extra ? " <i>(extra)</i>" : ""}`
      + (r["Location"] ? `\n      📍 ${h(truncate(r["Location"], 50))}` : "") + (t ? ` · 👨‍🏫 ${h(t)}` : ""); };
  if (lecturesAllowedOn(ctx, date)) getSheetData(ctx.ss, "Timetable").forEach(r => {
    if (String(r["Day of Week"] || "").trim() !== day || !r["Start Time"]) return;
    if (ctx.currentSem && r["Semester"] && String(r["Semester"]).trim() !== ctx.currentSem) return;
    add(out.sched, parseTimeStr(r["Start Time"], date).getTime(), row(r, false)); });
  getSheetData(ctx.ss, "ExtraLec").forEach(r => { const d = parseExcelDate(r["Day"]); if (!d || !isSameDay(d, date) || !r["Start Time"]) return; add(out.sched, parseTimeStr(r["Start Time"], date).getTime(), row(r, true)); });
  getSheetData(ctx.ss, "Main Table").forEach(r => {
    if (!String(r["ID"] || "").trim() || isDoneStatus(r["Status"])) return; const k = mainKeyDate(r); if (!k || !isSameDay(k.date, date)) return;
    add(out.due, k.hasTime ? k.date.getTime() : startOfDay(date).getTime(), `${TYPE_EMOJI[normText(r["Type"])] || "📌"} <b>${k.hasTime ? fmtClock(k.date) : "All day"}</b>  ${h(r["Name"] || r["Type"])}` + (r["Subject"] ? ` · ${h(subjectLabel(ctx, r["Subject"]))}` : "")); });
  getSheetData(ctx.ss, "Quick Note").forEach(r => { if (!r["ID"] || isDoneStatus(r["Status"])) return; const d = parseExcelDate(r["Date"]); if (!d || !isSameDay(d, date)) return;
    add(out.notes, r["Time"] ? parseTimeStr(r["Time"], date).getTime() : 0, `🗒 ${r["Time"] ? "<b>" + formatTimeStr(r["Time"]) + "</b> " : ""}${h(truncate(r["Note"], 80))}`); });
  Object.keys(out).forEach(k => out[k].sort((a, b) => a.sort - b.sort));
  return out;
}
function teacherOf(ctx, r) { const id = String(r["Lecturer"] || "").trim(), t = ctx.teacherMap[id]; return t ? t.name : ""; }
function publicHoliday(ctx, date) { try { const k = simpleDate(date), x = getHolidays(ctx.ss).find(e => String(e.Date).slice(0, 10) === k); return x ? x.Name : ""; } catch (e) { return ""; } }
function busyLine(a) { const n = a.sched.length + a.due.length; if (n >= 4 || a.due.length >= 2 || (a.due.length >= 1 && a.sched.length >= 2)) return `⚠️ <b>Busy day</b> — ${n} items${a.due.length >= 2 ? " (multiple deadlines)" : ""}`; return ""; }
function watchRows(ctx) { return Object.keys(ctx.att).filter(c => ctx.att[c].total && (ctx.att[c].pct < ATTENDANCE_WARN_PCT || !ctx.att[c].reachable)).sort((a, b) => ctx.att[a].pct - ctx.att[b].pct)
  .map(c => `   • ${h(subjectLabel(ctx, c))}: <b>${ctx.att[c].pct.toFixed(0)}%</b> — ${h(skipText(ctx.att[c]))}`); }
function sectionList(title, list, empty) { return [`<b>${title} (${list.length})</b>`, ...(list.length ? list.map(x => x.html) : ["   " + empty]), ""]; }

function buildDigest(ctx, date, greeting) {
  const a = agendaForDate(ctx, date), hol = publicHoliday(ctx, date), ph = ctx.plan ? phaseOn(ctx.plan, date) : null, w = watchRows(ctx);
  const rows = [hol ? `🎌 <b>Public holiday:</b> ${h(hol)} — lectures may be cancelled` : "", ph && !ph.lectures ? `${ph.em} <b>${h(ph.name)}</b>${ph.e ? " until " + h(fmtDay(ph.e)) : ""} — no weekly lectures` : "", busyLine(a), "",
    ...(ph && !ph.lectures && !a.sched.length ? [] : sectionList("🕘 Schedule", a.sched, "No lectures 🎉")), ...sectionList("🎯 Exams · deadlines", a.due, "Nothing due 🎉"), ...(a.notes.length ? sectionList("🗒 Notes", a.notes, "") : []),
    w.length ? "<b>🎓 Attendance watch</b>" : "", ...w.slice(0, 5)];
  return card({ icon: greeting === "evening" ? "🌙" : "☀️", title: greeting === "evening" ? "TOMORROW'S PREVIEW" : "GOOD MORNING", head: h(fmtLong(date)), sub: h(phaseLabel(ctx, date)), rows, foot: foot(ctx) });
}
function maybeSendMorningDigest(ctx) {
  const props = PropertiesService.getScriptProperties();
  if (!reachedTime(ctx.now, DIGEST_HOUR, DIGEST_MINUTE) || !onceKey(props, "digest_sent_" + simpleDate(ctx.now))) return;
  sendCardMessage(buildDigest(ctx, ctx.now, "morning"), menuKeyboard());
  const up = buildUpcomingText(ctx); if (up) sendLong(up, kb([[["📌 Pending", "cmd:pending"]]]));
}
function maybeSendEveningPreview(ctx) {
  const props = PropertiesService.getScriptProperties();
  if (!reachedTime(ctx.now, EVENING_HOUR, 0) || !onceKey(props, "evening_" + simpleDate(ctx.now))) return;
  const tmr = addDays(ctx.now, 1), st = focusStats(ctx.ss), sp = plusSettings(ctx.ss);
  let t = buildDigest(ctx, tmr, "evening");
  t = t.replace(/\n\n<i>UniHelp/, `\n\n🍅 <b>Today's focus:</b> ${st.todaySessions} sessions · ${st.todayMin} min${st.todayMin ? " 👏" : " — one 25-min session before bed?"}\n😴 <b>Bedtime tonight ≈ ${bedtimeText(sp)}</b>\n\n<i>UniHelp`);
  sendCardMessage(t, kb([[["🌙 Full agenda", "cmd:tomorrow"], ["🗓 Week", "cmd:week"]]]));
}
function plusSettings(ss) { const r = getSheetData(ss, "PlusSettings")[0] || {}; return { sleepH: nz(r, "Sleep Hours", 8), wake: r["Wake Time"] ? formatTimeStr(r["Wake Time"]) : "6:00 AM", wakeRaw: r["Wake Time"] || "06:00" }; }
function bedtimeText(sp) { const d = new Date(2000, 0, 1); applyTimeToDate(d, sp.wakeRaw); d.setMinutes(d.getMinutes() - Math.round(sp.sleepH * 60)); return fmtClock(d); }

function maybeSendWeeklyReview(ctx) {
  const now = ctx.now; if (now.getDay() !== WEEKLY_DAY || !reachedTime(now, WEEKLY_HOUR, 0)) return;
  const props = PropertiesService.getScriptProperties(); if (!onceKey(props, "weekly_" + simpleDate(now))) return;
  const ss = ctx.ss, st = focusStats(ss), ago = addDays(now, -7), sleepRows = getSheetData(ss, "Sleep").filter(r => { const d = parseExcelDate(r["Date"]); return d && d >= ago; });
  const dist = getSheetData(ss, "Distraction").filter(r => { const d = parseExcelDate(r["Date"]); return d && d >= ago; }), done = getSheetData(ss, "Main Table").filter(r => { const d = parseExcelDate(r["Last Edit"]); return d && d >= ago && /done|completed/.test(normText(r["Status"])); }).length;
  let open = 0, overdue = 0; getSheetData(ss, "Main Table").forEach(r => { if (!String(r["ID"] || "").trim() || isDoneStatus(r["Status"])) return; open++; const k = mainKeyDate(r); if (k && k.date < now) overdue++; });
  let tp = 0, tt = 0; Object.keys(ctx.att).forEach(c => { tp += ctx.att[c].present; tt += ctx.att[c].total; });
  let busiest = null; for (let i = 1; i <= 7; i++) { const d = addDays(now, i), a = agendaForDate(ctx, d), n = a.sched.length + a.due.length * 2; if (!busiest || n > busiest.n) busiest = { d, n }; }
  const avgSleep = sleepRows.length ? sleepRows.reduce((s, r) => s + (Number(r["Hours"]) || 0), 0) / sleepRows.length : null, w = watchRows(ctx);
  const nextPhase = ctx.plan && ctx.plan.phases.find(p => p.s > now);
  const rows = [`🍅 <b>Focus</b>  ${Math.round(st.weekMin / 6) / 10} h this week · ${st.todaySessions ? "active today" : "rest day today"}`, `✅ <b>Done</b>  ${done} task${done === 1 ? "" : "s"} finished · ${open} open${overdue ? " · <b>" + overdue + " overdue</b>" : ""}`,
    tt ? `🎓 <b>Attendance</b>  ${(tp / tt * 100).toFixed(0)}% overall ${bar(tp / tt * 100, 8)}` : "", ...w.slice(0, 4),
    avgSleep !== null ? `😴 <b>Sleep</b>  avg ${avgSleep.toFixed(1)} h${avgSleep < 7 ? " — a bit short" : " ✅"}` : "", dist.length ? `📵 <b>Distractions</b>  ${dist.length} logged` : "",
    busiest && busiest.n ? `📆 <b>Busiest day ahead</b>  ${h(fmtDay(busiest.d))}` : "", nextPhase ? `🗓 <b>Next:</b> ${nextPhase.em} ${h(nextPhase.name)} on ${h(fmtDay(nextPhase.s))}` : ""];
  sendCardMessage(card({ icon: "📊", title: "WEEKLY REVIEW", head: h("Week ending " + fmtDay(now)), sub: h(phaseLabel(ctx, now)), rows, note: "Small steady steps beat last-minute sprints. Plan Monday tonight 🌙", foot: foot(ctx) }), menuKeyboard());
}

function sendMonthlySummary() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID), ctx = buildCtx(ss), now = new Date(), lm = new Date(now.getFullYear(), now.getMonth() - 1, 1), data = getSheetData(ss, "Main Table");
  const types = {}; let total = 0, done = 0, missed = 0, canc = 0;
  data.forEach(r => { if (!String(r["ID"] || "").trim()) return; const d = parseExcelDate(r["Start Date"] || r["Due Date"] || r["Recorded_At"]); if (!d || d.getMonth() !== lm.getMonth() || d.getFullYear() !== lm.getFullYear()) return;
    total++; const t = String(r["Type"] || "Other").trim(); types[t] = (types[t] || 0) + 1; const s = normText(r["Status"]); if (s.indexOf("missed") >= 0) missed++; else if (s.indexOf("cancel") >= 0) canc++; else if (s.indexOf("done") >= 0 || s.indexOf("completed") >= 0) done++; });
  const pct = total ? Math.round(done / total * 100) : 0, att = Object.keys(ctx.att).filter(c => ctx.att[c].total).map(c => `   • ${h(subjectLabel(ctx, c))}: <b>${ctx.att[c].pct.toFixed(0)}%</b> ${ctx.att[c].pct < ATTENDANCE_WARN_PCT ? "⚠️" : "✅"}`);
  sendCardMessage(card({ icon: "🗓", title: "MONTHLY SUMMARY", head: h(Utilities.formatDate(lm, TZ(), "MMMM yyyy")), sub: h(phaseLabel(ctx, now)),
    rows: [`📋 <b>${total}</b> items · ✅ ${done} done (${pct}%) ${bar(pct, 8)}`, missed || canc ? `❕ ${missed} missed · 🚫 ${canc} cancelled` : "", ...Object.keys(types).map(k => `   • ${h(k)}: ${types[k]}`), "", att.length ? "<b>🎓 Attendance</b>" : "", ...att], foot: foot(ctx) }), menuKeyboard());
}
function buildUpcomingText(ctx) {
  const exams = [], dl = [], over = [], now = ctx.now;
  getSheetData(ctx.ss, "Main Table").forEach(r => {
    if (!String(r["ID"] || "").trim() || isDoneStatus(r["Status"])) return; const k = mainKeyDate(r); if (!k) return;
    const n = daysBetween(now, k.date), tn = normText(r["Type"]), line = `${TYPE_EMOJI[tn] || "📌"} <b>${h(r["Name"] || r["Type"])}</b>${r["Subject"] ? " · " + h(subjectLabel(ctx, r["Subject"])) : ""}\n      📅 ${h(fmtDay(k.date))}${k.hasTime ? " " + fmtClock(k.date) : ""} · <b>${n === 0 ? "TODAY" : n === 1 ? "tomorrow" : n < 0 ? -n + "d overdue" : "in " + n + " days"}</b>`;
    if (n < 0) { if (n >= -30) over.push({ n, line }); return; }
    if (tn === "exam" && n <= EXAM_LOOKAHEAD_DAYS) exams.push({ n, line: (n <= 2 ? "🔴 " : n <= 7 ? "🟠 " : "🟢 ") + line }); else if (tn !== "exam" && n <= DEADLINE_LOOKAHEAD_DAYS) dl.push({ n, line });
  });
  const s = (a, b) => a.n - b.n; if (!exams.length && !dl.length && !over.length) return "";
  return card({ icon: "📌", title: "COMING UP", rows: [`<b>📝 Exams — next ${EXAM_LOOKAHEAD_DAYS} days (${exams.length})</b>`, ...(exams.length ? exams.sort(s).map(x => x.line) : ["   No exams soon 🎉"]), "", `<b>📋 Deadlines — next ${DEADLINE_LOOKAHEAD_DAYS} days (${dl.length})</b>`, ...(dl.length ? dl.sort(s).map(x => x.line) : ["   Nothing due 🎉"]),
    ...(over.length ? ["", `<b>⚠️ Overdue, still pending (${over.length})</b>`, ...over.sort(s).map(x => x.line)] : [])], foot: foot(ctx) });
}
function focusStats(ss) {
  const now = new Date(), key = simpleDate(now), wk = startOfDay(new Date(now.getTime() - 6 * 86400000)); let todayMin = 0, todaySessions = 0, weekMin = 0; const bySubject = {};
  getSheetData(ss, "Pomodoro").forEach(r => { if (String(r["Type"] || "").toLowerCase() !== "focus") return; const d = parseExcelDate(r["Date"]); if (!d) return; const m = Number(r["Minutes"]) || 0;
    if (simpleDate(d) === key) { todayMin += m; todaySessions++; } if (d >= wk) { weekMin += m; const k = r["Subject"] || r["Task Name"] || "General"; bySubject[k] = (bySubject[k] || 0) + m; } });
  return { todayMin, todaySessions, weekMin, bySubject };
}

// ══════════════════════════════════════════════════════════════════════════════
//  TELEGRAM BOT — commands + inline buttons (polled every 5 min, no webhook needed)
// ══════════════════════════════════════════════════════════════════════════════
function processTelegramUpdates(ctx) {
  const props = PropertiesService.getScriptProperties(), offset = Number(props.getProperty("tg_offset") || 0);
  const resp = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?timeout=0&offset=${offset}&allowed_updates=${encodeURIComponent('["message","channel_post","callback_query"]')}`, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) { Logger.log("getUpdates: " + resp.getContentText()); return; }
  const updates = JSON.parse(resp.getContentText()).result || []; if (!updates.length) return;
  let maxId = offset - 1;
  updates.forEach(u => {
    maxId = Math.max(maxId, u.update_id);
    try {
      if (u.callback_query) { const q = u.callback_query; if (q.message && String(q.message.chat.id) === String(CHAT_ID)) handleCallback(ctx, q); return; }
      const m = u.message || u.channel_post; if (!m || !m.text || String(m.chat.id) !== String(CHAT_ID) || m.text.trim().charAt(0) !== "/") return;
      const r = handleCommand(ctx, m.text.trim()); if (r) sendLong(r.text, r.markup);
    } catch (e) { sendTelegramMessage("⚠️ " + h(e.message)); }
  });
  props.setProperty("tg_offset", String(maxId + 1));
}
function handleCallback(ctx, q) {
  const data = String(q.data || ""), id = q.id; let note = "";
  if (data.indexOf("done:") === 0) { const r = markDone(ctx.ss, data.slice(5)); note = r.ok ? "Marked done ✅" : "Not found";
    if (r.ok) { try { tgCall("editMessageReplyMarkup", { chat_id: CHAT_ID, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: "✅ Done — " + truncate(r.name, 30), callback_data: "noop" }]] } }); } catch (e) { } } }
  else if (data.indexOf("cmd:") === 0) { const r = handleCommand(ctx, "/" + data.slice(4)); if (r) sendLong(r.text, r.markup); note = "…"; }
  tgCall("answerCallbackQuery", { callback_query_id: id, text: note });
}
function markDone(ss, id) {
  const sh = ss.getSheetByName("Main Table"), data = sh.getDataRange().getValues(), hd = data[0].map(x => String(x).trim()), iI = hd.indexOf("ID"), sI = hd.indexOf("Status"), nI = hd.indexOf("Name"), lI = hd.indexOf("Last Edit");
  for (let i = 1; i < data.length; i++) if (String(data[i][iI]).trim().toLowerCase() === String(id).trim().toLowerCase()) {
    sh.getRange(i + 1, sI + 1).setValue("Done ✅"); if (lI >= 0) sh.getRange(i + 1, lI + 1).setValue(new Date());
    PropertiesService.getScriptProperties().setProperty("laststatus_" + data[i][iI], "Done ✅"); return { ok: true, name: String(data[i][nI] || "") };
  }
  return { ok: false };
}
function R(text, markup) { return { text, markup }; }
function handleCommand(ctx, text) {
  const parts = text.split(/\s+/), cmd = parts[0].toLowerCase().replace(/@.*$/, ""), arg = parts.slice(1).join(" ").trim(), ss = ctx.ss, now = ctx.now;
  switch (cmd) {
    case "/start": case "/menu": return R(card({ icon: "🤖", title: "UNIHELP MENU", head: "What do you need?", sub: h(phaseLabel(ctx)), rows: ["Tap a button, or type /help for every command."], foot: foot(ctx) }), menuKeyboard());
    case "/help": return R(card({ icon: "🤖", title: "COMMANDS", rows: ["/today · /tomorrow · /week", "/pending — open tasks with IDs", "/exams — countdown board", "/att — attendance + can-skip prediction", "/plan — semester calendar", "/focus · /sleep · /gpa", "/done ID — mark finished", "/note text — save a quick note", "", "<i>Replies arrive within ~5 minutes.</i>"], foot: foot(ctx) }), menuKeyboard());
    case "/today": return R(buildDigest(ctx, now, "morning"), menuKeyboard());
    case "/tomorrow": return R(buildDigest(ctx, addDays(now, 1), "evening"), menuKeyboard());
    case "/week": { const rows = []; for (let i = 0; i < 7; i++) { const d = addDays(now, i), a = agendaForDate(ctx, d), all = a.sched.concat(a.due, a.notes);
      rows.push(`<b>${h(fmtDay(d))}</b>${i === 0 ? " · today" : ""}${busyLine(a) ? "  ⚠️" : ""}`, ...(all.length ? all.map(x => x.html) : ["   —"]), ""); }
      return R(card({ icon: "🗓", title: "NEXT 7 DAYS", sub: h(phaseLabel(ctx)), rows, foot: foot(ctx) }), menuKeyboard()); }
    case "/exams": case "/upcoming": return R(buildUpcomingText(ctx) || card({ icon: "📌", title: "COMING UP", head: "Nothing urgent 🎉", foot: foot(ctx) }), menuKeyboard());
    case "/pending": { const list = []; getSheetData(ss, "Main Table").forEach(r => { if (!String(r["ID"] || "").trim() || isDoneStatus(r["Status"])) return; const k = mainKeyDate(r); const n = k ? daysBetween(now, k.date) : null;
        list.push({ t: k ? k.date.getTime() : Infinity, line: `${TYPE_EMOJI[normText(r["Type"])] || "📌"} <b>${h(r["Name"] || r["Type"])}</b>\n      ${k ? h(fmtDay(k.date)) + " · " + (n < 0 ? -n + "d overdue" : n === 0 ? "today" : "in " + n + "d") : "no date"}  <code>${h(r["ID"])}</code>` }); });
      list.sort((a, b) => a.t - b.t); return R(card({ icon: "🕐", title: `PENDING (${list.length})`, rows: list.length ? list.slice(0, 25).map(x => x.line) : ["All caught up 🎉"], note: list.length ? "Tap ✅ on a reminder, or send /done ID" : "", foot: foot(ctx) }), menuKeyboard()); }
    case "/att": { const codes = Object.keys(ctx.att).filter(c => ctx.att[c].total).sort((a, b) => ctx.att[a].pct - ctx.att[b].pct); let tp = 0, tt = 0; codes.forEach(c => { tp += ctx.att[c].present; tt += ctx.att[c].total; });
      return R(card({ icon: "🎓", title: "ATTENDANCE", head: tt ? `Overall ${(tp / tt * 100).toFixed(0)}%  ${bar(tp / tt * 100, 10)}` : "No records yet", sub: h(phaseLabel(ctx)), rows: codes.map(c => { const v = ctx.att[c]; return `${v.pct < ATTENDANCE_WARN_PCT ? "⚠️" : "✅"} <b>${h(subjectLabel(ctx, c))}</b>  ${v.pct.toFixed(0)}% (${v.present}/${v.total})\n      ↳ ${h(skipText(v))}`; }),
        note: ctx.plan ? `Prediction uses ${ctx.plan.weeks} lecture weeks (≈ ${remainingWeeks(ctx.plan, now).toFixed(1)} left) — change it in the app → Semester.` : "Set your semester dates in the app for predictions.", foot: foot(ctx) }), menuKeyboard()); }
    case "/plan": { const p = ctx.plan; if (!p) return R("📆 No semester dates yet — add them in the app → Semester.");
      const ph = phaseOn(p, now); return R(card({ icon: ph.em, title: "SEMESTER CALENDAR", head: h(ctx.currentSem + " — " + (ph.lectures && ph.week ? "lecture week " + ph.week + "/" + p.weeks : ph.name)),
        rows: p.phases.map(x => `${x.em} <b>${h(x.name)}</b>  ${h(fmtDay(x.s))} → ${h(fmtDay(x.e))}${x.name === ph.name ? "  ◀ now" : ""}`).concat(p.breaks.length ? ["", "<b>🎌 Breaks</b>"].concat(p.breaks.map(b => `   • ${h(fmtDay(b.from))} → ${h(fmtDay(b.to))} ${h(b.reason)}`)) : []), foot: foot(ctx) }), menuKeyboard()); }
    case "/gpa": { let pts = 0, cr = 0; const lines = getSheetData(ss, "Results").filter(r => r["Subject Code"]).map(r => { const c = ctx.subjectMap[normCode(r["Subject Code"])], credits = c ? Number(c.credits) || 0 : 0, gp = Number(r["Grade Point"]) || 0; if (credits > 0) { pts += gp * credits; cr += credits; }
        return `• ${h(r["Subject Name"] || r["Subject Code"])}: <b>${h(r["Grade"])}</b> (${gp}${credits ? " × " + credits + "cr" : ", non-GPA"})`; });
      const assessCnt = getSheetData(ss, "Assessment Results").filter(r => r["ID"]).length;
      return R(card({ icon: "🏆", title: "RESULTS", head: `GPA ${cr ? (pts / cr).toFixed(2) : "N/A"}  (${cr} credits)`, rows: lines.length ? lines : ["No results yet"], note: assessCnt ? `📋 ${assessCnt} assessment score(s) (Viva / Mid / Practical / etc.) saved — excluded from GPA.` : "", foot: foot(ctx) }), menuKeyboard()); }
    case "/focus": { const st = focusStats(ss); return R(card({ icon: "🍅", title: "FOCUS", head: `Today ${st.todaySessions} sessions · ${st.todayMin} min`, sub: `Last 7 days: ${Math.round(st.weekMin / 6) / 10} h`,
        rows: Object.keys(st.bySubject).sort((a, b) => st.bySubject[b] - st.bySubject[a]).map(k => `• ${h(k)}: ${st.bySubject[k]} min`), foot: foot(ctx) }), menuKeyboard()); }
    case "/sleep": { const rows = getSheetData(ss, "Sleep").filter(r => { const d = parseExcelDate(r["Date"]); return d && d >= addDays(now, -7); }), sp = plusSettings(ss); const avg = rows.length ? rows.reduce((s, r) => s + (Number(r["Hours"]) || 0), 0) / rows.length : null;
      return R(card({ icon: "😴", title: "SLEEP", head: avg !== null ? `Average ${avg.toFixed(1)} h (goal ${sp.sleepH} h)` : "No sleep logged this week", rows: [`🌙 Bedtime tonight ≈ <b>${h(bedtimeText(sp))}</b> (wake ${h(sp.wake)})`], note: "Log sleep in the app → Sleep.", foot: foot(ctx) }), menuKeyboard()); }
    case "/done": { if (!arg) return R("Usage: /done ID  (IDs are in /pending)"); const r = markDone(ss, arg); return R(r.ok ? card({ icon: "✅", title: "MARKED DONE", head: h(r.name), foot: foot(ctx) }) : `❓ No item with ID <code>${h(arg)}</code>. Use /pending.`, menuKeyboard()); }
    case "/note": { if (!arg) return R("Usage: /note Buy lab coat tomorrow"); const id = Utilities.getUuid().slice(0, 8);
      applyOp(ss, { type: "upsert", sheet: "Quick Note", row: { "ID": id, "Note": arg, "made_time": Utilities.formatDate(now, TZ(), "HH:mm"), "Date": simpleDate(now), "Status": "Pending" } });
      return R(card({ icon: "🗒", title: "NOTE SAVED", head: h(arg), foot: foot(ctx) }), menuKeyboard()); }
    default: return R("❓ Unknown command — send /help");
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  WEB APP SYNC API  (the app on every device ⇄ your Google Sheet)
// ══════════════════════════════════════════════════════════════════════════════
function doGetInner(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "ping") return jsonOut({ ok: true, app: "UniHelp", version: "12.5" });
  if (p.key !== API_KEY) return jsonOut({ ok: false, error: "Unauthorized — check API key" });
  if (/^mail/.test(p.action || "")) return mailApi(p);
  if (p.action === "pull") { const ss = SpreadsheetApp.openById(SPREADSHEET_ID); ensureAutoSheets(ss); return jsonOut({ ok: true, data: pullAll(ss), serverTime: new Date().toISOString() }); }
  return jsonOut({ ok: false, error: "Unknown action" });
}
function doPostInner(e) {
  let body; try { body = JSON.parse(e.postData.contents); } catch (err) { return jsonOut({ ok: false, error: "Bad JSON" }); }
  if (!body || body.key !== API_KEY) return jsonOut({ ok: false, error: "Unauthorized — check API key" });
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID), results = [], lock = LockService.getScriptLock(); lock.waitLock(25000);
  try { ensureAutoSheets(ss); (body.ops || []).forEach(op => { try { results.push(Object.assign({ opId: op.opId, ok: true }, applyOp(ss, op))); } catch (err) { results.push({ opId: op.opId, ok: false, error: String(err.message || err) }); } }); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  return jsonOut({ ok: true, results, data: body.pull === false ? null : pullAll(ss), serverTime: new Date().toISOString() });
}
function jsonOut(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ensureAutoSheets(ss, force) {
  const cache = CacheService.getScriptCache();
  if (!force && cache.get("uh_schema_v125")) return;
  ensureColumns(ss);
  Object.keys(AUTO_CREATE_SHEETS).forEach(name => {
    if (!ss.getSheetByName(name)) {
      const sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, AUTO_CREATE_SHEETS[name].length).setValues([AUTO_CREATE_SHEETS[name]]).setFontWeight("bold");
      sh.setFrozenRows(1);
    }
  });
  cache.put("uh_schema_v125", "1", 1800);
}
function ensureColumns(ss) {
  Object.keys(EXTRA_COLUMNS).forEach(name => { const sh = ss.getSheetByName(name); if (!sh || !sh.getLastColumn()) return; const hd = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    EXTRA_COLUMNS[name].forEach(c => { if (hd.indexOf(c) < 0) { sh.getRange(1, sh.getLastColumn() + 1).setValue(c).setFontWeight("bold"); hd.push(c); } }); });
}
function pullAll(ss) {
  const tz = (ss && ss.getSpreadsheetTimeZone()) || TZ(), out = {};
  Object.keys(SYNC_SHEETS).forEach(name => {
    const sh = ss.getSheetByName(name); if (!sh) { out[name] = { headers: [], rows: [] }; return; }
    const raw = sh.getDataRange().getValues(); if (!raw.length) { out[name] = { headers: [], rows: [] }; return; }
    const headers = raw[0].map(x => String(x).trim()), idIdx = headers.indexOf(SYNC_SHEETS[name]), rows = [];
    const cut = PULL_CUTOFF_DAYS[name], dIdx = headers.indexOf("Date"), cutoff = cut ? new Date(Date.now() - cut * 86400000) : null;
    for (let r = 1; r < raw.length; r++) {
      const row = raw[r]; if (idIdx >= 0 && (row[idIdx] === "" || row[idIdx] === null)) continue;
      if (cutoff && dIdx >= 0 && row[dIdx] instanceof Date && row[dIdx] < cutoff) continue;
      const obj = {}; headers.forEach((hd, i) => { if (hd) obj[hd] = cellOut(row[i], tz); }); rows.push(obj);
    }
    out[name] = { headers: headers.filter(Boolean), rows };
  });
  let hol = []; try { hol = getHolidays(ss); } catch (e) { Logger.log("holidays: " + e); } out["Holidays"] = { headers: ["Date", "Name"], rows: hol };
  return out;
}
function cellOut(v, tz) {
  if (v instanceof Date) { if (isNaN(v.getTime())) return ""; if (v.getFullYear() < 1901) return Utilities.formatDate(v, tz, "HH:mm"); const s = Utilities.formatDate(v, tz, "yyyy-MM-dd HH:mm:ss"); return s.slice(-9) === " 00:00:00" ? s.slice(0, 10) : s; }
  return v;
}
function cellIn(header, v) {
  if (v === null || v === undefined) return ""; if (typeof v !== "string") return v; const s = v.trim(); if (s === "") return ""; let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return new Date(+m[1], +m[2] - 1, +m[3]);
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/))) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  if (/time/i.test(header) && (m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/))) return new Date(1899, 11, 30, +m[1], +m[2], +(m[3] || 0));
  if (NUMERIC_HEADERS.indexOf(header) >= 0 && !isNaN(Number(s))) return Number(s);
  return v;
}
function applyOp(ss, op) {
  const name = op.sheet; if (op.type === "pomodoro") return applyPomodoro(ss, op); if (op.type === "upload") return applyUpload(op);
  if (!SYNC_SHEETS[name]) throw new Error("Sheet not allowed: " + name);
  const sh = ss.getSheetByName(name); if (!sh) throw new Error("Sheet missing: " + name);
  const idField = SYNC_SHEETS[name], lastCol = sh.getLastColumn(), headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(x => String(x).trim()), idCol = headers.indexOf(idField);
  if (idCol < 0) throw new Error(`No "${idField}" column in ${name}`);
  const id = String((op.row || {})[idField] || op.id || "").trim(); if (!id) throw new Error("Missing ID");
  const lastRow = sh.getLastRow(); let rowNum = -1;
  if (lastRow >= 2) { const ids = sh.getRange(2, idCol + 1, lastRow - 1, 1).getValues(); for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) { rowNum = i + 2; break; } }
  if (op.type === "delete") { if (rowNum > 0) sh.deleteRow(rowNum); return { action: rowNum > 0 ? "deleted" : "not-found" }; }
  if (op.type !== "upsert") throw new Error("Unknown op type: " + op.type);
  const isNew = rowNum < 0, values = isNew ? headers.map(() => "") : sh.getRange(rowNum, 1, 1, lastCol).getValues()[0];
  Object.keys(op.row).forEach(k => { const i = headers.indexOf(k); if (i >= 0) values[i] = cellIn(k, op.row[k]); });
  const now = new Date(), le = headers.indexOf("Last Edit"), ra = headers.indexOf("Recorded_At"); if (le >= 0) values[le] = now; if (isNew && ra >= 0 && !values[ra]) values[ra] = now;
  if (isNew) rowNum = Math.max(lastRow, 1) + 1; sh.getRange(rowNum, 1, 1, lastCol).setValues([values]);
  return { action: isNew ? "inserted" : "updated" };
}
function applyPomodoro(ss, op) {
  const res = applyOp(ss, { type: "upsert", sheet: "Pomodoro", row: op.row });
  if (op.notify && String(op.row["Type"] || "").toLowerCase() === "focus" && (Date.now() - (op.endedAt ? new Date(op.endedAt) : new Date()).getTime()) / 60000 <= POMO_NOTIFY_MAX_AGE_MIN) {
    const st = focusStats(ss); sendCardMessage(card({ icon: "🍅", title: "FOCUS SESSION COMPLETE", head: `${h(op.row["Minutes"])} min${op.row["Task Name"] ? " on " + h(op.row["Task Name"]) : ""}`, rows: [`📊 Today: <b>${st.todaySessions}</b> sessions · ${st.todayMin} min`, "☕ Take a short break!"] }));
  }
  return res;
}

// ══════════════════════════════════════════════════════════════════════════════
//  LOOKUPS · HOLIDAYS · UPLOADS · UTILITIES
// ══════════════════════════════════════════════════════════════════════════════
function buildSubjectMap(ss) { const m = {}; getSheetData(ss, "Subject").forEach(r => { const c = normCode(r["SubjectCode"]); if (c) m[c] = { name: r["SubjectName"] || "", credits: r["Credits"] || "", year: r["Year"] || "", semester: r["Semester"] || "" }; }); return m; }
function buildTeacherMap(ss) { const m = {}; getSheetData(ss, "Teacher").forEach(r => { const id = String(r["ID"] || "").trim(); if (id) m[id] = { name: r["Name"] || "", email: r["Email"] || "", contact: r["Contact"] || "" }; }); return m; }
function buildTeachersBySubjectMap(ss, tm) { const m = {}; getSheetData(ss, "Teacher").forEach(r => { const c = normCode(r["Subject"]), id = String(r["ID"] || "").trim(); if (!c || !id || !tm[id] || !tm[id].name) return; (m[c] = m[c] || []).push(tm[id]); }); return m; }
function formatTeacherList(t) { return (t || []).map(x => x.contact ? `${x.name} (${x.contact})` : x.name).join("; "); }
function getCurrentSemester(ss) { const r = getSheetData(ss, "SemSettings"); return r.length ? String(r[0]["Current_Semester"] || "").trim() : ""; }
function buildAttendanceTodayMap(ss, now) {
  const m = {}, key = simpleDate(now);
  getSheetData(ss, "Attendance").forEach(r => { const d = parseExcelDate(r["Date"]); if (!d || simpleDate(d) !== key) return; const c = normCode(r["Subject Code"]), s = String(r["Status"] || "").trim(); if (!c || !s) return;
    const n = normText(s); if (!m[c] || n.indexOf("cancel") >= 0 || n.indexOf("pending") >= 0) m[c] = { status: s, norm: n }; });
  return m;
}
function getHolidays(ss) {
  const cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties(); let list = null; const hit = cache.get("hol_v1");
  if (hit) list = JSON.parse(hit); else { try { list = fetchHolidayIcs(); } catch (e) { Logger.log("ICS: " + e); } if (list && list.length) { const s = JSON.stringify(list); cache.put("hol_v1", s, 21600); props.setProperty("hol_last", s); } else { const l = props.getProperty("hol_last"); list = l ? JSON.parse(l) : []; } }
  const sh = ss.getSheetByName("Holidays");
  if (sh && sh.getLastRow() > 1) { const tz = TZ(); sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { const d = cellOut(r[0], tz), n = String(r[1] || "").trim(); if (d && n) list.push({ Date: String(d).slice(0, 10), Name: n }); }); }
  return list.sort((a, b) => a.Date.localeCompare(b.Date));
}
function fetchHolidayIcs() {
  const resp = UrlFetchApp.fetch("https://calendar.google.com/calendar/ical/" + encodeURIComponent("en.lk#holiday@group.v.calendar.google.com") + "/public/basic.ics", { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error("HTTP " + resp.getResponseCode());
  const txt = resp.getContentText().replace(/\r?\n[ \t]/g, ""), min = Date.now() - 60 * 86400000, max = Date.now() + 400 * 86400000, out = [], seen = {};
  txt.split("BEGIN:VEVENT").slice(1).forEach(b => { const s = b.match(/DTSTART[^:\n]*:(\d{4})(\d{2})(\d{2})/), e = b.match(/DTEND[^:\n]*:(\d{4})(\d{2})(\d{2})/), n = b.match(/SUMMARY:(.*)/); if (!s || !n) return;
    const d0 = new Date(+s[1], +s[2] - 1, +s[3]), d1 = e ? new Date(+e[1], +e[2] - 1, +e[3]) : new Date(d0.getTime() + 86400000), name = n[1].replace(/\\,/g, ",").replace(/\\n/g, " ").replace(/\r/g, "").trim();
    for (let d = new Date(d0), i = 0; d < d1 && i < 10; d.setDate(d.getDate() + 1), i++) { if (d.getTime() < min || d.getTime() > max) continue; const key = Utilities.formatDate(d, "Asia/Colombo", "yyyy-MM-dd"); if (!seen[key + name]) { seen[key + name] = 1; out.push({ Date: key, Name: name }); } } });
  return out;
}
function testHolidays() { const l = fetchHolidayIcs(); Logger.log(l.length + " holidays found"); Logger.log(JSON.stringify(l.slice(0, 8))); }
const UPLOAD_FOLDER = "UNILOG_Files";
function applyUpload(op) {
  if (!op.data || !op.fileName) throw new Error("No file data received");
  const it = DriveApp.getFoldersByName(UPLOAD_FOLDER), folder = it.hasNext() ? it.next() : DriveApp.createFolder(UPLOAD_FOLDER), safe = String(op.fileName).replace(/[\\\/:*?"<>|]/g, "_").slice(0, 120);
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(op.data), op.mime || "application/octet-stream", safe));
  if (/^image\//.test(op.mime || "")) { try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { Logger.log("sharing: " + e); } }
  return { action: "uploaded", fileId: file.getId(), url: file.getUrl(), name: safe, size: file.getSize() };
}
function testDrive() { const it = DriveApp.getFoldersByName(UPLOAD_FOLDER), f = it.hasNext() ? it.next() : DriveApp.createFolder(UPLOAD_FOLDER); f.createFile(Utilities.newBlob("ok", "text/plain", "unihelp-test.txt")).setTrashed(true); Logger.log("✅ Drive works: " + f.getName()); }

// ── sending ───────────────────────────────────────────────────────────────────
function tgCall(method, payload) {
  const r = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: "post", contentType: "application/json", payload: JSON.stringify(payload), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { Logger.log(method + " error " + r.getResponseCode() + ": " + r.getContentText()); return false; } return true;
}
function sendTelegramMessage(text, markup) { const p = { chat_id: CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true }; if (markup) p.reply_markup = markup; return tgCall("sendMessage", p); }
function sendCardMessage(text, markup) { return sendLong(text, markup); }
/** Telegram's limit is 4096 characters — long cards are split on line breaks (buttons go on the last part). */
function sendLong(text, markup) {
  const LIMIT = 3800; if (text.length <= LIMIT) return sendTelegramMessage(text, markup);
  const parts = []; let chunk = ""; text.split("\n").forEach(l => { if ((chunk + l + "\n").length > LIMIT) { parts.push(chunk); chunk = ""; } chunk += l + "\n"; }); if (chunk.trim()) parts.push(chunk);
  parts.forEach((p, i) => sendTelegramMessage(p, i === parts.length - 1 ? markup : null)); return true;
}
function sendBatch(msgs, props) { const ts = String(Date.now()); msgs.forEach(m => { if (sendTelegramMessage(m.text, m.markup) && m.key) { props.setProperty(m.key, "1"); props.setProperty("_ts_" + m.key, ts); } }); }
function onceKey(props, key) { if (props.getProperty(key)) return false; props.setProperty(key, "1"); props.setProperty("_ts_" + key, String(Date.now())); return true; }
function reachedTime(now, hh, mm) { return now.getHours() * 60 + now.getMinutes() >= hh * 60 + mm; }
function cleanOldProperties() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), cutoff = Date.now() - 30 * 86400000, del = [];
  for (const key in all) { const m = key.match(/(\d{4}-\d{2}-\d{2})$/); if (m) { const d = new Date(m[1]).getTime(); if (!isNaN(d) && d < cutoff) { del.push(key); continue; } }
    if (key.indexOf("_ts_") !== 0) { const ts = parseInt(all["_ts_" + key] || "0", 10); if (ts && ts < cutoff) { del.push(key); del.push("_ts_" + key); } } }
  del.filter((k, i) => del.indexOf(k) === i).forEach(k => props.deleteProperty(k)); Logger.log("🧹 cleaned " + del.length);
}

// ── data + date utilities ─────────────────────────────────────────────────────
function getSheetData(ss, name) { const sh = ss.getSheetByName(name); if (!sh) return []; const raw = sh.getDataRange().getValues(); if (raw.length < 2) return []; const hd = raw[0];
  return raw.slice(1).map(r => { const o = {}; hd.forEach((x, i) => { o[String(x).trim()] = r[i]; }); return o; }); }
function parseExcelDate(raw) { if (!raw && raw !== 0) return null; if (raw instanceof Date) return isNaN(raw.getTime()) ? null : new Date(raw);
  const n = parseFloat(raw); if (!isNaN(n) && n > 1 && String(raw).indexOf("-") < 0) { const d = new Date((n - 25569) * 86400000); return isNaN(d.getTime()) ? null : d; } const d = new Date(raw); return isNaN(d.getTime()) ? null : d; }
function applyTimeToDate(date, raw) { if (!raw && raw !== 0) return;
  if (raw instanceof Date && !isNaN(raw.getTime())) { date.setHours(raw.getHours(), raw.getMinutes(), 0, 0); return; }
  const n = parseFloat(raw); if (!isNaN(n) && n >= 0 && n < 1) { const t = Math.round(n * 1440); date.setHours(Math.floor(t / 60), t % 60, 0, 0); return; }
  if (typeof raw === "string" && raw.indexOf(":") >= 0) { const p = raw.split(":").map(Number); date.setHours(p[0] || 0, p[1] || 0, 0, 0); } }
function parseTimeStr(raw, base) { const d = new Date(base); applyTimeToDate(d, raw); return d; }
function formatTimeStr(raw) { if (!raw && raw !== 0) return ""; const d = new Date(2000, 0, 1); applyTimeToDate(d, raw); let hh = d.getHours(); return `${hh % 12 || 12}:${pad(d.getMinutes())} ${hh >= 12 ? "PM" : "AM"}`; }
function isSameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function simpleDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function pad(n) { return String(n).padStart(2, "0"); }
function h(s) { return String(s === undefined || s === null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function truncate(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; }
function formatCountdown(ms) { const past = ms < 0, m = Math.floor(Math.abs(ms) / 60000), d = Math.floor(m / 1440), hr = Math.floor(m % 1440 / 60), mi = m % 60, p = [];
  if (d) p.push(d + "d"); if (hr) p.push(hr + "h"); if (!d && mi) p.push(mi + "m"); if (!p.length) return "now"; return past ? "started " + p.join(" ") + " ago" : "in " + p.join(" "); }
function normText(s) { return String(s || "").toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim(); }
function normCode(s) { return String(s || "").trim().toUpperCase(); }

// ── safety wrappers: errors come back as JSON so the app shows the real message ───
function doGet(e) { try { return doGetInner(e); } catch (err) { Logger.log("doGet: " + (err.stack || err)); return jsonOut({ ok: false, error: "Server error: " + String(err.message || err) }); } }
function doPost(e) { try { return doPostInner(e); } catch (err) { Logger.log("doPost: " + (err.stack || err)); return jsonOut({ ok: false, error: "Server error: " + String(err.message || err) }); } }

// ══════════════════════════════════════════════════════════════════════════════
// MERGED MODULE: mail.gs (Gmail + Mail Telegram Alerts)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * ╔════════════════════════════════════════════════════════════════════╗
 * ║  UniHelp — PART 2 · MAIL  (new file: "Mail" — Part 1 stays as it is) ║
 * ╚════════════════════════════════════════════════════════════════════╝
 *  How it works
 *  • Your personal Gmail (lwijayamal2@gmail.com) auto-forwards EVERYTHING to the system Gmail
 *    (unihelp2324@gmail.com). University mails that already reach your personal Gmail by forwarding
 *    are forwarded on as well.
 *  • This script runs inside the system Gmail. It reads the system inbox, and keeps ONLY messages whose
 *    headers show they came through lwijayamal2@gmail.com (To / Cc / X-Forwarded-For / Received …).
 *    Mail that belongs to the system account itself is never indexed and can never be opened through the API.
 *  • Every kept mail gets one row in the "Mails" sheet (list data only). The full body + attachments are
 *    read from Gmail on demand when you open a mail in the app (nothing big is copied into the sheet).
 *
 *  SETUP (one time)
 *   1. Apps Script → Files "+" → Script → name it  Mail  → paste this whole file.
 *   2. Left side "Services  +" → add  "Gmail API"  (identifier must stay  Gmail).
 *   3. In Part 1, inside doGetInner(), add this ONE line right after the "Unauthorized" line:
 *          if (/^mail/.test(p.action || "")) return mailApi(p);
 *   4. Run  mailAuthorize()  once and approve.   5. Run  setupMailTriggers()  once.
 *   6. Deploy → Manage deployments → ✏ → New version → Deploy.
 *   NOTE: Part 1's setupTriggers() deletes every trigger. If you ever run it again, run setupMailTriggers() again.
 */

// ── CONFIG (Part 2) ───────────────────────────────────────────────────────────
const MAIL_PERSONAL        = "lwijayamal2@gmail.com";   // the ONLY inbox shown in the app
const MAIL_SYSTEM          = "unihelp2324@gmail.com";   // this script's own Gmail (its own mail is never shown)
const MAIL_BACKFILL_DAYS   = 30;                         // first run: import this many days back
const MAIL_MAX_PER_RUN     = 60;                         // messages indexed per run (the rest continue next run)
const MAIL_UNI_DOMAINS     = [".ac.lk"];                 // sender domains tagged "University" (add yours, e.g. "@uni.lk")
const MAIL_MAX_ATT_MB      = 10;                         // biggest attachment the app can download (Apps Script response limit)
const MAIL_INLINE_MAX_KB   = 400;                        // inline (cid:) pictures up to this size are embedded in the mail
const MAIL_NOTIFY_TELEGRAM = true;                       // true = send a detailed Telegram card for every new mail
const MAIL_TG_PREVIEW_CHARS = 900;                       // how much of the message body is shown in the Telegram card
const MAIL_TG_MAX_PER_RUN  = 5;                          // more than this in one run → the rest are summarised in one line
const MAIL_ACCEPT_ALL      = false;                      // troubleshooting only: true = index every system-inbox mail
const MAIL_SHEET           = "Mails";
const MAIL_HEADERS = ["ID", "Thread ID", "Date", "From", "From Name", "To", "Subject", "Snippet", "Attachments", "Origin", "Show", "Read", "Starred", "Reply To"];
const MAIL_COL = { id: 0, thread: 1, date: 2, from: 3, name: 4, to: 5, subject: 6, snippet: 7, att: 8, origin: 9, show: 10, read: 11, star: 12, reply: 13 };
const MAIL_LIGHT_FIELDS = (function () {
  const lvl = n => n ? "filename,mimeType,partId,headers(name,value),body(size,attachmentId),parts(" + lvl(n - 1) + ")" : "filename,mimeType,partId,headers(name,value),body(size,attachmentId)";
  return "id,threadId,internalDate,snippet,payload(headers,mimeType,filename,parts(" + lvl(4) + "))";
})();

// ── TRIGGERS / SETUP ──────────────────────────────────────────────────────────
function mailAuthorize() {
  GmailApp.getInboxUnreadCount();                                   // makes Apps Script ask for Gmail permission
  const r = Gmail.Users.Messages.list("me", { maxResults: 1 });     // proves the "Gmail API" service is added
  mailSheet_();
  Logger.log("✅ Gmail access OK (" + ((r.messages || []).length ? "inbox readable" : "inbox empty") + ") · sheet \"" + MAIL_SHEET + "\" ready.");
}
function setupMailTriggers() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "mailLoop").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("mailLoop").timeBased().everyMinutes(5).create();
  mailSheet_();
  Logger.log("✅ Mail ready: mailLoop runs every 5 minutes.");
}
/** Makes sure the 5-minute trigger exists (Part 1's setupTriggers() deletes every trigger, including this one). */
function mailEnsureTrigger_() {
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "mailLoop")) return false;
  ScriptApp.newTrigger("mailLoop").timeBased().everyMinutes(5).create(); return true;
}
function mailLoop() { try { mailScan_(); } catch (e) { Logger.log("mailLoop: " + (e.stack || e)); } }

/** Run this if mails don't appear: shows what the latest system-inbox mails look like and whether they match. */
function mailDiagnose() {
  const res = Gmail.Users.Messages.list("me", { maxResults: 8, q: "-in:sent -in:drafts" });
  (res.messages || []).forEach(m => {
    const msg = mailGetMsg_(m.id, true), hm = mailHdr_(msg), p = mailParseAddr_((hm["from"] || [""])[0]);
    Logger.log([mailIsPersonal_(hm) ? "✅ SHOWN " : "⛔ hidden", p.addr, "|", (hm["subject"] || [""])[0], "| forwarded-for:", (hm["x-forwarded-for"] || []).join(" ") || "-", "| to:", (hm["to"] || []).join(" ")].join(" "));
  });
}

// ── API (called from Part 1's doGetInner via the one-line hook) ──────────────
function mailApi(p) {
  if (p.key !== API_KEY) return jsonOut({ ok: false, error: "Unauthorized — check API key" });
  try {
    const props = PropertiesService.getScriptProperties(), base = { ok: true, personal: MAIL_PERSONAL, weakKey: API_KEY === "unihelp", serverTime: new Date().toISOString() };
    switch (p.action) {
      case "mailping": return jsonOut(Object.assign(base, { version: "mail-1" }));
      case "maillist": case "mailrefresh": {
        let warn = ""; try { mailEnsureTrigger_(); } catch (e) { Logger.log("ensure trigger: " + e); }
        const last = Number(props.getProperty("mail_last_scan") || 0);
        if (p.action === "mailrefresh" || Date.now() - last > 15 * 60000) { try { mailScan_(); } catch (e) { warn = String(e.message || e); } }   // fallback if the trigger is missing
        return jsonOut(Object.assign(base, { mails: mailList_(Number(p.limit) || 200), scannedAt: Number(props.getProperty("mail_last_scan") || 0) || null, warn }));
      }
      case "mailget": return jsonOut(Object.assign(base, { mail: mailGet_(String(p.id || "")) }));
      case "mailatt": return jsonOut(Object.assign(base, mailAtt_(String(p.id || ""), String(p.att || ""))));
      case "maildelete": return jsonOut(Object.assign(base, mailDelete_(String(p.id || ""))));
      case "mailmark": return jsonOut(Object.assign(base, mailMark_(String(p.id || ""), p.read, p.star)));
      default: return jsonOut({ ok: false, error: "Unknown mail action" });
    }
  } catch (err) { Logger.log("mailApi: " + (err.stack || err)); return jsonOut({ ok: false, error: "Mail error: " + String(err.message || err) }); }
}

// ── SHEET ─────────────────────────────────────────────────────────────────────
function mailSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID); let sh = ss.getSheetByName(MAIL_SHEET);
  if (!sh) { sh = ss.insertSheet(MAIL_SHEET); sh.getRange(1, 1, 1, MAIL_HEADERS.length).setValues([MAIL_HEADERS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function mailAppend_(sh, rows) {
  if (!rows.length) return;
  const start = Math.max(sh.getLastRow(), 1) + 1, need = start + rows.length - 1;
  if (sh.getMaxRows() < need) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows() + 200);
  const rg = sh.getRange(start, 1, rows.length, MAIL_HEADERS.length);
  rg.setNumberFormat("@"); rg.setValues(rows.map(r => r.map(v => String(v === undefined || v === null ? "" : v))));
}
function mailTime_(v) { if (v instanceof Date) return v.getTime(); const t = Date.parse(String(v)); return isNaN(t) ? 0 : t; }
function mailList_(limit) {
  const sh = mailSheet_(), n = sh.getLastRow(); if (n < 2) return [];
  const C = MAIL_COL;
  return sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues().filter(r => String(r[C.show]) === "1")
    .map(r => ({ r, t: mailTime_(r[C.date]) })).sort((a, b) => b.t - a.t).slice(0, Math.min(limit, 500))      // newest first
    .map(x => { const r = x.r; return { id: String(r[C.id]), thread: String(r[C.thread]), date: x.t ? new Date(x.t).toISOString() : String(r[C.date]), from: String(r[C.from]), name: String(r[C.name]), to: String(r[C.to]), subject: String(r[C.subject]),
      snippet: String(r[C.snippet]), att: Number(r[C.att]) || 0, origin: String(r[C.origin]), read: String(r[C.read]) === "1", star: String(r[C.star]) === "1", replyTo: String(r[C.reply]) }; });
}
function mailRowIndex_(sh, id, onlyShown) {
  const n = sh.getLastRow(); if (n < 2 || !id) return -1;
  const vals = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues();
  for (let i = 0; i < vals.length; i++) if (String(vals[i][MAIL_COL.id]) === id) return (onlyShown && String(vals[i][MAIL_COL.show]) !== "1") ? -1 : i + 2;
  return -1;
}
/** Delete = hide inside UniHelp only (Show = 0). The real Gmail message is NOT touched, and the scan will not re-add it. Accepts "id1,id2,…". */
function mailDelete_(idList) {
  const ids = String(idList || "").split(",").map(s => s.trim()).filter(Boolean); if (!ids.length) throw new Error("Mail not found");
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = mailSheet_(), n = sh.getLastRow(), C = MAIL_COL; if (n < 2) throw new Error("Mail not found");
    const vals = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues(), want = {}; ids.forEach(i => want[i] = 1); let c = 0;
    vals.forEach((r, i) => { if (want[String(r[C.id])] && String(r[C.show]) === "1") { sh.getRange(i + 2, C.show + 1).setNumberFormat("@").setValue("0"); c++; } });
    if (!c) throw new Error("Mail not found");
    return { deleted: c };
  } finally { lock.releaseLock(); }
}
function mailMark_(idList, read, star) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = mailSheet_(), C = MAIL_COL, flag = v => (String(v) === "1" || String(v) === "true") ? "1" : "";
    if (idList === "all") {
      const n = sh.getLastRow(); if (n < 2) return { changed: 0 };
      const rg = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length), vals = rg.getValues(); let c = 0;
      vals.forEach(r => { if (String(r[C.show]) === "1" && String(r[C.read]) !== "1") { r[C.read] = "1"; c++; } });
      if (c) { rg.setNumberFormat("@"); rg.setValues(vals); } return { changed: c };
    }
    const ids = String(idList || "").split(",").map(s => s.trim()).filter(Boolean), n = sh.getLastRow(); if (!ids.length || n < 2) throw new Error("Mail not found");
    const vals = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues(), want = {}; ids.forEach(i => want[i] = 1); let c = 0;
    vals.forEach((r, i) => { if (!want[String(r[C.id])] || String(r[C.show]) !== "1") return; c++;
      if (read !== undefined) sh.getRange(i + 2, C.read + 1).setNumberFormat("@").setValue(flag(read));
      if (star !== undefined) sh.getRange(i + 2, C.star + 1).setNumberFormat("@").setValue(flag(star)); });
    if (!c) throw new Error("Mail not found");
    return { changed: c };
  } finally { lock.releaseLock(); }
}

// ── SCAN: system inbox → keep only mail that came through the personal account ─
function mailScan_() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { skipped: true };
  try {
    const props = PropertiesService.getScriptProperties(), sh = mailSheet_(), startedAt = Date.now();
    const last = Number(props.getProperty("mail_last_scan") || 0), since = last ? last - 86400000 : startedAt - MAIL_BACKFILL_DAYS * 86400000;
    const q = "after:" + Math.floor(since / 1000) + " -in:chats -in:drafts -in:sent -from:" + MAIL_SYSTEM;
    const known = {}, n = sh.getLastRow();
    if (n > 1) sh.getRange(2, 1, n - 1, 1).getValues().forEach(r => known[String(r[0])] = 1);
    const ids = []; let token = "";
    do {
      const opt = { q, maxResults: 100 }; if (token) opt.pageToken = token;
      const res = Gmail.Users.Messages.list("me", opt); (res.messages || []).forEach(m => ids.push(m.id)); token = res.nextPageToken || "";
    } while (token && ids.length < 600);
    const fresh = ids.filter(id => !known[id]), batch = fresh.slice(0, MAIL_MAX_PER_RUN), rows = [];
    batch.forEach(id => { try { rows.push(mailRow_(mailGetMsg_(id, true))); } catch (e) { Logger.log("mail " + id + ": " + e); } });
    mailAppend_(sh, rows);
    if (fresh.length <= MAIL_MAX_PER_RUN) props.setProperty("mail_last_scan", String(startedAt));   // else: keep going next run
    if (MAIL_NOTIFY_TELEGRAM) { try { mailNotify_(sh); } catch (e) { Logger.log("mailNotify: " + (e.stack || e)); } }
    return { added: rows.filter(r => r[MAIL_COL.show] === "1").length, pending: Math.max(0, fresh.length - batch.length) };
  } finally { lock.releaseLock(); }
}
function mailGetMsg_(id, light) {
  if (light) { try { return Gmail.Users.Messages.get("me", id, { format: "full", fields: MAIL_LIGHT_FIELDS }); } catch (e) { Logger.log("fields fallback: " + e); } }
  return Gmail.Users.Messages.get("me", id, { format: "full" });
}
function mailHdr_(msg) {
  const m = {}; ((msg.payload && msg.payload.headers) || msg.headers || []).forEach(x => { const k = String(x.name).toLowerCase(); (m[k] = m[k] || []).push(String(x.value)); }); return m;
}
function mailParseAddr_(s) {
  s = String(s || "").trim(); const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim(), addr: m[2].trim().toLowerCase() } : { name: "", addr: s.toLowerCase() };
}
/** True when the headers show this message passed through the personal account. */
function mailIsPersonal_(hm) {
  if (MAIL_ACCEPT_ALL) return true;
  const me = MAIL_PERSONAL.toLowerCase();
  return ["to", "cc", "bcc", "delivered-to", "x-forwarded-for", "x-forwarded-to", "x-original-to", "resent-to", "received"].some(k => (hm[k] || []).some(v => v.toLowerCase().indexOf(me) >= 0));
}
function mailOrigin_(addr, hm) {
  const hit = s => MAIL_UNI_DOMAINS.some(d => String(s).toLowerCase().replace(/>$/, "").slice(-d.length) === d.toLowerCase());
  return hit(addr) || (hm["x-forwarded-for"] || []).some(v => v.split(/\s+/).some(hit)) ? "University" : "Personal";
}
function mailCountAtt_(root) {
  let n = 0;
  (function walk(p) {
    if (!p) return; (p.parts || []).forEach(walk);
    const ph = mailHdr_(p), cid = (ph["content-id"] || [""])[0];
    if (p.filename && !(cid && /^image\//i.test(p.mimeType || ""))) n++;
  })(root);
  return n;
}
function mailRow_(msg) {
  const hm = mailHdr_(msg), date = new Date(Number(msg.internalDate) || Date.now()).toISOString();
  if (!mailIsPersonal_(hm)) return [msg.id, msg.threadId || "", date, "", "", "", "", "", 0, "", "0", "", "", ""];   // not from the personal inbox → hidden
  const f = mailParseAddr_((hm["from"] || [""])[0]), snip = String(msg.snippet || "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return [msg.id, msg.threadId || "", date, f.addr, f.name || f.addr, (hm["to"] || [""])[0], (hm["subject"] || [""])[0], snip, mailCountAtt_(msg.payload), mailOrigin_(f.addr, hm), "1", "", "", mailParseAddr_((hm["reply-to"] || [""])[0]).addr];
}

// ── FULL MESSAGE + ATTACHMENTS (on demand) ───────────────────────────────────
/** Gmail sometimes hands back real base64url and sometimes already-decoded text, so we detect which one it is. */
function mailLooksB64_(s) { s = String(s || ""); return s.length > 0 && /^[A-Za-z0-9_\-+\/]+={0,2}$/.test(s) && s.replace(/=+$/, "").length % 4 !== 1; }
function mailBad_(t) {
  t = String(t || ""); if (!t) return false; const n = Math.min(t.length, 4000); let bad = 0;
  for (let i = 0; i < n; i++) { const c = t.charCodeAt(i); if (c === 65533 || (c < 32 && c !== 9 && c !== 10 && c !== 13)) bad++; }
  return bad / n > 0.02;
}
function mailB64Bytes_(data) {
  let s = String(data || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+\/]/g, "");
  if (s.length % 4 === 1) s = s.slice(0, -1);
  while (s.length % 4) s += "=";
  return Utilities.base64Decode(s);
}
/** Some Gmail responses give the data as a byte array (or its "60,100,105,…" string form). Returns signed bytes, or null. */
function mailBytes_(d) {
  let a = null;
  if (Array.isArray(d)) a = d;
  else if (typeof d === "string" && /^\s*-?\d{1,3}(\s*,\s*-?\d{1,3}){1,}\s*$/.test(d)) a = d.split(",").map(Number);
  if (!a || !a.length || a.some(v => !(v >= -128 && v <= 255))) return null;
  return a.map(v => v > 127 ? v - 256 : v);
}
function mailDecode_(data, contentType) {
  const cs = (String(contentType || "").match(/charset="?([\w\-:.]+)"?/i) || [])[1] || "UTF-8";
  const by = mailBytes_(data);
  if (by) { try { return Utilities.newBlob(by).getDataAsString(cs); } catch (e) { return Utilities.newBlob(by).getDataAsString("UTF-8"); } }
  const raw = String(data || "").trim(); if (!raw) return "";
  if (mailLooksB64_(raw)) {
    try {
      const bytes = mailB64Bytes_(raw); let t;
      try { t = Utilities.newBlob(bytes).getDataAsString(cs); } catch (e) { t = Utilities.newBlob(bytes).getDataAsString("UTF-8"); }
      if (!mailBad_(t)) return t;
    } catch (e) { }
  }
  return raw;   // already plain text
}
function mailStd64_(d) { let s = String(d || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+\/]/g, ""); if (s.length % 4 === 1) s = s.slice(0, -1); while (s.length % 4) s += "="; return s; }
function mailParse_(msg) {
  const out = { html: "", text: "", atts: [] };
  (function walk(p) {
    const mt = String(p.mimeType || "").toLowerCase(), fn = p.filename || "", b = p.body || {}, ph = mailHdr_(p), ct = (ph["content-type"] || [""])[0];
    (p.parts || []).forEach(walk);
    if (!fn && (mt === "text/html" || mt === "text/plain")) {
      try {
        let d = b.data; if (!d && b.attachmentId) d = Gmail.Users.Messages.Attachments.get("me", msg.id, b.attachmentId).data;   // large bodies are stored as attachments
        if (d) { if (mt === "text/html") out.html += mailDecode_(d, ct); else out.text += mailDecode_(d, ct); }
      } catch (e) { Logger.log("body part " + (p.partId || "") + ": " + e); }
    }
    if (fn || (b.attachmentId && !/^(text|multipart)\//.test(mt))) {
      out.atts.push({ part: String(p.partId || ""), name: fn || "attachment", mime: mt || "application/octet-stream", size: Number(b.size) || 0,
        cid: String((ph["content-id"] || [""])[0] || "").replace(/^<|>$/g, ""), attId: b.attachmentId || "", data: b.data || "" });
    }
  })(msg.payload || {});
  return out;
}
function mailAttBytes64_(msgId, a) {
  try {
    const raw = a.attId ? Gmail.Users.Messages.Attachments.get("me", msgId, a.attId).data : a.data, by = mailBytes_(raw);
    if (by) return Utilities.base64Encode(by);
    const d = String(raw || "").trim();
    if (mailLooksB64_(d)) return mailStd64_(d);
  } catch (e) { Logger.log("att api: " + e); }
  // fallback: read the file through GmailApp (always gives real bytes)
  const list = GmailApp.getMessageById(msgId).getAttachments({ includeInlineImages: true, includeAttachments: true });
  const hit = list.find(x => x.getName() === a.name && (!a.size || Math.abs(x.getBytes().length - a.size) <= 2)) || list.find(x => x.getName() === a.name);
  if (!hit) throw new Error("Attachment data could not be read");
  return Utilities.base64Encode(hit.getBytes());
}
function mailGet_(id) {
  const sh = mailSheet_(), row = mailRowIndex_(sh, id, true);
  if (row < 0) throw new Error("Mail not found");                       // only mails that passed the personal filter can be opened
  const msg = mailGetMsg_(id, false), hm = mailHdr_(msg), parsed = mailParse_(msg), C = MAIL_COL, meta = sh.getRange(row, 1, 1, MAIL_HEADERS.length).getValues()[0];
  if ((!parsed.html && !parsed.text) || mailBad_(parsed.html) || mailBad_(parsed.text)) {      // body unreadable via the API → use GmailApp
    try { const gm = GmailApp.getMessageById(id); parsed.html = gm.getBody() || ""; parsed.text = parsed.html ? "" : (gm.getPlainBody() || ""); } catch (e) { Logger.log("body fallback: " + e); }
  }
  let html = parsed.html, budget = 2.5 * 1024 * 1024;
  parsed.atts.forEach(a => {                                            // embed small inline pictures so cid: images show up
    if (!a.cid || !/^image\//.test(a.mime) || !html || a.size > MAIL_INLINE_MAX_KB * 1024 || a.size > budget) return;
    if (html.toLowerCase().indexOf("cid:" + a.cid.toLowerCase()) < 0) return;
    try { const uri = "data:" + a.mime + ";base64," + mailAttBytes64_(id, a); html = html.split("cid:" + a.cid).join(uri); a.embedded = true; budget -= a.size; } catch (e) { Logger.log("inline: " + e); }
  });
  return { id, subject: String(meta[C.subject]), from: String(meta[C.from]), fromName: String(meta[C.name]), to: (hm["to"] || [""])[0], cc: (hm["cc"] || [""])[0], replyTo: String(meta[C.reply]),
    date: String(meta[C.date]), origin: String(meta[C.origin]), html, text: parsed.text || (html ? "" : "(no content)"),
    atts: parsed.atts.map(a => ({ part: a.part, name: a.name, mime: a.mime, size: a.size, embedded: !!a.embedded })) };
}
function mailAtt_(id, part) {
  const sh = mailSheet_(); if (mailRowIndex_(sh, id, true) < 0) throw new Error("Mail not found");
  const a = mailParse_(mailGetMsg_(id, false)).atts.find(x => x.part === part); if (!a) throw new Error("Attachment not found");
  if (a.size > MAIL_MAX_ATT_MB * 1048576) return { name: a.name, mime: a.mime, size: a.size, tooBig: true };
  return { name: a.name, mime: a.mime, size: a.size, data: mailAttBytes64_(id, a) };
}


// ── TELEGRAM: detailed card for a new mail ───────────────────────────────────
function mailPlain_(html) {
  return String(html || "").replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/gi, "&")
    .replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function mailTelegram_(r) {   // returns true when Telegram accepted the message
  const C = MAIL_COL, id = String(r[C.id]); let text = "", atts = [];
  try {
    const parsed = mailParse_(mailGetMsg_(id, false));
    text = parsed.text && !mailBad_(parsed.text) ? parsed.text : mailPlain_(parsed.html);
    if (!text || mailBad_(text)) { const gm = GmailApp.getMessageById(id); text = gm.getPlainBody() || mailPlain_(gm.getBody()); }
    atts = parsed.atts.filter(a => !(a.cid && /^image\//i.test(a.mime)));
  } catch (e) { Logger.log("tg body: " + e); text = String(r[C.snippet] || ""); }
  text = String(text || "").replace(/\n{2,}/g, "\n").trim();
  const when = Utilities.formatDate(new Date(r[C.date]), TZ(), "EEE, d MMM yyyy · h:mm a"), from = String(r[C.name] || r[C.from]), addr = String(r[C.from] || ""), uni = r[C.origin] === "University";
  const kb = n => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
  const rows = [`👤 <b>From:</b> ${h(from)}${addr && addr !== from ? " <code>" + h(addr) + "</code>" : ""}`, r[C.to] ? `📥 <b>To:</b> ${h(truncate(r[C.to], 80))}` : "",
    r[C.reply] && r[C.reply] !== addr ? `↩️ <b>Reply-to:</b> <code>${h(r[C.reply])}</code>` : "", `🕘 <b>Received:</b> ${h(when)}`];
  if (atts.length) { rows.push("", `📎 <b>${atts.length} attachment${atts.length === 1 ? "" : "s"}</b>`); atts.slice(0, 8).forEach(a => rows.push(`   • ${h(truncate(a.name, 40))} <i>(${kb(a.size)})</i>`)); if (atts.length > 8) rows.push(`   • +${atts.length - 8} more`); }
  const ok = sendCardMessage(card({ icon: uni ? "🎓" : "📧", title: "NEW MAIL", tag: uni ? "University" : "Personal", head: h(r[C.subject] || "(no subject)"), sub: h(from), rows,
    note: text ? h(truncate(text, MAIL_TG_PREVIEW_CHARS)) : "(no text content)", foot: "UniHelp · Mails" }));
  if (ok) return true;
  // fallback: plain text (in case Telegram rejected the formatted card)
  return tgCall("sendMessage", { chat_id: CHAT_ID, text: ("📧 NEW MAIL\nFrom: " + from + (addr ? " <" + addr + ">" : "") + "\nSubject: " + (r[C.subject] || "(no subject)") + "\nReceived: " + when + "\n\n" + truncate(text, 600)).slice(0, 3900), disable_web_page_preview: true });
}
/** Run once to test the Telegram mail card with your latest mail. */
function testMailTelegram() {
  const sh = mailSheet_(), n = sh.getLastRow(); if (n < 2) { Logger.log("No mails in the sheet yet."); return; }
  const rows = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues().filter(r => String(r[MAIL_COL.show]) === "1").sort((a, b) => String(b[MAIL_COL.date]).localeCompare(String(a[MAIL_COL.date])));
  if (!rows.length) { Logger.log("No visible mails."); return; } mailTelegram_(rows[0]); Logger.log("✅ Sent the latest mail to Telegram.");
}

/** Sends a Telegram card for every NEW mail exactly once. It remembers which mails were sent (not "the last 3 hours"),
 *  so mails that arrive in the evening / while nothing was running are still sent on the next run, and failed sends are retried. */
function mailNotify_(sh) {
  const props = PropertiesService.getScriptProperties(), C = MAIL_COL, n = sh.getLastRow(); if (n < 2) return;
  const rows = sh.getRange(2, 1, n - 1, MAIL_HEADERS.length).getValues().filter(r => String(r[C.show]) === "1");
  let done = []; try { done = JSON.parse(props.getProperty("mail_tg_done") || "null") || []; } catch (e) { }
  if (!props.getProperty("mail_tg_init")) {                       // first run of this version: don't re-send mail that is already in the sheet
    done = rows.map(r => String(r[C.id])).slice(-350); props.setProperty("mail_tg_done", JSON.stringify(done)); props.setProperty("mail_tg_init", "1"); return;
  }
  let fails = {}; try { fails = JSON.parse(props.getProperty("mail_tg_fail") || "{}"); } catch (e) { }
  const seen = {}, cutoff = Date.now() - 48 * 3600000; done.forEach(i => seen[i] = 1);
  const todo = rows.filter(r => !seen[String(r[C.id])] && mailTime_(r[C.date]) >= cutoff).sort((a, b) => mailTime_(a[C.date]) - mailTime_(b[C.date]));
  let sent = 0;
  for (const r of todo) {
    if (sent >= MAIL_TG_MAX_PER_RUN) break;                        // the rest go out on the next run (5 min later)
    const id = String(r[C.id]); let ok = false;
    try { ok = mailTelegram_(r); } catch (e) { Logger.log("mail telegram " + id + ": " + (e.stack || e)); }
    if (ok) { done.push(id); sent++; delete fails[id]; }
    else { fails[id] = (fails[id] || 0) + 1; if (fails[id] >= 3) { done.push(id); delete fails[id]; Logger.log("giving up on mail " + id + " after 3 failed Telegram sends"); } }
  }
  props.setProperty("mail_tg_done", JSON.stringify(done.slice(-350))); props.setProperty("mail_tg_fail", JSON.stringify(fails));
}
/** Run this when Telegram does not arrive: shows exactly what is wrong. */
function mailTelegramCheck() {
  const props = PropertiesService.getScriptProperties(), L = [];
  const trig = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "mailLoop").length;
  L.push(trig ? "✅ mailLoop trigger exists" : "❌ mailLoop trigger MISSING (Part 1 setupTriggers() deletes it) → run setupMailTriggers()");
  const last = Number(props.getProperty("mail_last_scan") || 0); L.push(last ? "🕘 last mail scan: " + new Date(last) + (Date.now() - last > 20 * 60000 ? "  ❌ more than 20 min ago" : "  ✅") : "❌ no scan has run yet");
  L.push(MAIL_NOTIFY_TELEGRAM ? "✅ MAIL_NOTIFY_TELEGRAM = true" : "❌ MAIL_NOTIFY_TELEGRAM = false");
  L.push(tgCall("sendMessage", { chat_id: CHAT_ID, text: "✅ UniHelp mail → Telegram check OK" }) ? "✅ Telegram accepted a test message" : "❌ Telegram REJECTED the test message (check BOT_TOKEN / CHAT_ID; see the log above)");
  let done = []; try { done = JSON.parse(props.getProperty("mail_tg_done") || "[]"); } catch (e) { } L.push("📨 mails already sent to Telegram: " + done.length);
  Logger.log(L.join("\n"));
}
