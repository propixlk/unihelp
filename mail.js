/* UniHelp v10.5 — Mails (loads after dashboard.js; touches no existing logic).
 * • New "Mails" page: list + full reader with attachments (view / download), search, filters, star, unread.
 * • Home: no card — just a small animated mail icon in the top bar when there is unread mail.
 * • Uses the same Apps Script URL + key as Sync (Settings). Mail comes from Part 2 of the script. */
(() => {
"use strict";
const KM = "uh_mail", KP = "uh_mail_pend";
const cached = load(KM, {}), pend = load(KP, {});
const M = { list: cached.mails || [], at: cached.at || null, personal: cached.personal || "", loading: false, err: "", warn: "", weak: false,
  open: null, msgs: {}, q: "", f: "all", images: false, blobs: {}, newUntil: 0, shown: 10 };
const PAGE = 10;
const persist = () => save(KM, { mails: M.list.slice(0, 200), at: M.at, personal: M.personal });
const unread = () => M.list.filter(m => !m.read).length;
const byId = id => M.list.find(m => m.id === id);
const connected = () => !!(S.settings.apiUrl && S.settings.apiKey);

// ───────── route + icons ─────────
ROUTES.mail = ['<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.500 7 8.500 6 8.500-6"/></svg>', "Mails"];
const _bn = buildNav;
buildNav = () => {
  _bn();
  const side = $("#sidenav"); if (!side) return;
  const html = `<a href="#mail" data-r="mail"><span class="ic">${ROUTES.mail[0]}</span>${ROUTES.mail[1]}<span class="nbadge" id="mnb" hidden></span></a>`;
  const n = side.querySelector('a[data-r="notes"]'); if (n) n.insertAdjacentHTML("afterend", html); else side.insertAdjacentHTML("beforeend", html);
};
const _more = VIEWS.more;
if (_more) VIEWS.more = () => {
  const h = _more(), card = `<a class="card" href="#mail" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:6px;align-items:flex-start"><span style="font-size:28px">${ROUTES.mail[0]}</span><b>Mails</b></a>`;
  return h.includes('<a class="card" href="#settings"') ? h.replace('<a class="card" href="#settings"', () => card + '<a class="card" href="#settings"') : h + card;
};

// ───────── API ─────────
async function api(params) {
  const st = S.settings; if (!st.apiUrl || !st.apiKey) throw new Error("Connect your Google Sheet in Settings first");
  const u = new URL(st.apiUrl); Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v)); u.searchParams.set("key", st.apiKey);
  let r, txt; try { r = await fetch(u.toString(), { redirect: "follow" }); txt = await r.text(); } catch (e) { throw new Error(navigator.onLine ? "Mail server did not answer (check the Apps Script deployment)" : "You're offline"); }
  let j; try { j = JSON.parse(txt); } catch (e) { throw new Error("Mail server sent an unreadable reply" + (r && r.status ? " (HTTP " + r.status + ")" : "") + " — " + String(txt).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140)); }
  if (!j.ok) throw new Error(j.error || "Server error"); return j;
}

