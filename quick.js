/* UniHelp Quick Chat (loads after plus.js): 💬 button on every page → ask the AI anything about your whole system.
 * The AI reads your tasks, timetable, attendance, results, materials, notes, sleep, focus and semester calendar (see ai.js).
 * Shortcuts: Ctrl+K or "/" opens · Esc closes · Enter sends (Shift+Enter = new line). You can attach a PDF / image / text file. */
(() => {
"use strict";
const KEY = "uh_qchat", MAX_KEEP = 24, MAX_FILE = 8 * 1024 * 1024;
const st = { open: false, busy: false, ctl: null, files: [] };
const msgs = () => (window.UniAI ? UniAI.chat() : []);   // ONE shared conversation with the AI Coach page
const CHIPS = {
  home: ["What's due this week?", "Can I skip tomorrow's lectures?", "Summarize my week"], tasks: ["Which task should I do first?", "What's overdue?", "Make a plan for my pending tasks"],
  schedule: ["What does tomorrow look like?", "Any clashes this week?"], attendance: ["Which subject is at risk?", "How many lectures can I skip?"], materials: ["List my materials by subject", "Which subject has no materials?"],
  results: ["What's my GPA?", "Which subject should I improve?"], focus: ["How was my focus this week?", "What distracts me most?"], plan: ["What should I study now?", "How stressed is my week?"],
  sleep: ["Am I sleeping enough?"], semcal: ["When do exams start?", "How many lecture weeks are left?"], coach: ["Plan my evening", "Give me a study tip"],
  _: ["What's due this week?", "How is my attendance?", "What should I study now?"]
};
const screen = () => { try { return ROUTES[route()][1]; } catch { return "Home"; } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };

const fab = el("button", "qfab", "💬"); fab.id = "qfab"; fab.type = "button"; fab.title = "Ask UniHelp anything (Ctrl+K)"; fab.setAttribute("aria-label", "Open quick chat");
const panel = el("div", "qpanel", `<div class="qhead"><b>💬 Ask UniHelp</b><span class="sp"></span><a class="btn sm" href="#coach" id="qcoach" title="Open the full AI Coach">Coach</a><button class="btn sm" id="qclr" type="button" title="Clear chat">🗑</button><button class="btn sm" id="qx" type="button" title="Close (Esc)">✕</button></div>
  <div class="qbody" id="qbody"></div><div class="qchips" id="qchips"></div><div class="qfiles" id="qfiles"></div>
  <form class="qin" id="qform"><button class="btn sm" id="qatt" type="button" title="Attach a PDF, image or text file">📎</button><textarea id="qtxt" rows="1" maxlength="2000" placeholder="Ask anything about your studies…"></textarea><button class="btn pri" id="qsend" title="Send">➤</button><input type="file" id="qfile" hidden accept=".pdf,image/*,.txt,.md,.csv,text/plain"></form>`);
panel.id = "qpanel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Quick chat");
document.body.append(fab, panel);
const $q = s => panel.querySelector(s);

function bubble(m) { const ai = window.UniAI; return `<div class="qm ${m.role === "user" ? "me" : "ai"}">${m.role === "user" ? esc(m.text).replace(/\n/g, "<br>") + (m.files && m.files.length ? `<div class="tiny">📎 ${esc(m.files.join(", "))}</div>` : "") : (ai ? ai.md(m.text) : esc(m.text))}</div>`; }
function paint() {
  const b = $q("#qbody"), near = b.scrollHeight - b.scrollTop - b.clientHeight < 80;
  b.innerHTML = (msgs().length ? msgs().map(bubble).join("") : `<div class="qm ai"><b>Hi ${esc((window.UniAI && UniAI.cfg().name) || "there")} 👋</b><br>I can read your whole UniHelp — tasks, exams, timetable, attendance, results, materials, notes, sleep, focus and semester calendar. Ask me anything.<div class="tiny" style="margin-top:6px">I can read but not change things · I can't see inside files unless you attach them (📎) · free-plan limits may slow me down at busy times.</div></div>`)
    + (st.busy ? `<div class="qm ai" id="qlive">${st.live ? UniAI.md(st.live) : `<span class="qdots"><i></i><i></i><i></i></span>`}</div>` : "");
  if (near || st.busy) b.scrollTop = b.scrollHeight;
  $q("#qchips").innerHTML = st.busy ? "" : (CHIPS[route()] || CHIPS._).map(c => `<button type="button" class="chip" data-q="${esc(c)}">${esc(c)}</button>`).join("");
  $q("#qfiles").innerHTML = st.files.map((f, i) => `<span class="qf">📎 ${esc(f.name)} <button type="button" data-rmf="${i}" aria-label="Remove">✕</button></span>`).join("");
  $q("#qsend").textContent = st.busy ? "■" : "➤"; $q("#qsend").title = st.busy ? "Stop" : "Send";
}
function open(on) {
  st.open = on === undefined ? !st.open : on; panel.classList.toggle("on", st.open); fab.classList.toggle("hide", st.open);
  if (st.open) { paint(); setTimeout(() => $q("#qtxt").focus(), 60); }
}
async function send(text) {
  text = String(text || "").trim(); if (!text || st.busy) return;
  const ai = window.UniAI, push = (role, t) => ai.push(role, t);
  if (!ai) return;
  const files = st.files.splice(0);
  ai.push("user", text, { files: files.map(f => f.name) }); $q("#qtxt").value = ""; autosize();
  if (!ai.hasKey()) { push("model", "🔑 I need your **free Gemini key** to think. Open **AI Coach → AI setup** and paste it (takes a minute), then ask me again."); return paint(); }
  if (!navigator.onLine) { push("model", "📴 You're offline — I need internet to answer. Your questions are still saved here."); return paint(); }
  st.busy = true; st.live = ""; st.ctl = new AbortController(); paint();
  let hist = msgs().slice(-13, -1).map(m => ({ role: m.role, parts: [{ text: m.text }] })); while (hist.length && hist[0].role !== "user") hist.shift();
  try {
    const out = await ai.ask(text, hist, { files, screen: screen(), signal: st.ctl.signal, onText: t => { st.live = t; const l = $q("#qlive"); if (l) { l.innerHTML = ai.md(t); const b = $q("#qbody"); b.scrollTop = b.scrollHeight; } } });
    push("model", out);
  } catch (e) {
    if (e.message === "STOPPED") { if (st.live) push("model", st.live + "\n\n_(stopped)_"); }
    else push("model", "⚠️ " + (e.message === "OFFLINE" ? "Add your Gemini key first (AI Coach → AI setup)." : e.message));
  }
  st.busy = false; st.ctl = null; st.live = ""; paint();
}
function attach(f) {
  if (!f) return;
  const okType = /^(image\/|application\/pdf$|text\/)/.test(f.type) || /\.(pdf|txt|md|csv)$/i.test(f.name);
  if (!okType) return toast("I can read PDF, images and text files. For Word/PowerPoint, save as PDF first.");
  if (f.size > MAX_FILE) return toast("File too large for chat (max 8 MB)");
  const r = new FileReader(); r.onload = () => { st.files = [{ name: f.name, mime: f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "text/plain"), data: String(r.result).split(",")[1] }]; paint(); }; r.readAsDataURL(f);
}
function autosize() { const t = $q("#qtxt"); t.style.height = "auto"; t.style.height = Math.min(120, t.scrollHeight) + "px"; }

