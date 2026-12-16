/* ══════════════════════════════════════════════════════════════════════════════
   UniHelp v11.2 — Modern Compact UI/UX Controller
   Loads last (after unihelp.js, dashboard.js, mail.js, focus.js).
   • Compact small-scale responsive UI across desktop, tablet & mobile
   • Grouped collapsible desktop sidebar + floating mobile dock + slide-up App Drawer
   • Unified Hubs: Tasks+Planner, Schedule+Semester, Library (Materials+Notes),
     Insights (Analytics+Attendance+Sleep) — all legacy hash URLs preserved
   • ONE Unified Settings Page (Appearance, Sync, Semester, Focus, AI & Privacy,
     Notifications, Security & Data)
   • Command Palette (Ctrl/⌘+K) & smooth route transitions
   ══════════════════════════════════════════════════════════════════════════════ */
(() => {
"use strict";

const UI_KEY = "uh_ui_prefs_v11";
const PRESETS_KEY = "uh_ui_presets_v11";
const DEF_UI = {
  theme: "dark",
  scale: "sm",
  spacing: "compact",
  font: "system",
  accent: "indigo",
  customHex: "#638dff",
  motion: "smooth",
  sideMini: false
};

const FONT_LIST = [
  { id: "system",   name: "System UI",     tag: "Native",    stack: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  { id: "inter",    name: "Inter",         tag: "Geometric", stack: '"Inter", system-ui, sans-serif',          gf: "Inter:wght@400;500;600;700" },
  { id: "jakarta",  name: "Jakarta Sans",  tag: "Rounded",   stack: '"Plus Jakarta Sans", system-ui, sans-serif', gf: "Plus+Jakarta+Sans:wght@400;500;600;700" },
  { id: "humanist", name: "IBM Plex",      tag: "Clean",     stack: '"IBM Plex Sans", system-ui, sans-serif',  gf: "IBM+Plex+Sans:wght@400;500;600;700" },
  { id: "serif",    name: "Newsreader",    tag: "Editorial", stack: '"Newsreader", Georgia, serif',            gf: "Newsreader:opsz,wght@6..72,400;6..72,600;6..72,700" },
  { id: "mono",     name: "JetBrains",     tag: "Code",      stack: '"JetBrains Mono", ui-monospace, monospace', gf: "JetBrains+Mono:wght@400;500;600;700" }
];

const STARTER_PRESETS = [
  { id: "sp-obs",  name: "Obsidian Compact", builtin: true, settings: { theme: "dark",  scale: "sm",  spacing: "compact", font: "inter",    accent: "indigo",  customHex: "#638dff", motion: "smooth", sideMini: false } },
  { id: "sp-pap",  name: "Paper Editorial",  builtin: true, settings: { theme: "light", scale: "md",  spacing: "airy",    font: "serif",    accent: "emerald", customHex: "#059669", motion: "smooth", sideMini: false } },
  { id: "sp-term", name: "Terminal Ultra",   builtin: true, settings: { theme: "dark",  scale: "xs",  spacing: "tight",   font: "mono",     accent: "cyan",    customHex: "#38bdf8", motion: "smooth", sideMini: false } }
];

function sanitizeThemeObj(raw = {}) {
  const pick = (v, arr, fb) => arr.includes(v) ? v : fb;
  const hex = typeof raw.customHex === "string" && /^#[0-9a-f]{6}$/i.test(raw.customHex.trim())
    ? raw.customHex.trim().toLowerCase() : DEF_UI.customHex;
  return {
    theme:     pick(raw.theme,   ["dark", "light", "auto"], DEF_UI.theme),
    scale:     pick(raw.scale,   ["xxs", "xs", "sm", "md"], DEF_UI.scale),
    spacing:   pick(raw.spacing, ["tight", "compact", "airy"], DEF_UI.spacing),
    font:      pick(raw.font,    FONT_LIST.map(f => f.id), DEF_UI.font),
    accent:    pick(raw.accent,  ["indigo", "cyan", "emerald", "violet", "coral", "custom"], DEF_UI.accent),
    customHex: hex,
    motion:    pick(raw.motion,  ["smooth", "reduced"], DEF_UI.motion),
    sideMini:  typeof raw.sideMini === "boolean" ? raw.sideMini : DEF_UI.sideMini
  };
}

const getUI = () => sanitizeThemeObj(Object.assign({}, DEF_UI, load(UI_KEY, {}) || {}));
const setUI = patch => {
  const next = sanitizeThemeObj(Object.assign(getUI(), patch));
  save(UI_KEY, next);
  applyUI(next);
  return next;
};
const getPresets = () => {
  const arr = load(PRESETS_KEY, []);
  return Array.isArray(arr) ? arr : [];
};
const savePresets = list => save(PRESETS_KEY, list);

function ensureWebFont(fontId) {
  const f = FONT_LIST.find(x => x.id === fontId);
  if (!f || !f.gf || !navigator.onLine) return;
  const id = "uh-gfont-" + f.id;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${f.gf}&display=swap`;
  document.head.appendChild(link);
}

function applyCustomAccentVars(root, hex, isLight) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const d = c => Math.max(0, Math.round(c * 0.82));
  const acc2 = "#" + [d(r), d(g), d(b)].map(v => v.toString(16).padStart(2, "0")).join("");
  root.style.setProperty("--acc", hex);
  root.style.setProperty("--acc2", acc2);
  root.style.setProperty("--acc-glow", `rgba(${r}, ${g}, ${b}, ${isLight ? 0.22 : 0.28})`);
  root.style.setProperty("--acc-soft", `rgba(${r}, ${g}, ${b}, ${isLight ? 0.11 : 0.14})`);
}

const sysLightMQ = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)");
function resolvedTheme(pref) {
  if (pref === "auto") return (sysLightMQ && sysLightMQ.matches) ? "light" : "dark";
  return pref === "light" ? "light" : "dark";
}

function applyUI(u = getUI()) {
  const root = document.documentElement;
  const effTheme = resolvedTheme(u.theme);
  root.setAttribute("data-uh-theme", effTheme);
  root.setAttribute("data-uh-scale", u.scale || "sm");
  root.setAttribute("data-uh-space", u.spacing || "compact");
  root.setAttribute("data-uh-font", u.font || "system");
  root.setAttribute("data-uh-accent", u.accent || "indigo");
  root.setAttribute("data-uh-motion", u.motion || "smooth");
  document.body.classList.toggle("uh-side-mini", !!u.sideMini);

  if (u.accent === "custom" && /^#[0-9a-f]{6}$/i.test(u.customHex || "")) {
    applyCustomAccentVars(root, u.customHex, effTheme === "light");
  } else {
    ["--acc", "--acc2", "--acc-glow", "--acc-soft"].forEach(k => root.style.removeProperty(k));
  }
  ensureWebFont(u.font);

  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute("content", effTheme === "light" ? "#f3f6fb" : "#070b14");
  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute("content", effTheme);

  const tb = $("#uh-themebtn");
  if (tb) {
    tb.innerHTML = effTheme === "light" ? "🌙" : "☀️";
    tb.title = effTheme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode";
  }
}
if (sysLightMQ && sysLightMQ.addEventListener) {
  sysLightMQ.addEventListener("change", () => { if (getUI().theme === "auto") applyUI(); });
}
window.addEventListener("online", () => ensureWebFont(getUI().font));
applyUI();

// ───────── Capture original view & bind implementations before wrapping ─────────
const origV = {}, origB = {};
["home", "tasks", "plan", "schedule", "semcal", "focus", "materials", "notes",
 "analytics", "attendance", "sleep", "results", "coach", "people", "mail", "settings", "more"
].forEach(k => {
  if (typeof VIEWS[k] === "function") origV[k] = VIEWS[k];
  if (typeof BIND[k] === "function") origB[k] = BIND[k];
});

// ───────── Crisp SVG Icons for Navigation ─────────
const ICO = {
  home:      '<svg class="ico" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/></svg>',
  tasks:     '<svg class="ico" viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="m8.5 12 2.3 2.3 4.7-4.8"/></svg>',
  schedule:  '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/></svg>',
  focus:     '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/></svg>',
  mail:      '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>',
  materials: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h8M8 11h6"/></svg>',
  analytics: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  results:   '<svg class="ico" viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 0 1-12 0z"/><path d="M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3"/></svg>',
  coach:     '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="M5 17l.9 2.1L8 20l-2.1.9L5 23l-.9-2.1L2 20l2.1-.9z"/></svg>',
  people:    '<svg class="ico" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14a4.5 4.5 0 0 1 4.5 4.5"/></svg>',
  settings:  '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1z"/></svg>',
  apps:      '<svg class="ico" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/></svg>',
  collapse:  '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>'
};

// Keep ROUTES labels clean & unified
ROUTES.home      = [ICO.home,      "Home"];
ROUTES.tasks     = [ICO.tasks,     "Tasks & Plan"];
ROUTES.plan      = [ICO.tasks,     "Tasks & Plan"];
ROUTES.schedule  = [ICO.schedule,  "Schedule"];
ROUTES.semcal    = [ICO.schedule,  "Schedule"];
ROUTES.focus     = [ICO.focus,     "Focus"];
ROUTES.mail      = [ICO.mail,      "Mails"];
ROUTES.materials = [ICO.materials, "Library"];
ROUTES.notes     = [ICO.materials, "Library"];
ROUTES.analytics = [ICO.analytics, "Insights"];
ROUTES.attendance= [ICO.analytics, "Insights"];
ROUTES.sleep     = [ICO.analytics, "Insights"];
ROUTES.results   = [ICO.results,   "Results"];
ROUTES.coach     = [ICO.coach,     "AI Coach"];
ROUTES.people    = [ICO.people,    "People"];
ROUTES.settings  = [ICO.settings,  "Settings"];

// Map legacy routes to their primary hub nav item
const HUB_PARENT = {
  plan: "tasks",
  semcal: "schedule",
  notes: "materials",
  attendance: "analytics",
  sleep: "analytics"
};
const activeNavKey = r => HUB_PARENT[r] || r;

// ───────── Grouped Sidebar + Floating Mobile Dock + Slide-Up Drawer ─────────
const NAV_GROUPS = [
  { label: "Workspace", items: ["home", "tasks", "schedule", "focus", "mail"] },
  { label: "Study",     items: ["materials", "analytics", "results", "coach"] },
  { label: "System",    items: ["people", "settings"] }
];
const DOCK_ITEMS = ["home", "tasks", "schedule", "focus"];
const DRAWER_ITEMS = [
  ["mail",      "Mails"],
  ["materials", "Library"],
  ["notes",     "Notes"],
  ["analytics", "Insights"],
  ["attendance","Attendance"],
  ["sleep",     "Sleep"],
  ["results",   "Results"],
  ["coach",     "AI Coach"],
  ["people",    "People"],
  ["settings",  "Settings"]
];

function ensureShellEnhancements() {
  // 1. Brand header with collapse button
  const brand = $(".brand");
  if (brand && !$("#uh-stog")) {
    brand.innerHTML = `<img src="icons/icon-192.png" alt=""><span class="uh-btxt">UniHelp<span class="uh-bver">v11.2</span></span><button type="button" class="uh-stog" id="uh-stog" title="Toggle compact sidebar">${ICO.collapse}</button>`;
    $("#uh-stog").onclick = () => setUI({ sideMini: !getUI().sideMini });
  }

  // 2. Top bar quick jump + 1-click theme switcher
  const top = $(".top");
  if (top && !$("#uh-cmdbtn")) {
    const syncBtn = $("#syncbtn");
    const cmdBtn = document.createElement("button");
    cmdBtn.type = "button";
    cmdBtn.id = "uh-cmdbtn";
    cmdBtn.className = "uh-topbtn";
    cmdBtn.title = "Quick jump (Ctrl+K)";
    cmdBtn.innerHTML = `<span>⌘</span><span class="uh-hidem">Jump</span><kbd>Ctrl K</kbd>`;
    cmdBtn.onclick = openCommandPalette;

    const themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.id = "uh-themebtn";
    themeBtn.className = "uh-topbtn ic-only";
    const eff = resolvedTheme(getUI().theme);
    themeBtn.innerHTML = eff === "light" ? "🌙" : "☀️";
    themeBtn.title = eff === "light" ? "Switch to Dark Mode" : "Switch to Light Mode";
    themeBtn.onclick = () => {
      const next = resolvedTheme(getUI().theme) === "light" ? "dark" : "light";
      setUI({ theme: next });
      if (route() === "settings") { render.force = true; render(); }
      toast(next === "light" ? "☀️ Light mode" : "🌙 Dark mode");
    };

    if (syncBtn) { top.insertBefore(themeBtn, syncBtn); top.insertBefore(cmdBtn, syncBtn); }
    else { top.append(themeBtn, cmdBtn); }
  }

  // 3. Mobile slide-up App Launcher Drawer
  if (!$("#uh-drawer")) {
    const bg = document.createElement("div");
    bg.id = "uh-drawer-bg";
    const dr = document.createElement("div");
    dr.id = "uh-drawer";
    dr.setAttribute("role", "dialog");
    dr.setAttribute("aria-label", "Apps menu");
    document.body.append(bg, dr);
    bg.onclick = () => toggleDrawer(false);
  }
}

function toggleDrawer(open) {
  const bg = $("#uh-drawer-bg"), dr = $("#uh-drawer"), btn = $("#uh-bmore");
  if (!bg || !dr) return;
  const next = open === undefined ? !dr.classList.contains("on") : !!open;
  if (next) paintDrawer();
  bg.classList.toggle("on", next);
  dr.classList.toggle("on", next);
  if (btn) btn.classList.toggle("on", next);
}

function paintDrawer() {
  const dr = $("#uh-drawer"); if (!dr) return;
  const r = route();
  const mailCnt = ($("#mnb") && !$("#mnb").hidden) ? $("#mnb").textContent : "";
  dr.innerHTML = `
    <div class="uh-dhead">
      <b>Apps &amp; Hubs</b>
      <button type="button" class="btn sm" id="uh-dclose">✕ Close</button>
    </div>
    <div class="uh-dgrid">
      ${DRAWER_ITEMS.map(([k, lbl]) => {
        const ic = (ROUTES[k] && ROUTES[k][0]) || ICO[k] || "•";
        const on = r === k || activeNavKey(r) === k;
        const badge = k === "mail" && mailCnt ? `<span class="uh-nbadge">${esc(mailCnt)}</span>` : "";
        return `<a class="uh-dtile ${on ? "on" : ""}" href="#${k}" data-uh-dgo="${k}">${badge}<span>${ic}</span><span>${esc(lbl)}</span></a>`;
      }).join("")}
    </div>`;
  $("#uh-dclose").onclick = () => toggleDrawer(false);
  $$("[data-uh-dgo]", dr).forEach(a => a.onclick = () => toggleDrawer(false));
}

function pendingTaskCount() {
  try {
    return rows("Main Table").filter(r => r.ID && !/done|complete|cancel/i.test(String(r.Status || ""))).length;
  } catch { return 0; }
}

const _origBuildNav = buildNav;
buildNav = () => {
  ensureShellEnhancements();
  const side = $("#sidenav");
  if (side) {
    const tkCnt = pendingTaskCount();
    side.innerHTML = NAV_GROUPS.map((g, gi) => {
      const links = g.items.filter(k => ROUTES[k]).map(k => {
        const [ic, lbl] = ROUTES[k];
        const extra = k === "mail"
          ? `<span class="nbadge" id="mnb" hidden></span>`
          : (k === "tasks" ? `<span class="uh-nbadge" id="uh-tkb" ${tkCnt ? "" : "hidden"}>${tkCnt > 99 ? "99+" : tkCnt}</span>` : "");
        return `<a href="#${k}" data-r="${k}" title="${esc(lbl)}"><span class="ic">${ic}</span><span class="uh-nlbl">${esc(lbl)}</span>${extra}</a>`;
      }).join("");
      return `${gi ? '<div class="navsep"></div>' : ""}<div class="navh">${esc(g.label)}</div>${links}`;
    }).join("");
  }

  const bnav = $("#bnav");
  if (bnav) {
    bnav.innerHTML = DOCK_ITEMS.map(k => {
      const [ic, lbl] = ROUTES[k];
      const shortLbl = k === "tasks" ? "Tasks" : lbl;
      return `<a href="#${k}" data-r="${k}"><span class="ic">${ic}</span><span>${esc(shortLbl)}</span></a>`;
    }).join("") + `<button type="button" id="uh-bmore" data-r="more"><span class="ic">${ICO.apps}</span><span>Apps</span></button>`;
    $("#uh-bmore").onclick = () => toggleDrawer();
  }
};

// Fallback #more route renders compact launcher grid directly
VIEWS.more = () => `
  <div class="card">
    <h3>Apps &amp; Tools</h3>
    <div class="uh-dgrid">
      ${DRAWER_ITEMS.map(([k, lbl]) => {
        const ic = (ROUTES[k] && ROUTES[k][0]) || "•";
        return `<a class="uh-dtile" href="#${k}"><span>${ic}</span><span>${esc(lbl)}</span></a>`;
      }).join("")}
    </div>
  </div>`;
BIND.more = () => {};

// ───────── Helper: Hub Tab Bar Renderer ─────────
function hubBar(tabs, active) {
  return `<div class="uh-hubbar" role="tablist">${tabs.map(t => `
    <button type="button" class="uh-htab ${t.id === active ? "on" : ""}" data-uh-go="${t.id}" role="tab" aria-selected="${t.id === active}">
      <span>${t.ic}</span><span>${esc(t.label)}</span>${t.cnt ? `<span class="uh-hcnt">${esc(t.cnt)}</span>` : ""}
    </button>`).join("")}</div>`;
}
function bindHubBar() {
  $$("[data-uh-go]").forEach(b => b.onclick = () => {
    const dest = b.dataset.uhGo;
    if (route() !== dest) location.hash = "#" + dest;
  });
}

// ───────── Unified Hub 1: Tasks & Planner (#tasks, #plan) ─────────
const TASK_TABS = [
  { id: "tasks", ic: "✅", label: "Tasks & Deadlines" },
  { id: "plan",  ic: "🧭", label: "Study Planner" }
];
if (origV.tasks) {
  VIEWS.tasks = () => {
    const cnt = pendingTaskCount();
    const tabs = TASK_TABS.map(t => t.id === "tasks" && cnt ? Object.assign({}, t, { cnt }) : t);
    return hubBar(tabs, "tasks") + `<div class="uh-hub-body">${origV.tasks()}</div>`;
  };
  BIND.tasks = () => { bindHubBar(); if (origB.tasks) origB.tasks(); };
}
if (origV.plan) {
  VIEWS.plan = () => hubBar(TASK_TABS, "plan") + `<div class="uh-hub-body">${origV.plan()}</div>`;
  BIND.plan = () => { bindHubBar(); if (origB.plan) origB.plan(); };
}

// ───────── Unified Hub 2: Schedule & Semester Calendar (#schedule, #semcal) ─────────
const SCHED_TABS = [
  { id: "schedule", ic: "📅", label: "Timetable" },
  { id: "semcal",   ic: "📆", label: "Semester Calendar" }
];
if (origV.schedule) {
  VIEWS.schedule = () => hubBar(SCHED_TABS, "schedule") + `<div class="uh-hub-body">${origV.schedule()}</div>`;
  BIND.schedule = () => { bindHubBar(); if (origB.schedule) origB.schedule(); };
}
if (origV.semcal) {
  VIEWS.semcal = () => hubBar(SCHED_TABS, "semcal") + `<div class="uh-hub-body">${origV.semcal()}</div>`;
  BIND.semcal = () => { bindHubBar(); if (origB.semcal) origB.semcal(); };
}

// ───────── Unified Hub 3: Library — Materials & Notes (#materials, #notes) ─────────
const LIB_TABS = [
  { id: "materials", ic: "📚", label: "Materials" },
  { id: "notes",     ic: "🗒", label: "Notes" }
];
if (origV.materials) {
  VIEWS.materials = () => hubBar(LIB_TABS, "materials") + `<div class="uh-hub-body">${origV.materials()}</div>`;
  BIND.materials = () => { bindHubBar(); if (origB.materials) origB.materials(); };
}
if (origV.notes) {
  VIEWS.notes = () => hubBar(LIB_TABS, "notes") + `<div class="uh-hub-body">${origV.notes()}</div>`;
  BIND.notes = () => { bindHubBar(); if (origB.notes) origB.notes(); };
}

// ───────── Unified Hub 4: Insights — Analytics, Attendance & Sleep ─────────
const INS_TABS = [
  { id: "analytics",  ic: "📊", label: "Analytics" },
  { id: "attendance", ic: "🎓", label: "Attendance" },
  { id: "sleep",      ic: "😴", label: "Sleep & Recovery" }
];
if (origV.analytics) {
  VIEWS.analytics = () => hubBar(INS_TABS, "analytics") + `<div class="uh-hub-body">${origV.analytics()}</div>`;
  BIND.analytics = () => { bindHubBar(); if (origB.analytics) origB.analytics(); };
}
if (origV.attendance) {
  VIEWS.attendance = () => hubBar(INS_TABS, "attendance") + `<div class="uh-hub-body">${origV.attendance()}</div>`;
  BIND.attendance = () => { bindHubBar(); if (origB.attendance) origB.attendance(); };
}
if (origV.sleep) {
  VIEWS.sleep = () => hubBar(INS_TABS, "sleep") + `<div class="uh-hub-body">${origV.sleep()}</div>`;
  BIND.sleep = () => { bindHubBar(); if (origB.sleep) origB.sleep(); };
}

// ───────── Dashboard (#home): Compact Quick Action Strip ─────────
if (origV.home) {
  VIEWS.home = () => {
    const qbar = `<div class="uh-qbar">
      <button type="button" class="uh-qbtn pri" id="uh-qtask">＋ Task</button>
      <button type="button" class="uh-qbtn" id="uh-qnote">🗒 Note</button>
      <a class="uh-qbtn" href="#focus">▶ Focus</a>
      <a class="uh-qbtn" href="#plan">🧭 Plan</a>
      <a class="uh-qbtn" href="#coach">✦ AI Coach</a>
      <a class="uh-qbtn" href="#settings">⚙ Settings</a>
    </div>`;
    return qbar + origV.home();
  };
  BIND.home = () => {
    if (origB.home) origB.home();
    const bt = $("#uh-qtask");
    if (bt) bt.onclick = () => {
      if (typeof openTaskForm === "function") openTaskForm();
      else location.hash = "#tasks";
    };
    const bn = $("#uh-qnote");
    if (bn) bn.onclick = () => {
      if (typeof openNoteForm === "function") openNoteForm();
      else location.hash = "#notes";
    };
  };
}

// ───────── AI Coach (#coach): Remove duplicated inline AI Setup box -> Settings ─────────
if (origV.coach) {
  VIEWS.coach = () => {
    const c = Object.assign({ key: "", model: "", autoModel: "", lang: "en" }, load("uh_ai", {}) || {});
    const st = c.key
      ? `<span class="pill ok">Gemini Active · ${esc(c.model || c.autoModel || "auto")}</span>`
      : `<span class="pill warn">Smart Offline Mode</span>`;
    const strip = `<div class="uh-aistrip">
      <span>✦ <b>AI Coach</b></span>${st}
      <span class="tiny">Lang: ${esc((c.lang || "en").toUpperCase())}</span>
      <span class="sp"></span>
      <a class="btn sm" href="#settings?tab=ai">⚙ AI &amp; Privacy Settings</a>
    </div>`;
    return strip + origV.coach();
  };
  BIND.coach = () => {
    if (origB.coach) origB.coach();
    // Hide the legacy inline AI setup card so all AI settings live in unified #settings?tab=ai
    const keyInp = $("#aikey");
    if (keyInp) {
      const setupCard = keyInp.closest(".card");
      if (setupCard) {
        const parentGrid = setupCard.parentElement;
        setupCard.remove();
        if (parentGrid && parentGrid.classList.contains("g2")) {
          parentGrid.classList.remove("g2");
        }
      }
    }
    // Also remove redundant "offline setup below" banner if present
    $$("#view > .notice").forEach(n => {
      if (/AI setup/i.test(n.textContent)) n.remove();
    });
  };
}

// ───────── Focus Studio (#focus): Redirect gear button to Unified Settings ─────────
if (origB.focus) {
  BIND.focus = () => {
    origB.focus();
    const cfgBtn = $("#fx2-cfg");
    if (cfgBtn) {
      cfgBtn.title = "Focus Settings (Unified Settings)";
      cfgBtn.onclick = () => { location.hash = "#settings?tab=focus"; };
    }
  };
}

// ═════════════════════════ ONE UNIFIED SETTINGS PAGE ═════════════════════════
const SET_TABS = [
  { id: "appearance", ic: "🎨", label: "Appearance" },
  { id: "sync",       ic: "☁️", label: "Sync & Cloud" },
  { id: "semester",   ic: "📆", label: "Semester" },
  { id: "focus",      ic: "🍅", label: "Focus & Timer" },
  { id: "ai",         ic: "✦",  label: "AI & Privacy" },
  { id: "notif",      ic: "🔔", label: "Notifications" },
  { id: "security",   ic: "🔒", label: "Security & Data" }
];

function currentSetTab() {
  const m = location.hash.match(/[?&]tab=([a-z]+)/i);
  if (m && SET_TABS.some(t => t.id === m[1])) {
    S.ui.setTab = m[1];
    return m[1];
  }
  return S.ui.setTab || "appearance";
}

function buildPresetPayload(name, settings) {
  return {
    app: "UniHelp",
    type: "theme-preset",
    version: 1,
    name: String(name || "Custom Theme").trim().slice(0, 48),
    exportedAt: new Date().toISOString(),
    settings: sanitizeThemeObj(settings)
  };
}

function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function encodeShareCode(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return "UH1:" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function parsePresetInput(raw) {
  const txt = String(raw || "").trim();
  if (!txt) throw new Error("Paste a JSON preset or UH1: share code first.");
  let parsed;
  if (txt.startsWith("UH1:")) {
    const b64 = txt.slice(4).replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64 + "=".repeat((4 - b64.length % 4) % 4);
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } else {
    parsed = JSON.parse(txt);
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid preset structure.");

  if (parsed.type === "theme-bundle" && Array.isArray(parsed.presets)) {
    const items = parsed.presets.map((p, idx) => ({
      id: "p_" + Date.now() + "_" + idx,
      name: String(p.name || `Imported #${idx + 1}`).trim().slice(0, 48),
      settings: sanitizeThemeObj(p.settings || p)
    }));
    const active = parsed.active ? sanitizeThemeObj(parsed.active) : (items[0] ? items[0].settings : null);
    return { kind: "bundle", items, active };
  }

  const src = parsed.settings && typeof parsed.settings === "object" ? parsed.settings : parsed;
  if (!("theme" in src || "scale" in src || "spacing" in src || "font" in src || "accent" in src)) {
    throw new Error("No recognized UniHelp theme fields found.");
  }
  return {
    kind: "single",
    name: String(parsed.name || "Imported Preset").trim().slice(0, 48),
    settings: sanitizeThemeObj(src)
  };
}

