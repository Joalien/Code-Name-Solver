// Redresse un quadrilatère de la photo. Coins : haut-gauche, haut-droite, bas-droite, bas-gauche.

// Homographie du carré unité vers le quadrilatère.
export function squareToQuad([a, b, c, d]) {
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dy1 = b.y - c.y, dy2 = d.y - c.y;
  const sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y, det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: ((b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v + a.x) / w,
             y: ((b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v + a.y) / w };
  };
}

// Les 25 quadrilatères d'une grille 5×5 dont on connaît les coins.
export function splitQuad(quad) {
  const at = squareToQuad(quad);
  return Array.from({ length: 25 }, (_, k) => { const c = k % 5, r = Math.floor(k / 5); return [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]].map(([x, y]) => at(x / 5, y / 5)) });
}

// Image (RGBA) redressée d'un quadrilatère, éventuellement réduite à sa partie centrale.
export function quadImage(photo, quad, width, height, inset = 0) {
  const at = squareToQuad(quad), out = new ImageData(width, height), src = photo.data, span = 1 - 2 * inset;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = at(inset + span * (x + .5) / width, inset + span * (y + .5) / height);
    const px = Math.max(0, Math.min(photo.width - 1.001, p.x)), py = Math.max(0, Math.min(photo.height - 1.001, p.y));
    const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const i = (y0 * photo.width + x0) * 4, j = i + photo.width * 4, o = (y * width + x) * 4;
    for (let k = 0; k < 3; k++)
      out.data[o + k] = (src[i + k] * (1 - fx) + src[i + 4 + k] * fx) * (1 - fy) + (src[j + k] * (1 - fx) + src[j + 4 + k] * fx) * fy;
    out.data[o + 3] = 255;
  }
  return out;
}

// Réduit une image à `max` pixels de côté, par moyenne.
export function shrink(photo, max) {
  const k = Math.max(1, Math.max(photo.width, photo.height) / max), w = Math.floor(photo.width / k), h = Math.floor(photo.height / k), out = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x1 = Math.max(Math.floor(x * k) + 1, Math.floor((x + 1) * k)), y1 = Math.max(Math.floor(y * k) + 1, Math.floor((y + 1) * k));
    let n = 0; const t = [0, 0, 0];
    for (let v = Math.floor(y * k); v < y1; v++) for (let u = Math.floor(x * k); u < x1; u++, n++) for (let c = 0; c < 3; c++) t[c] += photo.data[(v * photo.width + u) * 4 + c];
    for (let c = 0; c < 3; c++) out.data[(y * w + x) * 4 + c] = t[c] / n;
    out.data[(y * w + x) * 4 + 3] = 255;
  }
  return { image: out, scale: k };
}
