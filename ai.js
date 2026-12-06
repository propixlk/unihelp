/* UniHelp add-on (loads after pip.js): 🤖 AI Coach — messages shown inside the app (not Telegram).
 * Uses Google Gemini free tier with YOUR OWN key (stored only on this device).
 * No key / offline → built-in "smart offline" messages made from your own data (100% free, no internet). */
(() => {
"use strict";
const AK = { cfg: "uh_ai", hist: "uh_ai_hist", daily: "uh_ai_daily" };
const API = "https://generativelanguage.googleapis.com/v1beta/models";
const cfg = () => Object.assign({ key: "", model: "", autoModel: "", lang: "en", name: "Lahiru" }, load(AK.cfg, {}));
(() => { const c = load(AK.cfg, null); if (c && !c.v) { c.autoModel = c.model || ""; c.model = ""; c.v = 2; save(AK.cfg, c); } })();   // v6.4.1 saved the auto-picked model as if you chose it
const setCfg = o => save(AK.cfg, Object.assign(cfg(), o));
const saveChat = () => save("uh_aichat", A.chat.slice(-40).map(m => ({ role: m.role, text: m.text })));
const A = { mode: "tomorrow", out: null, off: false, loading: false, err: "", think: "", ask: "", chat: (load("uh_aichat", []) || []).filter(m => m && m.text).slice(-40), breath: null, dailyTried: "" };

const MODES = [
  ["tomorrow", "🌙", "Tomorrow plan"], ["today", "☀️", "Plan my day"], ["relax", "🧘", "Mind relax"], ["think", "💭", "Think it through"],
  ["exam", "📝", "Exam prep"], ["week", "📊", "Weekly review"], ["motivate", "💪", "Motivation"], ["ask", "💬", "Ask anything"]];
const MLAB = Object.fromEntries(MODES.map(([k, e, l]) => [k, e + " " + l]));

// ───────── your data → short text the AI can read ─────────
function ctx() {
  const now = new Date(), tmrD = new Date(now.getTime() + 864e5);
  const KIND = { exam: "EXAM", task: "task/deadline", lec: "class", extra: "extra class", note: "note" };
  const fa = a => `${a.noTime ? "All day" : fmtT(hm(a.t)) + (a.end ? "–" + fmtT(a.end) : "")} · ${a.title} [${KIND[a.kind] || a.kind}]${a.meta ? " (" + a.meta + ")" : ""}`;
  const today = agenda(now).filter(a => a.noTime || a.t > now - 10 * 60000), tmr = agenda(tmrD);
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status)).map(r => ({ r, k: mainKey(r) })).filter(x => x.k).sort((a, b) => a.k.date - b.k.date);
  const ln = ({ r, k }) => `${r.Type || "Task"}: ${r.Name}${r.Subject ? " — " + subjName(r.Subject) : ""} · ${fmtD(k.date)}${k.hasTime ? " " + fmtT(k.time) : ""} (${rel(dayDiff(now, k.date))})${r.Priority ? " · priority " + r.Priority : ""}`;
  const dd = x => dayDiff(now, x.k.date);
  const exams = pend.filter(x => isExamType(x.r.Type) && dd(x) >= 0 && dd(x) <= 30);
  const due = pend.filter(x => !isExamType(x.r.Type) && dd(x) >= 0 && dd(x) <= 10);
  const over = pend.filter(x => dd(x) < 0 && dd(x) >= -45);
  const fs = focusStats(), p = S.settings.pomo;
  const att = attendanceStats(currentSem()), low = Object.entries(att).filter(([, v]) => v.pct !== null && v.pct < 80);
  let hol = []; try { hol = holidaysOn(tmrD, holidayMap()); } catch { }
  const L = [
    `Now: ${fmtD(now)} ${fmtT(hm(now))}. Semester: ${currentSem() || "?"}${semWeek() ? ", week " + semWeek() : ""}.`,
    `REST OF TODAY:\n${today.map(fa).join("\n") || "nothing"}`,
    `TOMORROW (${fmtD(tmrD)})${hol.length ? " — public holiday: " + hol.join(", ") : ""}:\n${tmr.map(fa).join("\n") || "nothing scheduled"}`,
    `EXAMS (next 30 days):\n${exams.slice(0, 8).map(ln).join("\n") || "none"}`,
    `DUE (next 10 days):\n${due.slice(0, 12).map(ln).join("\n") || "none"}`,
    `OVERDUE (still pending):\n${over.slice(0, 8).map(ln).join("\n") || "none"}`,
    `FOCUS: today ${fs.todayMin} min, ${fs.todaySessions}/${p.goal} sessions · streak ${fs.streak} days · last 7 days ${fs.weekMin} min · Pomodoro ${p.focus}/${p.short}/${p.long} min` +
      (Object.keys(fs.bySubj).length ? ` · this week by subject: ${Object.entries(fs.bySubj).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}m`).join(", ")}` : ""),
    `ATTENDANCE below 80%: ${low.map(([c, v]) => `${subjName(c)} ${v.pct.toFixed(0)}%`).join(", ") || "none"}`,
    `Pending tasks total: ${pend.length}.`];
  return L.join("\n\n").slice(0, 7000);
}

// ───────── FULL DATA ACCESS: the AI can read every part of the app (picked by what you ask, kept small for the free tier) ─────────
const UP = () => window.UniPlus || {};
const DORD = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
const dstr = v => { const d = parseD(v); return d ? fmtD(d) : ""; };
const SECTIONS = {
  subjects: () => { const tm = {}; rows("Teacher").forEach(t => { if (t.Subject) { const k = String(t.Subject).trim().toUpperCase(); (tm[k] = tm[k] || []).push(`${t.Name}${t.Contact ? " (" + t.Contact + ")" : ""}${t.Email ? " <" + t.Email + ">" : ""}`); } });
    return "SUBJECTS & LECTURERS:\n" + (rows("Subject").filter(r => r.SubjectCode).map(r => { const k = String(r.SubjectCode).trim().toUpperCase(); return `${r.SubjectCode} — ${r.SubjectName} · ${r.Credits ? r.Credits + " credits" : "non-GPA"} · year ${r.Year || "?"} sem ${r.Semester || "?"}${tm[k] ? " · lecturers: " + tm[k].join("; ") : ""}`; }).slice(0, 60).join("\n") || "none"); },
  timetable: () => { const tt = rows("Timetable").filter(r => !r.Semester || String(r.Semester).trim() === currentSem()).sort((a, b) => (DORD[a["Day of Week"]] || 9) - (DORD[b["Day of Week"]] || 9) || String(a["Start Time"]).localeCompare(String(b["Start Time"])));
    const ex = rows("ExtraLec").map(r => ({ r, d: parseD(r.Day) })).filter(x => x.d && dayDiff(new Date(), x.d) >= 0).sort((a, b) => a.d - b.d).slice(0, 12);
    return "WEEKLY TIMETABLE" + (UP().phaseNow ? " (" + UP().phaseNow() + ")" : "") + ":\n" + (tt.map(r => `${r["Day of Week"]} ${fmtT(r["Start Time"])}–${fmtT(r["End Time"])} ${r["Subject Code"]} ${subjName(r["Subject Code"])} [${r.Type || "Lecture"}]${r.Location ? " @" + r.Location : ""}`).join("\n") || "the weekly timetable sheet is empty (only extra lectures / tasks are recorded)")
      + "\nUPCOMING EXTRA LECTURES:\n" + (ex.map(({ r, d }) => `${fmtD(d)} ${fmtT(r["Start Time"])} ${r["Subject Code"]} ${subjName(r["Subject Code"])}${r.Location ? " @" + r.Location : ""}`).join("\n") || "none"); },
  results: () => { let pts = 0, cr = 0; const sm = {}; rows("Subject").forEach(r => { sm[String(r.SubjectCode).trim().toUpperCase()] = Number(r.Credits) || 0; });
    const L = rows("Results").filter(r => r["Subject Code"]).map(r => { const c = sm[String(r["Subject Code"]).trim().toUpperCase()] || 0, gp = Number(r["Grade Point"]) || 0; if (c > 0) { pts += gp * c; cr += c; } return `${r["Subject Code"]} ${r["Subject Name"] || subjName(r["Subject Code"])}: grade ${r.Grade} (GP ${gp})${c ? "" : " non-GPA"}${r.Semester ? " · " + r.Semester : ""}`; });
    return `RESULTS (GPA ${cr ? (pts / cr).toFixed(2) : "n/a"} over ${cr} credits):\n` + (L.join("\n") || "no results entered yet"); },
  attendance: () => { const at = attendanceStats(currentSem()), L = Object.entries(at).filter(([, v]) => v.total).map(([c, v]) => `${subjName(c)}: ${v.present}/${v.total} = ${v.pct.toFixed(0)}%`);
    return "ATTENDANCE (current semester, target 80%):\n" + (L.join("\n") || "no records") + (UP().attText ? "\n" + UP().attText() : ""); },
  tasks: () => { const now = new Date(), all = rows("Main Table").filter(r => r.ID), pend = all.filter(r => !isDone(r.Status)).map(r => ({ r, k: mainKey(r) })).sort((a, b) => (a.k ? a.k.date : 9e15) - (b.k ? b.k.date : 9e15));
    const line = ({ r, k }) => `${r.Type || "Task"}: ${r.Name}${r.Subject ? " — " + subjName(r.Subject) : ""} · ${k ? fmtD(k.date) + " (" + rel(dayDiff(now, k.date)) + ")" : "no date"}${r.Priority ? " · " + r.Priority : ""}${r.Location ? " @" + r.Location : ""}${r.Note ? " · note: " + String(r.Note).slice(0, 80) : ""}`;
    const done = all.filter(r => isDone(r.Status)).slice(-12).map(r => `${r.Type}: ${r.Name} [${r.Status}]`);
    return `ALL PENDING TASKS (${pend.length}):\n` + (pend.slice(0, 60).map(line).join("\n") || "none") + `\nRECENTLY FINISHED/CLOSED (${all.length - pend.length} total):\n` + (done.join("\n") || "none"); },
  materials: () => { const m = rows("Study_Materials").filter(r => r.Material_ID), by = {}; m.forEach(r => { const k = r.Subject_Code || "General"; (by[k] = by[k] || []).push(`${r.Document_Title} [${r.Category || "file"}]${r.Task ? " (from task: " + r.Task + ")" : ""}`); });
    return `STUDY MATERIALS (${m.length}) — I can see titles/categories/links only, NOT the text inside files:\n` + (Object.entries(by).slice(0, 25).map(([k, v]) => `${k} ${subjName(k) !== k ? subjName(k) : ""}: ${v.slice(0, 12).join("; ")}`).join("\n") || "none uploaded yet"); },
  notes: () => "QUICK NOTES (pending):\n" + (rows("Quick Note").filter(r => r.ID && !isDone(r.Status)).slice(-25).map(r => `${dstr(r.Date)} ${r.Time ? fmtT(r.Time) : ""} ${r.Note}${r.other ? " — " + String(r.other).slice(0, 60) : ""}`).join("\n") || "none"),
  focus: () => { const pm = rows("Pomodoro").filter(r => norm(r.Type) === "focus"), byD = {}, byS = {}; pm.forEach(r => { const d = String(r.Date).slice(0, 10), m = Number(r.Minutes) || 0; byD[d] = (byD[d] || 0) + m; const k = r.Subject || r["Task Name"] || "General"; byS[k] = (byS[k] || 0) + m; });
    const days = Object.keys(byD).sort().slice(-14).map(d => `${d}: ${byD[d]}m`).join(", ");
    return "FOCUS HISTORY (last 14 active days): " + (days || "none") + "\nBy subject/task (all time): " + (Object.entries(byS).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}m`).join(", ") || "none") + (UP().focusText ? "\n" + UP().focusText() : ""); },
  sleep: () => UP().sleepText ? UP().sleepText() : "SLEEP: not available",
  plan: () => { const hol = []; try { const hm0 = holidayMap(); for (let i = 0; i < 60; i++) { const d = new Date(Date.now() + i * 864e5), h = holidaysOn(d, hm0); if (h.length) hol.push(`${fmtD(d)} ${h.join(", ")}`); } } catch { }
    return "SEMESTER CALENDAR:\n" + (UP().planText ? UP().planText() : "not set") + "\nPUBLIC HOLIDAYS (next 60 days): " + (hol.join("; ") || "none"); },
  stress: () => UP().stressText ? UP().stressText() : "", capacity: () => UP().capText ? UP().capText() : "", now: () => UP().nowText ? UP().nowText() : ""
};
const SECTION_KEYS = [
  ["results", /result|grade|gpa|marks?\b|credits?|pass(ed)?\b|ප්‍රතිඵල/i], ["materials", /material|pdf|files?\b|slides?|papers?|documents?|attach|upload|reference|past paper|answers?\b|ගොනු/i],
  ["notes", /\bnotes?\b|reminder|memo/i], ["sleep", /sleep|bed ?time|nap|tired|insomnia|wake|නින්ද/i], ["focus", /distract|phone|pomodoro|focus|streak|study hours|concentrat|garden|productiv/i],
  ["subjects", /teacher|lecturer|\bsir\b|madam|\bmiss\b|contact|email|subject|module|course|credit|code|ගුරු|විෂය/i], ["timetable", /timetable|schedule|lectures?|class(es)?\b|practicals?|\blab\b|monday|tuesday|wednesday|thursday|friday|saturday|sunday|කාලසටහන/i],
  ["attendance", /attend|skip|absent|bunk|present|\b80\b|පැමිණී/i], ["plan", /semester|study leave|vacation|holiday|break|phase|calendar|week \d|lecture weeks?|exam period|නිවාඩු/i],
  ["tasks", /task|assignment|deadline|\bdue\b|pending|done|complete|overdue|quiz|exam|tutorial|report|presentation|workshop|to-?do|submit/i], ["stress", /stress|workload|overload|busy|clash|overwhelm|pressure/i],
  ["capacity", /capacity|how many hours|study time|free time|can i study|hours (do|can)/i], ["now", /what should i|study now|next task|start now|prioriti|what next|recommend/i]];
