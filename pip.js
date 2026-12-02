/* UniHelp add-on (loads after v6.js): 🗗 floating circle window (Picture-in-Picture) for the Pomodoro
 * timer or the growing plant.  👁 VIEW ONLY — the pop-out can never start / pause / reset the timer.
 * (Clicks, keys, media keys and the browser's own PiP play/pause button are all ignored; pause from the app's ▶/❚❚ button.)
 * Desktop Chrome/Edge: small always-on-top window.  Android / other browsers: circle video Picture-in-Picture. */
(() => {
"use strict";
const PIP = { win: null, video: null, canvas: null, iv: null };
const MS_ACTIONS = ["play", "pause", "stop", "seekbackward", "seekforward", "previoustrack", "nexttrack"];
const isPlant = () => S.settings.pomo.style === "plant" && T.st.mode === "focus";

// the plant picture is read from the SVG the app already keeps up to date (zen overlay)
let plantImg = null, plantKey = null;
function plantImage() {
  const z = document.querySelector("#zenplant");
  if (!z || !z.firstElementChild) return plantImg;
  const k = z.dataset.p;
  if (k !== plantKey) {
    plantKey = k;
    const im = new Image(); im.onload = () => { plantImg = im; };
    im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(z.innerHTML.replace(/<circle[^>]*fill="#34d399"[^>]*\/>/, "").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));
  }
  return plantImg;
}

function draw(c) {
  const W = c.width, R = W / 2, ctx = c.getContext("2d");
  const left = T.left(), total = T.st.total || T.dur(T.st.mode), p = Math.min(1, Math.max(0, 1 - left / total));
  const plant = isPlant(), col = plant ? "#34d399" : T.st.mode === "focus" ? "#ff7a66" : "#2dd4bf";
  ctx.clearRect(0, 0, W, W); ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, W, W);
  if (plant) {   // 🌱 only the growing plant — no circle, no ring, no time
    const im = plantImage(); if (im) { const h = W * .94, w = h * 200 / 240; ctx.drawImage(im, R - w / 2, W * .03, w, h); }
    if (!T.st.running) { ctx.fillStyle = "rgba(5,7,13,.72)"; ctx.beginPath(); ctx.arc(W * .86, W * .12, W * .075, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e9edf7"; ctx.font = `600 ${W * .07}px system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("❚❚", W * .86, W * .12 + 1); }
    return;
  }
  ctx.save(); ctx.beginPath(); ctx.arc(R, R, R - 4, 0, Math.PI * 2); ctx.clip();
  const g = ctx.createRadialGradient(R, R * .7, W * .05, R, R, R);
  g.addColorStop(0, "#1b2244"); g.addColorStop(1, "#0a0e1c"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
  ctx.restore();
  ctx.lineWidth = W * .045; ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,.13)"; ctx.beginPath(); ctx.arc(R, R, R - W * .04, 0, Math.PI * 2); ctx.stroke();
  if (p > 0) { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(R, R, R - W * .04, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke(); }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const clock = fmtClock(left), paused = !T.st.running;
  ctx.fillStyle = "#e9edf7";
  ctx.font = `300 ${W * .24}px system-ui,sans-serif`; ctx.fillText(clock, R, R * .98);
  ctx.font = `600 ${W * .06}px system-ui,sans-serif`; ctx.fillStyle = "#a3adc2"; ctx.fillText((MODE_LABEL[T.st.mode] || "") + (paused ? "  ❚❚" : ""), R, R * 1.4);
}
function loop() { try { tick(); } catch { } if (PIP.canvas) draw(PIP.canvas); }

async function openDoc() {
  const w = await documentPictureInPicture.requestWindow({ width: 160, height: 160 });
  w.document.head.insertAdjacentHTML("beforeend", `<title>UniHelp</title><style>html,body{margin:0;height:100%;background:#05070d;overflow:hidden;cursor:default;
    user-select:none;-webkit-user-select:none;pointer-events:none}body{display:flex;align-items:center;justify-content:center}
    canvas{width:min(100vw,100vh);height:min(100vw,100vh);border-radius:50%;display:block}</style>`);
  const c = w.document.createElement("canvas"); c.width = c.height = 360;
  w.document.body.append(c);
  // 👁 view only: nothing in this window can be focused, clicked or typed into
  try { w.document.body.inert = true; } catch { }
  ["keydown", "keyup", "keypress", "click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "contextmenu", "auxclick", "touchstart", "wheel"]
    .forEach(t => w.addEventListener(t, ev => { ev.preventDefault(); ev.stopImmediatePropagation(); }, { capture: true, passive: false }));
  PIP.win = w; PIP.canvas = c; PIP.iv = w.setInterval(loop, 250);   // runs in the PiP window → never throttled
  w.addEventListener("pagehide", () => close(true));
  loop();
}
async function openVideo() {
  const c = document.createElement("canvas"); c.width = c.height = 160; draw(c);
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = c.captureStream(10);
  v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.appendChild(v); await v.play();
  if (v.requestPictureInPicture) await v.requestPictureInPicture();
  else if (v.webkitSupportsPresentationMode && v.webkitSupportsPresentationMode("picture-in-picture")) v.webkitSetPresentationMode("picture-in-picture");
  else { v.remove(); throw new Error("not supported"); }
  v.addEventListener("leavepictureinpicture", () => close(true));
  // 👁 view only: the browser's PiP ▶/❚❚ button and keyboard media keys are swallowed — they must never touch the timer.
  // (If the browser still pauses the picture, it is resumed at once so the view keeps moving.)
  v.addEventListener("pause", () => { if (PIP.video === v) v.play().catch(() => { }); });
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: "UniHelp Focus", artist: "View only" }); navigator.mediaSession.playbackState = "playing"; } catch { }
  MS_ACTIONS.forEach(a => { try { navigator.mediaSession.setActionHandler(a, () => { }); } catch { } });
  PIP.video = v; PIP.canvas = c; PIP.iv = setInterval(loop, 500);
}
function close(fromEvent) {
  const { win, video, iv } = PIP;
  if (iv) { try { (win || window).clearInterval(iv); } catch { } }
  Object.assign(PIP, { win: null, video: null, canvas: null, iv: null });
  try { if (win && !fromEvent) win.close(); } catch { }
  try { if (video) { if (!fromEvent && document.pictureInPictureElement === video) document.exitPictureInPicture(); video.srcObject = null; video.remove(); } } catch { }
  MS_ACTIONS.forEach(a => { try { navigator.mediaSession.setActionHandler(a, null); } catch { } });
}
async function toggle(ev) {
  if (PIP.canvas) { close(); toast("Floating timer closed"); return; }
  const hasDoc = "documentPictureInPicture" in window, wantDoc = hasDoc && ev && ev.shiftKey;   // Shift+click = small always-on-top window (shows the browser's site bar)
  try {
    if (wantDoc) await openDoc();
    else { try { await openVideo(); } catch (e) { close(true); if (hasDoc) await openDoc(); else throw e; } }
    toast("Floating timer opened — view only (pause it from the app)");
  } catch (e) { close(true); toast("Pop-out is not supported on this browser — try Chrome or Edge"); }
}
window.UniPip = { toggle, draw };

// ── button + shortcut on the Focus page (nothing else is changed)
const _vf = VIEWS.focus;
VIEWS.focus = () => _vf().replace('<button class="btn sm" id="tzen"', () => '<button class="btn sm" id="tpip" title="Floating circle, view only (P) · Shift+click = small always-on-top window">🗗 Pop-out</button><button class="btn sm" id="tzen"');
const _bf = BIND.focus;
BIND.focus = () => { _bf(); const b = $("#tpip"); if (b) b.onclick = e => toggle(e); };
document.addEventListener("keydown", e => {
  if ((e.key === "p" || e.key === "P") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && route() === "focus" && !e.target.closest("input,textarea,select") && !$("#modal").classList.contains("on")) toggle(e);
});
render.force = true; render();
})();
