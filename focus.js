/* UniHelp v10.7 — Modern Focus Studio (loads after mail.js; leaves all other pages & sync untouched).
 * • Unified 2-column studio with zero duplicate cards (isolated #fx2-card so legacy #tcard hooks never touch it).
 * • 6-species continuous SVG Botanical Growth Engine (zero planting bugs / no tick clashes).
 * • 5 studio themes (Obsidian, Botanical, Nordic, Amber, Mono) scoped to Focus, Zen & Pop-out.
 * • 3-tier Pop-out Timer (Document PiP -> Canvas Video PiP -> Draggable Floating Widget). */
(() => {
"use strict";

const K_FS = "uh_focus_studio";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
const ease = t => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
const seg = (p, a, b) => ease((p - a) / (b - a));

// ───────── Persistent Focus Studio Extras (separate from uh_plus so Sleep/Plan stay untouched) ─────────
function loadFS() {
  const d = Object.assign({
    tab: "queue",
    intention: "",
    tech: "classic",
    plants: {},
    distractions: [],
    reflections: []
  }, load(K_FS, {}) || {});
  if (!d._migrated) {
    try {
      const legacy = (load("uh_plus", {}) || {}).dist;
      if (Array.isArray(legacy) && legacy.length && !d.distractions.length) {
        d.distractions = legacy.slice(-150);
      }
    } catch { }
    d._migrated = true;
    save(K_FS, d);
  }
  return d;
}
const FS = loadFS();
const saveFS = () => save(K_FS, FS);

// ───────── Themes ─────────
const THEMES = [
  { id: "obsidian", name: "Obsidian", dot: "#ff7a59" },
  { id: "botanical", name: "Botanical", dot: "#34d399" },
  { id: "nordic", name: "Nordic", dot: "#38bdf8" },
  { id: "amber", name: "Amber", dot: "#f59e0b" },
  { id: "mono", name: "Mono", dot: "#cbd5e1" }
];
const THEME_MAP = { midnight: "obsidian", forest: "botanical", ocean: "nordic", espresso: "amber", slate: "mono" };
function curTheme() {
  const raw = S.settings.pomo.theme || "obsidian";
  const mapped = THEME_MAP[raw] || raw;
  return THEMES.some(t => t.id === mapped) ? mapped : "obsidian";
}
function isPlantMode() { return S.settings.pomo.style === "plant"; }

// ───────── Presets, Study Techniques & Distractions ─────────
const PRESETS = [
  { id: "sprint", label: "15m Sprint", focus: 15, short: 3, long: 10 },
  { id: "classic", label: "25m Classic", focus: 25, short: 5, long: 15 },
  { id: "deep", label: "50m Deep", focus: 50, short: 10, long: 20 },
  { id: "flow", label: "90m Flow", focus: 90, short: 15, long: 30 }
];

const TECHNIQUES = [
  { id: "classic", name: "🍅 Pomodoro (25/5)", f: 25, s: 5, l: 15, tip: "Work in crisp 25m sprints with 5m resets. Best for assignments & problem sets." },
  { id: "deep", name: "🧠 Deep Work (50/10)", f: 50, s: 10, l: 20, tip: "Longer immersion block for coding, lab reports, and heavy reading." },
  { id: "feynman", name: "✍️ Feynman Sprint (30/5)", f: 30, s: 5, l: 15, tip: "Study for 25m, then spend the last 5m explaining the concept in plain words." },
  { id: "ultradian", name: "⚡ Ultradian Flow (90/20)", f: 90, s: 20, l: 30, tip: "Matches natural 90-minute brain focus cycles for exam prep & past papers." }
];

const DISTRACTIONS = [
  { k: "Phone", ic: "📱" }, { k: "Social", ic: "💬" }, { k: "Fatigue", ic: "😴" }, { k: "Noise", ic: "🔊" },
  { k: "Mind", ic: "💭" }, { k: "Tabs", ic: "🌐" }, { k: "Snack", ic: "☕" }, { k: "Other", ic: "✨" }
];

// ───────── 6-Species Botanical Growth Engine ─────────
const SPECIES = [
  { id: "auto", ic: "✨", name: "Auto" },
  { id: "sunflower", ic: "🌻", name: "Sunflower" },
  { id: "sakura", ic: "🌸", name: "Sakura" },
  { id: "monstera", ic: "🪴", name: "Monstera" },
  { id: "bonsai", ic: "🎍", name: "Bonsai" },
  { id: "cactus", ic: "🌵", name: "Desert" },
  { id: "lotus", ic: "🪷", name: "Lotus" }
];
const SPECIES_MAP = Object.fromEntries(SPECIES.map(s => [s.id, s]));

function resolveSpecies(sel, mins) {
  if (sel && sel !== "auto" && SPECIES_MAP[sel]) return sel;
  const m = Number(mins) || S.settings.pomo.focus || 25;
  if (m >= 60) return "lotus";
  if (m >= 45) return "sakura";
  if (m >= 30) return "bonsai";
  if (m >= 20) return "sunflower";
  return "monstera";
}

function speciesForRow(r) {
  if (r.ID && FS.plants[r.ID] && SPECIES_MAP[FS.plants[r.ID]]) return SPECIES_MAP[FS.plants[r.ID]];
  const sp = resolveSpecies("auto", Number(r.Minutes) || 25);
  return SPECIES_MAP[sp] || SPECIES_MAP.sunflower;
}

function growthState() {
  const st = T.st;
  const total = Math.max(1, Number(st.total || T.dur(st.mode)) || 1500);
  const left = clamp(T.left(), 0, total);
  const rawP = clamp(1 - left / total, 0, 1);
  const isBreak = st.mode !== "focus";
  const p = isBreak ? 1 : rawP;
  const activeMins = Math.round(total / 60);
  const sp = resolveSpecies(S.settings.pomo.species || "auto", activeMins);
  const spObj = SPECIES_MAP[sp] || SPECIES_MAP.sunflower;

  let stageIdx = 0, stageName = "Ready to plant";
  if (isBreak) { stageIdx = 6; stageName = `${spObj.name} · Resting in Bloom`; }
  else if (!st.running && rawP < 0.005) { stageIdx = 0; stageName = `Seed ready · ${spObj.name}`; }
  else if (rawP < 0.16) { stageIdx = 1; stageName = "Germinating"; }
  else if (rawP < 0.38) { stageIdx = 2; stageName = "First Sprout"; }
  else if (rawP < 0.68) { stageIdx = 3; stageName = "Growing Foliage"; }
  else if (rawP < 0.94) { stageIdx = 4; stageName = "Budding"; }
  else { stageIdx = 5; stageName = `${spObj.name} · Full Bloom!`; }

  return { p, rawP, isBreak, sp, spObj, stageIdx, stageName, left, total };
}

let svgUid = 0;
function buildPlantSVG(sp, p, isBreak) {
  p = clamp(Number(p) || 0, 0, 1);
  const gid = "fp" + (++svgUid);
  const glowOp = lerp(0.14, isBreak ? 0.42 : 0.55, p).toFixed(2);
  const bloom = seg(p, 0.72, 1.0);
  const foliage = seg(p, 0.28, 0.80);
  const sprout = seg(p, 0.02, 0.32);
  const stemH = lerp(0, 74, seg(p, 0.06, 0.75));
  const stemTop = 158 - stemH;

  const isLotus = sp === "lotus";
  const isBonsai = sp === "bonsai";
  let pot = "";
  if (isLotus) {
    pot = `
      <ellipse cx="110" cy="176" rx="56" ry="18" fill="url(#${gid}w)" stroke="#67e8f9" stroke-opacity=".35" stroke-width="1.5"/>
      <ellipse cx="110" cy="175" rx="42" ry="11" fill="none" stroke="#a5f3fc" stroke-opacity=".22" stroke-width="1"/>
      <path d="M56 176 Q66 204 110 204 Q154 204 164 176 Z" fill="#1e293b" stroke="#475569" stroke-width="1.2"/>`;
  } else if (isBonsai) {
    pot = `
      <path d="M56 168 L164 168 L156 196 Q154 202 146 202 L74 202 Q66 202 64 196 Z" fill="url(#${gid}p)" stroke="#64748b" stroke-opacity=".4" stroke-width="1.2"/>
      <rect x="52" y="162" width="116" height="9" rx="4.5" fill="#475569"/>
      <ellipse cx="110" cy="166" rx="50" ry="7" fill="#3b2618"/>`;
  } else {
    pot = `
      <path d="M72 162 L148 162 L138 202 Q136 206 130 206 L90 206 Q84 206 82 202 Z" fill="url(#${gid}p)"/>
      <rect x="66" y="154" width="88" height="12" rx="6" fill="#d97757"/>
      <ellipse cx="110" cy="160" rx="37" ry="6.5" fill="#462b1c"/>`;
  }

  let body = "";
  if (p < 0.03) {
    body = `
      <ellipse cx="110" cy="157" rx="7" ry="4.5" fill="#c08457" stroke="#f5cfa0" stroke-width="1"/>
      <circle cx="110" cy="156" r="13.0" fill="none" stroke="#34d399" stroke-opacity=".35" stroke-dasharray="3 3"/>`;
  } else if (sp === "cactus") {
    const h = lerp(16, 78, seg(p, 0.03, 0.82));
    const w = lerp(12, 26, seg(p, 0.03, 0.7));
    const y = 160 - h;
    const arm = seg(p, 0.38, 0.78);
    body = `
      <g>
        ${arm > 0.05 ? `<path d="M${110 - w * 0.45} ${y + h * 0.56} Q${110 - w - 18 * arm} ${y + h * 0.56} ${110 - w - 15 * arm} ${y + h * 0.56 - 28 * arm}" fill="none" stroke="#22c55e" stroke-width="${lerp(6, 13, arm).toFixed(1)}" stroke-linecap="round"/>` : ""}
        ${arm > 0.25 ? `<path d="M${110 + w * 0.45} ${y + h * 0.46} Q${110 + w + 18 * arm} ${y + h * 0.46} ${110 + w + 14 * arm} ${y + h * 0.46 - 24 * arm}" fill="none" stroke="#16a34a" stroke-width="${lerp(5, 12, arm).toFixed(1)}" stroke-linecap="round"/>` : ""}
        <rect x="${(110 - w / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(h + 4).toFixed(1)}" rx="${(w / 2).toFixed(1)}" fill="url(#${gid}g)"/>
        <line x1="110" y1="${(y + 6).toFixed(1)}" x2="110" y2="159" stroke="#86efac" stroke-opacity=".35" stroke-width="1.5"/>
        ${bloom > 0.05 ? `<g transform="translate(110 ${(y + 1).toFixed(1)}) scale(${bloom.toFixed(2)})">
          ${[-50, -25, 0, 25, 50].map(a => `<ellipse cx="0" cy="-9" rx="5.5" ry="11" fill="#fb7185" transform="rotate(${a})"/>`).join("")}
          <circle cx="0" cy="-3" r="5" fill="#fde047"/>
        </g>` : ""}
      </g>`;
  } else if (sp === "lotus") {
    const padS = seg(p, 0.05, 0.55);
    const flS = seg(p, 0.35, 1.0);
    body = `
      <g>
        <g transform="translate(82 172) scale(${padS.toFixed(2)})"><ellipse cx="0" cy="0" rx="22" ry="8" fill="#15803d"/><path d="M0 0 L18 -4" stroke="#0f172a" stroke-width="2"/></g>
        <g transform="translate(138 172) scale(${padS.toFixed(2)})"><ellipse cx="0" cy="0" rx="22" ry="8" fill="#16a34a"/><path d="M0 0 L-18 -4" stroke="#0f172a" stroke-width="2"/></g>
        <path d="M110 174 Q108 ${lerp(172, 134, flS).toFixed(1)} 110 ${lerp(168, 118, flS).toFixed(1)}" fill="none" stroke="#22c55e" stroke-width="4" stroke-linecap="round"/>
        ${flS > 0.05 ? `<g transform="translate(110 ${lerp(166, 116, flS).toFixed(1)}) scale(${lerp(0.25, 1.05, flS).toFixed(2)})">
          ${[-68, -44, -22, 0, 22, 44, 68].map((a, i) => `<ellipse cx="0" cy="-16" rx="9" ry="22" fill="${i % 2 ? "#fde68a" : "#fbcfe8"}" fill-opacity=".92" transform="rotate(${a})"/>`).join("")}
          ${[-30, 0, 30].map(a => `<ellipse cx="0" cy="-13" rx="7" ry="16" fill="#fffbeb" transform="rotate(${a})"/>`).join("")}
          <circle cx="0" cy="-4" r="7" fill="#fbbf24"/>
        </g>` : ""}
      </g>`;
  } else if (sp === "sakura" || sp === "bonsai") {
    const isSak = sp === "sakura";
    const tH = lerp(12, 80, seg(p, 0.03, 0.72));
    const topY = 164 - tH;
    const br = seg(p, 0.25, 0.78);
    const crown = seg(p, 0.42, 1.0);
    const c1 = isSak ? "#f9a8d4" : "#22c55e", c2 = isSak ? "#fbcfe8" : "#4ade80", c3 = isSak ? "#f472b6" : "#15803d";
    body = `
      <g>
        <path d="M110 165 C96 ${165 - tH * 0.35} 124 ${165 - tH * 0.68} 108 ${topY.toFixed(1)}" fill="none" stroke="#784a31" stroke-width="${lerp(4, 11, seg(p, 0.05, 0.7)).toFixed(1)}" stroke-linecap="round"/>
        ${br > 0.05 ? `
          <path d="M107 ${(topY + tH * 0.36).toFixed(1)} Q${107 - 24 * br} ${(topY + tH * 0.2).toFixed(1)} ${107 - 36 * br} ${(topY + tH * 0.08).toFixed(1)}" fill="none" stroke="#6b3f28" stroke-width="${lerp(2, 6, br).toFixed(1)}" stroke-linecap="round"/>
          <path d="M111 ${(topY + tH * 0.26).toFixed(1)} Q${111 + 24 * br} ${(topY + tH * 0.14).toFixed(1)} ${111 + 36 * br} ${(topY + tH * 0.04).toFixed(1)}" fill="none" stroke="#6b3f28" stroke-width="${lerp(2, 6, br).toFixed(1)}" stroke-linecap="round"/>` : ""}
        ${crown > 0.05 ? `
          <g opacity="${lerp(0.4, 1, crown).toFixed(2)}">
            <ellipse cx="72.0" cy="${(topY + 14).toFixed(1)}" rx="${(24 * crown).toFixed(1)}" ry="${(15 * crown).toFixed(1)}" fill="${c3}"/>
            <ellipse cx="148.0" cy="${(topY + 12).toFixed(1)}" rx="${(23 * crown).toFixed(1)}" ry="${(14 * crown).toFixed(1)}" fill="${c3}"/>
            <ellipse cx="110" cy="${(topY - 2).toFixed(1)}" rx="${(34 * crown).toFixed(1)}" ry="${(22 * crown).toFixed(1)}" fill="${c1}"/>
            <ellipse cx="92" cy="${(topY + 4).toFixed(1)}" rx="${(22 * crown).toFixed(1)}" ry="${(15 * crown).toFixed(1)}" fill="${c2}"/>
            <ellipse cx="128" cy="${(topY + 4).toFixed(1)}" rx="${(21 * crown).toFixed(1)}" ry="${(14 * crown).toFixed(1)}" fill="${c2}"/>
          </g>` : ""}
      </g>`;
  } else if (sp === "monstera") {
    const l1 = seg(p, 0.05, 0.55), l2 = seg(p, 0.25, 0.80), l3 = seg(p, 0.50, 1.0);
    const leaf = (x, y, rot, sc, col) => sc <= 0.04 ? "" : `
      <g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc.toFixed(2)})">
        <path d="M0 0 C-22 -14 -24 -44 0 -54 C24 -44 22 -14 0 0 Z" fill="${col}"/>
        <path d="M0 -3 L0 -46" stroke="#bbf7d0" stroke-opacity=".55" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M-14 -22 L-4 -26 M14 -22 L4 -26 M-12 -34 L-3 -37 M12 -34 L3 -37" stroke="#082018" stroke-opacity=".42" stroke-width="2.2" stroke-linecap="round"/>
      </g>`;
    body = `
      <g>
        <path d="M110 160 Q98 138 ${lerp(110, 82, l1).toFixed(1)} ${lerp(156, 118, l1).toFixed(1)}" fill="none" stroke="#15803d" stroke-width="4" stroke-linecap="round"/>
        <path d="M110 160 Q122 136 ${lerp(110, 138, l2).toFixed(1)} ${lerp(156, 116, l2).toFixed(1)}" fill="none" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
        <path d="M110 160 Q109 130 110 ${lerp(156, 100, l3).toFixed(1)}" fill="none" stroke="#22c55e" stroke-width="4.5" stroke-linecap="round"/>
        ${leaf(lerp(110, 82, l1).toFixed(1), lerp(156, 118, l1).toFixed(1), -34, l1 * 0.9, "#15803d")}
        ${leaf(lerp(110, 138, l2).toFixed(1), lerp(156, 116, l2).toFixed(1), 32, l2 * 0.94, "#16a34a")}
        ${leaf(110, lerp(156, 100, l3).toFixed(1), 0, l3 * 1.08, "#22c55e")}
      </g>`;
  } else {
    const bud = seg(p, 0.56, 0.82);
    const petals = Array.from({ length: 12 }, (_, i) => {
      const a = i * 30;
      return `<ellipse cx="0" cy="-19" rx="5.5" ry="13" fill="${i % 2 ? "#facc15" : "#fbbf24"}" transform="rotate(${a})"/>`;
    }).join("");
    body = `
      <g>
        <path d="M110 159 Q${(110 - 5 * sprout).toFixed(1)} ${(159 - stemH * 0.5).toFixed(1)} 110 ${stemTop.toFixed(1)}" fill="none" stroke="#22c55e" stroke-width="${lerp(3, 6, foliage).toFixed(1)}" stroke-linecap="round"/>
        ${sprout > 0.05 ? `
          <g transform="translate(109 ${(159 - stemH * 0.34).toFixed(1)}) rotate(-42) scale(${sprout.toFixed(2)})"><ellipse cx="-11" cy="0" rx="13" ry="6.5" fill="#4ade80"/></g>
          <g transform="translate(111 ${(159 - stemH * 0.38).toFixed(1)}) rotate(42) scale(${sprout.toFixed(2)})"><ellipse cx="11" cy="0" rx="13" ry="6.5" fill="#22c55e"/></g>` : ""}
        ${foliage > 0.1 ? `
          <g transform="translate(108 ${(159 - stemH * 0.68).toFixed(1)}) rotate(-28) scale(${foliage.toFixed(2)})"><ellipse cx="-16" cy="0" rx="18" ry="9" fill="#16a34a"/></g>
          <g transform="translate(112 ${(159 - stemH * 0.64).toFixed(1)}) rotate(28) scale(${foliage.toFixed(2)})"><ellipse cx="16" cy="0" rx="18" ry="9" fill="#22c55e"/></g>` : ""}
        ${bud > 0.05 && bloom < 0.15 ? `<circle cx="110" cy="${(stemTop - 3).toFixed(1)}" r="${(8 * bud).toFixed(1)}" fill="#84cc16" stroke="#fde047" stroke-width="1.5"/>` : ""}
        ${bloom > 0.05 ? `<g transform="translate(110 ${(stemTop - 2).toFixed(1)}) scale(${bloom.toFixed(2)})">${petals}<circle cx="0" cy="0" r="11.5" fill="#713f12"/><circle cx="0" cy="0" r="8" fill="#451a03"/></g>` : ""}
      </g>`;
  }

  const sparkles = p >= 0.92 ? `
    <g fill="#fef08a" opacity="${lerp(0, 0.9, (p - 0.92) / 0.08).toFixed(2)}">
      <circle cx="56" cy="76" r="2.2"/><circle cx="166" cy="84" r="2.6"/><circle cx="148" cy="48" r="1.8"/><circle cx="74" cy="46" r="2"/>
    </g>` : "";

  return `<svg viewBox="0 0 220 220" aria-hidden="true">
    <defs>
      <radialGradient id="${gid}aura" cx="50%" cy="44%" r="50%">
        <stop offset="0%" stop-color="${sp === "sakura" ? "#f9a8d4" : sp === "sunflower" ? "#fde047" : "#34d399"}" stop-opacity="${glowOp}"/>
        <stop offset="100%" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${gid}p" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${isBonsai ? "#475569" : "#c25e3e"}"/>
        <stop offset="100%" stop-color="${isBonsai ? "#1e293b" : "#8b3a22"}"/>
      </linearGradient>
      <linearGradient id="${gid}g" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#22c55e"/><stop offset="100%" stop-color="#15803d"/>
      </linearGradient>
      <linearGradient id="${gid}w" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0ea5e9" stop-opacity=".55"/><stop offset="100%" stop-color="#0369a1" stop-opacity=".8"/>
      </linearGradient>
    </defs>
    <circle cx="110" cy="108" r="92" fill="url(#${gid}aura)"/>
    ${sparkles}
    ${body}
    ${pot}
  </svg>`;
}

// ───────── Timer Enhancements: ±5m Adjust + Post-Session Completion Hook ─────────
let justDone = null;
function adjustTime(deltaSec) {
  const st = T.st;
  const cur = T.left();
  const next = clamp(Math.round(cur + deltaSec), 60, 180 * 60);
  const diff = next - cur;
  if (st.running) {
    st.endAt = Date.now() + next * 1000;
    st.total = Math.max(next, (st.total || T.dur(st.mode)) + diff);
  } else {
    st.remaining = next;
    st.total = st.startedAt ? Math.max(next, (st.total || T.dur(st.mode)) + diff) : next;
  }
  T.persist();
  T.tickNow();
  syncFocusUI();
}

function applyPreset(f, s, l, techId) {
  if (T.st.running && !confirm("Timer is running. Apply this preset and reset the current timer?")) return;
  Object.assign(S.settings.pomo, { focus: f, short: s, long: l });
  if (techId) { FS.tech = techId; saveFS(); }
  persistSettings();
  T.reset();
  render.force = true;
  render();
  toast(`Preset set: ${f}m focus · ${s}m break`);
}

const _origComplete = T.complete;
T.complete = function () {
  const wasFocus = T.st.mode === "focus";
  const mins = Math.max(1, Math.round((T.st.total || T.dur("focus")) / 60));
  const sp = resolveSpecies(S.settings.pomo.species || "auto", mins);
  const taskName = (T.task() && T.task().Name) || FS.intention || "Focus";
  const beforeIds = new Set(rows("Pomodoro").map(r => r.ID));
  const res = _origComplete.apply(this, arguments);
  if (wasFocus) {
    const newest = rows("Pomodoro").find(r => r.ID && !beforeIds.has(r.ID));
    if (newest) { FS.plants[newest.ID] = sp; saveFS(); }
    justDone = { mins, task: taskName, sp, id: newest ? newest.ID : uid(), at: Date.now() };
    if (route() === "focus") { render.force = true; render(); }
  }
  return res;
};

// ───────── Focus Level, XP & Achievements ─────────
function gardenMetrics(fs) {
  const allFocus = rows("Pomodoro").filter(r => norm(r.Type) === "focus");
  const totalSessions = allFocus.length;
  const totalMin = allFocus.reduce((a, r) => a + (Number(r.Minutes) || 0), 0);
  const maxSession = allFocus.reduce((a, r) => Math.max(a, Number(r.Minutes) || 0), 0);
  const xp = totalMin * 2 + totalSessions * 10;
  const level = Math.floor(Math.sqrt(xp / 60)) + 1;
  const curLvlXp = Math.pow(level - 1, 2) * 60;
  const nextLvlXp = Math.pow(level, 2) * 60;
  const lvlPct = clamp(Math.round((xp - curLvlXp) / Math.max(1, nextLvlXp - curLvlXp) * 100), 0, 100);
  const titles = ["Seedling", "Sprout", "Focused Mind", "Deep Scholar", "Flow Builder", "Botanist", "Master of Focus", "Grand Sage"];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  const badges = [
    { ic: "🌱", name: "First Seed", req: "1 session", on: totalSessions >= 1 },
    { ic: "🌻", name: "Sun Grower", req: "5 sessions", on: totalSessions >= 5 },
    { ic: "🌸", name: "Sakura Bloom", req: "15 sessions", on: totalSessions >= 15 },
    { ic: "🔥", name: "3-Day Streak", req: "3d streak", on: fs.streak >= 3 },
    { ic: "⚡", name: "7-Day Streak", req: "7d streak", on: fs.streak >= 7 },
    { ic: "🪷", name: "Deep Flow", req: "60m+ session", on: maxSession >= 60 },
    { ic: "🎯", name: "Daily Goal", req: "Hit goal", on: fs.todaySessions >= (S.settings.pomo.goal || 8) },
    { ic: "🏆", name: "10h Club", req: "600+ mins", on: totalMin >= 600 }
  ];
  return { allFocus, totalSessions, totalMin, maxSession, xp, level, lvlPct, title, badges };
}

// ───────── Focus Settings Modal (uses existing #modal / #sheet) ─────────
function openFocusSettings() {
  const p = S.settings.pomo;
  $("#sheet").innerHTML = `
    <h2>⚙ Focus Studio Settings</h2>
    <form id="fx2-sfrm">
      <div class="fgrid">
        <label class="f"><span>Focus (min)</span><input type="number" name="focus" value="${p.focus}" min="1" max="180" required></label>
        <label class="f"><span>Short break (min)</span><input type="number" name="short" value="${p.short}" min="1" max="60" required></label>
        <label class="f"><span>Long break (min)</span><input type="number" name="long" value="${p.long}" min="1" max="90" required></label>
        <label class="f"><span>Long break every</span><input type="number" name="longEvery" value="${p.longEvery}" min="2" max="10" required></label>
        <label class="f full"><span>Daily goal (sessions)</span><input type="number" name="goal" value="${p.goal}" min="1" max="30" required></label>
      </div>
      <label class="switch"><span>Auto-start breaks</span><input type="checkbox" name="autoBreak" ${p.autoBreak ? "checked" : ""}></label>
      <label class="switch"><span>Auto-start next focus</span><input type="checkbox" name="autoFocus" ${p.autoFocus ? "checked" : ""}></label>
      <label class="switch"><span>Telegram notice when focus finishes</span><input type="checkbox" name="notifyTg" ${p.notifyTg ? "checked" : ""}></label>
      <label class="switch"><span>Completion chime</span><input type="checkbox" name="chime" ${p.chime ? "checked" : ""}></label>
      <label class="switch"><span>Keep screen awake while running</span><input type="checkbox" name="wakeLock" ${p.wakeLock ? "checked" : ""}></label>
      <div class="row wrap" style="margin-top:12px">
        <span class="sp"></span>
        <button type="button" class="btn" id="fx2-scan">Cancel</button>
        <button class="btn pri">Save</button>
      </div>
    </form>`;
  $("#modal").classList.add("on");
  $("#fx2-scan").onclick = closeModal;
  $("#fx2-sfrm").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const num = (k, d, lo = 1) => Math.max(lo, Number(fd.get(k)) || d);
    Object.assign(S.settings.pomo, {
      focus: num("focus", 25), short: num("short", 5), long: num("long", 15),
      longEvery: num("longEvery", 4, 2), goal: num("goal", 8),
      autoBreak: fd.has("autoBreak"), autoFocus: fd.has("autoFocus"),
      notifyTg: fd.has("notifyTg"), chime: fd.has("chime"), wakeLock: fd.has("wakeLock")
    });
    persistSettings();
    if (!T.st.running) T.reset();
    closeModal();
    render.force = true;
    render();
    toast("Focus settings saved ✓");
  };
}

// ───────── 3-Tier Pop-out / PiP Timer ─────────
const PIP = {
  docWin: null,
  vid: null,
  canvas: null,
  floating: false,
  lastPlantKey: "",
  active() { return !!(this.docWin && !this.docWin.closed) || !!document.pictureInPictureElement || this.floating; },
  async toggle() {
    if (this.docWin && !this.docWin.closed) { this.docWin.close(); this.docWin = null; syncFocusUI(); return; }
    if (document.pictureInPictureElement) { try { await document.exitPictureInPicture(); } catch { } syncFocusUI(); return; }
    if (this.floating) { this.setFloat(false); return; }

    // Tier 1: Document Picture-in-Picture (live interactive Timer + Plant)
    if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === "function") {
      try {
        const w = await window.documentPictureInPicture.requestWindow({ width: 300, height: 340 });
        this.docWin = w;
        this.lastPlantKey = "";
        w.document.title = "UniHelp Focus";
        w.document.head.innerHTML = `<meta charset="utf-8"><style>
          *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
          html,body{margin:0;height:100%;color:#eaf0ff;overflow:hidden}
          body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px;background:#090f20;transition:background .25s}
          body[data-theme="botanical"]{background:radial-gradient(circle at top,#0e2d22,#06110d)}
          body[data-theme="nordic"]{background:radial-gradient(circle at top,#0c293f,#050e17)}
          body[data-theme="amber"]{background:radial-gradient(circle at top,#2b1c10,#0d0805)}
          body[data-theme="mono"]{background:radial-gradient(circle at top,#1d212a,#0a0c10)}
          .top{display:flex;align-items:center;justify-content:space-between;width:100%;font-size:11.5px;color:#a8b3d0}
          .pill{padding:2px 9px;border-radius:99px;background:rgba(255,255,255,.09);font-weight:700}
          .pbox{width:138px;height:138px;display:none}
          .pbox svg{width:100%;height:100%;display:block}
          body.plant .pbox{display:block}
          .time{font-size:52px;font-weight:300;font-variant-numeric:tabular-nums;letter-spacing:-.03em;line-height:1}
          body.plant .time{font-size:28px;font-weight:700}
          .stg{font-size:12px;color:#34d399;font-weight:700;display:none}
          body.plant .stg{display:block}
          .tsk{font-size:12px;color:#a8b3d0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
          .bar{width:100%;height:5px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
          .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff7a59,#34d399);transition:width .25s linear}
          .ctl{display:flex;gap:8px;margin-top:4px}
          button{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#fff;border-radius:10px;padding:7px 12px;font-size:13px;font-weight:700;cursor:pointer}
          button:hover{background:rgba(255,255,255,.16)}
          button.pri{background:linear-gradient(135deg,#ff7a59,#ff5f8a);border:0;min-width:68px}
          body.plant button.pri{background:linear-gradient(135deg,#34d399,#14b8a6);color:#03261d}
        </style>`;
        w.document.body.innerHTML = `
          <div class="top"><span class="pill" id="pmode">Focus</span><span id="peta"></span></div>
          <div class="pbox" id="pplant"></div>
          <div class="time" id="pclock">25:00</div>
          <div class="stg" id="pstg"></div>
          <div class="tsk" id="ptsk"></div>
          <div class="bar"><i id="pbar" style="width:0%"></i></div>
          <div class="ctl">
            <button id="prst" title="Reset">↺</button>
            <button class="pri" id="pplay">▶</button>
            <button id="pskp" title="Skip">⏭</button>
            <button id="pmst" title="Timer / Plant">🌱</button>
          </div>`;
        w.document.getElementById("pplay").onclick = () => { T.toggle(); syncFocusUI(); };
        w.document.getElementById("prst").onclick = () => { safeReset(); };
        w.document.getElementById("pskp").onclick = () => { T.skip(); syncFocusUI(); };
        w.document.getElementById("pmst").onclick = () => {
          S.settings.pomo.style = isPlantMode() ? "timer" : "plant";
          persistSettings();
          if (route() === "focus") { render.force = true; render(); }
          syncFocusUI();
        };
        w.addEventListener("pagehide", () => { this.docWin = null; syncFocusUI(); });
        this.updateDoc();
        syncFocusUI();
        return;
      } catch { }
    }

    // Tier 2: Canvas -> Video Picture-in-Picture
    if (document.pictureInPictureEnabled) {
      try {
        if (!this.canvas) {
          this.canvas = document.createElement("canvas");
          this.canvas.width = 420;
          this.canvas.height = 240;
        }
        if (!this.vid) {
          this.vid = document.createElement("video");
          this.vid.muted = true;
          this.vid.playsInline = true;
          this.vid.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px";
          document.body.appendChild(this.vid);
          this.vid.addEventListener("leavepictureinpicture", () => syncFocusUI());
        }
        this.drawCanvas();
        if (!this.vid.srcObject) this.vid.srcObject = this.canvas.captureStream(4);
        await this.vid.play();
        await this.vid.requestPictureInPicture();
        syncFocusUI();
        return;
      } catch { }
    }

    // Tier 3: Draggable In-App Floating Widget
    this.setFloat(true);
  },

  updateDoc() {
    const w = this.docWin;
    if (!w || w.closed) return;
    const g = growthState(), doc = w.document, plant = isPlantMode();
    doc.body.dataset.theme = curTheme();
    doc.body.classList.toggle("plant", plant);
    const clock = fmtClock(g.left);
    doc.getElementById("pmode").textContent = MODE_LABEL[T.st.mode];
    doc.getElementById("pclock").textContent = clock;
    doc.getElementById("pplay").textContent = T.st.running ? "❚❚" : "▶";
    doc.getElementById("pmst").textContent = plant ? "⏱" : "🌱";
    doc.getElementById("pstg").textContent = g.stageName;
    const t = T.task();
    doc.getElementById("ptsk").textContent = t ? "🎯 " + t.Name : (FS.intention || "Deep focus");
    doc.getElementById("pbar").style.width = (g.rawP * 100).toFixed(1) + "%";
    doc.getElementById("peta").textContent = T.st.running ? "Ends " + fmtT(hm(new Date(T.st.endAt))) : "Paused";
    if (plant) {
      const pk = `${g.sp}|${g.isBreak}|${Math.round(g.p * 120)}`;
      if (pk !== this.lastPlantKey) {
        this.lastPlantKey = pk;
        doc.getElementById("pplant").innerHTML = buildPlantSVG(g.sp, g.p, g.isBreak);
      }
    }
  },

  drawCanvas() {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext("2d"), W = this.canvas.width, H = this.canvas.height;
    const g = growthState(), plant = isPlantMode();
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, W, H);
    const acc = T.st.mode !== "focus" ? "#22d3ee" : plant ? "#34d399" : "#ff7a59";
    ctx.fillStyle = "#a8b3d0";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${plant ? g.spObj.ic + " " + g.stageName : MODE_LABEL[T.st.mode]} ${T.st.running ? "●" : "❚❚"}`, W / 2, 42);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "300 84px system-ui, sans-serif";
    ctx.fillText(fmtClock(g.left), W / 2, 138);
    const t = T.task();
    const label = (t ? t.Name : FS.intention) || "UniHelp Focus";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 17px system-ui, sans-serif";
    ctx.fillText(label.slice(0, 34), W / 2, 182);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(36, 206, W - 72, 10);
    ctx.fillStyle = acc;
    ctx.fillRect(36, 206, (W - 72) * g.rawP, 10);
  },

  ensureFloatEl() {
    let el = $("#fx2-float");
    if (el) return el;
    el = document.createElement("div");
    el.id = "fx2-float";
    el.hidden = true;
    el.innerHTML = `
      <div class="fx2-fh" id="fx2-fdrag">
        <span id="fx2-fmode">Focus</span><span class="sp"></span>
        <button class="btn sm" id="fx2-fgo" title="Open Focus" style="padding:2px 6px">↗</button>
        <button class="btn sm" id="fx2-fcls" title="Close" style="padding:2px 6px">✕</button>
      </div>
      <div class="fx2-fb">
        <div class="fx2-fplant" id="fx2-fplant"></div>
        <div class="fx2-ftime" id="fx2-ftime">25:00</div>
        <div class="fx2-ftask" id="fx2-ftask"></div>
        <div class="fx2-fctl">
          <button class="btn sm" id="fx2-frst">↺</button>
          <button class="btn sm pri" id="fx2-fplay">▶</button>
          <button class="btn sm" id="fx2-fskp">⏭</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    $("#fx2-fcls", el).onclick = () => this.setFloat(false);
    $("#fx2-fgo", el).onclick = () => { location.hash = "#focus"; };
    $("#fx2-fplay", el).onclick = () => { T.toggle(); syncFocusUI(); };
    $("#fx2-frst", el).onclick = () => safeReset();
    $("#fx2-fskp", el).onclick = () => { T.skip(); syncFocusUI(); };
    const hdr = $("#fx2-fdrag", el);
    let dx = 0, dy = 0, drag = false;
    hdr.onpointerdown = e => {
      if (e.target.closest("button")) return;
      drag = true; hdr.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top;
    };
    hdr.onpointermove = e => {
      if (!drag) return;
      const x = clamp(e.clientX - dx, 8, window.innerWidth - el.offsetWidth - 8);
      const y = clamp(e.clientY - dy, 8, window.innerHeight - el.offsetHeight - 8);
      el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = "auto"; el.style.bottom = "auto";
    };
    hdr.onpointerup = () => { drag = false; };
    return el;
  },

  setFloat(on) {
    const el = this.ensureFloatEl();
    this.floating = !!on;
    el.hidden = !this.floating;
    if (this.floating) this.updateFloat();
    syncFocusUI();
  },

  updateFloat() {
    const el = $("#fx2-float");
    if (!el || el.hidden) return;
    const g = growthState(), plant = isPlantMode();
    el.dataset.theme = curTheme();
    el.classList.toggle("is-plant", plant);
    $("#fx2-fmode", el).textContent = `${plant ? g.spObj.ic + " " : ""}${MODE_LABEL[T.st.mode]}`;
    $("#fx2-ftime", el).textContent = fmtClock(g.left);
    $("#fx2-fplay", el).textContent = T.st.running ? "❚❚" : "▶";
    const t = T.task();
    $("#fx2-ftask", el).textContent = t ? "🎯 " + t.Name : (FS.intention || g.stageName);
    if (plant) {
      const pk = `${g.sp}|${g.isBreak}|${Math.round(g.p * 100)}`;
      if (el.dataset.pk !== pk) {
        el.dataset.pk = pk;
        $("#fx2-fplant", el).innerHTML = buildPlantSVG(g.sp, g.p, g.isBreak);
      }
    }
  }
};

