import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Roof } from '../shell/Roof'
import { LARGE, sized } from '../lib/images'
import { Gift, Sparkles, type Step } from './Parcel'
import { calls, initial, landed, ofChannel, opening, words, type Film } from './state'

/** Who does not tap further gets it all the same, after so long. */
const BY_ITSELF = 5500
/** So many fly; the others lie in the carousel after it. */
const FLY = 5
/** Time to see what came out, also where nothing moves. */
const LOOK = 1700
const SPRING = 'cubic-bezier(.3,1.35,.5,1)', PAPER = ['#ffcb2e', '#ff8ccb', '#5b9dff', '#c4e84f', '#fff', '#b394ff']
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, still() ? ms / 6 : ms))
/** Until it is done, or was stopped. */
const fly = (el: Element, frames: Keyframe[], ms: number) => el.animate ? el.animate(frames, { duration: still() ? 1 : ms, easing: SPRING, fill: 'forwards' }).finished.then(() => {}, () => {}) : Promise.resolve()

/** Bits of paper from one place, up and then down. */
function confetti(box: HTMLElement, x: number, y: number) {
  if (still() || !box.animate) return
  for (let i = 0; i < 34; i++) {
    const bit = document.createElement('i'), a = -Math.PI / 2 + (i / 33 - .5) * 2.6, far = innerHeight * (.28 + .3 * ((i * 7) % 11) / 11), dx = Math.cos(a) * far * 1.5, dy = Math.sin(a) * far
    bit.className = 'bit'; Object.assign(bit.style, { left: `${x}px`, top: `${y}px`, background: PAPER[i % 6], borderRadius: i % 3 ? '3px' : '50%' }); box.append(bit)
    bit.animate([{ transform: 'none' }, { transform: `translate(${dx * .8}px,${dy}px) rotate(${200 + i * 30}deg)`, offset: .35, easing: 'ease-in' }, { transform: `translate(${dx * 1.15}px,${innerHeight * .7}px) rotate(${700 + i * 40}deg)`, opacity: .9 }],
      { duration: 1900 + (i * 53) % 700, easing: 'cubic-bezier(.1,.8,.4,1)', fill: 'forwards' }).finished.then(() => bit.remove(), () => {})
  }
}

/** A video as it will lie in the carousel, not to be tapped yet. */
function Flying({ f, i }: { f: Film; i: number }) {
  const { colour, ink } = ofChannel(f.channel), from = f.sent && calls(f.sent.name)
  return (
    <article class="film flying" aria-hidden="true" style={{ '--d': 0, '--off': 0, '--c': colour, '--ink': ink, zIndex: 9 - i }}>
      <span class="still"><img src={sized(f.picture, LARGE)} alt="" onError={e => { e.currentTarget.hidden = true }} /></span>{from && <span class="gift"><b>{initial(f.sent!.name)}</b>{words.value.from(from)}</span>}<span class="name"><strong>{f.title}</strong></span>
    </article>
  )
}