const OVERVIEW = /everything|overview|summary|summari[sz]e|status|how am i|how('s| is) (it|my)|all my|full|report/i;
function extraCtx(q) {
  q = String(q || ""); const want = new Set(SECTION_KEYS.filter(([, re]) => re.test(q)).map(([k]) => k));
  if (!want.size || OVERVIEW.test(q)) ["subjects", "attendance", "plan", "tasks", "results"].forEach(k => want.add(k));
  if (want.has("timetable") || want.has("attendance")) want.add("plan");
  const main = rows("Main Table").filter(r => r.ID);
  let out = `\n\nDATA CATALOG: ${main.length} tasks/exams (${main.filter(r => !isDone(r.Status)).length} pending), ${rows("Attendance").length} attendance records, ${rows("Results").length} results, ${rows("Subject").length} subjects, ${rows("Teacher").length} lecturers, ${rows("Study_Materials").length} study materials, ${rows("Quick Note").length} notes, ${rows("Pomodoro").length} focus sessions, ${rows("Timetable").length} weekly timetable rows, ${rows("ExtraLec").length} extra lectures. Sections included below for this question: ${[...want].join(", ")}.`;
  for (const k of want) { let t = ""; try { t = SECTIONS[k]() || ""; } catch (e) { t = k.toUpperCase() + ": (could not be read)"; } if (t) out += "\n\n" + t.slice(0, 6500); }
  return out.slice(0, 26000);
}

// ───────── Gemini (free tier) ─────────
const LANG = {
  en: "Reply in simple English.",
  si: "Reply in Sinhala (සිංහල අකුරෙන්), simple everyday Sinhala. Keep subject names, codes and times in English.",
  mix: "Reply in Singlish: casual Sinhala written in English letters mixed with English (like Sri Lankan students chat)."
};
function sys(q = "") {
  const c = cfg();
  return `You are "UniHelp Coach", a warm, practical study coach inside a university planner app for ${c.name || "the student"}, a university student in Sri Lanka.
You are CONNECTED to the student's UniHelp app and can READ their data — it is in STUDENT DATA below (tasks, exams, timetable, attendance, results, subjects, lecturers, study materials, notes, focus, sleep, semester calendar, holidays). NEVER say you "don't have access" to any of that: look in STUDENT DATA and answer from it. Do not invent classes, tasks, exams, marks or dates. Be specific (use times and names from the data), short and kind.
If something is genuinely not in the data, say exactly what is missing and which screen to add it on (Home, Tasks, Schedule, Focus, Planner, Semester, Sleep, Analytics, Attendance, Results, Materials, Notes, People, Settings).
Be honest about real limits: you can only READ (you cannot add or change anything — tell the student which button to press); you can see study-material titles/categories/links but NOT the text inside files unless the student attaches the file in the chat; you cannot browse the internet; for general knowledge questions answer normally.
Format with short headings and bullet points. No long intros. Use a few emojis, not many.
The student uses the Pomodoro method (focus/short/long minutes are in the data).
For stress: be gentle, never diagnose. If the student mentions self-harm or feeling unsafe, kindly encourage calling 1926 (Sri Lanka National Mental Health Helpline, free, 24h) or talking to someone they trust.
${LANG[c.lang] || LANG.en}

STUDENT DATA:
${ctx()}${extraCtx(q)}`;
}
function sysRelax() {
  const c = cfg();
  return `You are a gentle mindfulness guide inside a study planner app for ${c.name || "a student"}, a university student. Be warm, calm and brief. Plain text with short bullet points, no medical advice. ${LANG[c.lang] || LANG.en}`;
}
const PROMPT = {
  tomorrow: () => "Make my plan for TOMORROW. Give: 1) the one top priority, 2) a time-blocked schedule around my classes (include Pomodoro sessions for specific tasks/exam prep, meals and a break), 3) what to prepare tonight, 4) one short motivating line. Max ~220 words.",
  today: () => "Plan the REST OF TODAY from the current time. Give a time-blocked plan around what is left today, which tasks to do first with Pomodoro counts, and when to stop and rest. Max ~200 words.",
  relax: () => "Give me a short, calming study-break moment: 1) a 1-minute guided breathing or grounding exercise, step by step, 2) a kind, reassuring message about studying, 3) one tiny self-care action to do right now. About 120 words.",
  think: t => t ? `Here is what is on my mind:\n"""${t.slice(0, 2000)}"""\nHelp me think it through: briefly reflect what you hear, ask 2 good questions, then suggest 2–3 small next steps. ~180 words.`
    : "Give me 3 short reflective journaling questions for today based on my situation, plus one small insight about how my week is going. ~120 words.",
  exam: () => "Make a day-by-day study plan from today until my next exam(s), with Pomodoro counts per day, a revision day before each exam, and 4 study techniques that suit these subjects. If there are no exams, plan the most urgent deadlines instead. Max ~250 words.",
  week: () => "Review my last 7 days: focus minutes and streak, attendance, pending and overdue work. Give 3 wins, 2 things to improve, and 1 clear goal for next week. ~180 words.",
  motivate: () => "Write a short, original motivational message (~60 words) that fits my current situation. Do not use famous quotes.",
  daily: () => "Write today's short message for my home screen (max 60 words): a greeting, the one thing to focus on today, and one encouraging line. No headings."
};

// thinking OFF/low: "thinking" models spent the whole token budget thinking → empty answer → offline message
function thinkCfg(m) {
  if (/2\.5-flash/i.test(m)) return { thinkingBudget: 0 };
  if (/gemini-3/i.test(m)) return { thinkingLevel: "low" };
  return null;
}
// streaming call: text appears word by word, can be stopped
async function call(model, key, body, signal, onText) {
  const r = await fetch(`${API}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!r.ok) { let j = {}; try { j = await r.json(); } catch { } if (Array.isArray(j)) j = j[0] || {}; return { ok: false, status: r.status, msg: (j.error && j.error.message) || r.statusText || "" }; }
  let text = "", finish = "", block = "", buf = "";
  const handle = line => {
    line = line.trim(); if (!line.startsWith("data:")) return null;
    let j; try { j = JSON.parse(line.slice(5)); } catch { return null; }
    if (j.error) return { ok: false, status: j.error.code || 500, msg: j.error.message || "AI error" };
    const cd = (j.candidates || [])[0];
    if (cd) { const t = ((cd.content && cd.content.parts) || []).filter(p => !p.thought).map(p => p.text || "").join(""); if (t) { text += t; if (onText) onText(text); } if (cd.finishReason) finish = cd.finishReason; }
    if (j.promptFeedback && j.promptFeedback.blockReason) block = j.promptFeedback.blockReason;
    return null;
  };
  if (r.body && r.body.getReader) {
    const rd = r.body.getReader(), dec = new TextDecoder();
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf("\n")) >= 0) { const e = handle(buf.slice(0, i)); buf = buf.slice(i + 1); if (e) return e; }
    }
  } else buf = await r.text();
  for (const l of buf.split("\n")) { const e = handle(l); if (e) return e; }
  if (!text.trim()) return { ok: false, status: 0, msg: block ? `The AI declined this request (${block})` : finish === "MAX_TOKENS" ? "The answer was cut off (token limit) — try again"
    : /SAFETY|PROHIBITED|BLOCK/.test(finish) ? "Blocked by Google's safety filter — try different words" : "Empty answer from the AI — try again" + (finish ? ` (${finish})` : "") };
  return { ok: true, text: text.trim() + (finish === "MAX_TOKENS" ? "\n\n_(answer cut short)_" : "") };
}
async function modelList(key) {
  const k = "uh_ai_models", c = load(k, null);
  if (c && c.key === key.slice(-6) && Date.now() - c.ts < 432e5 && c.list.length) return c.list;
  const r = await fetch(`${API}?pageSize=200&key=${encodeURIComponent(key)}`); const j = await r.json();
  if (!r.ok) throw new Error(apiErr(r.status, j));
  const ver = n => parseFloat((n.match(/(\d+(\.\d+)?)/) || [0, 0])[1]);
  const list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent")).map(m => m.name.replace(/^models\//, ""))
    .filter(n => /^gemini-.*flash/i.test(n) && !/image|tts|audio|live|embed|vision|thinking|native/i.test(n))
    .sort((a, b) => (/preview|exp/i.test(a) - /preview|exp/i.test(b)) || (/lite/i.test(a) - /lite/i.test(b)) || ver(b) - ver(a));
  if (!list.length) throw new Error("No free Gemini model found for this key");
  save(k, { key: key.slice(-6), ts: Date.now(), list }); return list;
}
function apiErr(status, j) {
  const m = (j && j.error && j.error.message) || "";
  if (status === 429) return "Free limit reached for now — wait a minute (or until tomorrow) and try again";
  if (status === 400 && /API key|API_KEY/i.test(m)) return "The API key is not valid — copy it again from Google AI Studio";
  if (status === 403) return "This key has no access (" + (m || "permission denied") + ")";
  if (status === 503) return "Google's AI is busy right now — try again in a minute";
  return m || "AI error " + status;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function gemini(prompt, system, history = [], opt = {}) {
  const c = cfg(); if (!c.key) throw new Error("OFFLINE");
  const ctl = new AbortController(), outer = opt.signal; let timedOut = false;
  if (outer) { if (outer.aborted) ctl.abort(); else outer.addEventListener("abort", () => ctl.abort(), { once: true }); }
  const to = setTimeout(() => { timedOut = true; ctl.abort(); }, opt.timeout || 60000);
  const make = (m, think) => { const gc = { temperature: 0.8, maxOutputTokens: 4096 }, tc = think && thinkCfg(m); if (tc) gc.thinkingConfig = tc;
    return { systemInstruction: { parts: [{ text: system }] }, contents: [...history, { role: "user", parts: [...(opt.files || []).map(f => ({ inlineData: { mimeType: f.mime, data: f.data } })), { text: prompt }] }], generationConfig: gc,
      safetySettings: ["HARASSMENT", "HATE_SPEECH", "SEXUALLY_EXPLICIT", "DANGEROUS_CONTENT"].map(c => ({ category: "HARM_CATEGORY_" + c, threshold: "BLOCK_ONLY_HIGH" })) }; };
  let model = c.model || c.autoModel || "gemini-2.5-flash", think = true, last = "";
  const tried = new Set(), busyMsg = [];
  const nextModel = async () => { tried.add(model); let list = []; try { list = await modelList(c.key); } catch { } list = [...list, "gemini-2.5-flash", "gemini-2.5-flash-lite"];
    return tried.size < 6 ? list.find(m => !tried.has(m)) : null; };
  try {
    for (;;) {
      let res;
      try { res = await call(model, c.key, make(model, think), ctl.signal, opt.onText); }
      catch (e) {
        if (outer && outer.aborted) throw new Error("STOPPED");
        if (timedOut) throw new Error("The AI took too long (over 60 s) — try again");
        throw new Error("Could not reach Google AI — check your internet (" + (e.message || e) + ")");
      }
      A.model = model;
      if (res.ok) { if (!c.model && model !== c.autoModel) setCfg({ autoModel: model }); return res.text; }
      const m = res.msg || "", st = res.status;
      if (think && st === 400 && /thinking/i.test(m)) { think = false; continue; }          // model doesn't accept the thinking setting
      const busy = st === 503 || st === 500 || st === 502 || st === 429 || st === 404 || (st === 400 && /model/i.test(m));
      if (busy) {
        busyMsg.push(`${model}: ${st}`); last = st === 429 ? apiErr(429) : st === 404 || st === 400 ? "Model not available" : apiErr(503);
        const n = await nextModel();
        if (n) { if (opt.onSwitch) opt.onSwitch(n); model = n; think = true; await sleep(400); continue; }
        throw new Error((st === 429 ? "Free limit reached on all models — try again later (limits reset daily)" : "All free Gemini models are busy right now — try again in a few minutes") + ` [${busyMsg.join(", ")}]`);
      }
      throw new Error(st ? apiErr(st, { error: { message: m } }) : m);
    }
  } finally { clearTimeout(to); }
}

// ───────── smart offline messages (no key / no internet) ─────────
const pickDay = (arr, salt = 0) => arr[(Math.floor((Date.now() + 19800000) / 864e5) + salt) % arr.length];
const pickRnd = arr => arr[Math.floor(Math.random() * arr.length)];
const RELAX = [
  "You don't have to finish everything today. One step at a time is still moving forward.",
  "Your worth is not your to-do list. Rest is part of studying, not the opposite of it.",
  "Breathe. The plan will still be there in five minutes — and you'll be clearer for it.",
  "Small progress every day beats a perfect plan you never start.",
  "It's okay to feel tired. Drink some water, stretch, and come back gently.",
  "You've handled hard weeks before. You can handle this one too — slowly."];
const CARE = ["Drink a full glass of water 💧", "Stand up and stretch your shoulders for 30 seconds", "Look out a window at something far away for 20 seconds",
  "Put your phone face-down for the next 10 minutes", "Wash your face with cool water", "Step outside for 2 minutes of fresh air"];
const THINK = ["What is one thing that went well today, and why?", "What is worrying you most right now — and what small part of it can you control?",
  "Which task have you been avoiding? What is the very first 5-minute step?", "When did you feel most focused this week? What helped?",
  "What would make tomorrow 10% better than today?", "Who could help you with something you're stuck on?", "What can you say no to this week to protect your time?",
  "If a friend had your schedule, what advice would you give them?", "What did you learn this week that you didn't know before?", "What are you proud of, even if it's small?"];
const MOTIV = ["Every Pomodoro you finish is a brick in the future you're building. Lay one more today. 🍅",
  "You don't need motivation to start — starting creates motivation. Press ▶ for just one session.",
  "Exams test what you practised, not how stressed you were. Practise a little now.",
  "Consistency beats intensity. 25 focused minutes today is better than a perfect plan tomorrow.",
  "Future you is counting on present you. Make them proud with one small step.",
  "Hard subjects become easy subjects one session at a time. Keep going. 💪"];

function offline(mode, extra) {
  const now = new Date(), tmrD = new Date(now.getTime() + 864e5), p = S.settings.pomo, fs = focusStats(), name = cfg().name;
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status)).map(r => ({ r, k: mainKey(r) })).filter(x => x.k).sort((a, b) => a.k.date - b.k.date);
  const fut = pend.filter(x => dayDiff(now, x.k.date) >= 0), over = pend.filter(x => dayDiff(now, x.k.date) < 0 && dayDiff(now, x.k.date) >= -45);
  const exam = fut.find(x => isExamType(x.r.Type));
  const it = a => `- **${a.noTime ? "All day" : fmtT(hm(a.t))}** ${a.title}${a.meta ? " — " + a.meta : ""}`;
  const tk = x => `- ${typeEmoji(x.r.Type)} ${x.r.Name}${x.r.Subject ? " (" + subjName(x.r.Subject) + ")" : ""} — ${rel(dayDiff(now, x.k.date))}`;
  const top = exam && dayDiff(now, exam.k.date) <= 7 ? exam : fut[0] || over[0];
  if (mode === "tomorrow" || mode === "today") {
    const day = mode === "today" ? now : tmrD, list = agenda(day).filter(a => mode !== "today" || a.noTime || a.t > now);
    const soon = fut.filter(x => dayDiff(day, x.k.date) <= 3).slice(0, 5);
    return `## ${mode === "today" ? "☀️ Rest of today" : "🌙 Tomorrow — " + fmtD(tmrD)}\n` +
      `### ⭐ Top priority\n- ${top ? `${top.r.Name} (${rel(dayDiff(now, top.k.date))})` : "Nothing urgent — review this week's notes"}\n` +
      `### 🕐 Schedule\n${list.map(it).join("\n") || "- No classes — a great day for deep work"}\n` +
      `### 🍅 Focus plan\n- Aim for **${Math.max(2, p.goal - (mode === "today" ? fs.todaySessions : 0))} Pomodoros** (${p.focus} min each)\n${soon.map(tk).join("\n")}` +
      (over.length ? `\n### ⚠️ Overdue\n${over.slice(0, 3).map(tk).join("\n")}` : "") +
      (mode === "tomorrow" ? `\n### 🌙 Tonight\n- Pack what you need, sleep on time 😴` : "") + `\n\n${pickDay(MOTIV)}`;
  }
  if (mode === "relax") return `## 🧘 One calm minute\n- Sit back, drop your shoulders\n- Breathe **in 4** · **hold 4** · **out 4** · **hold 4** — 4 rounds (use the circle above)\n- Notice 3 things you can see and 2 you can hear\n\n${pickRnd(RELAX)}\n\n### 💚 Tiny self-care\n- ${pickRnd(CARE)}`;
  if (mode === "think") return extra ? `## 💭 Thinking it through\nWriting it down already helps. Try these:\n- What exactly is the problem, in one sentence?\n- What part of it can you control today?\n- What is the smallest next step (5 minutes)?\n- Who could help?\n\n_Add a free AI key for a real reply to what you wrote._`
    : `## 💭 Questions for today\n${[...THINK].sort(() => Math.random() - .5).slice(0, 3).map(q => "- " + q).join("\n")}`;
  if (mode === "exam") {
    if (!exam) return `## 📝 No exams in your list\n${fut.slice(0, 5).map(tk).join("\n") || "- Nothing pending 🎉"}\n\nUse the time to review lecture notes for 1 Pomodoro per subject.`;
    const n = Math.max(1, dayDiff(now, exam.k.date)), learn = Math.max(1, Math.round(n * .5)), prac = Math.max(0, Math.round(n * .3)), sp = Math.max(2, Math.min(8, p.goal));
    return `## 📝 ${exam.r.Name}${exam.r.Subject ? " — " + subjName(exam.r.Subject) : ""}\n**${n} day${n === 1 ? "" : "s"} left** (${fmtD(exam.k.date)})\n` +
      `- Days 1–${learn}: learn & summarise topics · ${sp} Pomodoros/day\n` + (prac ? `- Next ${prac} days: past papers & questions\n` : "") + `- Last day: light revision, formulas, early sleep\n` +
      `### 🧠 Techniques\n- Active recall: close the notes and write what you remember\n- Spaced repetition: revisit each topic after 1, 3 and 7 days\n- Past papers under timed conditions\n- Teach a topic out loud in 5 minutes`;
  }
  if (mode === "week") {
    const att = attendanceStats(currentSem()); let P = 0, T2 = 0; Object.values(att).forEach(v => { P += v.present; T2 += v.total; });
    return `## 📊 Your week\n- 🍅 **${fs.weekMin} min** focused (${Math.round(fs.weekMin / 6) / 10} h) · 🔥 ${fs.streak}-day streak\n- 🎓 Attendance ${T2 ? (P / T2 * 100).toFixed(0) + "%" : "—"}\n- ✅ ${pend.length} tasks pending · ⚠️ ${over.length} overdue\n` +
      `### 🎯 Goal for next week\n- ${fs.weekMin < p.goal * p.focus * 3 ? `Reach ${p.goal * p.focus * 4} focus minutes` : "Keep your streak alive every day"}${over.length ? "\n- Clear the overdue list first" : ""}`;
  }
  if (mode === "motivate") return pickRnd(MOTIV);
  if (mode === "daily") { const h = now.getHours(); return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"} ${name}! ${top ? `Today's focus: **${top.r.Name}**.` : "Nothing urgent today — a good day to get ahead."} ${pickDay(MOTIV, 3)}`; }
  return "";
}

// ───────── simple, safe markdown → HTML ─────────
function md(t) {
  const inl = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?]|$)/g, "$1<i>$2</i>");
  let out = "", list = false;
  esc(t).split(/\r?\n/).forEach(l => {
    const h = l.match(/^\s*#{1,4}\s+(.*)/), li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li && !h) { if (!list) { out += "<ul>"; list = true; } out += `<li>${inl(li[1])}</li>`; return; }
    if (list) { out += "</ul>"; list = false; }
    if (h) out += `<h4>${inl(h[1])}</h4>`; else if (l.trim()) out += `<p>${inl(l)}</p>`;
  });
  return out + (list ? "</ul>" : "");
}
const plain = t => String(t || "").replace(/[#*_`>]/g, "").replace(/\n{2,}/g, "\n");

// ───────── run a mode ─────────
const rerender = () => { if (route() === "coach") { render.force = true; render(); } };
const live = t => { A.live = t; const el = $("#ailive"); if (el) el.innerHTML = md(t); const sp = $("#aispin"); if (sp) sp.remove(); const ch = $(".aichat"); if (ch) ch.scrollTop = ch.scrollHeight; };
const sw = m => { const sp = $("#aispin"); if (sp) sp.innerHTML = `<i></i><i></i><i></i> Busy — trying ${esc(m)}…`; };
function stop() { if (A.ctl) A.ctl.abort(); }
async function run(mode, extra) {
  if (A.loading) return;
  A.mode = mode; A.loading = true; A.err = ""; A.out = null; A.off = false; A.live = ""; A.ctl = new AbortController(); rerender();
  let text = "", off = false;
  try {
    if (!cfg().key || !navigator.onLine) throw new Error("OFFLINE");
    const go = () => gemini(PROMPT[mode](extra), mode === "relax" ? sysRelax() : sys(), [], { signal: A.ctl.signal, onText: live, onSwitch: sw });
    try { text = await go(); }
    catch (e1) { if (mode === "relax" && /safety|declin|cut off|empty|took too long/i.test(e1.message || "")) { A.live = ""; text = await go(); } else throw e1; }
  } catch (e) {
    if (e.message === "STOPPED") {
      A.loading = false; A.ctl = null;
      if (A.live) { A.out = A.live + "\n\n_(stopped)_"; A.off = false; } else toast("Stopped");
      A.live = ""; return rerender();
    }
    A.why = ""; if (e.message !== "OFFLINE") { if (mode === "relax") A.why = e.message; else A.err = e.message; }
    text = offline(mode, extra); off = true;
  }
  A.out = text; A.off = off; A.loading = false; A.ctl = null; A.live = "";
  const h = load(AK.hist, []); h.unshift({ mode, text, off, ts: Date.now() }); save(AK.hist, h.slice(0, 30));
  rerender();
}
async function ask(q) {
  if (A.loading || !q.trim()) return;
  if (!cfg().key) return toast("“Ask anything” needs a free Gemini key — see AI setup below");
  if (!navigator.onLine) return toast("You're offline");
  A.chat.push({ role: "user", text: q.trim() }); saveChat(); A.ask = ""; A.loading = true; A.err = ""; A.live = ""; A.ctl = new AbortController(); rerender();
  let hist = A.chat.slice(-11, -1).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  while (hist.length && hist[0].role !== "user") hist.shift();
  try { A.chat.push({ role: "model", text: await gemini(q.trim(), sys(q.trim()), hist, { signal: A.ctl.signal, onText: live, onSwitch: sw }) }); saveChat(); }
  catch (e) {
    if (e.message === "STOPPED") { if (A.live) A.chat.push({ role: "model", text: A.live + "\n\n_(stopped)_" }); saveChat(); }
    else A.err = e.message === "OFFLINE" ? "Add your key first" : e.message;
  }
  A.loading = false; A.ctl = null; A.live = ""; rerender();
}

// ───────── breathing circle (box breathing 4-4-4-4) ─────────
const PH = [["Breathe in", 1], ["Hold", 1], ["Breathe out", .55], ["Hold", .55]];
window.UniAI = {
  hasKey: () => !!cfg().key, cfg, md,
  chat: () => A.chat, push: (role, text, extra) => { A.chat.push(Object.assign({ role, text }, extra || {})); saveChat(); rerender(); }, clear: () => { A.chat = []; saveChat(); rerender(); },
  ask: (q, hist, o = {}) => gemini(q, sys(q) + (o.screen ? `\nThe student is currently looking at the "${o.screen}" screen.` : ""), hist || [], o)
};
function breath(on) {
  clearTimeout(A.breath); A.breath = null;
  const c = $("#bcirc"), l = $("#blbl"), b = $("#bstart");
  if (!on) { if (c) c.style.transform = "scale(.55)"; if (l) l.textContent = "Box breathing · 4 rounds"; if (b) b.textContent = "▶ Start breathing"; return; }
  let i = 0, round = 0;
  const step = () => {
    if (route() !== "coach" || round >= 4) return breath(false);
    const [txt, sc] = PH[i % 4], c = $("#bcirc"), l = $("#blbl"), b = $("#bstart");
    if (c) c.style.transform = `scale(${sc})`; if (l) l.textContent = `${txt} · 4`; if (b) b.textContent = "■ Stop";
    i++; if (i % 4 === 0) round++;
    A.breath = setTimeout(step, 4000);
  };
  step();
}

// ───────── views ─────────
ROUTES.coach = ["🤖", "AI Coach"];
SIDE.splice(1, 0, "coach");
VIEWS.more = () => `<div class="grid g3">${["coach", "analytics", "attendance", "results", "materials", "notes", "people", "settings"].map(r => `<a class="card" href="#${r}" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:14px">
  <span style="font-size:28px">${ROUTES[r][0]}</span><b>${ROUTES[r][1]}</b></a>`).join("")}</div>`;

VIEWS.coach = () => {
  const c = cfg(), hist = load(AK.hist, []).slice(0, 10), m = A.mode;
  const tiles = MODES.map(([k, e, l]) => `<button class="aitile ${m === k ? "on" : ""}" data-aim="${k}"><span>${e}</span>${l}</button>`).join("");
  const spin = `<div class="aiload" id="aispin"><i></i><i></i><i></i> Thinking…</div>`;
  const stopBtn = `<button class="btn dan" id="aistop">■ Stop</button>`;
  let body = "";
  if (m === "ask") {
    body = `<div class="aichat">${A.chat.map(x => `<div class="bub ${x.role === "user" ? "me" : "ai"}">${x.role === "user" ? esc(x.text).replace(/\n/g, "<br>") : md(x.text)}</div>`).join("") ||
      `<div class="empty">Ask about your studies, schedule, a subject, or anything else.<br>Examples: “How should I study for my next exam?” · “Explain recursion simply” · “I feel lazy today”</div>`}${A.loading ? `<div class="bub ai" id="ailive">${A.live ? md(A.live) : ""}</div>${A.live ? "" : spin}` : ""}</div>
      <div class="row" style="margin-top:10px;align-items:flex-end"><textarea id="aiq" rows="2" placeholder="Type your question…" style="min-height:48px">${esc(A.ask)}</textarea>${A.loading ? stopBtn : `<button class="btn pri" id="aisend">Send</button>`}</div>
      ${A.chat.length ? `<button class="btn sm" id="aiclr" style="margin-top:8px">🧹 New chat</button>` : ""}`;
  } else {
    body = (m === "think" ? `<label class="f"><span>What's on your mind? (optional — leave empty for reflection questions)</span><textarea id="aith" rows="3" placeholder="e.g. I'm behind on my assignments and feel stressed…">${esc(A.think)}</textarea></label>` : "") +
      (m === "relax" ? `<div class="aibreath"><div class="bring"><div class="bcirc" id="bcirc"></div></div><div class="blbl" id="blbl">Box breathing · 4 rounds</div><button class="btn sm" id="bstart">▶ Start breathing</button></div>` : "") +
      `<div class="row wrap" style="margin-bottom:6px">${A.loading ? stopBtn : `<button class="btn pri" id="aigo">${A.out ? "🔄 New message" : "✨ Generate"}</button>`}<span class="sp"></span>
       ${A.out && !A.loading ? `<button class="btn sm" id="aicopy">📋 Copy</button><button class="btn sm" id="aisay">🔊 Read</button><button class="btn sm" id="ainote">🗒 Save as note</button>` : ""}</div>
      ${A.loading ? `<div class="aiout" id="ailive">${A.live ? md(A.live) : ""}</div>${A.live ? "" : spin}` : A.out ? `<div class="aiout">${md(A.out)}</div>${A.off ? `<div class="tiny">${A.mode === "relax" && A.why ? `🧘 Built-in calm message — the AI could not answer just now (${esc(A.why)}). Tap “New message” to try again.` : `📴 Built-in message (works without internet). ${c.key ? (A.err ? "The AI failed (see the red message) — press “New message” to try again." : "Go online for an AI message.") : "Add a free AI key below for personal AI messages."}`}</div>` : `<div class="tiny">🤖 AI-generated${A.model ? " · " + esc(A.model) : ""} — check important details yourself.</div>`}` : `<div class="empty">Tap “Generate” ✨</div>`}`;
  }
  return `${!c.key ? `<div class="notice">📴 Running in <b>smart offline mode</b> (free, uses only your data). Add a free Google Gemini key in “AI setup” below for real AI messages.</div>` : ""}
  <div class="aitiles">${tiles}</div>
  <div class="card aimain"><h3>${MLAB[m]}</h3>${A.err ? `<div class="notice" style="color:var(--bad)">⚠️ AI error: ${esc(A.err)}${A.mode !== "ask" ? "<br><span class=tiny>Showing an offline message instead.</span>" : ""}</div>` : ""}${body}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>🕘 Recent messages<span class="sp"></span>${hist.length ? `<button class="btn sm" id="aihclr">Clear</button>` : ""}</h3>${hist.map((x, i) => `<div class="item" data-aih="${i}" style="cursor:pointer"><div class="em">${(MLAB[x.mode] || "🤖").split(" ")[0]}</div><div class="bd"><div class="tt">${esc((MLAB[x.mode] || "").slice(2))}</div><div class="mt">${esc(new Date(x.ts).toLocaleString())}${x.off ? " · offline" : ""} · ${esc(plain(x.text).slice(0, 70))}…</div></div></div>`).join("") || `<div class="empty">No messages yet</div>`}</div>
    <div class="card"><details ${c.key ? "" : "open"}><summary><b>⚙️ AI setup</b> ${c.key ? `<span class="pill ok">Key saved · ${esc(c.model || (c.autoModel ? "auto: " + c.autoModel : "auto"))}</span>` : `<span class="pill warn">No key</span>`}</summary>
      <p class="small muted" style="margin-top:10px">Free: get a key at <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">aistudio.google.com/app/apikey</a> (no card needed). The key is stored only on this device. Your plan data is sent to Google only when you press Generate.</p>
      <label class="f"><span>Gemini API key</span><input type="password" id="aikey" value="${esc(c.key)}" placeholder="AIza…" autocomplete="off"></label>
      <div class="fgrid"><label class="f"><span>Language</span><select id="ailang"><option value="en" ${c.lang === "en" ? "selected" : ""}>English</option><option value="si" ${c.lang === "si" ? "selected" : ""}>සිංහල</option><option value="mix" ${c.lang === "mix" ? "selected" : ""}>Singlish</option></select></label>
      <label class="f"><span>Your name</span><input type="text" id="ainame" value="${esc(c.name)}"></label></div>
      <label class="f"><span>Model (leave empty = automatic)</span><input type="text" id="aimodel" value="${esc(c.model)}" placeholder="auto — switches model when one is busy (recommended)"></label>
      <div class="row wrap"><button class="btn pri" id="aisave">Save</button><button class="btn" id="aitest">Test</button>${c.key ? `<button class="btn dan" id="aidel">Remove key</button>` : ""}</div></details></div>
  </div>`;
};

BIND.coach = () => {
  $$("[data-aim]").forEach(b => b.onclick = () => { if (A.loading) { stop(); return toast("Stopped — tap again to switch"); } breath(false); A.mode = b.dataset.aim; A.out = null; A.err = ""; render.force = true; render(); });
  const th = $("#aith"); if (th) th.oninput = e => { A.think = e.target.value; };
  const q = $("#aiq"); if (q) { q.oninput = e => { A.ask = e.target.value; }; q.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q.value); } }; }
  if ($("#aistop")) $("#aistop").onclick = stop;
  if ($("#aisend")) $("#aisend").onclick = () => ask($("#aiq").value);
  if ($("#aiclr")) $("#aiclr").onclick = () => { A.chat = []; saveChat(); A.err = ""; rerender(); };
  if ($("#aigo")) $("#aigo").onclick = () => run(A.mode, A.mode === "think" ? A.think.trim() : undefined);
  if ($("#bstart")) $("#bstart").onclick = () => breath(!A.breath);
  if ($("#aicopy")) $("#aicopy").onclick = async () => { try { await navigator.clipboard.writeText(plain(A.out)); toast("Copied ✓"); } catch { toast("Copy not allowed here"); } };
  if ($("#aisay")) $("#aisay").onclick = () => {
    if (!("speechSynthesis" in window)) return toast("Read-aloud not supported");
    if (speechSynthesis.speaking) return speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(A.out)); u.lang = cfg().lang === "si" ? "si-LK" : "en-US"; u.rate = .95; speechSynthesis.speak(u);
  };
  if ($("#ainote")) $("#ainote").onclick = () => {
    const tmr = ymd(new Date(Date.now() + 864e5));
    upsert("Quick Note", { ID: uid(), Note: `${MLAB[A.mode]} — ${fmtD(new Date())}`, Date: A.mode === "tomorrow" ? tmr : todayStr(), Time: "", Status: "Pending", Link: "", other: plain(A.out).slice(0, 3000), made_time: hm(new Date()) });
    toast("Saved to Notes 🗒");
  };
  $$("[data-aih]").forEach(b => b.onclick = () => { const x = load(AK.hist, [])[Number(b.dataset.aih)]; if (!x) return; A.mode = x.mode; A.out = x.text; A.off = x.off; A.err = ""; rerender(); window.scrollTo(0, 0); });
  if ($("#aihclr")) $("#aihclr").onclick = () => { if (confirm("Clear message history?")) { save(AK.hist, []); rerender(); } };
  const grab = () => ({ key: $("#aikey").value.trim(), lang: $("#ailang").value, name: $("#ainame").value.trim() || "Student", model: $("#aimodel").value.trim() });
  $("#aisave").onclick = () => { const o = grab(), old = cfg(); if (o.key !== old.key) save(AK.daily, null); setCfg(o); toast("AI settings saved ✓"); rerender(); };
  $("#aitest").onclick = async () => {
    setCfg(grab()); if (!cfg().key) return toast("Paste your key first");
    toast("Testing…");
    try { const t = await gemini("Reply with exactly: OK", "You are a test.", [], { timeout: 45000 }); A.err = ""; toast(`✅ Working (${A.model}) — ${t.slice(0, 20)}`); rerender(); }
    catch (e) { A.err = e.message === "OFFLINE" ? "No key" : e.message; toast("❌ " + A.err); rerender(); }
  };
  if ($("#aidel")) $("#aidel").onclick = () => { if (confirm("Remove the AI key from this device?")) { setCfg({ key: "", model: "", autoModel: "" }); save("uh_ai_models", null); save(AK.daily, null); rerender(); } };
};