// Route legacy `P` keyboard shortcut in unihelp.js to the new 3-tier Pop-out
window.UniPip = { toggle: () => PIP.toggle(), draw: () => PIP.drawCanvas() };

function safeReset() {
  const g = growthState();
  if (isPlantMode() && T.st.mode === "focus" && g.rawP > 0.04 && (g.total - g.left) >= 60) {
    if (!confirm("Resetting now will wither your growing sprout. Reset anyway?")) return;
  }
  T.reset();
  syncFocusUI();
}

// ───────── Zen Mode Plant Injection ─────────
function ensureZenPlant() {
  const z = $("#zen");
  if (!z) return;
  z.classList.add("fx2-zen");
  if (!$("#fx2-zen-plant", z)) {
    const wrap = document.createElement("div");
    wrap.id = "fx2-zen-plant";
    const stg = document.createElement("div");
    stg.id = "fx2-zen-stage";
    const zt = $("#zentime", z);
    if (zt) {
      z.insertBefore(wrap, zt);
      z.insertBefore(stg, zt);
    }
  }
}

// ───────── Live 250ms UI Synchronizer (zero page re-renders, zero plant flicker) ─────────
let lastMainPlantKey = "", lastZenPlantKey = "";
function syncFocusUI() {
  const g = growthState(), plant = isPlantMode(), theme = curTheme(), st = T.st;
  const clock = fmtClock(g.left);
  const pct = Math.round(g.rawP * 100);

  const root = $("#fx2-root");
  if (root) {
    root.dataset.theme = theme;
    root.classList.toggle("hideclock", !!S.settings.pomo.hidePlantClock);
    const card = $("#fx2-card", root);
    if (card) {
      card.classList.toggle("brk", st.mode !== "focus");
      card.classList.toggle("run", !!st.running);
      card.classList.toggle("fx2-plant", plant);
    }
    const ring = $("#ringprog", root);
    if (ring) {
      const C = 2 * Math.PI * 140;
      ring.style.strokeDashoffset = (C * (g.left / g.total)).toFixed(2);
    }
    const clk = $("#tclock", root); if (clk) clk.textContent = clock;
    const pclk = $("#fx2-pclock", root); if (pclk) pclk.textContent = clock;
    const play = $("#tplay", root); if (play) play.textContent = st.running ? "❚❚" : "▶";
    const pctEl = $("#fx2-pct", root); if (pctEl) pctEl.textContent = st.mode === "focus" ? `${pct}% complete` : "Break time";
    const stgEl = $("#fx2-stage", root); if (stgEl) stgEl.textContent = `${g.spObj.ic} ${g.stageName}${!g.isBreak && pct > 0 ? ` · ${pct}%` : ""}`;
    const etaEl = $("#fx2-eta", root);
    if (etaEl) {
      const endMs = st.running ? st.endAt : (Date.now() + g.left * 1000);
      etaEl.textContent = st.running ? `Finishes ${fmtT(hm(new Date(endMs)))}` : `Est. end ${fmtT(hm(new Date(endMs)))}`;
    }
    const pipBtn = $("#tpip", root);
    if (pipBtn) {
      const on = PIP.active();
      pipBtn.classList.toggle("fx2-pip-on", on);
      pipBtn.textContent = on ? "🪟 Pop-out On" : "🪟 Pop-out";
    }
    if (plant) {
      const pk = `${g.sp}|${g.isBreak}|${Math.round(g.p * 200)}`;
      const pWrap = $("#fx2-plantwrap", root);
      if (pWrap && pk !== lastMainPlantKey) {
        lastMainPlantKey = pk;
        pWrap.innerHTML = buildPlantSVG(g.sp, g.p, g.isBreak);
      }
    }
    const bph = $("#fx2-bphase", root);
    if (bph) {
      const s16 = Math.floor((Date.now() / 1000) % 16);
      const phases = ["Inhale slowly… (4s)", "Hold gently… (4s)", "Exhale smoothly… (4s)", "Rest empty… (4s)"];
      bph.textContent = phases[Math.floor(s16 / 4)];
    }
  }

  const z = $("#zen");
  if (z && z.classList.contains("on")) {
    ensureZenPlant();
    z.dataset.theme = theme;
    z.classList.toggle("is-plant", plant);
    z.classList.toggle("hideclock", !!S.settings.pomo.hidePlantClock);
    const zp = $("#fx2-zen-plant", z), zs = $("#fx2-zen-stage", z);
    if (zs) zs.textContent = `${g.spObj.ic} ${g.stageName}`;
    if (plant && zp) {
      const zpk = `${g.sp}|${g.isBreak}|${Math.round(g.p * 200)}`;
      if (zpk !== lastZenPlantKey) {
        lastZenPlantKey = zpk;
        zp.innerHTML = buildPlantSVG(g.sp, g.p, g.isBreak);
      }
    }
  }

  if (PIP.docWin && !PIP.docWin.closed) PIP.updateDoc();
  if (document.pictureInPictureElement) PIP.drawCanvas();
  if (PIP.floating) PIP.updateFloat();
}
setInterval(() => {
  if (route() === "focus" || ($("#zen") && $("#zen").classList.contains("on")) || PIP.active()) {
    syncFocusUI();
  }
}, 250);

