/* UniHelp v9 add-on (loads after attach.js):
 *  1) UniContext — turns ALL your app data into text the AI can read, sized to fit the free Gemini tier
 *  2) 💬 Quick Chat button + panel on every page (shares its history with AI Coach → Ask anything) */
(() => {
"use strict";
const VK = "uh_ai_view";
const view = () => Object.assign({ marks: true, wellbeing: true, contacts: false }, load(VK, {}) || {});

// ═════════ data sections ═════════
const clip = (v, n = 160) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const join = a => a.filter(Boolean).join(" | ");
const subj = c => c ? `${subjName(c)} [${c}]` : "";
const inSem = r => !currentSem() || !r.Semester || String(r.Semester).trim() === currentSem();
const taskLine = r => { const k = mainKey(r), now = new Date(), files = window.UniFiles ? UniFiles.filesFor(r.ID) : [];
  return join([`${r.Type || "Task"}: ${clip(r.Name, 100)}`, subj(r.Subject), k ? `${ymd(k.date)}${k.hasTime ? " " + k.time : ""} (${rel(dayDiff(now, k.date))})` : "no date", r.Status || "Pending",
    r.Priority && "priority " + r.Priority, r["Exam Type"], r.Location && "at " + clip(r.Location, 60), r.Note && "note: " + clip(r.Note), files.length && "files: " + files.slice(0, 4).map(f => clip(f.Document_Title, 40)).join(", ")]); };
const byDate = (a, b) => ((mainKey(a) || {}).date || 9e15) - ((mainKey(b) || {}).date || 9e15);
const tasks = () => rows("Main Table").filter(r => r.ID);
const dayLines = (off, n) => Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() + (i + off) * 864e5), it = agenda(d), h = holidaysOn(d, holidayMap());
  return `${ymd(d)} ${DAYS[d.getDay()]}${i + off === 0 ? " (TODAY)" : i + off === 1 ? " (TOMORROW)" : ""}${h.length ? " HOLIDAY " + h.join(", ") : ""}: ` +
    (it.map(a => `${a.noTime ? "all day" : hm(a.t) + (a.end ? "-" + a.end : "")} ${clip(a.title, 80)}${a.row && a.row.Location ? " @" + clip(a.row.Location, 40) : ""}`).join("; ") || "nothing"); });
