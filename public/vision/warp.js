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

// Image (RGBA) d'une case de la grille 5×5, éventuellement réduite à sa partie centrale.
export function cellImage(photo, quad, index, width, height, inset = 0) {
  const at = squareToQuad(quad), out = new ImageData(width, height), src = photo.data;
  const row = Math.floor(index / 5), col = index % 5, span = 1 - 2 * inset;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = at((col + inset + span * (x + .5) / width) / 5, (row + inset + span * (y + .5) / height) / 5);
    const px = Math.max(0, Math.min(photo.width - 1.001, p.x)), py = Math.max(0, Math.min(photo.height - 1.001, p.y));
    const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const i = (y0 * photo.width + x0) * 4, j = i + photo.width * 4, o = (y * width + x) * 4;
    for (let k = 0; k < 3; k++)
      out.data[o + k] = (src[i + k] * (1 - fx) + src[i + 4 + k] * fx) * (1 - fy) + (src[j + k] * (1 - fx) + src[j + 4 + k] * fx) * fy;
    out.data[o + 3] = 255;
  }
  return out;
}