// Protect active text inputs on #focus from background sync re-renders
const _prevRender = render;
render = function () {
  if (route() === "focus" && !render.force) {
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest("#fx2-root input, #fx2-root textarea")) {
      updSync(); updMini();
      return;
    }
  }
  return _prevRender.apply(this, arguments);
};
render.force = !!_prevRender.force;

// ───────── Workspace Tab Renderers (Zero Duplicates) ─────────
function renderQueuePane(pend, st) {
  const now = new Date();
  const curTech = TECHNIQUES.find(t => t.id === FS.tech) || TECHNIQUES[0];
  return `
    <div>
      <div class="fx2-sec-h">
        <span>🎯 Focus Queue (${pend.length})</span>
        <button type="button" class="btn sm pri" id="tadd">＋ New task</button>
      </div>
      ${pend.length ? `<div class="fx2-qlist" style="margin-top:8px">${pend.slice(0, 8).map(({ r, k }) => {
        const on = r.ID === st.taskId;
        const n = k ? dayDiff(now, k.date) : null;
        return `<div class="fx2-qitem ${on ? "on" : ""}" data-pick="${esc(r.ID)}">
          <span class="em">${typeEmoji(r.Type)}</span>
          <div class="bd">
            <div class="tt">${esc(r.Name || r.Type)}</div>
            <div class="mt">${k ? esc(rel(n)) : "No date"}${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div>
          </div>
          <div class="acts">
            <button type="button" class="btn sm" data-done="${esc(r.ID)}" title="Mark done">✓</button>
          </div>
        </div>`;
      }).join("")}</div>` : `<div class="empty2"><div class="eic">🎉</div><b>No pending tasks</b><span>Add a task or type an intention on the left.</span></div>`}
    </div>
    <div style="border-top:1px solid var(--f-line);padding-top:12px">
      <div class="fx2-sec-h"><span>📐 Study Techniques</span><span class="tiny">1-tap timer setup</span></div>
      <div class="fx2-techs" style="margin-top:8px">
        ${TECHNIQUES.map(t => `<button type="button" class="fx2-tech ${FS.tech === t.id ? "on" : ""}" data-tech="${t.id}">
          <b>${t.name}</b><span>${t.f}m focus · ${t.s}m / ${t.l}m break</span></button>`).join("")}
      </div>
      <div class="tiny" style="margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--f-bg2);border:1px solid var(--f-line)">
        💡 ${esc(curTech.tip)}
      </div>
    </div>`;
}