// ───────── helpers ─────────
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initial = m => (String(m.name || m.from || "?").replace(/[^\p{L}\p{N}]/gu, "")[0] || "?").toUpperCase();
function when(iso) {
  const d = new Date(iso); if (isNaN(d)) return ""; const n = new Date();
  if (sameDay(d, n)) return fmtT(hm(d)); const diff = dayDiff(d, n), md = fmtD(d).replace(/^\w+, /, "");
  return diff > 0 && diff < 7 ? DAYS[d.getDay()].slice(0, 3) : d.getFullYear() === n.getFullYear() ? md : md + " " + d.getFullYear();
}
const whenFull = iso => { const d = new Date(iso); return isNaN(d) ? "" : `${fmtD(d)} ${d.getFullYear()} · ${fmtT(hm(d))}`; };
const sz = n => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
function fico(name, mime) {
  const t = (mime || "") + " " + String(name).toLowerCase();
  return /pdf/.test(t) ? "📕" : /image\//.test(t) ? "🖼" : /word|\.docx?\b/.test(t) ? "📝" : /sheet|excel|\.xlsx?\b|\.csv/.test(t) ? "📊" : /presentation|powerpoint|\.pptx?\b/.test(t) ? "📽" : /zip|rar|7z|compressed/.test(t) ? "🗜" : /audio\//.test(t) ? "🎧" : /video\//.test(t) ? "🎞" : /text\//.test(t) ? "📄" : "📎";
}
const EXT_MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", txt: "text/plain", csv: "text/csv", json: "application/json" };
function fixMime(m) { if (m && Array.isArray(m.atts)) m.atts.forEach(a => { if (!a.mime || /octet-stream|^application\/x-/.test(a.mime)) { const e = String(a.name).split(".").pop().toLowerCase(); if (EXT_MIME[e]) a.mime = EXT_MIME[e]; } }); return m; }
const canView = a => /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)/.test(a.mime) || a.mime === "application/pdf" || /^text\/|json|csv|xml/.test(a.mime);
const linkify = t => esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)"'])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');

function visible() {
  const q = M.q.trim().toLowerCase();
  return M.list.filter(m => {
    if (M.f === "unread" && m.read) return false; if (M.f === "star" && !m.star) return false; if (M.f === "att" && !m.att) return false; if (M.f === "uni" && m.origin !== "University") return false;
    return !q || `${m.name} ${m.from} ${m.subject} ${m.snippet}`.toLowerCase().includes(q);
  });
}

// ───────── state changes (read / star) ─────────
function applyPend(list) {
  for (let i = list.length - 1; i >= 0; i--) if (pend[list[i].id] && pend[list[i].id].del) list.splice(i, 1);
  list.forEach(m => { const p = pend[m.id]; if (p) { if ("read" in p) m.read = p.read; if ("star" in p) m.star = p.star; } }); }
async function flush() {
  for (const id of Object.keys(pend)) {
    const p = pend[id];
    if (p.del) { try { await api({ action: "maildelete", id }); delete pend[id]; save(KP, pend); } catch (e) { if (/not found/i.test(e.message)) { delete pend[id]; save(KP, pend); } else break; } continue; }
    const q = { action: "mailmark", id }; if ("read" in p) q.read = p.read ? 1 : 0; if ("star" in p) q.star = p.star ? 1 : 0;
    try { await api(q); delete pend[id]; save(KP, pend); } catch (e) { break; }
  }
}
function mark(id, patch) {
  const m = byId(id); if (!m) return; Object.assign(m, patch); pend[id] = Object.assign(pend[id] || {}, patch); save(KP, pend); persist();
  mailChrome(); paintList(); if (M.open === id) paintReaderHead(); flush();
}
async function markAllRead() {
  if (!unread()) return; M.list.forEach(m => { m.read = true; }); persist(); mailChrome(); paintList();
  try { await api({ action: "mailmark", id: "all", read: 1 }); toast("All marked as read ✓"); } catch (e) { toast("Saved here — will sync later (" + e.message + ")"); }
}

// Delete = remove from UniHelp only (the real Gmail inbox is never touched)
function deleteMail(id) {
  const m = byId(id); if (!m) return;
  if (!confirm("Delete this mail from UniHelp?\n\nIt is only removed from this system — your real Gmail inbox is not touched.")) return;
  M.list = M.list.filter(x => x.id !== id); delete M.msgs[id];
  pend[id] = { del: 1 }; save(KP, pend); persist();
  if (M.open === id) closeMail();
  mailChrome(); paintList(); paintStatus(); toast("Mail deleted from UniHelp 🗑");
  flush();
}

