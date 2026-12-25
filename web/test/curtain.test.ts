/** From signing in to the app: the page one came in through is drawn again before the first paint, and opens once the app behind it is there. */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COATS } from '../src/door/coat'
import { close } from '../src/door/curtain'
import { hole, raise, type Curtain } from '../src/shell/curtain'
import { setCalm } from '../src/theme/calm'
import { skin } from '../src/theme/theme'

const html = readFileSync('index.html', 'utf8'), boot = () => new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(html)![1]!)()
const box = () => document.getElementById('curtain'), KEY = 'untube_curtain'
const ROBIN = { id: 1, name: 'Robin', shape: 'c4', tint: 2, photo: 0 }
interface Play { of: Element; frames: Record<string, unknown>; ms: number }
let plays: Play[]
const canMove = () => { plays = []; Element.prototype.animate = function (this: Element, frames, how) { plays.push({ of: this, frames: frames as Record<string, unknown>, ms: (how as KeyframeAnimationOptions).duration as number }); return { finished: Promise.resolve() } as unknown as Animation } }
const door = () => { document.body.innerHTML = '<div id="app"><main class="door"><span class="halo"><span class="av" style="background: rgb(1, 2, 3)"></span></span></main></div>'; vi.spyOn(document.querySelector('.av')!, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 40, width: 88, height: 88 } as DOMRect); return document.querySelector<HTMLElement>('.door')! }
const things = () => [{ kind: 'c6' as const, hue: '#3a2783', size: 300, x: 200, y: 200, turn: 0, under: true }, { kind: 'play' as const, hue: '#35d6c7', size: 100, x: 50, y: 60, turn: 30 }]
const app = (inside = '<div class="page"></div>') => { document.body.innerHTML = `<div id="app">${inside}</div>` }

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); boot(); canMove(); setCalm(false); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} })) })
afterEach(() => { box()?.remove(); skin.value = 'expressive'; vi.unstubAllGlobals(); vi.restoreAllMocks(); Reflect.deleteProperty(Element.prototype, 'animate') })