/** Opening the present: the bow comes off, then the lid goes up, and then everything flies out of it and into the carousel. The server has opened it by now. */
export function Opening({ older, sky }: { older: boolean; sky: string }) {
  const [{ films, from }] = useState(() => opening.peek()!), [step, setStep] = useState<Step>(0), [mode, setMode] = useState<'in' | 'wait' | 'burst' | 'out'>('in')
  const box = useRef<HTMLDivElement>(null), gift = useRef<HTMLButtonElement>(null), gone = useRef(false), some = films.slice(0, FLY)

  // From the hill to the middle. Whatever takes its place, such as the night: the videos are there.
  useLayoutEffect(() => {
    const el = gift.current!, r = el.getBoundingClientRect()
    el.focus({ preventScroll: true })
    void fly(el, [{ transform: `translate(${from.left + from.width / 2 - r.left - r.width / 2}px,${from.top + from.height / 2 - r.top - r.height / 2}px) scale(${from.width / (r.width || 1)})` }, { transform: 'none' }], 700).then(() => { if (!gone.current) setMode('wait') })
    return () => { gone.current = true; landed() }
  }, [])
  useEffect(() => { if (mode !== 'wait') return undefined; const t = setTimeout(tap, BY_ITSELF); return () => clearTimeout(t) }, [mode, step])

  async function burst() {
    setMode('burst'); setStep(3); await wait(90)
    if (gone.current) return
    const g = gift.current!.getBoundingClientRect(), all = [...box.current!.querySelectorAll<HTMLElement>('.flying')], n = all.length, tall = innerHeight > innerWidth
    confetti(box.current!, g.left + g.width / 2, g.top + g.height * .35)
    /** In a fan, or one below the other on a phone. */
    const at = all.map((el, i) => { const k = i - (n - 1) / 2, w = el.offsetWidth, h = el.offsetHeight, close = Math.min(1, 3 / n); return tall ? `translate(${k * w * .16 * close}px,${k * h * .62 * close - h * .1}px) rotate(${k * 6 * close}deg) scale(${n > 1 ? .62 : .9})` : `translate(${k * w * .57 * close}px,${Math.abs(k) * h * .07 - h * .05}px) rotate(${k * 8 * close}deg) scale(${n > 1 ? .55 : .85})` })
    await Promise.all(all.map(async (el, i) => {
      const r = el.getBoundingClientRect(); await wait(i * 130); el.style.opacity = '1'
      await fly(el, [{ transform: `translate(${g.left + g.width / 2 - r.left - r.width / 2}px,${g.top + g.height * .45 - r.top - r.height / 2}px) scale(${g.width * .3 / (r.width || 1)})` }, { transform: at[i]! }], 800)
    }))
    await new Promise(r => setTimeout(r, LOOK))
    if (gone.current) return
    setMode('out')
    // To where they lie in the carousel; in the older look that is a page, so there they go up into it.
    const to = (i: number) => older ? { transform: 'translateY(-30vh) scale(.3)', opacity: 0 } : { transform: i > 2 ? `translate(${98.4 * i}%,0) scale(.5)` : `translate(${98.4 * i}%,calc(${22 * i} * var(--u))) rotate(${4 * i}deg) scale(${1 - .214 * i})` }
    await Promise.all(all.map(async (el, i) => { await wait(i * 90); await fly(el, [{ transform: at[i]! }, to(i)], 700) }))
    landed()
  }
  function tap() {
    if (mode !== 'wait') return
    if (step === 2) { void burst(); return }
    setStep(step + 1 as Step); void fly(gift.current!, [{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '8deg' }, { rotate: '-5deg' }, { rotate: '0deg' }], 420)
  }
  return (
    <div ref={box} class="opening" data-mode={mode} onClick={tap}>
      <Roof sheet of={`color-mix(in srgb, #0e2350 62%, ${sky})`} /><div class="dim" /><div class="beams"><svg class="rays" viewBox="-100 -100 200 200" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M0 0 L-9-100 L9-100Z" transform={`rotate(${i * 30})`} fill="#fff3b0" />)}</svg></div>
      <button ref={gift} type="button" class="the-gift" aria-label={words.value.unwrap}>
        <Gift step={step} />{mode === 'wait' && <><Sparkles /><i class="here" /><svg class="finger" viewBox="0 0 60 70" aria-hidden="true"><path d="M22 6a6 6 0 0 1 12 0v24l14 5q8 3 7 12l-2 12q-1 7-8 7H27q-6 0-9-5L6 44q-3-6 2-8 5-2 9 3l5 6z" fill="#fff" stroke="#0e2350" stroke-width="3.5" stroke-linejoin="round" /></svg></>}
      </button>
      {some.map((f, i) => <Flying key={f.id} f={f} i={i} />)}
    </div>
  )
}