function renderGardenPane(fs, gm) {
  const pots = fs.todayList.map(r => {
    const sp = speciesForRow(r);
    const tip = `${sp.name} · ${r.Minutes}m · ${fmtT(r["Start Time"])}${r["Task Name"] ? " · " + r["Task Name"] : ""}`;
    return `<div class="fx2-pot" title="${esc(tip)}"><span>${sp.ic}</span><small>${esc(r.Minutes)}m</small></div>`;
  }).join("");
  return `
    <div>
      <div class="fx2-sec-h"><span>🌿 Today's Living Terrarium</span><span class="tiny">${fs.todayList.length} plant${fs.todayList.length === 1 ? "" : "s"} grown</span></div>
      <div style="margin-top:8px">
        ${pots ? `<div class="fx2-terrarium">${pots}</div>` : `<div class="empty2" style="padding:18px 8px"><div class="eic">🌱</div><b>Terrarium is empty today</b><span>Switch to Grow Plant mode and complete a session to plant your first bloom.</span></div>`}
      </div>
    </div>
    <div class="fx2-kpis">
      <div class="fx2-kpi"><b>${gm.totalSessions}</b><small>All-time plants</small></div>
      <div class="fx2-kpi"><b>${(gm.totalMin / 60).toFixed(1)}h</b><small>Lifetime focus</small></div>
      <div class="fx2-kpi"><b>${gm.maxSession}m</b><small>Longest bloom</small></div>
    </div>
    <div>
      <div class="fx2-sec-h"><span>🏅 Milestones & Badges</span><span class="tiny">${gm.badges.filter(b => b.on).length}/${gm.badges.length} unlocked</span></div>
      <div class="fx2-badges" style="margin-top:8px">
        ${gm.badges.map(b => `<div class="fx2-badge ${b.on ? "" : "off"}" title="${esc(b.name)} — ${esc(b.req)}">
          <span>${b.ic}</span><b>${esc(b.name)}</b><small>${esc(b.req)}</small></div>`).join("")}
      </div>
    </div>`;
}