const attLines = () => {
  const m = {};
  rows("Attendance").filter(r => r["Subject Code"] && inSem(r)).forEach(r => {
    const k = String(r["Subject Code"]).trim() + "|" + (/pract|lab/i.test(r.Type || "") ? "Practical" : "Lecture"), s = norm(r.Status), o = m[k] = m[k] || { p: 0, t: 0, c: 0 };
    if (s.includes("cancel")) return o.c++;
    o.t++; if ((s.includes("attend") && !s.includes("not")) || s.includes("present")) o.p++;
  });
  const line = (name, o) => { const pc = o.t ? o.p / o.t * 100 : 0;
    return `${name}: ${o.p}/${o.t} attended = ${o.t ? pc.toFixed(1) + "%" : "no data"}${o.t ? pc >= 80 ? `, can miss ${Math.max(0, Math.floor(o.p / .8 - o.t + 1e-9))} more and stay at 80%` : `, must attend ${Math.ceil((.8 * o.t - o.p) / .2 - 1e-9)} in a row to reach 80%` : ""}${o.c ? `, ${o.c} canceled` : ""}`; };
  const all = Object.values(m).reduce((a, o) => ({ p: a.p + o.p, t: a.t + o.t, c: a.c + o.c }), { p: 0, t: 0, c: 0 });
  return all.t || all.c ? [line("OVERALL", all), ...Object.entries(m).map(([k, o]) => { const [c, ty] = k.split("|"); return line(`${subj(c)} ${ty}`, o); })] : [];
};
const resultLines = () => {
  const sm = subjMap(), g = {}; let P = 0, C = 0;
  const list = rows("Results").filter(r => r["Result ID"]).map(r => {
    const cr = Number((sm[String(r["Subject Code"]).toUpperCase()] || {}).Credits) || 0, gp = Number(r["Grade Point"]) || 0, s = r.Semester || "?";
    if (cr) { g[s] = g[s] || [0, 0]; g[s][0] += gp * cr; g[s][1] += cr; P += gp * cr; C += cr; }
    return `${s}: ${subj(r["Subject Code"])} grade ${r.Grade} (${gp}), ${cr || "non-GPA"} credits`;
  });
  return list.length ? [`Cumulative GPA ${C ? (P / C).toFixed(2) : "?"} over ${C} credits`, ...Object.entries(g).map(([s, [p, c]]) => `${s} GPA ${(p / c).toFixed(2)}`), ...list] : [];
};
const focusLines = () => {
  const f = focusStats(), p = S.settings.pomo, since = ymd(new Date(Date.now() - 29 * 864e5)), by = {};
  const all = rows("Pomodoro").filter(r => norm(r.Type) === "focus");
  all.filter(r => String(r.Date).slice(0, 10) >= since).forEach(r => { const k = r.Subject ? subjName(r.Subject) : "General"; by[k] = (by[k] || 0) + (Number(r.Minutes) || 0); });
  return [`Today ${f.todayMin} min (${f.todaySessions}/${p.goal} sessions), last 7 days ${f.weekMin} min, streak ${f.streak} days, timer ${p.focus}/${p.short}/${p.long} min`,
    "Last 7 days: " + f.last7.map(x => `${DAYS[x.d.getDay()].slice(0, 3)} ${x.min}`).join(", "),
    "Last 30 days by subject: " + (Object.entries(by).map(([k, v]) => `${k} ${v} min`).join(", ") || "none"),
    ...all.slice(-12).reverse().map(r => join([`${r.Date} ${r["Start Time"] || ""}`, `${r.Minutes} min`, r["Task Name"], r.Subject]))];
};
const wellbeingLines = () => {
  const j = ((load("uh_fx", {}) || {}).journal || []).slice(0, 10);
  const sl = rows("Sleep").length ? rows("Sleep").map(r => ({ d: String(r.Date).slice(0, 10), h: r.Hours, q: r.Quality })) : ((load("uh_plus", {}) || {}).sleep || []);
  const ds = rows("Distraction").length ? rows("Distraction").map(r => r.Type) : [], n = {}; ds.slice(-200).forEach(t => n[t] = (n[t] || 0) + 1);
  return [...sl.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 14).map(x => `Sleep ${x.d}: ${x.h} h, quality ${x.q}/5`),
    Object.keys(n).length && "Distractions: " + Object.entries(n).map(([k, v]) => `${k} ${v}`).join(", "),
    ...j.map(x => `Study journal ${x.d}: ${x.m} min, focus ${x.rate}/5, ${clip(x.learned || x.goal)}`)].filter(Boolean);
};

