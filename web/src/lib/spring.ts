/** A damped spring as a CSS linear() curve that starts at 0 and ends at 1. */
export function spring(damping: number, stiffness: number): { ease: string; ms: number } {
  const w = Math.sqrt(stiffness), wd = w * Math.sqrt(1 - damping * damping)
  const seconds = Math.log(700) / (damping * w), steps = 24
  const at = (t: number) => 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + (damping * w / wd) * Math.sin(wd * t))
  const points = Array.from({ length: steps }, (_, i) => +at(i / (steps - 1) * seconds).toFixed(3))
  points[steps - 1] = 1
  return { ease: `linear(${points.join(',')})`, ms: Math.round(seconds * 1000) }
}

/** The three speeds of the app, written to motion.generated.css. */
export function motionCss(): string {
  const line = (name: string, d: number, k: number) => { const s = spring(d, k); return `  --${name}: ${s.ms}ms ${s.ease};` }
  return `/* Written by "npm run palettes". Do not edit. */\n:root {\n${line('fast', 0.6, 800)}\n${line('mid', 0.8, 380)}\n${line('slow', 0.8, 200)}\n}\n`
    + '@media (prefers-reduced-motion: reduce) { :root { --fast: 120ms linear; --mid: 120ms linear; --slow: 120ms linear } }\n'
}