function renderInsightsPane(fs, p) {
  const goalMin = (p.goal || 8) * (p.focus || 25);
  const chartItems = fs.last7.map((x, i) => ({
    l: DAYS[x.d.getDay()].slice(0, 2),
    v: x.min,
    c: i === 6 ? "var(--f-acc)" : "rgba(140,160,230,.55)"
  }));
  const subEntries = Object.entries(fs.bySubj).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxSub = subEntries.length ? subEntries[0][1] : 1;
  return `
    <div>
      <div class="fx2-sec-h"><span>📈 Last 7 Days</span><span class="tiny">${(fs.weekMin / 60).toFixed(1)} h total · goal ${goalMin}m/d</span></div>
      <div style="margin-top:6px">${bars(chartItems, { h: 136, slot: 42, bw: 24, ref: goalMin, fmt: v => v ? v + "m" : "" })}</div>
    </div>
    ${subEntries.length ? `<div style="border-top:1px solid var(--f-line);padding-top:12px">
      <div class="fx2-sec-h"><span>📚 Focus by Subject (7d)</span></div>
      <div class="fx2-subbars" style="margin-top:8px">
        ${subEntries.map(([name, min]) => `<div class="fx2-srow">
          <span title="${esc(name)}">${esc(name)}</span>
          <div class="bar"><i style="width:${(min / maxSub * 100).toFixed(0)}%;background:var(--f-acc)"></i></div>
          <b>${min}m</b>
        </div>`).join("")}
      </div>
    </div>` : ""}
    <div style="border-top:1px solid var(--f-line);padding-top:12px">
      <div class="fx2-sec-h"><span>🕘 Today's Sessions (${fs.todayList.length})</span></div>
      <div style="margin-top:6px">
        ${fs.todayList.length ? fs.todayList.map(r => {
          const sp = speciesForRow(r);
          return `<div class="item"><div class="em">${sp.ic}</div><div class="bd">
            <div class="tt">${esc(r["Task Name"] || "Focus Session")}</div>
            <div class="mt">${esc(fmtT(r["Start Time"]))} · ${esc(r.Minutes)} min${r.Subject ? " · " + esc(subjName(r.Subject)) : ""}</div>
          </div></div>`;
        }).join("") : `<div class="empty">No completed sessions today yet</div>`}
      </div>
    </div>`;
}