// id, title, words that make it relevant (English, Sinhala, Singlish), builder
const SECTIONS = () => { const v = view(); return [
  ["agenda", "SCHEDULE, NEXT 8 DAYS", /today|tomorrow|week|schedule|free|class|lecture|plan|now|අද|හෙට|ada|heta|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i, () => dayLines(0, 8)],
  ["pending", "PENDING TASKS, EXAMS, DEADLINES (all)", /task|assign|exam|due|deadline|tutorial|quiz|present|report|lab|viva|pending|overdue|event|විභාග|vibaga/i, () => tasks().filter(r => !isDone(r.Status)).sort(byDate).map(taskLine)],
  ["timetable", "WEEKLY TIMETABLE (current semester)", /timetable|time table|class|lecture|practical|hall|room|where|when|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i,
    () => rows("Timetable").filter(r => r["Day of Week"] && inSem(r)).sort((a, b) => (DAYS.indexOf(a["Day of Week"]) - DAYS.indexOf(b["Day of Week"])) || String(a["Start Time"]).localeCompare(b["Start Time"]))
      .map(r => join([`${r["Day of Week"]} ${r["Start Time"]}-${r["End Time"] || ""}`, subj(r["Subject Code"]) || r["Subject Name"], r.Type || "Lecture", r.Location, (teacherById(r.Lecturer) || {}).Name]))],
  ["attendance", "ATTENDANCE (current semester, 80% rule)", /attend|skip|miss|absent|80|පැමිණ|bunk/i, attLines],
  v.marks && ["results", "RESULTS AND GPA", /result|grade|gpa|mark|credit|pass|fail|ප්‍රතිඵල/i, resultLines],
  ["subjects", "SUBJECTS", /subject|module|course|credit|code|semester/i, () => rows("Subject").filter(r => r.SubjectCode).map(r => join([r.SubjectCode, r.SubjectName, `${r.Credits} credits`, r.Semester]))],
  ["people", "LECTURERS", /lecturer|teacher|sir|madam|miss|dr\b|prof|contact|email|phone|call/i,
    () => rows("Teacher").filter(r => r.ID).map(r => join([r.Name, subj(r.Subject), v.contacts && r.Contact && "phone " + r.Contact, v.contacts && r.Email, !v.contacts && "(contact details are not shared with AI)"]))],
  ["materials", "STUDY MATERIALS (file names only, contents are not readable)", /material|file|pdf|doc|slide|paper|note|upload|sheet|reference/i,
    () => rows("Study_Materials").filter(r => r.Material_ID).sort((a, b) => String(b.Upload_Date).localeCompare(String(a.Upload_Date))).map(r => join([clip(r.Document_Title, 90), subj(r.Subject_Code) || "General", r.Category, r.Upload_Date]))],
  ["notes", "QUICK NOTES", /note|remind|memo/i, () => rows("Quick Note").filter(r => r.ID && !isDone(r.Status)).map(r => join([`${r.Date || ""} ${r.Time || ""}`.trim(), clip(r.Note), clip(r.other)]))],
  ["extra", "EXTRA LECTURES", /extra|resched|additional/i, () => rows("ExtraLec").filter(r => r.ID && String(r.Day) >= ymd(new Date(Date.now() - 7 * 864e5))).map(r => join([`${r.Day} ${r["Start Time"] || ""}-${r["End Time"] || ""}`, subj(r["Subject Code"]) || r["Subject Name"], clip(r.Location, 80)]))],
  ["semester", "SEMESTER PLAN AND HOLIDAYS", /semester|holiday|vacation|study leave|break|week|poya|නිවාඩු|nivadu/i,
    () => [...rows("Semester Plan").map(r => join(Object.entries(r).filter(([k, x]) => k !== "ID" && x !== "").map(([k, x]) => `${k}: ${x}`))),
      ...rows("Break Weeks").map(r => `Break ${r.From} to ${r.To}: ${r.Reason || ""}`), ...rows("AtSettings").map(r => `Semester start ${r["Semester Start Date"] || "?"}`),
      ...rows("Holidays").filter(r => String(r.Date) >= todayStr()).slice(0, 15).map(r => `Holiday ${String(r.Date).slice(0, 10)} ${r.Name}`)]],
  ["focus", "FOCUS / POMODORO", /focus|pomodoro|study(ing)? time|hours|streak|session|productiv/i, focusLines],
  v.wellbeing && ["wellbeing", "SLEEP, DISTRACTIONS, STUDY JOURNAL", /sleep|tired|distract|journal|stress|health|නින්ද|ninda/i, wellbeingLines],
  ["done", "FINISHED / CANCELED TASKS (newest first)", /done|finish|complete|history|past|last|previous|missed|cancel/i, () => tasks().filter(r => isDone(r.Status)).sort(byDate).reverse().map(taskLine)]
].filter(Boolean); };

// everything about a subject the question names
function subjectFocus(q) {
  const t = " " + norm(q) + " ";
  const hit = rows("Subject").filter(s => { const c = norm(s.SubjectCode), n = norm(s.SubjectName); if (!c) return false;
    const initials = n.split(" ").filter(w => w.length > 2 && w !== "and").map(w => w[0]).join("");
    return t.includes(" " + c + " ") || (n && t.includes(n)) || (initials.length > 2 && t.includes(" " + initials + " ")) || n.split(" ").some(w => w.length > 6 && !/(systems|engineering|programming|management|introduction|technology)/.test(w) && t.includes(w)); }).slice(0, 2);
  return hit.map(s => { const is = x => norm(x) === norm(s.SubjectCode);
    return [`EVERYTHING ABOUT ${s.SubjectName} [${s.SubjectCode}]`, [
      ...tasks().filter(r => is(r.Subject)).sort(byDate).reverse().slice(0, 30).map(taskLine),
      ...attLines().filter(l => l.includes(`[${s.SubjectCode}]`)),
      ...(view().marks ? resultLines().filter(l => l.includes(`[${s.SubjectCode}]`)) : []),
      ...rows("Study_Materials").filter(r => is(r.Subject_Code)).slice(0, 40).map(r => `Material: ${clip(r.Document_Title, 90)} (${r.Category || "Other"})`),
      ...rows("Teacher").filter(r => is(r.Subject)).map(r => `Lecturer: ${r.Name}`)]]; });
}

