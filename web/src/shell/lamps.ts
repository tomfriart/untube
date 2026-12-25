/** The curtain of Dot: a board of lamps. A wave runs from the face over it; each lamp lights up, and then becomes a hole that grows until nothing of the board is left. */

/** From one lamp to the next, in pixels. */
export const PITCH = 13
/** A lamp goes in so many steps, as on a real board. */
export const STEPS = 12
/** So far it is only alight; from there on it is a hole. */
export const LIT = 4 / STEPS
/** How wide the wave is: from the first lamp that lights up to the last one that is gone. */
const WAVE = 260
/** Half as wide as a lamp that is alight; as a hole that leaves nothing between it and its neighbours. */
const LAMP = PITCH * .38, HOLE = PITCH * .74

export interface Board { w: number; h: number; /** Where it begins, and how large the face is there: its lamps are alight from the start. */ x: number; y: number; r: number; /** To the farthest corner. */ all: number; back: string; light: string }

/** How far the lamp at a distance `d` is at moment `t`, both from 0 to 1. */
export const lamp = (d: number, t: number, all: number, r: number) =>
  Math.max(d < r ? LIT : 0, Math.round(Math.min(1, Math.max(0, (t * (all + WAVE) - d) / WAVE)) * STEPS) / STEPS)

export function paint(pen: CanvasRenderingContext2D, { w, h, x, y, r, all, back, light }: Board, t: number) {
  const alight: number[] = [], holes: number[] = []
  for (let j = PITCH / 2; j < h + PITCH / 2; j += PITCH) for (let i = PITCH / 2; i < w + PITCH / 2; i += PITCH) {
    const v = lamp(Math.hypot(i - x, j - y), t, all, r), hole = (v - LIT) / (1 - LIT) * HOLE
    if (v > 0 && hole < LAMP) alight.push(i, j, Math.min(1, v / LIT) * LAMP)
    if (hole > 0) holes.push(i, j, hole)
  }
  const dots = (of: number[]) => { pen.beginPath(); for (let n = 0; n < of.length; n += 3) { pen.moveTo(of[n]! + of[n + 2]!, of[n + 1]!); pen.arc(of[n]!, of[n + 1]!, of[n + 2]!, 0, 7) } pen.fill() }
  pen.globalCompositeOperation = 'source-over'; pen.clearRect(0, 0, w, h); pen.fillStyle = back; pen.fillRect(0, 0, w, h)
  pen.fillStyle = light; dots(alight)
  pen.globalCompositeOperation = 'destination-out'; dots(holes)
}

/** The face on the closed board, as index.html draws it: the same lamps. */
export const lampsOf = (x: number, y: number, r: number, light: string) => {
  const left = x - r, top = y - r, back = (n: number) => `${-(((n % PITCH) + PITCH) % PITCH)}px`
  return `position:absolute;left:${left}px;top:${top}px;width:${r * 2}px;height:${r * 2}px;border-radius:50%;background:radial-gradient(circle,${light} ${LAMP - .3}px,transparent ${LAMP + .3}px) ${back(left)} ${back(top)}/${PITCH}px ${PITCH}px`
}

/** Runs it over the screen, or backwards. Null when this browser cannot draw it. */
export function run(box: HTMLElement, of: Board, shut: boolean, duration: number): Animation | null {
  const canvas = document.createElement('canvas'), fine = Math.min(2, devicePixelRatio || 1), pen = canvas.getContext('2d')
  if (!pen) return null
  canvas.width = Math.ceil(of.w * fine); canvas.height = Math.ceil(of.h * fine); canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'
  pen.scale(fine, fine)
  // It gathers speed on its way out, and lands softly on its way back.
  const draw = (p: number) => paint(pen, of, (shut ? 1 - p : p) ** 1.3)
  draw(0); box.append(canvas)
  // Nothing of the canvas itself moves: this keeps the time, so that it can be held still like any other.
  const time = canvas.animate({ opacity: [1, 1] }, { duration, fill: 'both' }), next = () => { if (!canvas.isConnected) return; draw(Number(time.effect?.getComputedTiming().progress ?? 1)); requestAnimationFrame(next) }
  requestAnimationFrame(next)
  void time.finished.then(() => { draw(1) }, () => {})
  return time
}