function renderReflectPane() {
  const today = todayStr();
  const todayDist = FS.distractions.filter(x => x.d === today);
  const counts = {};
  todayDist.forEach(x => { counts[x.k] = (counts[x.k] || 0) + 1; });
  const topD = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const maxD = topD.length ? topD[0][1] : 1;
  const refs = FS.reflections.slice(0, 6);
  return `
    <div>
      <div class="fx2-sec-h">
        <span>🚧 Distraction Catcher (${todayDist.length} today)</span>
        ${todayDist.length ? `<button type="button" class="btn sm" id="fx2-dclr">Clear</button>` : `<span class="tiny">Tap when distracted</span>`}
      </div>
      <div class="fx2-dgrid" style="margin-top:8px">
        ${DISTRACTIONS.map(d => `<button type="button" class="fx2-dbtn" data-dist="${esc(d.k)}"><span>${d.ic}</span>${esc(d.k)}${counts[d.k] ? ` (${counts[d.k]})` : ""}</button>`).join("")}
      </div>
      ${topD.length ? `<div class="fx2-subbars" style="margin-top:10px">${topD.map(([k, n]) => `<div class="fx2-srow">
        <span>${esc(k)}</span><div class="bar"><i style="width:${(n / maxD * 100).toFixed(0)}%;background:var(--warn)"></i></div><b>${n}</b>
      </div>`).join("")}</div>` : ""}
    </div>
    <div style="border-top:1px solid var(--f-line);padding-top:12px">
      <div class="fx2-sec-h"><span>📝 Quick Focus Reflection</span></div>
      <form id="fx2-rfrm" class="row" style="margin-top:8px;gap:6px">
        <input type="text" id="fx2-rtxt" maxlength="160" placeholder="What helped or broke your focus?" style="flex:1">
        <button class="btn sm pri" type="submit">Save</button>
      </form>
      <div class="fx2-reflog" style="margin-top:10px">
        ${refs.length ? refs.map(r => `<div class="fx2-refitem">
          <div class="row"><span class="sp"><b>${r.rate ? "★".repeat(r.rate) + "☆".repeat(5 - r.rate) : "📝 Note"}</b>${r.task ? " · " + esc(r.task) : ""}</span><span class="tiny">${esc(r.time || r.d || "")}</span></div>
          ${r.note ? `<div class="muted small" style="margin-top:3px">${esc(r.note)}</div>` : ""}
        </div>`).join("") : `<div class="tiny" style="text-align:center;padding:8px 0">Your post-session notes & ratings appear here.</div>`}
      </div>
    </div>`;
}

