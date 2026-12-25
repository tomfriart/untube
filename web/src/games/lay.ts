/** Where things lie on a screen of any size. */
export interface Box { w: number; h: number }
export interface Area extends Box { x: number; y: number }
export interface Point { x: number; y: number }

/** So many things as large as they can be, in no more rows than `most`; `wide` is how wide one is for its height, `size` is its height. */
export function grid(n: number, { x, y, w, h }: Area, wide = 1, most = n) {
  let cols = 1, size = 0
  for (let c = Math.ceil(n / most); c <= n; c++) { const s = Math.min(w / c / wide, h / Math.ceil(n / c)); if (s > size + .01) { size = s; cols = c } }
  const rows = Math.ceil(n / cols), right = Math.min(w / cols, size * wide * 1.4), down = Math.min(h / rows, size * 1.4)
  // The last row, which may have less, lies in the middle.
  const at = (i: number): Point => { const row = Math.floor(i / cols), in_ = row === rows - 1 ? n - cols * row : cols; return { x: x + w / 2 + (i % cols - (in_ - 1) / 2) * right, y: y + h / 2 + (row - (rows - 1) / 2) * down } }
  return { cols, rows, size, at }
}

/** A row that goes on below itself, back the other way, so that what follows is always beside or below. As few rows as there can be with things of at least this size. */
export function crawl(n: number, { x, y, w, h }: Area, least: number, down = 1.24) {
  let rows = 1
  const sizeOf = (r: number) => Math.min(w / Math.ceil(n / r), h / (1 + (r - 1) * down) / 1.1)
  while (rows < n && sizeOf(rows) < least && sizeOf(rows + 1) > sizeOf(rows)) rows++
  const cols = Math.ceil(n / rows), size = sizeOf(rows), right = Math.min(w / cols, size * 1.3)
  const at = (i: number): Point => { const r = Math.floor(i / cols), c = r % 2 ? cols - 1 - i % cols : i % cols; return { x: x + w / 2 + (c - (cols - 1) / 2) * right, y: y + h / 2 + (r - (rows - 1) / 2) * size * down } }
  return { rows, size, at }
}

const GAP = 12
/** Where it goes, and where it lies until then: beside each other, or on a high screen below each other. The first gets this part of the length. */
export function sides({ w, h }: Box, part: number): [Area, Area] {
  if (w > h) { const a = Math.round((w - 3 * GAP) * part); return [{ x: GAP, y: GAP, w: a, h: h - 2 * GAP }, { x: a + 2 * GAP, y: GAP, w: w - 3 * GAP - a, h: h - 2 * GAP }] }
  const a = Math.round((h - 3 * GAP) * part)
  return [{ x: GAP, y: GAP, w: w - 2 * GAP, h: a }, { x: GAP, y: a + 2 * GAP, w: w - 2 * GAP, h: h - 3 * GAP - a }]
}
/** As large as fits in the middle of it, with these proportions. */
export function inside({ x, y, w, h }: Area, wide: number): Area {
  const width = Math.min(w, h * wide), height = width / wide
  return { x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height }
}
export const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
/** Always below each other, for what is wide itself. */
export function stacked({ w, h }: Box, part: number): [Area, Area] {
  const a = Math.round((h - 3 * GAP) * part)
  return [{ x: GAP, y: GAP, w: w - 2 * GAP, h: a }, { x: GAP, y: a + 2 * GAP, w: w - 2 * GAP, h: h - 3 * GAP - a }]
}