// ───────── loading ─────────
async function refresh(scan, loud) {
  if (M.loading || !connected()) { if (loud && !connected()) toast("Set your Apps Script URL & key in Settings"); return; }
  M.loading = true; M.err = ""; paintStatus();
  try {
    await flush();
    const j = await api({ action: scan ? "mailrefresh" : "maillist", limit: 200 });
    const old = new Set(M.list.map(m => m.id)), first = !M.at; applyPend(j.mails);
    const fresh = j.mails.filter(m => !old.has(m.id) && !m.read);
    M.list = j.mails; M.at = new Date().toISOString(); M.personal = j.personal || M.personal; M.warn = j.warn || ""; M.weak = !!j.weakKey; persist();
    if (!first && fresh.length) { M.newUntil = Date.now() + 15000; toast(fresh.length === 1 ? `📧 New mail · ${fresh[0].name || fresh[0].from}` : `📧 ${fresh.length} new mails`); }
    if (loud) toast(fresh.length ? "Mail updated ✓" : "No new mail");
  } catch (e) { M.err = e.message || String(e); if (loud) toast("Mail: " + M.err); }
  finally { M.loading = false; mailChrome(); paintStatus(); paintList(); }
}

// ───────── views ─────────
const chipsHTML = () => {
  const c = k => M.list.filter(m => k === "unread" ? !m.read : k === "star" ? m.star : k === "att" ? m.att : k === "uni" ? m.origin === "University" : true).length;
  return [["all", "All"], ["unread", "Unread"], ["star", "★ Starred"], ["att", "📎 Files"], ["uni", "🎓 University"]]
    .map(([k, l]) => `<button type="button" class="chip ${M.f === k ? "on" : ""}" data-mf="${k}">${l}${c(k) && k !== "all" ? ` <small>${c(k)}</small>` : ""}</button>`).join("");
};
function listHTML() {
  const l = visible();
  if (!l.length) return `<div class="empty2 mxempty"><div class="eic">✉️</div><b>${M.list.length ? "No mail matches" : M.loading ? "Loading mail…" : "No mail yet"}</b><span>${M.list.length ? "Try another filter or search." : M.err ? "" : "Mail forwarded from " + esc(M.personal || "your personal Gmail") + " will appear here."}</span></div>`;
  const oi = M.open ? l.findIndex(m => m.id === M.open) : -1, lim = Math.max(M.shown, oi + 1), part = l.slice(0, lim), rest = l.length - part.length;
  return part.map(m => `<div class="mi ${m.read ? "" : "un"} ${M.open === m.id ? "on" : ""}" role="button" tabindex="0" data-mid="${esc(m.id)}">
    <span class="mi-av" style="--h:${hue(m.from || m.name)}">${esc(initial(m))}</span>
    <span class="mi-b"><span class="mi-top"><b class="mi-from">${esc(m.name || m.from)}</b><time>${esc(when(m.date))}</time></span>
      <span class="mi-sub">${esc(m.subject || "(no subject)")}${m.att ? ` <i class="mi-clip">📎${m.att > 1 ? m.att : ""}</i>` : ""}${m.origin === "University" ? ' <i class="mi-uni">🎓</i>' : ""}</span>
      <span class="mi-sn">${esc(m.snippet)}</span></span>
    <span class="mi-star ${m.star ? "on" : ""}" data-star="${esc(m.id)}" role="button" aria-label="Star" title="Star">★</span></div>`).join("")
    + (rest > 0 ? `<div class="mx-more"><button type="button" class="btn" id="mmore">See more · ${rest} more mail${rest === 1 ? "" : "s"}</button></div>` : "");
}
const statusText = () => M.loading ? "Checking for mail…" : M.err ? "⚠️ " + M.err : M.at ? `${M.list.length} mail${M.list.length === 1 ? "" : "s"} · updated ${agoShort(M.at)}` : "";
function notesHTML() {
  return (M.weak ? `<div class="mx-note warn">🔐 Your API key is still the default “unihelp”. Mail is private — change <code>API_KEY</code> in the script and in Settings to a long random value.</div>` : "")
    + (M.warn ? `<div class="mx-note bad">⚠️ ${esc(M.warn)}</div>` : "");
}
VIEWS.mail = () => {
  if (!connected()) return `<div class="card mxempty"><h3>Mails</h3><p class="muted">Connect your Google Sheet first — Mails use the same Apps Script URL and key.</p><a class="btn pri" href="#settings">Open Settings</a></div>`;
  return `<div class="mailx ${M.open ? "reading" : ""}">
    <section class="card mx-list">
      <div class="mx-tools">
        <div class="mx-row"><div class="srch" style="flex:1"><input type="search" id="mq" placeholder="Search mail…" value="${esc(M.q)}" autocomplete="off"></div>
          <button class="btn sm" id="mrefresh" title="Check now">⟳</button><button class="btn sm" id="mallread" title="Mark all as read">✓✓</button></div>
        <div class="chips mchips" id="mchips">${chipsHTML()}</div>
        <div class="tiny" id="mstatus">${esc(statusText())}</div><div id="mnotes">${notesHTML()}</div>
      </div>
      <div id="mlist">${listHTML()}</div>
    </section>
    <section class="card mx-read" id="mread">${readerHTML()}</section></div>`;
};
BIND.mail = () => {
  hydrate(); if (!M.at && !M.loading) refresh(true, false);
  const l = $("#mlist"), a = l && l.querySelector(".mi.on"); if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
};