// don't wipe what you are typing when a background sync re-renders the page
const _render = render;
render = () => {
  if (route() === "coach" && !render.force) { const ae = document.activeElement; if (ae && ae.closest && ae.closest("#view textarea, #view input, #view select")) { updSync(); updMini(); return; } }
  _render();
};

// ───────── Home: daily AI message card ─────────
function dailyCard() {
  const d = load(AK.daily, null), today = todayStr(), c = cfg(), fresh = d && d.date === today;
  if (!fresh && c.key && navigator.onLine && A.dailyTried !== today) {
    A.dailyTried = today;
    gemini(PROMPT.daily(), sys()).then(t => { save(AK.daily, { date: today, text: t }); if (route() === "home") { render.force = true; render(); } }).catch(() => { });
  }
  return `<div class="card aidaily"><h3>🤖 Today's message<span class="sp"></span><a class="small" href="#coach">AI Coach →</a></h3>
    <div class="aiout">${md(fresh ? d.text : offline("daily"))}</div>
    <div class="row wrap" style="margin-top:10px;gap:6px"><a class="btn sm" href="#coach" data-goai="tomorrow">🌙 Tomorrow plan</a><a class="btn sm" href="#coach" data-goai="relax">🧘 Relax</a><a class="btn sm" href="#coach" data-goai="think">💭 Think</a></div></div>`;
}
const _home = VIEWS.home, _bh = BIND.home;
VIEWS.home = () => _home().replace('<div class="tiles">', () => dailyCard() + '<div class="tiles">');
BIND.home = () => { _bh(); $$("[data-goai]").forEach(b => b.onclick = () => { A.mode = b.dataset.goai; A.out = null; A.err = ""; }); };

