/* UniHelp v9 add-on (loads after plus.js): 📎 bulk attachments of ANY file type.
 * Every file attached to a task is saved as a normal Study_Materials row, so it also appears on the Materials page.
 * The task link is stored inside Material_ID ("att_<taskId>_<random>"), so NO new sheet column or Apps Script change is needed. */
(() => {
"use strict";
const MAX_MB = 12;
const EXT_ICON = { pdf: "📕", doc: "📘", docx: "📘", odt: "📘", rtf: "📘", xls: "📗", xlsx: "📗", csv: "📗", ppt: "📙", pptx: "📙", txt: "📄", md: "📄",
  zip: "🗜", rar: "🗜", "7z": "🗜", jpg: "🖼", jpeg: "🖼", png: "🖼", gif: "🖼", webp: "🖼", heic: "🖼", mp3: "🎵", m4a: "🎵", wav: "🎵", mp4: "🎬", mkv: "🎬", mov: "🎬",
  java: "💻", py: "💻", js: "💻", c: "💻", cpp: "💻", html: "💻", css: "💻", sql: "💻", ipynb: "💻", pkt: "🌐" };
const MIME = { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", zip: "application/zip", txt: "text/plain", csv: "text/csv", md: "text/markdown" };
const extOf = n => { const m = String(n || "").match(/\.([a-z0-9]{1,6})$/i); return m ? m[1].toLowerCase() : ""; };
const iconFor = r => EXT_ICON[extOf(r.Document_Title)] || CAT_EMOJI[r.Category] || "📄";
const taskIdOf = r => { const m = String((r && r.Material_ID) || "").match(/^att_(.+)_[a-z0-9]+$/i); return m ? m[1] : ""; };
const filesFor = id => rows("Study_Materials").filter(r => taskIdOf(r) === String(id));
const taskById = id => rows("Main Table").find(r => String(r.ID) === String(id));
const sizeLbl = b => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
const catFor = type => ({ assignment: "Assignment", report: "Assignment", presentation: "Assignment", tutorial: "Tutorial", practical: "Practical", lab: "Practical", exam: "Paper", quiz: "Paper", viva: "Note" }[norm(type)] || "Other");
const redraw = () => { render.force = true; render(); };
window.UniFiles = { taskIdOf, filesFor, iconFor };

async function prepare(f) {
  // big photos are resized first; every other format is uploaded untouched
  if (/^image\/(jpeg|png|webp)$/.test(f.type) && f.size > 1.5 * 1048576) return shrinkImage(f, 2000);
  const guess = MIME[extOf(f.name)];
  return !f.type && guess ? new File([f], f.name, { type: guess }) : f;
}

function saveMaterial(file, url, meta) {
  const id = meta.taskId ? `att_${meta.taskId}_${uid()}` : uid();
  upsert("Study_Materials", { Material_ID: id, Document_Title: file.name, Subject_Code: meta.subject || "", "Subject Name": meta.subject ? subjName(meta.subject) : "",
    Category: meta.category || "Other", Lecturer_Name: "", Semester: meta.semester || currentSem(), Upload_Date: todayStr(), File: url });
  return id;
}

/** Multi-file drop zone. Files upload one after another; each success is saved to Materials at once, so nothing gets lost. */
function uploader(host, getMeta, onDone) {
  host.innerHTML = `<div class="dz up-dz" tabindex="0"><b>📎 Add files</b> <span>drag & drop, or tap to choose several</span><div class="tiny">PDF · Word · Excel · PowerPoint · ZIP · code · images · audio · any other type — up to ${MAX_MB} MB each</div></div>
    <input type="file" multiple hidden><div class="up-list"></div>`;
  const dz = $(".up-dz", host), inp = $("input[type=file]", host), list = $(".up-list", host);
  const q = []; let running = false;
  const paint = () => {
    list.innerHTML = q.map((x, i) => `<div class="up-row ${x.state}"><span>${EXT_ICON[extOf(x.file.name)] || "📄"}</span><span class="up-name">${esc(x.file.name)}</span><span class="tiny">${sizeLbl(x.file.size)}</span>
      <span class="up-state">${x.state === "ok" ? "✓ Saved" : x.state === "run" ? "Uploading…" : x.state === "err" ? esc(x.err) : "Waiting"}</span>
      ${x.state === "err" && x.retry ? `<button type="button" class="btn sm" data-retry="${i}">Retry</button>` : ""}</div>`).join("");
    $$("[data-retry]", list).forEach(b => b.onclick = () => { q[b.dataset.retry].state = "wait"; paint(); pump(); });
  };
  async function pump() {
    if (running) return; running = true;
    let x;
    while ((x = q.find(i => i.state === "wait"))) {
      x.state = "run"; paint();
      try {
        const f = await prepare(x.file), r = await uploadFile(f);
        x.state = "ok"; saveMaterial(f, r.url, getMeta()); if (onDone) onDone(f, r.url);
      } catch (e) { x.state = "err"; x.err = e.message || "Upload failed"; x.retry = true; }
      paint();
    }
    running = false;
  }
  const add = files => {
    [...files].forEach(file => q.push(file.size > MAX_MB * 1048576 ? { file, state: "err", err: `Over ${MAX_MB} MB`, retry: false } : { file, state: "wait" }));
    paint(); pump();
  };
  dz.onclick = () => inp.click();
  dz.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } };
  inp.onchange = () => { add(inp.files); inp.value = ""; };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); };
  dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("over"); add(e.dataTransfer.files); };
  return { add, busy: () => q.some(x => x.state === "run" || x.state === "wait") };
}

