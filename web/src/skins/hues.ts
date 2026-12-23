/** The colours of a picture made fit to lie behind letters. A picture here is N x N dots of red, green and blue in a row. */

/** Dots across and down; the screen shows them stretched. */
export const N = 40

/** Three times the average of the neighbours is close to a real blur. */
export function blur(p: Float32Array, r: number) {
  const q = new Float32Array(p.length), w = 2 * r + 1
  for (let round = 0; round < 3; round++) for (const [from, to, step, line] of [[p, q, 3, 3 * N], [q, p, 3 * N, 3]] as const)
    for (let l = 0; l < N; l++) for (let ch = 0; ch < 3; ch++) {
      const at = (i: number) => from[l * line + Math.min(N - 1, Math.max(0, i)) * step + ch]!
      let sum = 0
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < N; i++) { to[l * line + i * step + ch] = sum / w; sum += at(i + r + 1) - at(i - r) }
    }
}

const lin = (c: number) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
const srgb = (c: number) => 255 * (c <= .0031308 ? 12.92 * Math.max(0, c) : 1.055 * c ** (1 / 2.4) - .055)
/** What a screen in the dark may be at most, and one in the light at least (relative luminance):
    with these the faintest letters of the theme still have a contrast of 4.5. */
const MOST = .033, LEAST = .79
/** `much`: how strong the colours are, 0 to 1. */
export function tone(p: Float32Array, dark: boolean, much: number) {
  for (let i = 0; i < p.length; i += 3) {
    const r = lin(p[i]! / 255), g = lin(p[i + 1]! / 255), b = lin(p[i + 2]! / 255)
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
    const L = .2104542553 * l + .793617785 * m - .0040720468 * s; let A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s
    let most = .13
    if (dark) {
      // A dark red is wine red, which does not belong here: it becomes a soft brown, or on the other side a soft purple.
      const h = Math.atan2(B, A) * 180 / Math.PI, off = Math.abs(h - 15) / (h > 15 ? 62 : 50)
      if (off < 1) { const w = .5 + .5 * Math.cos(Math.PI * off), turn = (h + w * (h > 15 ? Math.max(0, 78 - h) : -50 - h) * .9) * Math.PI / 180, c = Math.hypot(A, B) * (1 - .72 * w); most = .13 * (1 - .68 * w); A = c * Math.cos(turn); B = c * Math.sin(turn) }
    }
    const c = Math.hypot(A, B) || 1e-6, to = dark ? Math.min(c * 1.7, most) * (.35 + .65 * much) : Math.min(c, .085) * (.2 + .8 * much), k = to / c
    A *= k; B *= k
    const M = dark ? .1 + (.1 + .16 * L) * (.35 + .65 * much) : .965 - .05 * much + .035 * L * much
    const l2 = (M + .3963377774 * A + .2158037573 * B) ** 3, m2 = (M - .1055613458 * A - .0638541728 * B) ** 3, s2 = (M - .0894841775 * A - 1.291485548 * B) ** 3
    let x = Math.max(0, 4.0767416621 * l2 - 3.3077115913 * m2 + .2309699292 * s2), y = Math.max(0, -1.2684380046 * l2 + 2.6097574011 * m2 - .3413193965 * s2), z = Math.max(0, -.0041960863 * l2 - .7034186147 * m2 + 1.707614701 * s2)
    const Y = .2126 * x + .7152 * y + .0722 * z
    if (dark && Y > MOST) { const f = MOST / Y; x *= f; y *= f; z *= f }
    if (!dark) { x = Math.min(1, x); y = Math.min(1, y); z = Math.min(1, z); const Z = .2126 * x + .7152 * y + .0722 * z; if (Z < LEAST) { const f = (LEAST - Z) / (1 - Z); x += (1 - x) * f; y += (1 - y) * f; z += (1 - z) * f } }
    p[i] = srgb(x); p[i + 1] = srgb(y); p[i + 2] = srgb(z)
  }
}