// ───────── styles ─────────
document.head.insertAdjacentHTML("beforeend", `<style>
.aitiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
.aitile{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 8px;border-radius:16px;border:1px solid var(--line);background:var(--glass);color:var(--tx2);font-weight:600;font-size:13px;cursor:pointer;-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);transition:transform .12s,background .15s}
.aitile span{font-size:24px}.aitile:hover{transform:translateY(-2px);color:var(--tx)}
.aitile.on{background:linear-gradient(135deg,rgba(111,125,255,.38),rgba(167,139,250,.22));color:#fff;border-color:rgba(160,170,255,.45)}
.aiout{font-size:14.5px;line-height:1.6}.aiout h4{margin:12px 0 4px;font-size:14.5px;color:var(--acc)}.aiout p{margin:6px 0}.aiout ul{margin:4px 0;padding-left:20px}.aiout li{margin:3px 0}
.aidaily{margin-top:16px;background:linear-gradient(135deg,rgba(111,125,255,.16),rgba(52,211,153,.06)),var(--glass)}
.aiload{display:flex;align-items:center;gap:6px;color:var(--tx2);padding:18px 0}.aiload i{width:8px;height:8px;border-radius:50%;background:var(--acc);animation:aib 1s infinite}.aiload i:nth-child(2){animation-delay:.15s}.aiload i:nth-child(3){animation-delay:.3s}
@keyframes aib{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-4px)}}
.aichat{display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow:auto}
.bub{max-width:88%;padding:10px 14px;border-radius:16px;font-size:14.5px;line-height:1.55}.bub p{margin:4px 0}.bub ul{margin:4px 0;padding-left:18px}.bub h4{margin:8px 0 2px}
.bub.me{align-self:flex-end;background:var(--grad);color:#fff;border-bottom-right-radius:4px}.bub.ai{align-self:flex-start;background:rgba(255,255,255,.07);border:1px solid var(--line);border-bottom-left-radius:4px}
.aibreath{display:flex;flex-direction:column;align-items:center;gap:10px;margin:6px 0 16px}
.bring{width:150px;height:150px;border-radius:50%;border:1px solid var(--line);display:flex;align-items:center;justify-content:center}
.bcirc{width:140px;height:140px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#5eead4,#6f7dff);box-shadow:0 0 40px rgba(94,234,212,.35);transform:scale(.55);transition:transform 4s ease-in-out}
.blbl{font-weight:700;color:var(--tx2)}
details summary{cursor:pointer;list-style:none;display:flex;gap:8px;align-items:center;flex-wrap:wrap}details summary::-webkit-details-marker{display:none}
@media (max-width:600px){.aitiles{grid-template-columns:repeat(2,minmax(0,1fr))}.aitile{flex-direction:row;justify-content:flex-start;padding:11px 12px}.aitile span{font-size:20px}}
@media (prefers-reduced-motion:reduce){.bcirc{transition:none}}
</style>`);

buildNav(); render.force = true; render();
})();