const fileRow = (r, removable) => `<div class="up-row"><span>${iconFor(r)}</span><span class="up-name">${esc(r.Document_Title)}</span>
  ${r.File ? `<a class="btn sm" href="${esc(r.File)}" target="_blank" rel="noopener">Open</a>` : ""}${removable ? `<button type="button" class="btn sm dan" data-unfile="${esc(r.Material_ID)}" title="Remove">✕</button>` : ""}</div>`;

// ───────── task form: replaces the old single-image box ─────────
let editing = null;
const _otf = openTaskForm;
openTaskForm = row => { editing = row || null; _otf(row); };
addImageDrop = form => {
  const row = editing, isNew = !row, taskId = isNew ? uid() : row.ID;
  const imgLab = form.elements.Image.closest("label"); imgLab.hidden = true;
  const box = document.createElement("div"); box.className = "full att-box";
  box.innerHTML = `<div class="att-title">Attachments <span class="tiny">— also listed in Materials</span></div><div class="att-cover"></div><div class="att-have"></div><div class="att-up"></div>`;
  imgLab.parentNode.insertBefore(box, imgLab);
  const have = $(".att-have", box), cover = $(".att-cover", box);
  const val = n => (form.elements[n] && form.elements[n].value) || "";
  const meta = () => ({ taskId, subject: val("Subject"), semester: val("Semester"), category: catFor(val("Type")) });
  const paint = () => {
    const v = val("Image");
    cover.innerHTML = v ? `<div class="up-row"><img class="thumb" src="${esc(imgUrl(v, 240))}" alt="" onerror="this.style.display='none'"><span class="up-name">Cover image (thumbnail)</span><button type="button" class="btn sm dan" data-nocover>Remove</button></div>` : "";
    have.innerHTML = filesFor(taskId).map(r => fileRow(r, true)).join("");
    const nc = $("[data-nocover]", cover); if (nc) nc.onclick = () => { form.elements.Image.value = ""; paint(); };
    $$("[data-unfile]", have).forEach(b => b.onclick = () => { if (!confirm("Remove this file from the task and from Materials?")) return; del("Study_Materials", b.dataset.unfile); paint(); });
  };
  const up = uploader($(".att-up", box), meta, (f, url) => {
    if (/^image\//.test(f.type) && !val("Image")) form.elements.Image.value = url;
    paint();
    if (!isNew) { const t = taskById(taskId); if (t && !t.Image && val("Image")) upsert("Main Table", { ID: taskId, Image: val("Image") }); }
  });
  const submit = form.onsubmit;
  form.onsubmit = e => {
    if (up.busy()) { e.preventDefault(); return toast("Wait — files are still uploading"); }
    const m = meta(), q = queue;
    // a new task must get the same ID its files were saved under
    if (isNew) queue = op => { queue = q; if (op.sheet === "Main Table") op.row.ID = taskId; return q(op); };
    try { submit.call(form, e); } finally { if (isNew) queue = q; }
    filesFor(taskId).forEach(r => {
      if ((r.Subject_Code || "") !== m.subject || (m.semester && r.Semester !== m.semester))
        upsert("Study_Materials", { Material_ID: r.Material_ID, Subject_Code: m.subject, "Subject Name": m.subject ? subjName(m.subject) : "", Semester: m.semester || r.Semester });
    });
  };
  const cancel = $("#fcan");
  if (cancel && isNew) cancel.onclick = () => { const n = filesFor(taskId).length; closeModal(); if (n) toast(`Task not saved — ${n} uploaded file(s) are kept in Materials`); };
  paint();
};

// ───────── 📎 button on task rows ─────────
function openTaskFiles(id) {
  const t = taskById(id); if (!t) return;
  const sh = $("#sheet"); sh.classList.remove("wide");
  const head = () => `<div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1;min-width:0;overflow-wrap:anywhere">${esc(t.Name || t.Type)}</h2><button class="btn sm" id="tfclose">✕</button></div>`;
  sh.innerHTML = head() + `<div id="tfl"></div><div id="tfu"></div>`;
  $("#modal").classList.add("on");
  const paint = () => {
    $("#tfl").innerHTML = filesFor(id).map(r => `<div class="up-row"><span>${iconFor(r)}</span><span class="up-name">${esc(r.Document_Title)}</span><button class="btn sm" data-see="${esc(r.Material_ID)}">View</button></div>`).join("") || `<div class="tiny">No files yet</div>`;
    $$("[data-see]").forEach(b => b.onclick = () => openViewer(rows("Study_Materials").find(r => r.Material_ID === b.dataset.see)));
  };
  $("#tfclose").onclick = closeModal;
  uploader($("#tfu"), () => ({ taskId: id, subject: t.Subject || "", semester: t.Semester || "", category: catFor(t.Type) }), paint);
  paint();
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-files]");
  if (b) { e.preventDefault(); e.stopPropagation(); openTaskFiles(b.dataset.files); }
}, true);