function ranked(q) {
  return SECTIONS().map(([id, title, re, fn], i) => { let l = []; try { l = fn(); } catch (e) { console.error(e); } return { id, title, l, hit: re.test(q || ""), i }; })
    .sort((a, b) => (b.hit - a.hit) || (a.i - b.i));
}
/** All data, most relevant first, never longer than `budget` characters (≈ budget/4 tokens). */
function build(q, budget = 24000) {
  const now = new Date(), pl = tasks().filter(r => !isDone(r.Status));
  let out = `Now: ${DAYS[now.getDay()]} ${ymd(now)} ${hm(now)}. Semester: ${currentSem() || "?"}${semWeek() ? ", week " + semWeek() : ""}.\n` +
    `Record counts: ${pl.length} pending tasks, ${tasks().length - pl.length} finished, ${rows("Study_Materials").length} materials, ${rows("Attendance").length} attendance records.`;
  const add = (title, l, cap) => {
    const room = Math.min(cap, budget - out.length - title.length - 90); if (room < 120) return;
    let s = "", n = 0; for (const x of l) { if (s.length + x.length + 1 > room) break; s += x + "\n"; n++; }
    out += `\n\n## ${title}\n${s || (l.length ? "" : "(nothing recorded)")}${n < l.length ? `(+${l.length - n} more rows not sent — the student can ask about them specifically)` : ""}`.trimEnd();
  };
  subjectFocus(q).forEach(([t, l]) => add(t, l, budget * .35));
  const R = ranked(q);
  R.filter(s => s.hit).forEach(s => add(s.title, s.l, budget * .45));
  R.filter(s => !s.hit).forEach(s => add(s.title, s.l, Math.max(700, budget * .1)));
  return out.slice(0, budget);
}
/** Answer straight from the app data (no AI, no quota, works offline). */
function local(q) {
  const sf = subjectFocus(q), R = ranked(q), pick = sf.length ? sf.map(([title, l]) => ({ title, l })) : R.filter(s => s.hit).slice(0, 2);
  if (!pick.length) return "I couldn't match that to a part of your data. Try: *today*, *deadlines*, *attendance*, *GPA*, *timetable*, or a subject name.";
  return pick.map(s => `### ${s.title.replace(/\s*\(.*\)$/, "")}\n${s.l.slice(0, 12).map(x => "- " + x.replace(/ \| /g, " · ")).join("\n") || "- Nothing recorded"}${s.l.length > 12 ? `\n- …and ${s.l.length - 12} more` : ""}`).join("\n");
}
const matches = q => subjectFocus(q).length > 0 || ranked(q).some(s => s.hit);
window.UniContext = { build, local, matches };

// ═════════ 💬 quick chat ═════════
const AI = window.UniAI;
if (!AI) return;
const CHIPS = { home: ["What should I do today?", "Any clashes or busy days this week?"], tasks: ["Which task should I do first?", "What is overdue?"], schedule: ["What classes do I have tomorrow?", "When am I free this week?"],
  focus: ["How much did I study this week?", "Plan 3 Pomodoros for me"], attendance: ["Which lectures can I skip?", "Where is my attendance low?"], results: ["What is my GPA?", "Which grades pulled my GPA down?"],
  materials: ["What materials do I have per subject?", "Which subjects have no past papers?"], people: ["Who teaches each subject?"], notes: ["What are my pending notes?"] };

