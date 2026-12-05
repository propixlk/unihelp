/* UniHelp v9 add-on (loads last): compact, professional layout.
 * Line icons + grouped sidebar, a two-column dashboard with tabbed lists on Home, a three-column Focus page. */
(() => {
"use strict";
const P = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  coach: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  schedule: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  focus: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  plan: '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  semcal: '<path d="M5 21V4M5 5h12l-2 4 2 4H5"/>',
  sleep: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>',
  analytics: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
  attendance: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 3 9 3 12 0v-5"/>',
  results: '<circle cx="12" cy="9" r="6"/><path d="m9 14-1 7 4-2 4 2-1-7"/>',
  materials: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  notes: '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M18 15c3 .500 4 3 4 6"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};
Object.keys(P).forEach(k => { if (ROUTES[k]) ROUTES[k][0] = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`; });
const GROUPS = [["", ["home", "coach"]], ["Study", ["tasks", "schedule", "focus", "plan", "materials", "notes"]], ["University", ["semcal", "attendance", "results", "people"]], ["Insights", ["analytics", "sleep"]], ["", ["settings"]]];
const link = r => `<a href="#${r}" data-r="${r}"><span class="ic">${ROUTES[r][0]}</span>${ROUTES[r][1]}</a>`;
buildNav = () => {
  const used = new Set(GROUPS.flatMap(g => g[1])), rest = SIDE.filter(r => !used.has(r));
  $("#sidenav").innerHTML = GROUPS.map(([t, l], i) => `${t ? `<div class="navh">${t}</div>` : i ? `<div class="navsep"></div>` : ""}${l.filter(r => ROUTES[r]).map(link).join("")}`).join("") + rest.map(link).join("");
  $("#bnav").innerHTML = BOTTOM.map(link).join("");
};

// ───────── Home dashboard: re-arranges the cards the other files already build ─────────
const _home = VIEWS.home, _bind = BIND.home;
VIEWS.home = () => {
  const t = document.createElement("template"); t.innerHTML = _home();
  const root = t.content, take = sel => { const e = root.querySelector(sel); if (e) e.remove(); return e; };
  const cards = [...root.querySelectorAll(".card")];
  const byH = s => { const c = cards.find(c => { const h = c.querySelector("h3"); return h && h.textContent.trim().startsWith(s); }); if (c) c.remove(); return c; };
  const out = e => e ? e.outerHTML : "";
  const welcome = !Object.keys(S.data).length ? take(".card.hero") : null;
  const hero = take(".card.hero"), focus = byH("🍅 Focus today"), ai = take(".aidaily"), alert = take(".alertcard"), now = take(".nowcard");
  const cal = cards.find(c => c.querySelector(".mcal")); if (cal) cal.remove();
  const lists = [["today", "Today", byH("📅 Today")], ["tomorrow", "Tomorrow", byH("🌙 Tomorrow")], ["deadlines", "Countdown", byH("⏳ Deadline")],
    ["exams", "Exams", byH("📝 Exam countdown")], ["due", "Due soon", byH("⏰ Due in")], ["overdue", "Overdue", byH("⚠️ Overdue")]].filter(x => x[2]);
  const low = byH("🎓 Attendance below"), skip = byH("🎓 Can I skip");
  const phase = cards.find(c => c.querySelector('a[href="#semcal"]') && !c.querySelector("h3 .sp") && c !== hero && !c.matches(".alertcard")); if (phase) phase.remove();
  const tiles = [...root.querySelectorAll(".tiles")].flatMap(g => [...g.children]);
  [...root.querySelectorAll(".tiles")].forEach(g => g.remove());
  const att = tiles.find(x => x.classList.contains("wide"));
  const small = tiles.filter(x => x !== att);
  const left = [...root.querySelectorAll(".card")].filter(c => !c.parentElement.closest || !c.parentElement.closest(".card"));   // anything new/unknown is kept
  const tab = lists.some(x => x[0] === S.ui.homeTab) ? S.ui.homeTab : "today";
  const count = c => c.querySelectorAll(".item").length;
  const agendaCard = `<div class="card tabcard"><div class="tabs" role="tablist">${lists.map(([k, l, c]) => `<button type="button" role="tab" data-htab="${k}" class="${tab === k ? "on" : ""} ${k === "overdue" ? "warn" : ""}">${l}${count(c) ? `<i>${count(c)}</i>` : ""}</button>`).join("")}</div>
    ${lists.map(([k, , c]) => `<div class="card tabpane" data-hpane="${k}" ${tab === k ? "" : "hidden"}>${c.innerHTML}</div>`).join("")}</div>`;
  if (att) { att.classList.remove("wide"); att.classList.add("card", "attcard"); }
  return `${out(welcome)}<div class="dash-top">${out(hero)}${out(focus)}</div>
    <div class="tiles dash-kpi">${small.map(out).join("")}</div>
    <div class="dash"><div class="dcol">${out(now)}${agendaCard}${out(cal)}${out(att)}${att ? "" : out(low)}</div>
    <div class="dcol">${out(alert)}${out(ai)}${out(phase)}${out(skip)}${left.map(out).join("")}</div></div>`;
};
BIND.home = () => {
  _bind();
  $$("[data-htab]").forEach(b => b.onclick = () => {
    S.ui.homeTab = b.dataset.htab;
    $$("[data-htab]").forEach(x => x.classList.toggle("on", x === b));
    $$("[data-hpane]").forEach(x => x.hidden = x.dataset.hpane !== S.ui.homeTab);
  });
};

// ───────── after render: clean headings, Focus in 3 columns on wide screens ─────────
const LEAD = /^[\s\p{Extended_Pictographic}\u{FE0F}\u{200D}]+/u;
const wide = matchMedia("(min-width:1280px)");
function polish(v) {
  $$(".card h3, .tile span", v).forEach(h => { const n = h.firstChild; if (n && n.nodeType === 3 && LEAD.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(LEAD, ""); });
  const w = $(".focuswrap", v), col = w && $(".fxcol", w);
  if (col && wide.matches && !$(".fxmid", w)) {
    const mid = document.createElement("div"); mid.className = "fxcol fxmid";
    [...col.children].filter(c => c.id !== "tcard").forEach(c => mid.appendChild(c));
    col.after(mid); w.classList.add("three");
  }
}
const _r = render;
render = function () { _r.apply(this, arguments); try { polish($("#view")); } catch (e) { console.error(e); } };
wide.addEventListener("change", () => { render.force = true; render(); });

buildNav(); render.force = true; render();
})();