describe('the hole', () => {
  it('has the same number of corners at every size, so that it can grow', () => {
    const corners = (s: string) => s.split(',').length; const small = hole(100, 50, 10, 'c9', 400, 800), large = hole(100, 50, 2000, 'c9', 400, 800, 40)
    expect(small).toMatch(/^polygon\(evenodd, -300px -300px, 700px -300px, 700px 1100px, -300px 1100px, -300px -300px, /); expect(corners(large)).toBe(corners(small)); expect(large).not.toMatch(/NaN|undefined/)
  })
  it('starts and ends in the same corner', () => { const p = hole(10, 10, 5, 'circle', 100, 100).slice(0, -1).split(', '); expect(p[6]).toBe(p.at(-1)); expect(p[6]).toBe('10px 5px') })
})

describe('closing', () => {
  it('draws the page again without its words, and keeps that for the page that comes', async () => {
    await close(door(), ROBIN, COATS.violet.dark, things()); const c = JSON.parse(sessionStorage.getItem(KEY)!) as Curtain
    expect(c).toMatchObject({ back: '#2c1c66', tint: 'rgb(1, 2, 3)', x: 144, y: 84, r: 44, shape: 'c4', fade: false }); expect(c.things).toHaveLength(2); expect(c.things[1]).toMatchObject({ w: 124, x: -12, y: -2, turn: 30 }); expect(c.things[1]!.src).toMatch(/^data:image\/svg/)
    expect(box()!.querySelectorAll('img')).toHaveLength(2); expect(box()!.children[1]!.children).toHaveLength(1); expect(box()).toHaveAttribute('aria-hidden', 'true'); expect(plays).toHaveLength(1); expect(plays[0]).toMatchObject({ of: box(), frames: { opacity: [0, 1] } })
  })
  it('without a face it opens from the button one pressed', async () => { const d = door(); d.innerHTML = '<button class="btn fill"></button>'; vi.spyOn(d.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 300, width: 200, height: 50 } as DOMRect); await close(d, undefined, undefined, []); expect(JSON.parse(sessionStorage.getItem(KEY)!)).toMatchObject({ x: 200, y: 325, r: 0 }) })
  it('when it cannot be drawn one gets in all the same', async () => { window.drawCurtain = () => { throw new Error('no') }; await expect(close(door(), ROBIN, COATS.violet.dark, things())).resolves.toBeUndefined(); expect(sessionStorage.getItem(KEY)).toBeNull() })
  it('without storage there is none, for it would never open', async () => { vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') }); await close(door(), ROBIN, COATS.violet.dark, things()); expect(box()).toBeNull() })
  it('moving less was asked for: it only fades', async () => { setCalm(true); await close(door(), ROBIN, COATS.violet.dark, things()); expect(JSON.parse(sessionStorage.getItem(KEY)!).fade).toBe(true) })
})

describe('opening', () => {
  const closed = async () => { await close(door(), ROBIN, COATS.violet.dark, things()); box()!.remove(); plays = []; boot() }
  it('is there before the app, once', async () => { await closed(); expect(box()!.children).toHaveLength(3); expect(sessionStorage.getItem(KEY)).toBeNull(); box()!.remove(); boot(); expect(box()).toBeNull() })
  it('the things leave, and the colour opens from the face over the whole screen', async () => {
    await closed(); app(); await raise(); expect(box()).toBeNull(); const clips = plays.filter(p => p.frames.clipPath), moves = plays.filter(p => p.frames.transform); expect(clips).toHaveLength(2); expect(moves).toHaveLength(2); expect(moves[0]!.of.parentElement!.style.clipPath).not.toBe('')
    const [from, to] = moves[1]!.frames.transform as string[]; expect(from).toBe('translate(-12px, -2px) rotate(30deg)'); expect(to).toMatch(/^translate\(-\d/)  // it lies left of the face, so it leaves to the left
  })
  it('waits for the page', async () => {
    await closed(); app('<div class="page"><i class="wait"></i></div>'); let open = false; const done = raise().then(() => { open = true }); await new Promise(r => setTimeout(r, 120)); expect(open).toBe(false); expect(box()).toBeInTheDocument(); document.querySelector('.wait')!.remove(); await done; expect(box()).toBeNull()
  })
  it('but not for ever', async () => { await closed(); app('<div class="page"><i class="wait"></i></div>'); await raise(150); expect(box()).toBeNull() })
  it('fades for who wants less motion', async () => { await closed(); vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {} })); app(); await raise(); expect(plays.map(p => p.frames)).toEqual([{ opacity: [1, 0] }]); expect(box()).toBeNull() })
  it('goes by itself when the app never comes', () => { expect(html).toContain('@keyframes curtain-gone'); boot(); (window as unknown as { drawCurtain: (c: object) => void }).drawCurtain({ things: [] }); expect(box()!.style.cssText).toMatch(/animation:[^;]*6s/) })
  it('Glass opens like a lens: clear first, then half clear, and a rim that runs ahead', async () => {
    skin.value = 'glass'; await close(door(), ROBIN, undefined, []); const c = JSON.parse(sessionStorage.getItem(KEY)!) as Curtain; expect(c.skin).toBe('glass'); expect(c.face).toContain('border-radius:50%'); expect(c.face).toContain('width:88px')
    box()!.remove(); plays = []; boot(); expect(box()!.children).toHaveLength(2); expect((box()!.children[0] as HTMLElement).style.clipPath).toBe('')
    app(); await raise(); const clips = plays.filter(p => p.frames.clipPath), rims = plays.filter(p => p.frames.transform); expect(clips).toHaveLength(2); expect(rims.length).toBeGreaterThanOrEqual(2); expect((clips[1]!.of as HTMLElement).style.opacity).not.toBe(''); expect(box()).toBeNull()
  })
  it('without a face the lens is as large as a finger', async () => { skin.value = 'glass'; const d = door(); d.innerHTML = '<button class="btn fill"></button>'; vi.spyOn(d.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 300, width: 200, height: 50 } as DOMRect); await close(d, undefined, undefined, []); expect(JSON.parse(sessionStorage.getItem(KEY)!)).toMatchObject({ x: 200, y: 325, r: 0, skin: 'glass', face: expect.stringContaining('width:88px') as string }) })
  it('Dot opens on a board of lamps', async () => {
    skin.value = 'dot'; await close(door(), ROBIN, undefined, []); const c = JSON.parse(sessionStorage.getItem(KEY)!) as Curtain; expect(c.skin).toBe('dot'); expect(c.face).toContain('radial-gradient'); expect(c.back).not.toContain('url('); box()!.remove(); plays = []; boot(); app()
    const drawn: string[] = [], pen = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => k in o ? o[k] : () => { drawn.push(k) }, set: (o, k: string, v) => { o[k] = v; return true } }); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
    await raise(); expect(plays.some(p => p.of instanceof HTMLCanvasElement)).toBe(true); expect(drawn).toContain('arc'); expect(plays.filter(p => p.frames.clipPath)).toEqual([]); expect(box()).toBeNull()
  })
  it('a browser that cannot draw the board fades', async () => { skin.value = 'dot'; await close(door(), ROBIN, undefined, []); box()!.remove(); plays = []; boot(); app(); await raise(); expect(plays.map(p => p.frames)).toEqual([{ opacity: [1, 0] }]); expect(box()).toBeNull() })
  it('nothing at all without one', async () => { app(); await raise(); expect(plays).toEqual([]) })
  it('anything else in the storage draws nothing', () => { sessionStorage.setItem(KEY, '{broken'); boot(); expect(box()).toBeNull(); sessionStorage.setItem(KEY, '4'); boot(); expect(box()).toBeNull() })
})