function openPresetImportModal() {
  $("#sheet").innerHTML = `
    <h2>⬆ Import Theme Preset</h2>
    <div class="uh-imp-drop">
      <span class="small">Choose a <code>.json</code> preset file</span>
      <label class="btn sm" style="cursor:pointer">Browse file<input type="file" id="uh-imp-file" accept=".json,application/json" hidden></label>
    </div>
    <label class="f"><span>Or paste JSON / <code>UH1:</code> share code</span>
      <textarea id="uh-imp-txt" rows="5" placeholder='{"app":"UniHelp","type":"theme-preset",...} or UH1:...'></textarea>
    </label>
    <div id="uh-imp-st" class="uh-imp-status">Waiting for preset data…</div>
    <label class="switch"><span>Apply theme immediately</span><input type="checkbox" id="uh-imp-apply" checked></label>
    <label class="switch"><span>Save to My Presets</span><input type="checkbox" id="uh-imp-save" checked></label>
    <div class="row wrap" style="margin-top:8px">
      <button type="button" class="btn pri" id="uh-imp-go" disabled>Import Preset</button>
      <button type="button" class="btn" id="uh-imp-cancel">Cancel</button>
    </div>`;
  $("#modal").classList.add("on");

  let parsedRes = null;
  const st = $("#uh-imp-st"), go = $("#uh-imp-go"), ta = $("#uh-imp-txt");

  const validate = () => {
    try {
      parsedRes = parsePresetInput(ta.value);
      st.className = "uh-imp-status ok";
      if (parsedRes.kind === "bundle") {
        st.textContent = `✓ Valid bundle detected: ${parsedRes.items.length} preset(s)`;
      } else {
        const s = parsedRes.settings;
        st.textContent = `✓ "${parsedRes.name}" · ${s.theme} · ${s.font} · ${s.scale}/${s.spacing} · ${s.accent}`;
      }
      go.disabled = false;
    } catch (err) {
      parsedRes = null;
      st.className = "uh-imp-status err";
      st.textContent = ta.value.trim() ? "✕ " + err.message : "Waiting for preset data…";
      go.disabled = true;
    }
  };

  ta.oninput = validate;
  $("#uh-imp-file").onchange = async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    ta.value = await f.text();
    validate();
  };
  $("#uh-imp-cancel").onclick = closeModal;
  go.onclick = () => {
    if (!parsedRes) return;
    const doApply = $("#uh-imp-apply").checked;
    const doSave  = $("#uh-imp-save").checked;
    if (doSave) {
      const list = getPresets();
      if (parsedRes.kind === "bundle") {
        parsedRes.items.forEach(it => list.unshift(it));
      } else {
        list.unshift({ id: "p_" + Date.now(), name: parsedRes.name, settings: parsedRes.settings });
      }
      savePresets(list.slice(0, 24));
    }
    if (doApply) {
      const target = parsedRes.kind === "bundle" ? parsedRes.active : parsedRes.settings;
      if (target) setUI(target);
    }
    closeModal();
    render.force = true; render();
    toast(parsedRes.kind === "bundle" ? `Imported ${parsedRes.items.length} presets ✓` : `Imported "${parsedRes.name}" ✓`);
  };
}