// ───────── bulk upload on the Materials page ─────────
function openBulk(files) {
  const sh = $("#sheet"); sh.classList.remove("wide");
  sh.innerHTML = `<div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1">Upload study materials</h2><button class="btn sm" id="bkclose">✕</button></div>
    <div class="fgrid"><label class="f full"><span>Subject (applies to all files)</span><select id="bksub"><option value="">General</option>${subjOptions().map(([c, l]) => `<option value="${esc(c)}" ${S.ui.matSub === c ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
    <label class="f"><span>Category</span><select id="bkcat">${matCats().map(c => `<option ${(S.ui.matCat || "Note") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
    <label class="f"><span>Semester</span><select id="bksem">${semesters().map(s => `<option ${s === currentSem() ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label></div>
    <div id="bkup"></div><div class="row" style="margin-top:12px"><button class="btn sm" id="bklink">Add a link instead</button><span class="sp"></span><button class="btn pri" id="bkdone">Done</button></div>`;
  $("#modal").classList.add("on");
  const up = uploader($("#bkup"), () => ({ subject: ($("#bksub") || {}).value, category: ($("#bkcat") || {}).value, semester: ($("#bksem") || {}).value }));
  $("#bkclose").onclick = $("#bkdone").onclick = () => { if (up.busy() && !confirm("Files are still uploading. Close anyway? (they continue in the background)")) return; closeModal(); redraw(); };
  $("#bklink").onclick = () => { closeModal(); openMatForm(); };
  if (files && files.length) up.add(files);
}

const oldImages = () => {
  const used = new Set(rows("Study_Materials").map(r => driveId(r.File) || r.File));
  return rows("Main Table").filter(r => r.ID && r.Image && !used.has(driveId(r.Image) || r.Image));
};
const _vm = VIEWS.materials, _bm = BIND.materials;
VIEWS.materials = () => {
  const n = oldImages().length;
  return (n ? `<div class="notice row wrap"><span class="sp">${n} older task image${n === 1 ? " is" : "s are"} not listed here yet.</span><button class="btn sm pri" id="impimg">Add to Materials</button></div>` : "") +
    _vm().replace(/<div class="dz page" id="dzpage">[\s\S]*?<\/div><\/div>/, `<div class="dz page" id="dzpage"><b>📥 Upload files</b> <span class="tiny">drop several at once, or tap — any format, up to ${MAX_MB} MB each</span></div>`);
};
BIND.materials = () => {
  _bm();
  const dz = $("#dzpage"), v = $("#view");
  dz.onclick = () => openBulk();
  dz.ondrop = e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("over"); openBulk([...e.dataTransfer.files]); };
  v.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length) openBulk([...e.dataTransfer.files]); };
  $("#fab").onclick = () => openBulk();
  const imp = $("#impimg");
  if (imp) imp.onclick = () => { const l = oldImages(); l.forEach(t => saveMaterial({ name: (t.Name || t.Type || "Task") + " (image).jpg" }, t.Image, { taskId: t.ID, subject: t.Subject, semester: t.Semester, category: catFor(t.Type) })); toast(`Added ${l.length} image(s)`); redraw(); };
};
// leaving the Materials page must not leave its drop handler behind
window.addEventListener("hashchange", () => { $("#view").ondrop = null; $("#view").ondragover = null; });

function decorate(view) {
  const by = {}; rows("Study_Materials").forEach(r => { const t = taskIdOf(r); if (t) by[t] = (by[t] || 0) + 1; });
  $$(".item", view).forEach(el => {
    if (el.dataset.mat) {
      const r = rows("Study_Materials").find(x => x.Material_ID === el.dataset.mat); if (!r) return;
      const em = $(".em", el); if (em) em.textContent = iconFor(r);
      const t = taskById(taskIdOf(r)), mt = $(".mt", el); if (t && mt && !$(".from-task", el)) mt.insertAdjacentHTML("beforeend", ` <span class="pill from-task">📎 ${esc(t.Name || t.Type)}</span>`);
      return;
    }
    const k = el.dataset.edit || el.dataset.pick || (($("[data-done],[data-focus]", el) || {}).dataset || {}), id = typeof k === "string" ? k : (k.done || k.focus);
    if (!id || !by[id] || $("[data-files]", el)) return;
    const btn = `<button class="btn sm" data-files="${esc(id)}" title="Attached files">📎 ${by[id]}</button>`, acts = $(".acts", el);
    if (acts) acts.insertAdjacentHTML("afterbegin", btn); else el.insertAdjacentHTML("beforeend", `<div class="acts">${btn}</div>`);
  });
}
const _r = render;
render = function () { _r.apply(this, arguments); try { decorate($("#view")); } catch (e) { console.error(e); } };
render.force = true; render();
})();
