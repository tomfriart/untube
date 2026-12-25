/** Ways to follow with a finger: roads and digits; the letters are in letters.ts. Each is a list of points from 0 to 1, close together. */
export type Road = [number, number][]
const STEP = .02

/** The same way in steps that are as long as each other. */
function even(points: Road): Road {
  const long = points.map((p, i) => i ? Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) : 0), all = long.reduce((a, b) => a + b, 0), n = Math.max(24, Math.round(all / STEP)), found: Road = []
  let i = 1, before = 0
  for (let k = 0; k <= n; k++) {
    const want = all * k / n
    while (i < points.length - 1 && before + long[i]! < want) before += long[i++]!
    const t = long[i] ? Math.min(1, (want - before) / long[i]!) : 0, [ax, ay] = points[i - 1]!, [bx, by] = points[i]!
    found.push([ax + (bx - ax) * t, ay + (by - ay) * t])
  }
  return found
}
/** Through all these points without a corner. */
function smooth(p: Road): Road {
  const found: Road = [], most = Math.max(1, ...p.flat()), inside = (n: number) => Math.min(most, Math.max(0, n)) // never beyond its sheet
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i]!, b = p[i]!, c = p[i + 1]!, d = p[i + 2] ?? c
    for (let k = 0; k < 16; k++) { const t = k / 16, at = (j: 0 | 1) => inside(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)); found.push([at(0), at(1)]) }
  }
  return [...found, p.at(-1)!]
}
/** Around a middle, with these radii, from one angle to another: 0 is the top, and it goes to the left, or to the right with a radius below 0. */
const arc = ([x, y, rx, ry, from, to]: number[]): Road => Array.from({ length: 49 }, (_, i) => { const a = (from! + (to! - from!) * i / 48) * Math.PI / 180; return [(x! - rx! * Math.sin(a)) / 100, (y! - ry! * Math.cos(a)) / 100] })
/** 'l' goes straight from point to point, 's' smoothly, with a corner where it says '!', and 'e' around; '+' goes on without lifting the pen. Numbers are hundredths. */
export const drawn = (text: string): Road[] => text.split('|').map(way => even(way.split('+').flatMap(part)))
function part(way: string): Road {
  const [how, ...n] = way.trim().split(' ')
  if (how === 'e') return arc(n.map(Number))
  const points = Array.from({ length: n.length / 2 }, (_, i): [number, number] => [parseFloat(n[i * 2]!) / 100, parseFloat(n[i * 2 + 1]!) / 100])
  if (how === 'l') return points
  const parts: Road[] = [[]]
  points.forEach((p, i) => { parts.at(-1)!.push(p); if (n[i * 2 + 1]!.endsWith('!')) parts.push([p]) })
  return parts.flatMap(p => smooth(p))
}

/** What a formula draws, as large as the sheet. */
function formed(f: (t: number) => [number, number]): Road[] {
  const raw = Array.from({ length: 600 }, (_, i) => f(i / 599)), [x, y] = ([0, 1] as const).map(j => { const all = raw.map(p => p[j]), low = Math.min(...all), high = Math.max(...all); return [low, high - low || 1] as const }) as [readonly [number, number], readonly [number, number]]
  return [even(raw.map(([a, b]) => [(a - x[0]) / x[1], (b - y[0]) / y[1]]))]
}
const TURN = 2 * Math.PI, waves = (n: number) => formed(t => [t, Math.cos(t * n * TURN)]), loops = (n: number) => formed(t => [t * n * TURN - 1.7 * Math.sin(t * n * TURN), Math.cos(t * n * TURN)])
const teeth = (n: number) => drawn(`l ${Array.from({ length: n + 1 }, (_, i) => `${100 * i / n} ${i % 2 ? 0 : 100}`).join(' ')}`)
export const ROADS: Road[][] = [
  drawn('s 0 58 30 42 70 58 100 42'), drawn('s 0 100 18 40 50 0 82 40 100 100'), waves(1.5), teeth(3), drawn('l 0 100 0 75 25 75 25 50 50 50 50 25 75 25 75 0 100 0'),
  waves(3), loops(1), teeth(6), loops(3), formed(t => { const a = t * 2.6 * TURN; return [(.12 + t) * Math.cos(a), (.12 + t) * Math.sin(a)] }),
  formed(t => [Math.sin(t * TURN), Math.sin(2 * t * TURN)]), drawn('l 0 0 100 0 100 100 0 100 0 25 75 25 75 75 25 75 25 50 50 50'), drawn('l 0 100 0 20 22 20 22 100 44 100 44 0 66 0 66 100 88 100 88 40 100 40'), loops(5), formed(t => [Math.sin(3 * t * TURN), Math.sin(2 * t * TURN)]),
]

export const DIGITS: Record<string, Road[]> = Object.fromEntries(Object.entries({
  0: 'e 50 50 40 50 0 360', 1: 'l 26 24 58 0 58 100', 2: 's 14 26 30 4 60 0 84 20 74 48 40 78 12 100|l 12 100 90 100', 3: 'e 46 24 -34 24 -65 180 + e 46 74 -42 26 0 245', 4: 'l 66 0 8 66 94 66|l 68 36 68 100',
  5: 'l 82 0 26 0 20 44|s 20 44 56 36 88 62 70 96 36 100 12 86', 6: 's 78 4 40 20 14 58 26 94 60 98 84 72 62 48 30 54 16 68', 7: 'l 10 0 90 0 38 100', 8: 'e 50 24 33 24 -20 180 + e 50 74 -41 26 0 360 + e 50 24 33 24 180 340', 9: 's 84 30 60 54 26 44 20 14 52 0 82 14 84 44 70 82 40 100',
}).map(([sign, how]) => [sign, drawn(how)]))