function readerHead(m, f) {
  return `<div class="rd-h"><button class="btn sm" id="mback" aria-label="Back">‹ Back</button><span class="sp"></span>
    <button class="btn sm ${m.star ? "on" : ""}" data-rstar title="Star">★</button><button class="btn sm" data-runread title="Mark as unread">◉ Unread</button><button class="btn sm" data-rdel title="Delete from UniHelp">🗑 Delete</button>
    ${f && f.from ? `<a class="btn sm" href="mailto:${esc(f.replyTo || f.from)}?subject=${encodeURIComponent(/^re:/i.test(f.subject) ? f.subject : "Re: " + f.subject)}">↩ Reply</a>` : ""}</div>`;
}
function readerHTML() {
  const m = byId(M.open); if (!m) return `<div class="empty2 mxempty rd-empty"><div class="eic">📬</div><b>Select a mail to read</b><span>Full message and attachments open here.</span></div>`;
  const f = M.msgs[M.open], who = f && f.from ? f : m;
  let body;
  if (!f || f.loading) body = `<div class="rd-load"><span class="spin"></span> Opening message…</div>`;
  else if (f.err) body = `<div class="mx-note bad">⚠️ ${esc(f.err)}</div><button class="btn sm" id="mretry">Try again</button>`;
  else {
    const remote = f.html && !M.images && /<img[^>]+src\s*=\s*["']?https?:/i.test(f.html);
    const alist = Array.isArray(f.atts) ? f.atts : [], atts = alist.map((a, i) => a.embedded ? "" : `<div class="att"><span class="att-i">${fico(a.name, a.mime)}</span><div class="att-b"><b>${esc(a.name)}</b><small>${sz(a.size)} · ${esc(a.mime)}</small></div>
      ${canView(a) ? `<button class="btn sm" data-apv="${i}">View</button>` : ""}<button class="btn sm pri" data-adl="${i}">⬇ Download</button></div>`).join("");
    const attBox = atts ? `<div class="atts top"><h4>📎 Attachments (${alist.filter(a => !a.embedded).length})</h4>${atts}</div>` : "";
    body = `${attBox}${remote ? `<div class="mx-note">🖼 Remote images are blocked for privacy. <button class="btn sm" id="mimg">Load images</button></div>` : ""}
      ${f.html ? `<iframe class="mframe" id="mframe" title="Mail" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>` : `<div class="mtext">${linkify(f.text)}</div>`}
      `;
  }
  return `<div id="rdhead">${readerHead(m, f)}</div>
    <h2 class="rd-sub">${esc(who.subject || m.subject || "(no subject)")}</h2>
    <div class="rd-meta"><span class="mi-av" style="--h:${hue(m.from)}">${esc(initial(m))}</span><div><b>${esc(m.name || m.from)}</b> <span class="tiny">&lt;${esc(m.from)}&gt;</span>
      <div class="tiny">to ${esc((f && f.to) || m.to || "me")}${f && f.cc ? " · cc " + esc(f.cc) : ""} · ${esc(whenFull(m.date))}${m.origin === "University" ? ' · <span class="pill">🎓 University</span>' : ""}</div></div></div>
    <div class="rd-body">${body}</div>`;
}

// ───────── partial repaints (keep the open message steady) ─────────
function paintList() { const el = $("#mlist"); if (el) el.innerHTML = listHTML(); const c = $("#mchips"); if (c) c.innerHTML = chipsHTML(); }
function paintStatus() { const s = $("#mstatus"); if (s) s.textContent = statusText(); const n = $("#mnotes"); if (n) n.innerHTML = notesHTML(); const b = $("#mrefresh"); if (b) b.classList.toggle("spinning", M.loading); }
function paintReaderHead() { const m = byId(M.open), el = $("#rdhead"); if (m && el) el.innerHTML = readerHead(m, M.msgs[M.open]); }
function paintReader() { const el = $("#mread"); if (!el) return; el.innerHTML = readerHTML(); const w = $(".mailx"); if (w) w.classList.toggle("reading", !!M.open); hydrate(); }

function buildDoc(html) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${M.images ? " https: http:" : ""}; font-src data:${M.images ? " https:" : ""}`;
  const clean = String(html).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<(meta|base|link|object|embed|iframe)\b[^>]*>/gi, "");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html{color-scheme:light}body{margin:0;padding:16px;font:14px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1b1f27;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}a{color:#2b59ff}blockquote{margin:8px 0;padding-left:12px;border-left:3px solid #d0d6e2;color:#555}</style></head><body>${clean}</body></html>`;
}
function hydrate() {
  const f = M.msgs[M.open], fr = $("#mframe"); if (!fr || !f || !f.html) return;
  const fit = () => { try { fr.style.height = Math.max(160, fr.contentDocument.documentElement.scrollHeight + 4) + "px"; } catch (e) { } };
  fr.onload = () => { fit(); try { new ResizeObserver(fit).observe(fr.contentDocument.body); } catch (e) { } };
  fr.srcdoc = buildDoc(f.html);
}
async function openMail(id) {
  const m = byId(id); if (!m) return; M.open = id; M.images = false; if (!m.read) mark(id, { read: true });
  const w = $(".mailx"); if (w) w.classList.add("reading"); paintList();
  if (!M.msgs[id] || M.msgs[id].err) { M.msgs[id] = { loading: true }; paintReader(); try { M.msgs[id] = fixMime((await api({ action: "mailget", id })).mail); } catch (e) { M.msgs[id] = { err: e.message }; } }
  if (M.open === id) paintReader();
  if (window.scrollTo && matchMedia("(max-width:900px)").matches) window.scrollTo(0, 0);
}
function closeMail() { M.open = null; const w = $(".mailx"); if (w) w.classList.remove("reading"); paintReader(); paintList(); }