fab.onclick = () => open(true);
$q("#qx").onclick = () => open(false);
$q("#qcoach").onclick = () => open(false);
$q("#qclr").onclick = () => { if (st.busy && st.ctl) st.ctl.abort(); if (window.UniAI) UniAI.clear(); paint(); };
$q("#qform").onsubmit = e => { e.preventDefault(); if (st.busy) { if (st.ctl) st.ctl.abort(); } else send($q("#qtxt").value); };
$q("#qtxt").addEventListener("input", autosize);
$q("#qtxt").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $q("#qform").requestSubmit(); } });
$q("#qatt").onclick = () => $q("#qfile").click();
$q("#qfile").onchange = e => { attach(e.target.files[0]); e.target.value = ""; };
panel.addEventListener("click", e => { const c = e.target.closest("[data-q]"); if (c) send(c.dataset.q); const r = e.target.closest("[data-rmf]"); if (r) { st.files.splice(Number(r.dataset.rmf), 1); paint(); } });
panel.addEventListener("dragover", e => e.preventDefault()); panel.addEventListener("drop", e => { e.preventDefault(); attach(e.dataTransfer.files[0]); });
document.addEventListener("keydown", e => {
  if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); open(); return; }
  if (e.key === "Escape" && st.open && !$("#modal").classList.contains("on")) { open(false); return; }
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !st.open && !e.target.closest("input,textarea,select,[contenteditable]") && !$("#modal").classList.contains("on")) { e.preventDefault(); open(true); }
});
window.addEventListener("hashchange", () => { if (st.open) paint(); });
window.UniQuick = { open, send };
})();
