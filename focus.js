/* UniHelp add-on (loads after pip.js): 🎓 FOCUS STUDIO
 *  1) 🛡 Accident-proof timer — ▶/❚❚, reset, skip and mode buttons answer to a real mouse/touch click only
 *     (Space / Enter on a focused button, double-taps and stray keys can no longer pause or reset a session).
 *  2) 🎓 Study methods (25/5 · 50/10 · 90/20 · 15/3) with "best for / why it works"
 *  3) 🎯 Plan this session: goal + study technique (active recall, Feynman, practice questions …) with how-to steps
 *  4) 🧭 Live coach line (warm-up → deep focus → wrap-up) · ☕ Break lab (box breathing + learning-science facts)
 *  5) 🅿 Distraction parking lot · 🪞 Reflection after each session → 📓 Study journal
 *  6) 🏅 Level / XP and badges (worked out from your existing sessions)
 * Local-only data (this device): uh_fx. Nothing else in the app is changed. */
(() => {
"use strict";

const FXK = "uh_fx";
const fx = Object.assign({ goal: "", tech: "", parking: [], journal: [], pend: null }, load(FXK, {}) || {});
if (!Array.isArray(fx.parking)) fx.parking = [];
if (!Array.isArray(fx.journal)) fx.journal = [];
const saveFx = () => save(FXK, fx);

// ═════════ content ═════════
const METHODS = {
  classic: { ico: "🍅", name: "Pomodoro", f: 25, s: 5, l: 15, best: "starting a task, reading, light revision",
    why: "A short finish line makes starting easy, and regular breaks keep your attention fresh." },
  study: { ico: "📘", name: "Study block", f: 50, s: 10, l: 20, best: "lecture notes, problem sets, coding labs",
    why: "About one lecture long: enough time to settle into flow, then a proper break so your brain can absorb it." },
  deep: { ico: "🧠", name: "Deep work", f: 90, s: 20, l: 30, best: "hard theory, essays, full exam papers",
    why: "Inspired by ~90-minute focus cycles. Keep it for your hardest subject and hide your phone." },
  sprint: { ico: "⚡", name: "Quick sprint", f: 15, s: 3, l: 10, best: "days you really don't feel like starting",
    why: "Promise yourself just 15 minutes. Starting is the hardest part — momentum usually carries you on." }
};
const TECH = {
  recall: { ico: "🧠", name: "Active recall", steps: ["Close your notes.", "Write or say everything you remember.", "Open the notes and fix the gaps."],
    why: "Pulling facts out of memory strengthens them far more than re-reading (the testing effect)." },
  feynman: { ico: "👶", name: "Feynman", steps: ["Pick one concept.", "Explain it out loud, simply, as if to a 12-year-old.", "Wherever you get stuck, go back and study that part."],
    why: "Explaining exposes the gaps you didn't know you had." },
  practice: { ico: "📝", name: "Practice questions", steps: ["Pick a past-paper or tutorial question.", "Attempt it without notes.", "Mark it and write down the type of mistake."],
    why: "Exams test recall and problem-solving, so train exactly that." },
  space: { ico: "🔁", name: "Spaced review", steps: ["Review today's notes.", "Review them again tomorrow, then in 3 days, then in a week.", "Give weak topics extra reviews."],
    why: "Reviewing just as you begin to forget makes memories last (the spacing effect)." },
  map: { ico: "🗺", name: "Mind map", steps: ["Write the topic in the centre.", "Branch out the main ideas.", "Link related branches with arrows."],
    why: "Seeing the structure helps you connect ideas — great for theory-heavy subjects." },
  mix: { ico: "🔀", name: "Interleaving", steps: ["Mix 2–3 different topics in this block.", "Switch topic about every 10 minutes.", "Notice which method each question needs."],
    why: "Feels harder, but trains you to choose the right method — ideal before exams." }
};
const BREAKS = ["👀 Look at something 6 m away for 20 s", "🚶 Stand up and stretch", "💧 Drink some water", "🌬 Open a window / get fresh air",
  "🙆 Roll your neck, shoulders and wrists", "🎵 Listen to one song — no scrolling", "🥜 Eat a healthy snack", "🧘 Close your eyes for a minute"];
const FACTS = [
  "Testing yourself usually beats re-reading for long-term memory — so close the book and try to recall.",
  "Spreading study over several days beats one long cramming session of the same total length.",
  "Sleep helps lock in what you studied. A quick review before bed, then a full night's sleep, works well.",
  "“Multitasking” is really rapid task-switching, and every switch costs you time and accuracy.",
  "The 20-20-20 habit: every 20 minutes, look at something 20 feet (6 m) away for 20 seconds to rest your eyes.",
  "Ideas often pop up during breaks — your mind keeps working on hard problems while you rest.",
  "Explaining an answer to yourself in words helps you understand it, not just memorise it.",
  "Keeping your phone out of sight makes it much easier to stay focused.",
  "A short walk can lift your mood and energy — a great use of a 5-minute break."
];
const RATE = ["😫", "😕", "😐", "🙂", "🤩"];
const BREATH = ["Breathe in…", "Hold…", "Breathe out…", "Hold…"];
const LEVELS = [{ at: 0, n: "Seedling", e: "🌱" }, { at: 60, n: "Sprout", e: "🌿" }, { at: 180, n: "Learner", e: "📖" }, { at: 420, n: "Scholar", e: "🎓" },
  { at: 900, n: "Expert", e: "🧠" }, { at: 1800, n: "Master", e: "🏆" }, { at: 3600, n: "Sage", e: "🌳" }];

// ═════════ helpers ═════════
const focusRows = () => rows("Pomodoro").filter(r => norm(r.Type) === "focus");
const totalMin = () => focusRows().reduce((a, r) => a + (Number(r.Minutes) || 0), 0);
const idle = () => !T.st.running && T.st.remaining == null;
const doneSec = () => (T.st.total || T.dur(T.st.mode)) - T.left();
const inProgress = () => (T.st.running || T.st.remaining != null) && doneSec() >= 60;
const curMethod = () => { const p = S.settings.pomo; return Object.keys(METHODS).find(k => METHODS[k].f === p.focus && METHODS[k].s === p.short && METHODS[k].l === p.long) || "custom"; };
const redraw = () => { render.force = true; render(); };

// 🛡 timer buttons: real clicks only (keyboard-activated clicks have detail 0), no double-tap, then drop focus
let lastTap = 0;
const tap = fn => function (e) {
  try { if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur(); } catch { }
  if (e && e.detail === 0) return;                       // Space / Enter / programmatic click → ignored
  const now = Date.now(); if (now - lastTap < 450) return; // accidental double-tap / double-click → ignored
  lastTap = now; return fn.call(this, e);
};
function guard(what, fn) {
  if (T.st.mode === "focus" && inProgress()) {
    const plant = S.settings.pomo.style === "plant";
    if (!confirm(what === "skip" ? `Skip this session? It will NOT be logged${plant ? " and your plant will wither 🥀" : ""}.` : `Reset this session?${plant ? " Your plant will wither 🥀." : ""}`)) return;
  }
  fn();
}
$("#zenplay").onclick = tap(() => T.toggle());

// ═════════ live coach ═════════
function coachText() {
  const st = T.st, started = st.running || st.remaining != null, p = Math.min(1, Math.max(0, 1 - T.left() / (st.total || T.dur(st.mode))));
  if (st.mode !== "focus") {
    if (!started) return "☕ Break time — press ▶ when you're ready. Move, drink water, rest your eyes.";
    return ["👀 20-20-20: look at something 6 m away for 20 seconds.", "🚶 Stand up and stretch your neck, shoulders and wrists.",
      "💧 Drink some water — even mild thirst makes focus harder.", "📵 Skip social media: let your mind wander so it can absorb what you studied."][Math.min(3, Math.floor(p * 4))];
  }
  if (!started) return "🚀 Ready? Write your goal, put your phone out of sight, then press ▶.";
  if (!st.running) return "⏸ Paused — take a breath, then press ▶ when you're ready.";
  if (p < .1) return "🚀 Warm-up: read your goal aloud and begin with the easiest step.";
  if (p >= .85) return "🏁 Wrap-up: finish your thought, then note one thing you learned.";
  const t = TECH[fx.tech];
  if (t) { const i = Math.min(t.steps.length - 1, Math.floor((p - .1) / .75 * t.steps.length)); return `${t.ico} ${t.name} · step ${i + 1}/${t.steps.length}: ${t.steps[i]}`; }
  return "🎯 Deep focus: one task only — park stray thoughts in the parking lot.";
}
function fxTick() {
  const tc = $("#tcard"); if (tc) tc.classList.toggle("run", !!T.st.running);
  const c = $("#fxcoach"); if (c) { const t = coachText(); if (c.textContent !== t) c.textContent = t; }
  const b = $("#fxbreath"); if (b) { const t = BREATH[Math.floor((Date.now() / 1000) % 16 / 4)]; if (b.textContent !== t) b.textContent = t; }
  const tk = T.task(), g = T.st.mode === "focus" && fx.goal ? "🎯 " + fx.goal : null;
  const sub = $("#tsub"); if (sub) { const v = g || (tk ? "🎯 " + tk.Name : MODE_LABEL[T.st.mode]); if (sub.textContent !== v) sub.textContent = v; }
  const z = $("#zentask"); if (z && $("#zen").classList.contains("on")) { const v = g || (tk ? "🎯 " + tk.Name : ""); if (z.textContent !== v) z.textContent = v; }
}
const _tk = tick;
tick = () => { _tk(); try { fxTick(); } catch { } };

// a finished focus session asks for a 30-second reflection
const _qq = queue;
queue = op => {
  if (op.type === "pomodoro" && op.row) {
    fx.pend = { id: op.row.ID, d: op.row.Date, m: Number(op.row.Minutes) || 0, goal: fx.goal, tech: fx.tech, rate: 0, learned: "" };
    fx.goal = ""; saveFx();
  }
  return _qq(op);
};

// ═════════ cards ═════════
function levelCard() {
  const tot = totalMin(), fs = focusStats(), p = S.settings.pomo, n = focusRows().length;
  let li = 0; LEVELS.forEach((l, i) => { if (tot >= l.at) li = i; });
  const L = LEVELS[li], N = LEVELS[li + 1], pct = N ? (tot - L.at) / (N.at - L.at) * 100 : 100;
  const jr = fx.journal.slice(0, 7), avg = jr.length ? (jr.reduce((a, j) => a + j.rate, 0) / jr.length).toFixed(1) : "—";
  const B = [["🌟", "First session", n >= 1], ["🔥", "3-day streak", fs.streak >= 3], ["⚡", "7-day streak", fs.streak >= 7], ["🎯", "Daily goal", fs.todaySessions >= p.goal],
    ["📅", "20 sessions", n >= 20], ["⏳", "5 focus hours", tot >= 300], ["🌸", "First bloom", !!(window.UniGarden && UniGarden.count() >= 1)], ["📝", "5 reflections", fx.journal.length >= 5]];
  return `<div class="card lvl"><div class="row" style="gap:14px"><div class="lvlem">${L.e}</div><div class="sp"><div class="tiny">LEVEL ${li + 1}</div><div class="lvln">${L.n}</div></div>
    <div style="text-align:right"><div class="tiny">Focus score</div><b>${avg}${jr.length ? "/5" : ""}</b></div></div>
    <div class="bar" style="margin:12px 0 4px"><i style="width:${pct.toFixed(0)}%;background:var(--grad)"></i></div>
    <div class="tiny">${tot} min studied${N ? ` · ${N.at - tot} min to ${N.e} ${N.n}` : " · top level 🎉"}</div>
    <div class="badges">${B.map(([e, t, ok]) => `<div class="badge ${ok ? "" : "off"}" title="${t}"><span>${e}</span><i>${t}</i></div>`).join("")}</div></div>`;
}
function methodCard() {
  const cur = curMethod(), m = METHODS[cur];
  return `<div class="card"><h3>🎓 Study method</h3><div class="mgrid">${Object.entries(METHODS).map(([k, v]) =>
    `<button class="mcard ${cur === k ? "on" : ""}" data-method="${k}"><span class="mi">${v.ico}</span><b>${v.name}</b><i>${v.f} / ${v.s} min</i></button>`).join("")}</div>
    <div class="how">${m ? `<b>Best for:</b> ${m.best}.<br><b>Why it works:</b> ${m.why}` : `<b>Custom timing</b> (from Settings). Tap a method to switch.`}</div></div>`;
}
function planCard() {
  const t = TECH[fx.tech];
  return `<div class="card"><h3>🎯 Plan this session</h3>
    <input type="text" id="fxgoal" maxlength="90" placeholder="My goal: e.g. solve 5 normalization questions" value="${esc(fx.goal)}">
    <div class="tiny" style="margin:10px 0 6px">Study technique (optional)</div>
    <div class="chips" style="margin-bottom:0">${Object.entries(TECH).map(([k, v]) => `<button class="chip ${fx.tech === k ? "on" : ""}" data-tech="${k}">${v.ico} ${v.name}</button>`).join("")}</div>
    ${t ? `<div class="how"><b>${t.ico} ${t.name}</b> — ${t.why}<ol>${t.steps.map(x => `<li>${x}</li>`).join("")}</ol></div>` : ""}</div>`;
}
function breakCard() {
  const k = (T.st.cycle || 0) + fx.journal.length + new Date().getDate(), ideas = [0, 1, 2].map(i => BREAKS[(k * 3 + i) % BREAKS.length]);
  return `<div class="card breakcard"><h3>☕ Break lab</h3>
    <div class="breathwrap"><div class="breath" style="animation-delay:-${((Date.now() / 1000) % 16).toFixed(2)}s"></div><div class="blabel" id="fxbreath">${BREATH[Math.floor((Date.now() / 1000) % 16 / 4)]}</div></div>
    <div class="tiny" style="text-align:center">Box breathing · 4 s in · 4 hold · 4 out · 4 hold</div>
    <div class="ideas">${ideas.map(i => `<span>${i}</span>`).join("")}</div>
    <div class="how"><b>💡 Did you know?</b> ${FACTS[k % FACTS.length]}</div></div>`;
}
function parkCard() {
  return `<div class="card"><h3>🅿 Distraction parking lot<span class="sp"></span><span class="tiny">${fx.parking.length}</span></h3>
    <div class="row"><input type="text" id="fxpark" maxlength="100" placeholder="${T.st.mode === "focus" ? "Stray thought? Park it and keep going…" : "Add a thought…"}"><button class="btn sm" id="fxparkadd">＋</button></div>
    ${fx.parking.map((x, i) => `<div class="item"><div class="bd"><div class="tt">${esc(x)}</div></div><div class="acts"><button class="btn sm" data-pdone="${i}">✓</button></div></div>`).join("")
      || `<div class="tiny" style="margin-top:8px">Write the distraction down instead of following it, then deal with the list in your break.</div>`}</div>`;
}
function reflectCard() {
  const p = fx.pend; if (!p) return "";
  return `<div class="card reflect"><h3>🪞 Reflect · ${p.m} min done</h3>
    ${p.goal ? `<div class="small muted" style="margin-bottom:8px">🎯 ${esc(p.goal)}</div>` : ""}
    <div class="tiny" style="margin-bottom:6px">How focused were you?</div>
    <div class="rate">${RATE.map((e, i) => `<button data-rate="${i + 1}" class="${p.rate === i + 1 ? "on" : ""}">${e}</button>`).join("")}</div>
    <input type="text" id="fxlearn" maxlength="140" placeholder="One thing I learned or still find hard…" style="margin-top:10px" value="${esc(p.learned || "")}">
    <div class="row" style="margin-top:10px"><button class="btn pri" id="fxrsave">Save to journal</button><button class="btn" id="fxrskip">Skip</button></div>
    <div class="tiny" style="margin-top:8px">Looking back for 30 seconds helps learning stick.</div></div>`;
}
function journalCard() {
  const j = fx.journal.slice(0, 6);
  return `<div class="card"><h3>📓 Study journal<span class="sp"></span><span class="tiny">${fx.journal.length} entries</span></h3>${j.length ? j.map(x =>
    `<div class="item"><div class="em">${RATE[(x.rate || 3) - 1]}</div><div class="bd"><div class="tt">${esc(x.learned || x.goal || "Focus session")}</div>
     <div class="mt">${esc(fmtD(parseD(x.d)))} · ${x.m} min${x.tech && TECH[x.tech] ? " · " + TECH[x.tech].ico + " " + esc(TECH[x.tech].name) : ""}</div></div></div>`).join("")
    : `<div class="empty">Finish a focus session and add a quick reflection — it appears here</div>`}<div class="tiny" style="margin-top:8px">Saved on this device only.</div></div>`;
}

// ═════════ view + bindings ═════════
const _vf = VIEWS.focus;
VIEWS.focus = () => {
  const left = reflectCard() + methodCard() + (T.st.mode === "focus" ? planCard() : breakCard()) + parkCard();
  return _vf()
    .replace('<div class="focuswrap">', () => '<div class="focuswrap"><div class="fxcol">')
    .replace('<div class="grid" style="align-content:start">', () => left + '</div><div class="grid" style="align-content:start">' + levelCard())
    .replace('<div class="cycles"', () => `<div class="coach" id="fxcoach">${esc(coachText())}</div><div class="cycles"`)
    .replace('<span class="kbd">Space</span> start/pause · <span class="kbd">R</span> reset · <span class="kbd">S</span> skip · <span class="kbd">F</span> zen',
      () => '🔒 Keys can\'t pause or reset the timer (no accidents) — use the buttons · <span class="kbd">F</span> zen')
    .replace(/\s*<\/div><\/div>\s*$/, () => journalCard() + "</div></div>");
};
const _bf = BIND.focus;
BIND.focus = () => {
  _bf();
  $("#tplay").onclick = tap(() => T.toggle());
  $("#treset").onclick = tap(() => guard("reset", () => T.reset()));
  $("#tskip").onclick = tap(() => guard("skip", () => T.skip()));
  $$("[data-mode]").forEach(b => { const o = b.onclick; if (o) b.onclick = tap(function (e) { return o.call(b, e); }); });

  $$("[data-method]").forEach(b => b.onclick = () => {
    if (!idle()) return toast("Finish or reset the current session first");
    const m = METHODS[b.dataset.method], p = S.settings.pomo;
    Object.assign(p, { focus: m.f, short: m.s, long: m.l }); persistSettings(); T.reset(); toast(`${m.ico} ${m.name}: ${m.f} min focus · ${m.s} min break`); redraw();
  });
  $$("[data-tech]").forEach(b => b.onclick = () => { fx.tech = fx.tech === b.dataset.tech ? "" : b.dataset.tech; saveFx(); redraw(); });
  const g = $("#fxgoal"); if (g) g.oninput = () => { fx.goal = g.value; saveFx(); fxTick(); };

  const add = () => { const i = $("#fxpark"), v = i && i.value.trim(); if (!v) return; fx.parking.unshift(v); fx.parking = fx.parking.slice(0, 30); saveFx(); redraw(); setTimeout(() => { const n = $("#fxpark"); if (n) n.focus(); }, 0); };
  $("#fxparkadd").onclick = add; $("#fxpark").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  $$("[data-pdone]").forEach(b => b.onclick = () => { fx.parking.splice(Number(b.dataset.pdone), 1); saveFx(); redraw(); });

  if (fx.pend) {
    $$("[data-rate]").forEach(b => b.onclick = () => { fx.pend.rate = Number(b.dataset.rate); saveFx(); $$("[data-rate]").forEach(x => x.classList.toggle("on", x === b)); });
    $("#fxlearn").oninput = e => { fx.pend.learned = e.target.value; saveFx(); };
    $("#fxrskip").onclick = () => { fx.pend = null; saveFx(); redraw(); };
    $("#fxrsave").onclick = () => {
      if (!fx.pend.rate) return toast("Pick how focused you were 🙂");
      const p = fx.pend; fx.journal.unshift({ id: p.id, d: p.d, m: p.m, goal: p.goal, tech: p.tech, rate: p.rate, learned: p.learned.trim() });
      fx.journal = fx.journal.slice(0, 200); fx.pend = null; saveFx(); toast("📝 Saved to your study journal"); redraw();
    };
  }
  tick();
};

render.force = true; render();
})();
