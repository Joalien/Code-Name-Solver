// Plages de couleur unie dont la forme (largeur / hauteur) et la surface (part de l'image) sont dans les bornes données.
export function patches({ width: w, height: h, data }, step, { wide, area }) {
  const label = new Int32Array(w * h).fill(-1), found = [];
  const close = (a, b) => Math.abs(data[a * 4] - data[b * 4]) + Math.abs(data[a * 4 + 1] - data[b * 4 + 1]) + Math.abs(data[a * 4 + 2] - data[b * 4 + 2]) < step;
  for (let s = 0; s < w * h; s++) {
    if (label[s] >= 0) continue;
    const stack = [s]; label[s] = s;
    let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && label[j] < 0 && close(i, j)) { label[j] = s; stack.push(j) }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw * bh > w * h * area[0] && bw * bh < w * h * area[1] && bw / bh > wide[0] && bw / bh < wide[1] && n / (bw * bh) > .4) found.push({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, size: bw * bh, weight: .1 });
  }
  return found.sort((a, b) => b.size - a.size).slice(0, 120);
}