function accentHexFor(s) {
  const map = { indigo: "#638dff", cyan: "#38bdf8", emerald: "#34d399", violet: "#a78bfa", coral: "#fb7185" };
  return s.accent === "custom" ? (s.customHex || "#638dff") : (map[s.accent] || "#638dff");
}

function setAppearanceHTML() {
  const u = getUI();
  const eff = resolvedTheme(u.theme);
  const themes = [
    ["dark",  "🌙 Dark"],
    ["light", "☀️ Light"],
    ["auto",  "💻 System Auto"]
  ];
  const scales = [
    ["xxs", "Ultra Small"],
    ["xs",  "Extra Small"],
    ["sm",  "Small (Default)"],
    ["md",  "Balanced"]
  ];
  const spaces = [
    ["tight",   "Tight"],
    ["compact", "Compact (Default)"],
    ["airy",    "Relaxed"]
  ];
  const accents = [
    ["indigo",  "Indigo",  eff === "light" ? "#4f46e5" : "#638dff"],
    ["cyan",    "Cyan",    eff === "light" ? "#0284c7" : "#38bdf8"],
    ["emerald", "Emerald", eff === "light" ? "#059669" : "#34d399"],
    ["violet",  "Violet",  eff === "light" ? "#7c3aed" : "#a78bfa"],
    ["coral",   "Coral",   eff === "light" ? "#e11d48" : "#fb7185"]
  ];
  const saved = getPresets();
  const allPresets = [...saved, ...STARTER_PRESETS];

  return `<div class="card">
    <div class="uh-set-head">
      <h2>🎨 Theme, Font &amp; Compact Spacing</h2>
      <span class="pill acc">${esc(eff.toUpperCase())} · ${esc(u.font)} · ${esc(u.scale.toUpperCase())}</span>
    </div>

    <label class="f"><span>Color Theme</span></label>
    <div class="chips">
      ${themes.map(([k, l]) => `<button type="button" class="chip ${u.theme === k ? "on" : ""}" data-uh-th="${k}">${l}</button>`).join("")}
    </div>

    <label class="f"><span>Font Family</span></label>
    <div class="uh-font-grid">
      ${FONT_LIST.map(f => `<button type="button" class="uh-fopt ${u.font === f.id ? "on" : ""}" data-uh-fn="${f.id}">
        <span class="uh-faa" style="font-family:${esc(f.stack)}">Aa</span>
        <span class="uh-fmeta"><b>${esc(f.name)}</b><small>${esc(f.tag)}</small></span>
      </button>`).join("")}
    </div>

    <label class="f"><span>UI Text &amp; Control Size</span></label>
    <div class="chips">
      ${scales.map(([k, l]) => `<button type="button" class="chip ${u.scale === k ? "on" : ""}" data-uh-sc="${k}">${l}</button>`).join("")}
    </div>

    <label class="f"><span>Compact Spacing Rhythm</span></label>
    <div class="chips">
      ${spaces.map(([k, l]) => `<button type="button" class="chip ${u.spacing === k ? "on" : ""}" data-uh-sp="${k}">${l}</button>`).join("")}
    </div>

    <label class="f"><span>Accent Color</span></label>
    <div class="uh-swatches">
      ${accents.map(([k, l, hex]) => `<button type="button" class="uh-swatch ${u.accent === k ? "on" : ""}" data-uh-ac="${k}"><i style="background:${hex}"></i>${l}</button>`).join("")}
      <label class="uh-swatch uh-color-pick ${u.accent === "custom" ? "on" : ""}" title="Pick custom hex accent">
        <i id="uh-chex-dot" style="background:${esc(u.customHex || "#638dff")}"></i><span>Custom</span>
        <input type="color" id="uh-chex" value="${esc(u.customHex || "#638dff")}">
      </label>
    </div>

    <label class="switch"><span>Compact mini sidebar (Desktop)</span><input type="checkbox" id="uh-smini" ${u.sideMini ? "checked" : ""}></label>
    <label class="switch"><span>Reduced animations</span><input type="checkbox" id="uh-sred" ${u.motion === "reduced" ? "checked" : ""}></label>

    <div class="uh-prev-box">
      <div class="row wrap"><span class="tiny" style="font-weight:700;text-transform:uppercase;letter-spacing:.05em">Live Density, Font &amp; Theme Preview</span><span class="sp"></span>
        <button type="button" class="btn sm" id="uh-resetui">↺ Reset defaults</button></div>
      <div class="uh-prev-row">
        <div class="uh-prev-kpi"><b>92%</b><span>Attendance</span></div>
        <div class="uh-prev-kpi"><b>4 / 6</b><span>Focus goal</span></div>
        <div class="uh-prev-kpi"><span class="pill ok">Synced</span> <button type="button" class="btn pri sm" style="margin-top:4px">Action</button></div>
      </div>
    </div>
  </div>

  <div class="card uh-preset-card">
    <div class="uh-set-head">
      <h2>📦 Custom Theme Presets (Export / Import)</h2>
      <span class="pill">${saved.length} saved</span>
    </div>

    <div class="uh-save-row">
      <input type="text" id="uh-pname" placeholder="Name current look (e.g. Night Study)…">
      <button type="button" class="btn pri sm" id="uh-psave">＋ Save Preset</button>
    </div>

    <div class="row wrap" style="margin-bottom:8px">
      <button type="button" class="btn sm" id="uh-pexp">⬇ Export Current JSON</button>
      <button type="button" class="btn sm" id="uh-pcopy">📋 Copy Share Code</button>
      <button type="button" class="btn sm" id="uh-pimp">⬆ Import Preset</button>
      ${saved.length ? `<button type="button" class="btn sm" id="uh-pexpall">📦 Export All (${saved.length})</button>` : ""}
    </div>

    <div class="uh-preset-list">
      ${allPresets.map(p => {
        const bg = p.settings.theme === "light" ? "#f3f6fb" : "#0b1120";
        const acc = accentHexFor(p.settings);
        return `<div class="uh-pitem">
          <span class="uh-pdot" style="background:${bg};--p-acc:${acc}"></span>
          <div class="uh-pmeta" data-uh-papply="${esc(p.id)}" title="Click to apply">
            <b>${esc(p.name)}${p.builtin ? ' <span class="tiny">· Starter</span>' : ""}</b>
            <small>${esc(p.settings.theme)} · ${esc(p.settings.font)} · ${esc(p.settings.scale)}/${esc(p.settings.spacing)}</small>
          </div>
          <div class="uh-pacts">
            <button type="button" class="btn sm ic" data-uh-pdl="${esc(p.id)}" title="Export JSON">⬇</button>
            ${p.builtin ? "" : `<button type="button" class="btn sm ic dan" data-uh-pdel="${esc(p.id)}" title="Delete preset">✕</button>`}
          </div>
        </div>`;
      }).join("")}
    </div>
  </div>`;
}

