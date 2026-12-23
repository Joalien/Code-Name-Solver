import { squareToQuad } from "../vision/warp.js";

// Boîte de dialogue où l'on cale une grille 5×5 sur la photo. Résout les quatre coins (repère de l'image), ou null.
export function framePhoto(dialog, photo) {
  const canvas = dialog.querySelector("canvas"), g = canvas.getContext("2d");
  const { width: w, height: h } = photo, m = .07;
  const quad = [[m, m], [1 - m, m], [1 - m, 1 - m], [m, 1 - m]].map(([x, y]) => ({ x: x * w, y: y * h }));
  const flat = new OffscreenCanvas(w, h); flat.getContext("2d").putImageData(photo, 0, 0);
  dialog.returnValue = ""; dialog.showModal();
  const room = { w: canvas.parentElement.clientWidth, h: innerHeight * .62 }, fit = Math.min(room.w / w, room.h / h), dpr = devicePixelRatio || 1;
  canvas.width = w * fit * dpr; canvas.height = h * fit * dpr; canvas.style.width = w * fit + "px";
  const k = fit * dpr, color = getComputedStyle(dialog).getPropertyValue("--mark");

  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(flat, 0, 0, canvas.width, canvas.height); g.scale(k, k);
    const at = squareToQuad(quad), line = (a, b) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke() };
    g.strokeStyle = color; g.lineWidth = 2 / fit;
    for (let i = 0; i <= 5; i++) { line(at(i / 5, 0), at(i / 5, 1)); line(at(0, i / 5), at(1, i / 5)) }
    g.fillStyle = color;
    for (const p of quad) { g.beginPath(); g.arc(p.x, p.y, 11 / fit, 0, 7); g.fill() }
  };
  // Le coin suit le mouvement du doigt sans sauter dessous, pour rester visible.
  let grab = null;
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    const x = e.offsetX / fit, y = e.offsetY / fit;
    const corner = quad.reduce((a, b) => Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b);
    grab = { corner, dx: corner.x - x, dy: corner.y - y };
  };
  canvas.onpointermove = e => {
    if (!grab) return;
    grab.corner.x = Math.max(0, Math.min(w, e.offsetX / fit + grab.dx));
    grab.corner.y = Math.max(0, Math.min(h, e.offsetY / fit + grab.dy));
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { grab = null };
  draw();
  return new Promise(done => { dialog.onclose = () => done(dialog.returnValue === "ok" ? quad : null) });
}