document.body.insertAdjacentHTML("beforeend", `<button id="qcfab" type="button" aria-label="Ask AI" title="Ask AI (Ctrl+K)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg><span>Ask AI</span></button>
<section id="qc" role="dialog" aria-label="Quick chat" hidden>
  <header><div class="sp"><b>UniHelp Assistant</b><div class="tiny" id="qcsub"></div></div>
    <button type="button" class="btn sm" id="qcgear" title="What the AI can see">⚙</button><button type="button" class="btn sm" id="qcnew" title="New chat">New</button><button type="button" class="btn sm" id="qcx" title="Close (Esc)">✕</button></header>
  <div id="qcset" hidden></div><div id="qclog" aria-live="polite"></div><div id="qcchips"></div>
  <footer><textarea id="qcin" rows="1" placeholder="Ask anything…"></textarea><button type="button" class="btn pri" id="qcsend">Send</button></footer>
</section>`);
const panel = $("#qc"), log = $("#qclog"), input = $("#qcin");
const bubble = m => `<div class="bub ${m.role === "user" ? "me" : "ai"}">${m.role === "user" ? esc(m.text).replace(/\n/g, "<br>") : AI.md(m.text)}${m.local ? `<div class="tiny">Direct from your app data${m.why ? " — " + esc(m.why) : ""}</div>` : ""}</div>`;
function draw() {
  if (panel.hidden) return;
  const A = AI.A, c = AI.cfg();
  $("#qcsub").textContent = c.key ? (navigator.onLine ? "Connected to your UniHelp data" : "Offline — answers come from your data") : "No AI key — answers come from your data";
  log.innerHTML = A.chat.map(bubble).join("") + (A.chatBusy ? `<div class="bub ai" id="qclive">${A.live ? AI.md(A.live) : "Thinking…"}</div>` : "") ||
    `<div class="qc-empty">Ask anything about your own timetable, tasks, exams, attendance, results, materials and focus history, or any study question.${c.key ? "" : `<br><a href="#coach">Add your free Gemini key in AI Coach →</a>`}</div>`;
  $("#qcchips").innerHTML = (CHIPS[route()] || CHIPS.home).map(x => `<button type="button" class="chip">${esc(x)}</button>`).join("");
  $$("#qcchips .chip").forEach(b => b.onclick = () => send(b.textContent));
  $("#qcsend").textContent = A.chatBusy ? "Stop" : "Send";
  log.scrollTop = log.scrollHeight;
}
function send(text) { if (AI.A.loading || !text.trim()) return; input.value = ""; input.style.height = ""; AI.ask(text); }
function open(on = panel.hidden) {
  panel.hidden = !on; document.body.classList.toggle("qc-open", on);
  if (on) { draw(); if (matchMedia("(pointer:fine)").matches) input.focus(); }
}
function settings() {
  const s = $("#qcset"), v = view(); s.hidden = !s.hidden; if (s.hidden) return;
  const row = (k, l) => `<label><input type="checkbox" data-v="${k}" ${v[k] ? "checked" : ""}> ${l}</label>`;
  s.innerHTML = `<div class="tiny">Sent to Google with your question. Free-tier content may be used by Google to improve its products. Your API keys, PIN and Sheet address are never sent.</div>
    ${row("marks", "Results and GPA")}${row("wellbeing", "Sleep, distractions, study journal")}${row("contacts", "Lecturer phone numbers and emails")}`;
  $$("[data-v]", s).forEach(i => i.onchange = () => { const x = view(); x[i.dataset.v] = i.checked; save(VK, x); });
}
$("#qcfab").onclick = () => open();
$("#qcx").onclick = () => open(false);
$("#qcgear").onclick = settings;
$("#qcnew").onclick = () => { if (AI.A.chatBusy) AI.stop(); AI.clear(); };
$("#qcsend").onclick = () => AI.A.chatBusy ? AI.stop() : send(input.value);
input.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } };
input.oninput = () => { input.style.height = "auto"; input.style.height = Math.min(120, input.scrollHeight) + "px"; };
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
  else if (e.key === "Escape" && !panel.hidden && !$("#modal").classList.contains("on")) open(false);
});
window.addEventListener("hashchange", () => { if (matchMedia("(max-width:700px)").matches) open(false); else draw(); });
window.UniChat = { draw, open, live: t => { const el = $("#qclive"); if (el) { el.innerHTML = AI.md(t); log.scrollTop = log.scrollHeight; } } };
})();