function setSyncHTML() {
  const s = S.settings, log = load(K.log, []);
  return `<div class="card">
    <div class="uh-set-head"><h2>☁️ Google Sheet &amp; Mail Connection</h2>
      <span class="pill ${s.apiUrl && s.apiKey ? "ok" : "warn"}">${s.apiUrl && s.apiKey ? "Connected" : "Offline only"}</span></div>
    <label class="f"><span>Apps Script Web App URL (ends with /exec)</span><input type="url" id="sUrl" value="${esc(s.apiUrl || "")}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <label class="f"><span>API Key (same as API_KEY in Apps Script)</span><input type="password" id="sKey" value="${esc(s.apiKey || "")}"></label>
    <div class="row wrap">
      <button type="button" class="btn pri" id="sSave">Save &amp; Sync</button>
      <button type="button" class="btn" id="sTest">Test Connection</button>
      <button type="button" class="btn" id="uh-syncnow">↻ Sync Now</button>
    </div>
    <div class="tiny" style="margin-top:9px">Last sync: ${s.lastSync ? esc(new Date(s.lastSync).toLocaleString()) : "never"} · Queued offline changes: ${S.outbox.length}${s.syncErr || S.syncErr ? `<br><span style="color:var(--bad)">Error: ${esc(S.syncErr)}</span>` : ""}</div>
    ${log.length ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line)"><h3>⚠️ Recent Sync Log</h3><div class="tiny" style="white-space:pre-wrap;max-height:130px;overflow:auto">${esc(log.slice(-10).join("\n"))}</div></div>` : ""}
  </div>`;
}

function setSemesterHTML() {
  const sem = rows("SemSettings")[0] || {}, at = rows("AtSettings")[0] || {};
  const basic = `<div class="card" style="margin-bottom:10px">
    <div class="uh-set-head"><h2>🏫 Active Semester</h2><span class="pill acc">${esc(currentSem() || "Not set")}</span></div>
    <div class="fgrid">
      <label class="f"><span>Current semester</span><select id="sSem">${semesters().map(x => `<option ${x === sem.Current_Semester ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      <label class="f"><span>Semester start date</span><input type="date" id="sStart" value="${esc(at["Semester Start Date"] || "")}"></label>
      <label class="f"><span>Skipped weeks</span><input type="number" id="sSkip" value="${esc(at["Skipped Weeks Count"] || 0)}" min="0"></label>
    </div>
    <button type="button" class="btn pri" id="sSemSave">Save Semester</button>
  </div>`;
  // Extract 14-week calendar & break weeks cards from origV.semcal (excluding its notifCard which lives in Notifications tab)
  let calHTML = "";
  if (origV.semcal) {
    const tmp = document.createElement("div");
    tmp.innerHTML = origV.semcal();
    tmp.querySelectorAll(".card").forEach(c => {
      if (c.querySelector("[data-ntf]")) c.remove();
    });
    calHTML = tmp.innerHTML;
  }
  return basic + calHTML;
}

function setFocusHTML() {
  const p = S.settings.pomo;
  const themes = [
    ["obsidian", "Obsidian"], ["botanical", "Botanical"], ["nordic", "Nordic"], ["amber", "Amber"], ["mono", "Mono"]
  ];
  return `<div class="card">
    <div class="uh-set-head"><h2>🍅 Focus Studio &amp; Pomodoro</h2><a class="btn sm" href="#focus">Open Studio →</a></div>
    <div class="fgrid">
      <label class="f"><span>Focus (min)</span><input type="number" id="pF" value="${p.focus}" min="1" max="180"></label>
      <label class="f"><span>Short break (min)</span><input type="number" id="pS" value="${p.short}" min="1" max="60"></label>
      <label class="f"><span>Long break (min)</span><input type="number" id="pL" value="${p.long}" min="1" max="90"></label>
      <label class="f"><span>Long break every</span><input type="number" id="pE" value="${p.longEvery}" min="2" max="10"></label>
      <label class="f"><span>Daily goal (sessions)</span><input type="number" id="pG" value="${p.goal}" min="1" max="30"></label>
      <label class="f"><span>Studio theme</span><select id="pTheme">${themes.map(([k, l]) => `<option value="${k}" ${(p.theme || "obsidian") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f full"><span>Default visual mode</span><select id="pStyle"><option value="timer" ${(p.style || "timer") === "timer" ? "selected" : ""}>Classic Ring Timer</option><option value="plant" ${p.style === "plant" ? "selected" : ""}>Botanical Growing Plant</option></select></label>
    </div>
    ${[["pAB", "autoBreak", "Auto-start breaks"],
       ["pAF", "autoFocus", "Auto-start next focus"],
       ["pTG", "notifyTg", "Telegram notice when focus finishes"],
       ["pCH", "chime", "Play completion chime"],
       ["pWL", "wakeLock", "Keep screen awake while running"],
       ["pHC", "hidePlantClock", "Hide countdown digits in Plant mode"]
      ].map(([id, k, l]) => `<label class="switch"><span>${l}</span><input type="checkbox" id="${id}" ${p[k] ? "checked" : ""}></label>`).join("")}
    <div class="row wrap" style="margin-top:8px"><button type="button" class="btn pri" id="pSave">Save Focus Settings</button></div>
  </div>`;
}

function setAIHTML() {
  const c = Object.assign({ key: "", model: "", autoModel: "", lang: "en", name: "Lahiru" }, load("uh_ai", {}) || {});
  const v = Object.assign({ marks: true, wellbeing: true, contacts: false }, load("uh_ai_view", {}) || {});
  return `<div class="grid g2">
    <div class="card">
      <div class="uh-set-head"><h2>✦ Gemini AI Coach</h2>
        <span class="pill ${c.key ? "ok" : "warn"}">${c.key ? esc(c.model || (c.autoModel ? "auto: " + c.autoModel : "auto")) : "Offline mode"}</span></div>
      <p class="tiny" style="margin:0 0 8px">Free API key from <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">aistudio.google.com/app/apikey</a>. Stored only on this device.</p>
      <label class="f"><span>Gemini API key</span><input type="password" id="uh-aikey" value="${esc(c.key)}" placeholder="AIza…" autocomplete="off"></label>
      <div class="fgrid">
        <label class="f"><span>Reply language</span><select id="uh-ailang">
          <option value="en" ${c.lang === "en" ? "selected" : ""}>English</option>
          <option value="si" ${c.lang === "si" ? "selected" : ""}>සිංහල</option>
          <option value="mix" ${c.lang === "mix" ? "selected" : ""}>Singlish</option>
        </select></label>
        <label class="f"><span>Your name</span><input type="text" id="uh-ainame" value="${esc(c.name || "")}"></label>
      </div>
      <label class="f"><span>Model (empty = automatic)</span><input type="text" id="uh-aimodel" value="${esc(c.model || "")}" placeholder="auto (recommended)"></label>
      <div class="row wrap">
        <button type="button" class="btn pri" id="uh-aisave">Save AI Settings</button>
        <button type="button" class="btn" id="uh-aitest">Test Key</button>
        ${c.key ? `<button type="button" class="btn dan" id="uh-aidel">Remove Key</button>` : ""}
      </div>
    </div>
    <div class="card">
      <div class="uh-set-head"><h2>🛡 AI Data Privacy</h2></div>
      <p class="tiny" style="margin:0 0 8px">Choose which personal sections AI Coach and Quick Chat are allowed to read when answering questions.</p>
      <label class="switch"><span>Share Marks &amp; GPA</span><input type="checkbox" data-uh-aiv="marks" ${v.marks ? "checked" : ""}></label>
      <label class="switch"><span>Share Sleep &amp; Wellbeing logs</span><input type="checkbox" data-uh-aiv="wellbeing" ${v.wellbeing ? "checked" : ""}></label>
      <label class="switch"><span>Share Lecturer Emails &amp; Contacts</span><input type="checkbox" data-uh-aiv="contacts" ${v.contacts ? "checked" : ""}></label>
    </div>
  </div>`;
}

function setNotifHTML() {
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  let ntfCard = "";
  if (origV.semcal) {
    const tmp = document.createElement("div");
    tmp.innerHTML = origV.semcal();
    const found = [...tmp.querySelectorAll(".card")].find(c => c.querySelector("[data-ntf]"));
    if (found) ntfCard = found.outerHTML;
  }
  if (!ntfCard) {
    ntfCard = `<div class="card">
      <div class="uh-set-head"><h2>🔔 Device Notifications</h2><span class="pill ${perm === "granted" ? "ok" : "warn"}">${esc(perm)}</span></div>
      <p class="small muted">Allow browser notifications for Focus timer alerts and class reminders.</p>
      <button type="button" class="btn pri" id="sNotif">${perm === "granted" ? "✅ Notifications enabled" : "Enable notifications"}</button>
    </div>`;
  }
  return ntfCard;
}

function setSecurityHTML() {
  const t = load("uh_trash", []).slice(0, 12);
  return `<div class="grid g2">
    <div class="card">
      <div class="uh-set-head"><h2>🔒 PIN Protection &amp; Backup</h2></div>
      <p class="tiny" style="margin:0 0 8px">PIN guards Google Sheet sync, semester changes, subjects, lecturers, and data resets.</p>
      <div class="row wrap" style="margin-bottom:10px">
        <button type="button" class="btn pri" id="pinSet">${S.settings.pin ? "Change PIN" : "Set PIN"}</button>
        <button type="button" class="btn" id="pinLock">🔒 Lock Now</button>
      </div>
      <h3 style="margin-top:12px">💾 Backup &amp; Cache</h3>
      <div class="row wrap">
        <button type="button" class="btn" id="sExp">Export JSON Backup</button>
        <button type="button" class="btn dan" id="sReset">Clear Local Data</button>
      </div>
      <div class="tiny" style="margin-top:10px">UniHelp v11.2 · Offline-first PWA · All personal data stays in your browser &amp; Google Sheet.</div>
    </div>
    <div class="card">
      <div class="uh-set-head"><h2>♻️ Protected Change History</h2><span class="pill">${t.length}</span></div>
      ${t.length ? t.map((x, i) => `<div class="item">
        <div class="bd">
          <div class="tt">${esc((x.row && (x.row.SubjectName || x.row.Name || x.row.Current_Semester)) || x.id)}</div>
          <div class="mt">${esc(x.sheet)} · ${esc(x.action)} · ${esc(new Date(x.ts).toLocaleString())}</div>
        </div>
        <div class="acts"><button type="button" class="btn sm" data-restore="${i}">Restore</button></div>
      </div>`).join("") : `<div class="empty">No protected changes recorded yet</div>`}
    </div>
  </div>`;
}

VIEWS.settings = () => {
  const tab = currentSetTab();
  let pane = "";
  if (tab === "appearance") pane = setAppearanceHTML();
  else if (tab === "sync") pane = setSyncHTML();
  else if (tab === "semester") pane = setSemesterHTML();
  else if (tab === "focus") pane = setFocusHTML();
  else if (tab === "ai") pane = setAIHTML();
  else if (tab === "notif") pane = setNotifHTML();
  else if (tab === "security") pane = setSecurityHTML();

  return `<div class="uh-set-wrap">
    <nav class="uh-set-nav" aria-label="Settings sections">
      ${SET_TABS.map(t => `<button type="button" class="uh-stab ${t.id === tab ? "on" : ""}" data-uh-stab="${t.id}"><span class="uh-sic">${t.ic}</span><span>${esc(t.label)}</span></button>`).join("")}
    </nav>
    <div class="uh-set-pane">${pane}</div>
  </div>`;
};

BIND.settings = () => {
  $$("[data-uh-stab]").forEach(b => b.onclick = () => {
    S.ui.setTab = b.dataset.uhStab;
    history.replaceState(null, "", "#settings?tab=" + b.dataset.uhStab);
    render.force = true; render();
  });

  // Appearance bindings
  $$("[data-uh-th]").forEach(b => b.onclick = () => { setUI({ theme: b.dataset.uhTh }); render.force = true; render(); toast("Theme updated ✓"); });
  $$("[data-uh-fn]").forEach(b => b.onclick = () => { setUI({ font: b.dataset.uhFn }); render.force = true; render(); toast("Font updated ✓"); });
  $$("[data-uh-sc]").forEach(b => b.onclick = () => { setUI({ scale: b.dataset.uhSc }); render.force = true; render(); toast("Size updated ✓"); });
  $$("[data-uh-sp]").forEach(b => b.onclick = () => { setUI({ spacing: b.dataset.uhSp }); render.force = true; render(); toast("Spacing updated ✓"); });
  $$("[data-uh-ac]").forEach(b => b.onclick = () => { setUI({ accent: b.dataset.uhAc }); render.force = true; render(); });
  if ($("#uh-chex")) {
    $("#uh-chex").oninput = e => {
      setUI({ accent: "custom", customHex: e.target.value });
      const dot = $("#uh-chex-dot");
      if (dot) dot.style.background = e.target.value;
    };
    $("#uh-chex").onchange = () => { render.force = true; render(); toast("Custom accent applied ✓"); };
  }
  if ($("#uh-smini")) $("#uh-smini").onchange = e => setUI({ sideMini: e.target.checked });
  if ($("#uh-sred"))  $("#uh-sred").onchange  = e => setUI({ motion: e.target.checked ? "reduced" : "smooth" });
  if ($("#uh-resetui")) $("#uh-resetui").onclick = () => { setUI(DEF_UI); render.force = true; render(); toast("Appearance reset ✓"); };

  // Theme Preset Save / Apply / Export / Copy / Import bindings
  if ($("#uh-psave")) $("#uh-psave").onclick = () => {
    const inp = $("#uh-pname");
    const name = (inp.value || "").trim() || `Preset ${getPresets().length + 1}`;
    const list = getPresets();
    list.unshift({ id: "p_" + Date.now(), name: name.slice(0, 48), settings: getUI() });
    savePresets(list.slice(0, 24));
    toast(`Saved "${name}" ✓`);
    render.force = true; render();
  };
  if ($("#uh-pexp")) $("#uh-pexp").onclick = () => {
    const name = ($("#uh-pname") && $("#uh-pname").value.trim()) || "unihelp-custom";
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom";
    downloadJSON(buildPresetPayload(name, getUI()), `unihelp-theme-${slug}.json`);
    toast("Preset JSON exported ✓");
  };
  if ($("#uh-pexpall")) $("#uh-pexpall").onclick = () => {
    downloadJSON({
      app: "UniHelp", type: "theme-bundle", version: 1,
      exportedAt: new Date().toISOString(), active: getUI(), presets: getPresets()
    }, `unihelp-themes-${todayStr()}.json`);
    toast("All presets exported ✓");
  };
  if ($("#uh-pcopy")) $("#uh-pcopy").onclick = async () => {
    const name = ($("#uh-pname") && $("#uh-pname").value.trim()) || "UniHelp Theme";
    const code = encodeShareCode(buildPresetPayload(name, getUI()));
    try {
      await navigator.clipboard.writeText(code);
      toast("Share code copied ✓");
    } catch {
      $("#sheet").innerHTML = `<h2>📋 Share Theme Code</h2><textarea rows="4" id="uh-cptxt" readonly>${esc(code)}</textarea><div class="row" style="margin-top:8px"><button type="button" class="btn pri" id="uh-cpdone">Done</button></div>`;
      $("#modal").classList.add("on");
      if ($("#uh-cptxt")) $("#uh-cptxt").onclick = function () { this.select(); };
      if ($("#uh-cpdone")) $("#uh-cpdone").onclick = closeModal;
    }
  };
  if ($("#uh-pimp")) $("#uh-pimp").onclick = openPresetImportModal;

  const findPresetById = id => [...getPresets(), ...STARTER_PRESETS].find(p => p.id === id);
  $$("[data-uh-papply]").forEach(el => el.onclick = () => {
    const p = findPresetById(el.dataset.uhPapply);
    if (!p) return;
    setUI(p.settings);
    render.force = true; render();
    toast(`Applied "${p.name}" ✓`);
  });
  $$("[data-uh-pdl]").forEach(b => b.onclick = () => {
    const p = findPresetById(b.dataset.uhPdl);
    if (!p) return;
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "preset";
    downloadJSON(buildPresetPayload(p.name, p.settings), `unihelp-theme-${slug}.json`);
    toast(`Exported "${p.name}" ✓`);
  });
  $$("[data-uh-pdel]").forEach(b => b.onclick = () => {
    savePresets(getPresets().filter(p => p.id !== b.dataset.uhPdel));
    render.force = true; render();
    toast("Preset deleted");
  });

  // Sync bindings (PIN guarded)
  if ($("#sSave")) $("#sSave").onclick = async () => {
    const u = $("#sUrl").value.trim(), k = $("#sKey").value.trim();
    if (S.settings.apiUrl && (u !== S.settings.apiUrl || k !== S.settings.apiKey) && !(await guard("Changing the Google connection"))) return;
    S.settings.apiUrl = u; S.settings.apiKey = k; persistSettings(); sync(true);
  };
  if ($("#sTest")) $("#sTest").onclick = async () => {
    const url = $("#sUrl").value.trim();
    if (!url) return toast("Paste the URL first");
    try { const r = await fetch(url + (url.includes("?") ? "&" : "?") + "action=ping"); const j = await r.json(); toast(j.ok ? "✅ Connected to UniHelp v" + j.version : "Server replied but not OK"); }
    catch (e) { toast("❌ Can't reach it: " + e.message); }
  };
  if ($("#uh-syncnow")) $("#uh-syncnow").onclick = () => sync(true);

  // Semester bindings (PIN guarded)
  if ($("#sSemSave")) $("#sSemSave").onclick = async () => {
    const sem = $("#sSem").value, st = $("#sStart").value, sk = Number($("#sSkip").value) || 0;
    if (!(await guard("Changing semester settings"))) return;
    const a = rows("SemSettings")[0], b = rows("AtSettings")[0];
    upsert("SemSettings", { ID: a ? a.ID : 1, Current_Semester: sem, Semester_Status: "Active" });
    upsert("AtSettings", { ID: b ? b.ID : 1, "Semester Start Date": st, "Skipped Weeks Count": sk });
    toast("Semester saved ✓");
  };

  // Focus bindings
  if ($("#pSave")) $("#pSave").onclick = () => {
    const p = S.settings.pomo, n = (id, d) => Math.max(1, Number($(id).value) || d);
    Object.assign(p, {
      focus: n("#pF", 25), short: n("#pS", 5), long: n("#pL", 15),
      longEvery: Math.max(2, n("#pE", 4)), goal: n("#pG", 8),
      theme: $("#pTheme").value || "obsidian",
      style: $("#pStyle").value || "timer",
      autoBreak: $("#pAB").checked, autoFocus: $("#pAF").checked,
      notifyTg: $("#pTG").checked, chime: $("#pCH").checked,
      wakeLock: $("#pWL").checked, hidePlantClock: $("#pHC").checked
    });
    persistSettings();
    if (!T.st.running) T.reset();
    toast("Focus settings saved ✓");
  };

  // AI & Privacy bindings
  if ($("#uh-aisave")) {
    const grabAI = () => ({
      key: $("#uh-aikey").value.trim(),
      lang: $("#uh-ailang").value,
      name: $("#uh-ainame").value.trim() || "Student",
      model: $("#uh-aimodel").value.trim()
    });
    $("#uh-aisave").onclick = () => {
      const old = load("uh_ai", {}) || {}, o = grabAI();
      if (o.key !== old.key) save("uh_ai_daily", null);
      save("uh_ai", Object.assign({ v: 2, autoModel: "" }, old, o));
      toast("AI settings saved ✓");
      render.force = true; render();
    };
    $("#uh-aitest").onclick = async () => {
      const old = load("uh_ai", {}) || {}, o = grabAI();
      save("uh_ai", Object.assign({ v: 2, autoModel: "" }, old, o));
      if (!o.key) return toast("Paste your Gemini API key first");
      toast("Testing Gemini key…");
      try {
        const m = o.model || o.autoModel || "gemini-2.5-flash-lite";
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(o.key)}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply OK" }] }], generationConfig: { maxOutputTokens: 16 } })
        });
        if (!r.ok) throw new Error("HTTP " + r.status);
        toast("✅ Gemini key working (" + m + ")");
      } catch (e) { toast("❌ Key test failed: " + e.message); }
    };
    if ($("#uh-aidel")) $("#uh-aidel").onclick = () => {
      if (!confirm("Remove the Gemini API key from this device?")) return;
      const old = load("uh_ai", {}) || {};
      save("uh_ai", Object.assign(old, { key: "", model: "", autoModel: "" }));
      save("uh_ai_models", null); save("uh_ai_daily", null);
      toast("Key removed"); render.force = true; render();
    };
  }
  $$("[data-uh-aiv]").forEach(ch => ch.onchange = () => {
    const v = Object.assign({ marks: true, wellbeing: true, contacts: false }, load("uh_ai_view", {}) || {});
    v[ch.dataset.uhAiv] = ch.checked;
    save("uh_ai_view", v);
    toast("AI privacy updated ✓");
  });

  // Notifications fallback button
  if ($("#sNotif")) $("#sNotif").onclick = async () => {
    if (!("Notification" in window)) return toast("Not supported on this browser");
    const r = await Notification.requestPermission();
    toast(r === "granted" ? "Notifications enabled ✓" : "Permission denied");
    render.force = true; render();
  };

  // Security & Data bindings
  if ($("#pinLock")) $("#pinLock").onclick = () => { G.until = 0; toast("Locked 🔒"); };
  if ($("#pinSet")) $("#pinSet").onclick = async () => {
    if (S.settings.pin && !(await guard("Change PIN"))) return;
    const p = await askPin("New PIN", "Choose a new 4–8 digit PIN.", true); if (!p) return;
    S.settings.pin = { hash: await pinHash(p) }; persistSettings(); closeModal(); toast("PIN updated ✓"); render.force = true; render();
  };
  $$("[data-restore]").forEach(b => b.onclick = async () => {
    if (!(await guard("Restore previous version"))) return;
    const x = load("uh_trash", [])[Number(b.dataset.restore)]; if (!x) return;
    closeModal(); upsert(x.sheet, x.row); toast("Restored ✓");
  });
  if ($("#sExp")) $("#sExp").onclick = () => {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), data: S.data, outbox: S.outbox }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `unihelp-backup-${todayStr()}.json`; a.click();
  };
  if ($("#sReset")) $("#sReset").onclick = async () => {
    if (!(await guard("Clearing local data"))) return;
    closeModal();
    if (S.outbox.length && !confirm(`${S.outbox.length} unsynced changes will be LOST. Continue?`)) return;
    if (!confirm("Clear all local data? (Your Google Sheet is not touched.)")) return;
    localStorage.removeItem(K.data); localStorage.removeItem(K.outbox); S.data = {}; S.outbox = [];
    render.force = true; render(); toast("Local data cleared — sync to reload");
  };
};

// ───────── Quick Command Palette (Ctrl+K / ⌘K) ─────────
function openCommandPalette() {
  const actions = [
    { ic: "🏠", name: "Home Dashboard",       run: () => location.hash = "#home" },
    { ic: "✅", name: "Tasks & Deadlines",    run: () => location.hash = "#tasks" },
    { ic: "🧭", name: "Study Planner",        run: () => location.hash = "#plan" },
    { ic: "📅", name: "Timetable",            run: () => location.hash = "#schedule" },
    { ic: "📆", name: "Semester Calendar",    run: () => location.hash = "#semcal" },
    { ic: "🍅", name: "Focus Studio",         run: () => location.hash = "#focus" },
    { ic: "✉️", name: "Mails",                run: () => location.hash = "#mail" },
    { ic: "📚", name: "Library · Materials",  run: () => location.hash = "#materials" },
    { ic: "🗒", name: "Library · Notes",      run: () => location.hash = "#notes" },
    { ic: "📊", name: "Insights · Analytics", run: () => location.hash = "#analytics" },
    { ic: "🎓", name: "Insights · Attendance",run: () => location.hash = "#attendance" },
    { ic: "😴", name: "Insights · Sleep",     run: () => location.hash = "#sleep" },
    { ic: "🏆", name: "Results & GPA",        run: () => location.hash = "#results" },
    { ic: "✦",  name: "AI Coach",             run: () => location.hash = "#coach" },
    { ic: "👨‍🏫", name: "Subjects & Lecturers", run: () => location.hash = "#people" },
    { ic: "⚙️", name: "Settings (Unified)",   run: () => location.hash = "#settings" },
    { ic: "🎨", name: "Settings · Appearance",run: () => location.hash = "#settings?tab=appearance" },
    { ic: "✦",  name: "Settings · AI & Privacy", run: () => location.hash = "#settings?tab=ai" },
    { ic: "📦", name: "Import Theme Preset",  run: () => openPresetImportModal() },
    { ic: "☀️", name: "Toggle Light / Dark Mode", run: () => { const n = resolvedTheme(getUI().theme) === "light" ? "dark" : "light"; setUI({ theme: n }); toast(n === "light" ? "☀️ Light mode" : "🌙 Dark mode"); } },
    { ic: "↻",  name: "Sync Google Sheet Now",run: () => sync(true) },
    { ic: "⏯",  name: "Start / Pause Focus Timer", run: () => { T.toggle(); toast(T.st.running ? "Focus running ▶" : "Focus paused ⏸"); } }
  ];
  $("#sheet").innerHTML = `
    <h2>⌘ Quick Jump</h2>
    <input type="search" id="uh-cmdq" placeholder="Type a page or action…" autocomplete="off" style="margin-bottom:8px">
    <div id="uh-cmdlist" style="max-height:52vh;overflow:auto"></div>`;
  $("#modal").classList.add("on");
  const draw = q => {
    const f = q.trim().toLowerCase();
    const list = actions.filter(a => !f || a.name.toLowerCase().includes(f));
    $("#uh-cmdlist").innerHTML = list.map((a, i) => `<div class="item" data-cmd="${i}" style="cursor:pointer;padding:6px 4px"><div class="em">${a.ic}</div><div class="bd"><div class="tt">${esc(a.name)}</div></div></div>`).join("") || `<div class="empty">No matching command</div>`;
    $$("[data-cmd]", $("#uh-cmdlist")).forEach(el => el.onclick = () => {
      const it = list[Number(el.dataset.cmd)];
      closeModal();
      if (it) it.run();
    });
  };
  draw("");
  const inp = $("#uh-cmdq");
  inp.oninput = e => draw(e.target.value);
  inp.onkeydown = e => {
    if (e.key === "Enter") { const first = $("[data-cmd]", $("#uh-cmdlist")); if (first) first.click(); }
  };
  setTimeout(() => inp.focus(), 30);
}

document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault(); openCommandPalette();
  } else if (e.key === "Escape") {
    toggleDrawer(false);
  }
});

// ───────── Render Hook: Active Hub Highlight, Badge Sync & Smooth Transitions ─────────
let lastModernRoute = "";
const _modRender = render;
render = function () {
  _modRender.apply(this, arguments);
  const r = ROUTES[route()] ? route() : "home";
  const parent = activeNavKey(r);

  // Sync active highlight on grouped sidebar & mobile dock
  $$("#sidenav [data-r]").forEach(a => a.classList.toggle("on", a.dataset.r === parent));
  const inDock = DOCK_ITEMS.includes(parent);
  $$("#bnav [data-r]").forEach(a => a.classList.toggle("on", a.dataset.r === parent || (!inDock && a.dataset.r === "more")));

  // Update pending task badge
  const tkb = $("#uh-tkb");
  if (tkb) {
    const n = pendingTaskCount();
    tkb.hidden = !n;
    tkb.textContent = n > 99 ? "99+" : n;
  }

  // Smooth route entrance transition
  const v = $("#view");
  if (v && r !== lastModernRoute) {
    lastModernRoute = r;
    v.classList.remove("uh-enter");
    void v.offsetWidth;
    v.classList.add("uh-enter");
  }
};
render.force = _modRender.force;

// Initialize upgraded navigation and render
buildNav();
render.force = true;
render();
})();