// ───────── attachments ─────────
async function blobOf(idx) {
  const f = M.msgs[M.open], a = f.atts[idx], key = M.open + "|" + a.part; if (M.blobs[key]) return M.blobs[key];
  const j = await api({ action: "mailatt", id: M.open, att: a.part });
  if (j.tooBig) throw new Error(`“${a.name}” is ${sz(j.size)} — too large to download here. Open the original in Gmail.`);
  let b64 = String(j.data || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+\/]/g, ""); while (b64.length % 4) b64 += "=";
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const blob = new Blob([u], { type: a.mime || "application/octet-stream" }); return (M.blobs[key] = { blob, url: URL.createObjectURL(blob) });
}
function saveAs(url, name) { const a = document.createElement("a"); a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500); }
const MOBILE = (() => { try { return matchMedia("(pointer:coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); } catch (e) { return false; } })();
const canShareFile = (blob, name) => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: blob.type })] })); } catch (e) { return false; } };
// Phones only allow opening / saving files from a direct tap — so after the file is fetched we show a sheet with real links to tap.
async function attSheet(a, b, preview) {
  let body = "";
  if (preview && /^image\//.test(a.mime)) body = `<img class="pv-img" src="${b.url}" alt="${esc(a.name)}">`;
  else if (preview && a.mime === "application/pdf") body = MOBILE ? `<div class="mx-note">📕 PDFs can't be previewed inside the app on phones — tap <b>Open</b> to read it, or <b>Download</b> to save it.</div>` : `<iframe class="pv-frame" src="${b.url}" title="${esc(a.name)}"></iframe><div class="tiny" style="margin-top:8px">PDF not showing? Use Open or Download.</div>`;
  else if (preview && /^text\/|json|csv|xml/.test(a.mime)) body = `<pre class="pv-text">${esc((await b.blob.text()).slice(0, 200000))}</pre>`;
  else body = `<div class="mxempty"><div class="eic">${fico(a.name, a.mime)}</div><b>${esc(a.name)}</b><span>${sz(b.blob.size || a.size)} · ready</span></div>`;
  const share = canShareFile(b.blob, a.name);
  const sh = $("#sheet"); sh.classList.add("wide", "mailv");
  sh.innerHTML = `<div class="pv-h"><b>${fico(a.name, a.mime)} ${esc(a.name)}</b><span class="sp"></span><button class="btn sm" id="pvx" aria-label="Close">✕</button></div>
    <div class="pv-h"><a class="btn sm" href="${b.url}" target="_blank" rel="noopener">↗ Open</a><a class="btn sm pri" href="${b.url}" download="${esc(a.name)}">⬇ Download</a>${share ? `<button class="btn sm" id="pvsh">📤 Share / Save</button>` : ""}</div>${body}
    ${MOBILE ? `<div class="tiny" style="margin-top:10px">Tip: if Download does nothing on your phone, use <b>Share / Save → Save to Files</b>, or <b>Open</b> and save from there.</div>` : ""}`;
  $("#modal").classList.add("on"); $("#pvx").onclick = closeModal;
  const s = $("#pvsh"); if (s) s.onclick = () => { try { navigator.share({ files: [new File([b.blob], a.name, { type: b.blob.type })], title: a.name }).catch(() => { }); } catch (e) { toast("Sharing isn't available here"); } };
}
async function attAction(i, btnSel, fn) {
  const btn = document.querySelector(btnSel), label = btn && btn.textContent; if (btn) { if (btn.dataset.busy) return; btn.dataset.busy = "1"; btn.textContent = "Loading…"; }
  try { await fn(); } catch (e) { toast(e.message || "Could not open the file"); } finally { if (btn) { delete btn.dataset.busy; btn.textContent = label; } }
}
function downloadAtt(i) {
  return attAction(i, `[data-adl="${i}"]`, async () => {
    const a = M.msgs[M.open].atts[i], b = await blobOf(i);
    if (MOBILE) return attSheet(a, b, false);          // phone: needs a fresh tap on a real link
    saveAs(b.url, a.name); toast("Downloaded " + a.name + " ✓");
  });
}
function previewAtt(i) {
  return attAction(i, `[data-apv="${i}"]`, async () => { const a = M.msgs[M.open].atts[i]; await attSheet(a, await blobOf(i), true); });
}

// ───────── events (delegated, installed once) ─────────
document.addEventListener("click", e => {
  if (route() !== "mail" || e.target.closest("#modal")) return; const t = e.target; let el;
  if ((el = t.closest("[data-star]"))) { e.stopPropagation(); const m = byId(el.dataset.star); if (m) mark(m.id, { star: !m.star }); return; }
  if ((el = t.closest("[data-mid]"))) return void openMail(el.dataset.mid);
  if (t.closest("#mmore")) { M.shown += PAGE; return void paintList(); }
  if ((el = t.closest("[data-mf]"))) { M.f = el.dataset.mf; M.shown = PAGE; paintList(); return void ($("#mchips").innerHTML = chipsHTML()); }
  if (t.closest("#mrefresh")) return void refresh(true, true);
  if (t.closest("#mallread")) return void markAllRead();
  if (t.closest("#mback")) return void closeMail();
  if (t.closest("#mretry")) return void openMail(M.open);
  if (t.closest("#mimg")) { M.images = true; return void paintReader(); }
  if (t.closest("[data-rstar]")) { const m = byId(M.open); return void (m && mark(m.id, { star: !m.star })); }
  if (t.closest("[data-runread]")) { mark(M.open, { read: false }); return void closeMail(); }
  if (t.closest("[data-rdel]")) return void deleteMail(M.open);
  if ((el = t.closest("[data-apv]"))) return void previewAtt(+el.dataset.apv);
  if ((el = t.closest("[data-adl]"))) return void downloadAtt(+el.dataset.adl);
});
document.addEventListener("keydown", e => { if (route() === "mail" && e.key === "Enter" && e.target.matches && e.target.matches(".mi")) openMail(e.target.dataset.mid); });
document.addEventListener("input", e => { if (e.target && e.target.id === "mq") { M.q = e.target.value; M.shown = PAGE; paintList(); } });

// ───────── Home: animated mail icon only (no card) + nav badge ─────────
const ENV = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect class="ml" x="6.500" y="7" width="11" height="8" rx="1.200" fill="currentColor" fill-opacity=".35" stroke="none"/>
  <rect x="3" y="7.500" width="18" height="12" rx="2" fill="var(--card2,#212835)"/><path class="mf" d="M3.600 9 12 14.500 20.400 9"/></svg>`;
function mailChrome() {
  const n = unread(), top = $(".top"); if (!top) return;
  let b = $("#mailico");
  if (!b) { b = document.createElement("a"); b.id = "mailico"; b.className = "mailico"; b.href = "#mail"; top.insertBefore(b, $("#minitimer") || $("#syncbtn")); }
  const on = route() === "home" && n > 0;
  b.classList.toggle("on", on); b.classList.toggle("new", on && Date.now() < M.newUntil);
  if (b.dataset.n !== String(n)) { b.dataset.n = String(n); b.innerHTML = n ? `${ENV}<i>${n > 99 ? "99+" : n}</i>` : ""; }
  b.title = `${n} unread mail${n === 1 ? "" : "s"}`; b.setAttribute("aria-label", b.title);
  const nb = $("#mnb"); if (nb) { nb.hidden = !n; nb.textContent = n > 99 ? "99+" : n; }
  if (M.newUntil > Date.now()) setTimeout(() => { if (Date.now() >= M.newUntil) mailChrome(); }, M.newUntil - Date.now() + 50);
}
const _r = render;
render = function () { _r.apply(this, arguments); try { mailChrome(); } catch (e) { console.error(e); } };
render.force = _r.force;

// ───────── background checks ─────────
setInterval(() => { if (!document.hidden && navigator.onLine && connected()) refresh(false, false); }, 120000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && connected() && (!M.at || Date.now() - new Date(M.at) > 60000)) refresh(false, false); });
setTimeout(() => { if (connected()) refresh(false, false); }, 1800);

buildNav(); render.force = true; render();
})();