// ───────── Main Focus View ─────────
VIEWS.focus = () => {
  const st = T.st, p = S.settings.pomo, fs = focusStats(), gm = gardenMetrics(fs), g = growthState();
  const theme = curTheme(), plant = isPlantMode(), t = T.task();
  const C = 2 * Math.PI * 140;
  const pend = rows("Main Table").filter(r => r.ID && !isDone(r.Status))
    .map(r => ({ r, k: mainKey(r) }))
    .sort((a, b) => (a.k ? a.k.date : 9e15) - (b.k ? b.k.date : 9e15))
    .slice(0, 14);
  const tab = ["queue", "garden", "insights", "reflect"].includes(FS.tab) ? FS.tab : "queue";
  const curSp = S.settings.pomo.species || "auto";
  const cycleFilled = st.mode === "long" ? p.longEvery : (st.cycle % p.longEvery);
  const subLabel = t ? "🎯 " + t.Name : (FS.intention ? "✦ " + FS.intention : MODE_LABEL[st.mode]);
  lastMainPlantKey = "";

  const paneHTML = tab === "queue" ? renderQueuePane(pend, st)
    : tab === "garden" ? renderGardenPane(fs, gm)
    : tab === "insights" ? renderInsightsPane(fs, p)
    : renderReflectPane();

  return `<div id="fx2-root" data-theme="${esc(theme)}" class="${p.hidePlantClock ? "hideclock" : ""}">
    <!-- Top Studio Bar: Presets + Themes -->
    <div class="card fx2-cmd">
      <div class="fx2-presets">
        <span class="fx2-lbl">Preset</span>
        ${PRESETS.map(pr => `<button type="button" class="fx2-pre ${p.focus === pr.focus && p.short === pr.short ? "on" : ""}" data-pre="${pr.id}">${pr.label}</button>`).join("")}
        <button type="button" class="fx2-pre" id="fx2-cfg" title="Custom durations & options">⚙ Custom</button>
      </div>
      <div class="fx2-themes">
        <span class="fx2-lbl">Theme</span>
        ${THEMES.map(th => `<button type="button" class="fx2-th ${theme === th.id ? "on" : ""}" data-theme="${th.id}"><i style="background:${th.dot}"></i>${th.name}</button>`).join("")}
      </div>
    </div>

    <div class="fx2-grid">
      <!-- Column 1: Sticky Focus Stage -->
      <div class="fx2-col fx2-stagecol">
        <section class="card ${st.mode !== "focus" ? "brk" : ""} ${st.running ? "run" : ""} ${plant ? "fx2-plant" : ""}" id="fx2-card">
          <div class="fx2-stagehead">
            <div class="fx2-seg modes-seg" role="tablist">
              ${["focus", "short", "long"].map(m => `<button type="button" data-mode="${m}" class="${st.mode === m ? "on" : ""}">${MODE_LABEL[m]}</button>`).join("")}
            </div>
            <div class="fx2-seg style-seg" role="group" aria-label="Display mode">
              <button type="button" data-style="timer" class="${!plant ? "on" : ""}">⏱ Timer</button>
              <button type="button" data-style="plant" class="${plant ? "on" : ""}">🌱 Grow Plant</button>
            </div>
          </div>

          <!-- Species Selector (Plant Mode Only) -->
          <div class="fx2-spbar">
            ${SPECIES.map(sp => `<button type="button" class="fx2-sp ${curSp === sp.id ? "on" : ""}" data-sp="${sp.id}" title="${esc(sp.name)}">${sp.ic} <span>${esc(sp.name)}</span></button>`).join("")}
            <button type="button" class="fx2-sp ghost" id="fx2-hc" title="Show/hide clock in Plant mode">${p.hidePlantClock ? "🙈 Clock off" : "👁 Clock"}</button>
          </div>

          <!-- Dial (Ring + Timer OR Botanical Dome) -->
          <div class="fx2-dial">
            <svg class="fx2-ringsvg" viewBox="0 0 300 300" aria-hidden="true">
              <circle class="trk" cx="150" cy="150" r="140" fill="none" stroke-width="10"/>
              <circle id="ringprog" class="prog" cx="150" cy="150" r="140" fill="none" stroke-width="10" stroke-dasharray="${C}" stroke-dashoffset="${(C * (g.left / g.total)).toFixed(2)}"/>
            </svg>
            <div class="fx2-center">
              <div class="fx2-clock" id="tclock">${fmtClock(g.left)}</div>
              <div class="fx2-sub" id="tsub">${esc(subLabel)}</div>
              <div class="fx2-pct" id="fx2-pct">${st.mode === "focus" ? Math.round(g.rawP * 100) + "% complete" : "Break time"}</div>
            </div>
            <div class="fx2-dome">
              <div class="fx2-plantwrap" id="fx2-plantwrap">${plant ? buildPlantSVG(g.sp, g.p, g.isBreak) : ""}</div>
            </div>
          </div>

          <!-- Live Stage, Compact Plant Clock & End-Time ETA -->
          <div class="fx2-metarow">
            <span class="fx2-stagepill" id="fx2-stage">${g.spObj.ic} ${esc(g.stageName)}</span>
            <span class="fx2-pclock" id="fx2-pclock">${fmtClock(g.left)}</span>
            <span class="fx2-eta" id="fx2-eta"></span>
          </div>

          <!-- Transport Controls -->
          <div class="fx2-ctl">
            <button type="button" class="btn fx2-step" id="fx2-m5" title="Subtract 5 minutes">-5m</button>
            <button type="button" class="btn ic" id="treset" title="Reset">↺</button>
            <button type="button" class="fx2-play" id="tplay" title="Start / Pause">${st.running ? "❚❚" : "▶"}</button>
            <button type="button" class="btn ic" id="tskip" title="Skip to next phase">⏭</button>
            <button type="button" class="btn fx2-step" id="fx2-p5" title="Add 5 minutes">+5m</button>
          </div>

          <!-- Cycle Dots -->
          <div class="fx2-cycles" title="Sessions before long break">
            ${Array.from({ length: p.longEvery }, (_, i) => `<i class="${i < cycleFilled ? "f" : ""}"></i>`).join("")}
            <span>Cycle ${Math.min(cycleFilled + (st.mode === "focus" ? 1 : 0), p.longEvery)} of ${p.longEvery}</span>
          </div>

          <!-- Session Task / Intention -->
          <div class="fx2-focusbox">
            <div class="fx2-taskrow">
              <select id="tlink" aria-label="Link a task">
                <option value="">🎯 Link a pending task (optional)</option>
                ${pend.map(({ r }) => `<option value="${esc(r.ID)}" ${r.ID === st.taskId ? "selected" : ""}>${typeEmoji(r.Type)} ${esc(r.Name)}</option>`).join("")}
              </select>
              ${t ? `<button type="button" class="btn sm ok" id="fx2-tdone" title="Mark linked task done">✓ Done</button>` : ""}
            </div>
            <input type="text" id="fx2-intent" maxlength="100" placeholder="✦ Session intention (e.g., Finish Q3 & Q4 derivations…)" value="${esc(FS.intention || "")}">
          </div>

          ${justDone ? `<div class="fx2-celebrate">
            <div class="fx2-cel-top">
              <b>${(SPECIES_MAP[justDone.sp] || SPECIES_MAP.sunflower).ic} ${justDone.mins}m bloom grown! Rate your focus:</b>
              <button type="button" class="btn sm" id="fx2-celx" style="padding:2px 7px">✕</button>
            </div>
            <div class="fx2-stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-rate="${n}" title="${n}/5">${["😵", "😕", "🙂", "😊", "🔥"][n - 1]}</button>`).join("")}</div>
          </div>` : ""}

          <!-- Utilities: Ambient Sound, Pop-out PiP & Zen -->
          <div class="fx2-utils">
            <select id="amb" aria-label="Ambient sound">
              ${Object.entries(AMB.types).map(([k, v]) => `<option value="${k}" ${p.ambient === k ? "selected" : ""}>${k === "off" ? "🔇 Sound: Off" : v}</option>`).join("")}
            </select>
            <input type="range" id="vol" min="0" max="1" step="0.05" value="${p.volume}" title="Ambient volume">
            <button type="button" class="btn sm ${PIP.active() ? "fx2-pip-on" : ""}" id="tpip" title="Pop-out floating timer (P)">🪟 Pop-out</button>
            <button type="button" class="btn sm" id="tzen" title="Fullscreen Zen mode (F)">⛶ Zen</button>
          </div>
        </section>

        ${st.mode !== "focus" ? `<section class="card fx2-breakcard">
          <h3>🌬 Break Lab · Box Breathing</h3>
          <div class="fx2-breathrow">
            <div class="fx2-orb" aria-hidden="true"></div>
            <div class="sp">
              <div class="fx2-bphase" id="fx2-bphase">Inhale slowly… (4s)</div>
              <div class="tiny" style="margin-top:2px">Follow the pulsing orb to reset your nervous system before the next sprint.</div>
              <div class="fx2-bideas"><span>💧 Drink water</span><span>👀 Look 20ft away</span><span>🧍 Stand & stretch</span><span>📵 Phone away</span></div>
            </div>
          </div>
        </section>` : ""}
      </div>

      <!-- Column 2: Pulse KPI + Unified Tabbed Workspace -->
      <div class="fx2-col">
        <section class="card fx2-pulse">
          <div class="fx2-kpis">
            <div class="fx2-kpi"><b>${fs.todaySessions}<span>/${p.goal}</span></b><small>Today's sessions</small></div>
            <div class="fx2-kpi"><b>${fs.todayMin}<span>m</span></b><small>Focus minutes</small></div>
            <div class="fx2-kpi"><b>🔥${fs.streak}</b><small>Day streak</small></div>
          </div>
          <div class="fx2-lvlbar">
            <span class="pill acc">Lv.${gm.level} · ${esc(gm.title)}</span>
            <div class="bar" title="Daily goal: ${Math.min(100, Math.round(fs.todaySessions / p.goal * 100))}%"><i style="width:${Math.min(100, fs.todaySessions / p.goal * 100)}%"></i></div>
            <span class="tiny">${gm.xp} XP</span>
          </div>
        </section>

        <section class="card fx2-ws">
          <div class="fx2-tabs" role="tablist">
            <button type="button" data-ftab="queue" class="${tab === "queue" ? "on" : ""}">🎯 Queue</button>
            <button type="button" data-ftab="garden" class="${tab === "garden" ? "on" : ""}">🌿 Garden</button>
            <button type="button" data-ftab="insights" class="${tab === "insights" ? "on" : ""}">📊 Insights</button>
            <button type="button" data-ftab="reflect" class="${tab === "reflect" ? "on" : ""}">🧠 Reflect</button>
          </div>
          <div class="fx2-pane">${paneHTML}</div>
        </section>
      </div>
    </div>
  </div>`;
};

