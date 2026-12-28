// Sounds that are made here. Each gives how long it is, and a function of the time (in seconds) that is asked for one sample after the other.
const TAU = 2 * Math.PI, RATE = 44100, smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
/** A small bell: [from, half tones]. */
export const bells = (notes, base = 1318.5) => [Math.max(...notes.map(([at]) => at)) + .9, t => notes.reduce((s, [at, tone]) => { const x = t - at, f = base * 2 ** (tone / 12); return x < 0 ? s : s + smooth(x / .002) * (Math.exp(-x * 5) * Math.sin(TAU * f * x) + .4 * Math.exp(-x * 9) * Math.sin(TAU * f * 2.76 * x)) }, 0)]
/** A music box that goes round without an end: [from, half tones], in so many seconds. */
export const box = (notes, round, base = 1046.5) => [round + .25, t => notes.reduce((s, [at, tone]) => { for (const x of [t - at, t - at + round, t - at - round]) if (x >= 0 && x < 1.6) s += smooth(x / .003) * (Math.exp(-x * 3.4) * Math.sin(TAU * base * 2 ** (tone / 12) * x) + .22 * Math.exp(-x * 9) * Math.sin(TAU * base * 2 ** (tone / 12) * 3 * x)); return s }, 0), { turns: true }]
/** A heart: two soft beats, and again. */
export const beats = round => [round + .25, t => [[.12, 150, 1], [.4, 185, .7]].reduce((s, [at, hz, much]) => { const x = ((t - at) % round + round) % round, f = hz * (1 - .3 * Math.min(1, x * 5)); return s + much * smooth(x / .008) * Math.exp(-x * 17) * (Math.sin(TAU * f * x) + .35 * Math.sin(TAU * 2 * f * x)) }, 0), { turns: true }]
/** Something that flies through the air. */
export const swishes = long => { let seed = 11, a = 0, b = 0; return [long, t => { seed = (seed * 16807) % 2147483647; const k = Math.sin(Math.PI * t / long), hz = 500 + 2600 * k, f = 2 * Math.sin(Math.PI * hz / RATE); const n = seed / 1073741823 - 1; a += f * b; b += f * (n - a - .5 * b); return b * k * k }] }
