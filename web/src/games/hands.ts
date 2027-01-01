/** A hand that lies on the screen while a finger plays, as with a child that writes. Browsers give that finger no click then, so it gets one here.
    And where a game follows one finger, in what has `data-one`, it would go on following the hand: that makes way for the finger that moves. */
import { useEffect } from 'preact/hooks'

/** So far a finger may slip, and so long it may stay, in ms, and still be a tap. */
const SLIPS = 12, TAP = 800
/** A finger that waits and goes so far gets it; one that went so far itself keeps it. */
const MOVES = 7
export const KEEPS = 24
/** So long a hand has to lie there before a tap beside it counts in a game that follows one finger; and a click of the browser so soon after ours is the same one. In ms. */
const LIES = 300, SOON = 500

interface Finger { id: number; x: number; y: number; far: number; at: number; /** What it came down on. */ to: Element; /** Another one was there too. */ beside: boolean; /** Where one finger plays. */ place: string | Element | null; /** Whether the game follows it: not as long as it waits for another one, and never again once it made way. */ plays: boolean; waits: boolean }

/** The same place: the thing itself, or all things with one name. */
const placeOf = (to: Element) => { const one = to.closest<HTMLElement>('[data-one]'); return one && (one.dataset.one || one) }

export function useHands() {
  useEffect(() => {
    const all = new Map<number, Finger>(); let ours = false, here = true, clicked: { to: Element; at: number; ours: boolean } | null = null
    const send = (to: Element, e: Event) => { ours = true; try { to.dispatchEvent(e) } finally { ours = false } }
    const tell = (type: string, f: Finger) => { const to = f.to.isConnected ? f.to : f.place instanceof Element ? f.place : null; if (to) send(to, new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: f.id, pointerType: 'touch', clientX: f.x, clientY: f.y, buttons: type === 'pointerdown' ? 1 : 0 })) }
    const player = (f: Finger) => [...all.values()].find(o => o.plays && o.place === f.place)
    /** For the game the hand was never there, and the finger comes down now, where it came down. One that has to lie still works, and keeps it. */
    const gets = (f: Finger, from: Finger | undefined) => { if (!from || from.far >= KEEPS || placeOf(from.to) !== f.place) return; from.plays = false; f.waits = false; f.plays = true; tell('pointercancel', from); tell('pointerdown', f) }
    /** One that was heard since then, of the browser or of ours, on the same thing. */
    const heard = (to: EventTarget | null, since: number, by: 'ours' | 'its') => !!clicked && clicked.ours === (by === 'ours') && clicked.at >= since && to instanceof Element && (to.contains(clicked.to) || clicked.to.contains(to))

    const down = (e: PointerEvent) => {
      if (ours || e.pointerType !== 'touch' || !(e.target instanceof Element)) return
      if (e.isPrimary) { all.clear(); clicked = null } // the first one: whatever is still written down went without a word
      const beside = all.size > 0, place = placeOf(e.target); for (const f of all.values()) f.beside = true
      const f: Finger = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: performance.now(), to: e.target, beside, place, plays: false, waits: false }; f.waits = !!place && !!player(f); f.plays = !f.waits; all.set(f.id, f)
    }
    const move = (e: PointerEvent) => { const f = ours ? undefined : all.get(e.pointerId); if (!f) return; f.far = Math.max(f.far, Math.hypot(e.clientX - f.x, e.clientY - f.y)); if (f.waits && f.far > MOVES) gets(f, player(f)) }
    const up = (e: PointerEvent) => {
      const f = ours ? undefined : all.get(e.pointerId); if (!f) return
      const now = performance.now(), tap = e.type === 'pointerup' && f.far <= SLIPS && now - f.at < TAP, one = f.waits ? player(f) : undefined
      if (tap && one && now - one.at >= LIES) gets(f, one)
      all.delete(f.id)
      // The next finger that comes down plays, not the hand that lay there all the time.
      if (f.plays && f.place) for (const o of all.values()) if (o.place === f.place) o.waits = false
      // Once the game has heard that it went, as it may have counted it already.
      if (tap && f.beside) setTimeout(() => { if (!here || heard(f.to, now, 'its') || !f.to.isConnected || f.to.closest('button:disabled')) return; clicked = { to: f.to, at: performance.now(), ours: true }; send(f.to, new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: e.clientX, clientY: e.clientY })) }, 0)
    }
    /** The browser's own. Keys make one as well, without a count. */
    const click = (e: MouseEvent) => { if (ours || !e.detail) return; if (heard(e.target, performance.now() - SOON, 'ours')) { e.stopImmediatePropagation(); e.preventDefault(); clicked = null } else if (e.target instanceof Element) clicked = { to: e.target, at: performance.now(), ours: false } }
    const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['click', click]] as [string, EventListener][]
    for (const [type, f] of on) window.addEventListener(type, f, true)
    return () => { here = false; for (const [type, f] of on) window.removeEventListener(type, f, true) }
  }, [])
}