// ───────── Bind Focus Page Events ─────────
BIND.focus = () => {
  bindItemActions();
  const root = $("#fx2-root");
  if (!root) return;

  $$("[data-pre]", root).forEach(b => b.onclick = () => {
    const pr = PRESETS.find(x => x.id === b.dataset.pre);
    if (pr) applyPreset(pr.focus, pr.short, pr.long, pr.id);
  });
  $("#fx2-cfg", root).onclick = openFocusSettings;

  $$("[data-theme]", root).forEach(b => b.onclick = () => {
    S.settings.pomo.theme = b.dataset.theme;
    persistSettings();
    $$("[data-theme]", root).forEach(x => x.classList.toggle("on", x === b));
    syncFocusUI();
  });

  $$("[data-mode]", root).forEach(b => b.onclick = () => {
    if (T.st.running && !confirm("Timer is running. Switch mode?")) return;
    T.setMode(b.dataset.mode);
    render.force = true; render();
  });
  $$("[data-style]", root).forEach(b => b.onclick = () => {
    S.settings.pomo.style = b.dataset.style;
    persistSettings();
    lastMainPlantKey = "";
    render.force = true; render();
  });

  $$("[data-sp]", root).forEach(b => b.onclick = () => {
    S.settings.pomo.species = b.dataset.sp;
    persistSettings();
    lastMainPlantKey = "";
    $$("[data-sp]", root).forEach(x => x.classList.toggle("on", x === b));
    syncFocusUI();
  });
  $("#fx2-hc", root).onclick = () => {
    S.settings.pomo.hidePlantClock = !S.settings.pomo.hidePlantClock;
    persistSettings();
    render.force = true; render();
  };

  $("#tplay", root).onclick = () => { T.toggle(); syncFocusUI(); };
  $("#treset", root).onclick = safeReset;
  $("#tskip", root).onclick = () => { T.skip(); };
  $("#fx2-m5", root).onclick = () => adjustTime(-300);
  $("#fx2-p5", root).onclick = () => adjustTime(300);

  $("#tlink", root).onchange = e => { T.linkTask(e.target.value); render.force = true; render(); };
  const tdone = $("#fx2-tdone", root);
  if (tdone) tdone.onclick = () => { const id = T.st.taskId; if (!id) return; markDone(id); T.linkTask(""); render.force = true; render(); };
  const intent = $("#fx2-intent", root);
  if (intent) intent.oninput = e => {
    FS.intention = e.target.value;
    saveFS();
    const sub = $("#tsub", root);
    if (sub && !T.task()) sub.textContent = FS.intention ? "✦ " + FS.intention : MODE_LABEL[T.st.mode];
  };

  const celx = $("#fx2-celx", root);
  if (celx) celx.onclick = () => { justDone = null; render.force = true; render(); };
  $$("[data-rate]", root).forEach(b => b.onclick = () => {
    FS.reflections.unshift({ d: todayStr(), time: fmtT(hm(new Date())), rate: Number(b.dataset.rate), task: justDone ? justDone.task : "", note: "" });
    FS.reflections = FS.reflections.slice(0, 60);
    saveFS();
    justDone = null;
    toast("Focus rating saved ✓");
    render.force = true; render();
  });

  $("#amb", root).onchange = e => AMB.set(e.target.value);
  $("#vol", root).oninput = e => AMB.vol(Number(e.target.value));
  $("#tpip", root).onclick = () => PIP.toggle();
  $("#tzen", root).onclick = () => { ensureZenPlant(); zen(true); syncFocusUI(); };

  $$("[data-ftab]", root).forEach(b => b.onclick = () => {
    FS.tab = b.dataset.ftab;
    saveFS();
    render.force = true; render();
  });

  const tadd = $("#tadd", root);
  if (tadd) tadd.onclick = () => openTaskForm();
  $$("[data-pick]", root).forEach(b => b.onclick = e => {
    if (e.target.closest("button")) return;
    T.linkTask(T.st.taskId === b.dataset.pick ? "" : b.dataset.pick);
    render.force = true; render();
  });
  $$("[data-tech]", root).forEach(b => b.onclick = () => {
    const tk = TECHNIQUES.find(x => x.id === b.dataset.tech);
    if (tk) applyPreset(tk.f, tk.s, tk.l, tk.id);
  });

  $$("[data-dist]", root).forEach(b => b.onclick = () => {
    FS.distractions.push({ ts: Date.now(), d: todayStr(), k: b.dataset.dist });
    FS.distractions = FS.distractions.slice(-300);
    saveFS();
    toast(`Logged distraction: ${b.dataset.dist}`);
    render.force = true; render();
  });
  const dclr = $("#fx2-dclr", root);
  if (dclr) dclr.onclick = () => {
    const today = todayStr();
    FS.distractions = FS.distractions.filter(x => x.d !== today);
    saveFS();
    render.force = true; render();
  };
  const rfrm = $("#fx2-rfrm", root);
  if (rfrm) rfrm.onsubmit = e => {
    e.preventDefault();
    const inp = $("#fx2-rtxt", root), txt = (inp && inp.value || "").trim();
    if (!txt) return;
    FS.reflections.unshift({ d: todayStr(), time: fmtT(hm(new Date())), rate: 0, task: (T.task() && T.task().Name) || "", note: txt });
    FS.reflections = FS.reflections.slice(0, 60);
    saveFS();
    toast("Reflection saved ✓");
    render.force = true; render();
  };

  syncFocusUI();
};

if (route() === "focus") { render.force = true; render(); }
})();
