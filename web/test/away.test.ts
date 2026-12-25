/** Out of the app: it closes into one's own picture, and the login page comes behind the closed curtain. */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { me, type Me } from '../src/data/me'
import { COATS } from '../src/door/coat'
import { across, away } from '../src/shell/away'
import { raise, type Curtain } from '../src/shell/curtain'
import { setCalm } from '../src/theme/calm'
import { setAccent, skin, theme } from '../src/theme/theme'

const html = readFileSync('index.html', 'utf8'), boot = () => new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(html)![1]!)()
const box = () => document.getElementById('curtain'), KEY = 'untube_curtain', kept = () => JSON.parse(sessionStorage.getItem(KEY)!) as Curtain | null
const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: 'c4', tint: 2, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [], children: [] } as unknown as Me
const FINN = { ...ROBIN, id: 5, name: 'Finn', role: 'child', shape: 'sun', tint: 6 } as Me
interface Play { of: Element; frames: Record<string, string[] & number[]>; ms: number }
let plays: Play[], open: (() => void)[]
/** `held`: nothing arrives until `open` is called. */
const canMove = (held = false) => { plays = []; open = []; Element.prototype.animate = function (this: Element, frames, how) { plays.push({ of: this, frames: frames as unknown as Play['frames'], ms: (how as KeyframeAnimationOptions).duration as number }); return { finished: held ? new Promise<void>(r => { open.push(r) }) : Promise.resolve(), cancel() {} } as unknown as Animation } }
const app = () => { document.body.innerHTML = '<div id="app"><div class="app"><button class="own"><span class="av" style="background: rgb(1, 2, 3)"></span></button></div></div>'; vi.spyOn(document.querySelector('.av')!, 'getBoundingClientRect').mockReturnValue({ left: 340, top: 20, bottom: 60, width: 40, height: 40 } as DOMRect) }
const door = () => { document.querySelector('#app')!.innerHTML = '<main class="door"><h1>Who’s watching?</h1></main>' }

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} })); boot(); canMove(); setCalm(false); app()
  me.value = ROBIN; skin.value = 'expressive'; theme.value = 'dark'; void setAccent('violet'); document.documentElement.dataset.theme = 'dark'
})
afterEach(() => { box()?.remove(); me.value = null; skin.value = 'expressive'; void setAccent('blue'); vi.unstubAllGlobals(); vi.restoreAllMocks(); Reflect.deleteProperty(Element.prototype, 'animate') })

describe('away', () => {
  it('the app closes first, then comes the login page, and then the curtain goes', async () => {
    canMove(true); const then = vi.fn(door), done = away(then)
    await vi.waitFor(() => expect(box()).toBeInTheDocument()); expect(then).not.toHaveBeenCalled()
    const clips = plays.filter(p => p.frames.clipPath); expect(clips).toHaveLength(2); expect(box()!.style.pointerEvents).not.toBe('none')
    // From more than the screen to nothing, where one's own picture is.
    const [from, to] = clips[0]!.frames.clipPath as string[], size = (s: string) => { const p = s.split(', ').slice(6).map(c => parseFloat(c)); return Math.max(...p) - Math.min(...p) }
    expect(size(from!)).toBeGreaterThan(700); expect(size(to!)).toBe(0); expect(to).toContain('360px 40px')
    open.splice(0).forEach(f => f()); await vi.waitFor(() => expect(then).toHaveBeenCalledTimes(1)); expect(box()).toBeInTheDocument()
    await vi.waitFor(() => expect(plays.at(-1)!.frames.opacity).toEqual([1, 0])); open.splice(0).forEach(f => f()); await done; expect(box()).toBeNull()
  })
  it('in the colour that the login page will have, and the ring in that of the picture', async () => { canMove(true); void away(door); await vi.waitFor(() => expect(box()).toBeInTheDocument()); expect((box() as unknown as { of: Curtain }).of).toMatchObject({ back: COATS.violet.dark.sf, tint: 'rgb(1, 2, 3)', shape: 'c4', x: 360, y: 40 }) })
  it('an admin chose a look for the login page: in that one', async () => {
    localStorage.setItem('untube_door_look', JSON.stringify({ skin: 'glass', theme: 'light', accent: 'teal' })); canMove(true); void away(door)
    await vi.waitFor(() => expect(box()).toBeInTheDocument()); expect((box() as unknown as { of: Curtain }).of).toMatchObject({ back: '#f2f2f7', skin: 'glass' })
  })
  it('waits for the words of the login page, but not for ever', async () => {
    let gone = false; const done = away(() => { document.querySelector('#app')!.innerHTML = '<main class="door"></main>' }).then(() => { gone = true })
    await new Promise(r => setTimeout(r, 200)); expect(gone).toBe(false); expect(box()).toBeInTheDocument(); document.querySelector('.door')!.innerHTML = '<h1>Sign in</h1>'; await done; expect(box()).toBeNull()
  })
  it('photos that take long do not keep the screen empty', async () => { const from = Date.now(); await away(() => { document.querySelector('#app')!.innerHTML = '<main class="door"><h1>Who’s watching?</h1><i class="wait"></i></main>' }); expect(Date.now() - from).toBeLessThan(1200); expect(box()).toBeNull() })
  it('without a picture it closes in the middle', async () => { document.body.innerHTML = '<div id="app"></div>'; canMove(true); void away(door); await vi.waitFor(() => expect(box()).toBeInTheDocument()); expect((box() as unknown as { of: Curtain }).of).toMatchObject({ x: innerWidth / 2, y: innerHeight / 2 }) })
  it('moving less was asked for: it only fades', async () => { setCalm(true); const then = vi.fn(door); await away(then); expect(then).toHaveBeenCalledTimes(1); expect(plays.map(p => p.frames)).toEqual([{ opacity: [0, 1] }, { opacity: [1, 0] }]); expect(box()).toBeNull() })
  it('the device asks for less motion: the same', async () => { vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {} })); await away(door); expect(plays.map(p => p.frames)).toEqual([{ opacity: [0, 1] }, { opacity: [1, 0] }]) })
  it('whatever goes wrong, one leaves, once, and nothing stays over the page', async () => {
    window.drawCurtain = () => { throw new Error('no') }; const then = vi.fn(door); await away(then); expect(then).toHaveBeenCalledTimes(1); expect(box()).toBeNull()
    boot(); Element.prototype.animate = () => { throw new Error('no') }; const again = vi.fn(door); await away(again); expect(again).toHaveBeenCalledTimes(1); expect(box()).toBeNull()
  })
  it('a browser that cannot move anything leaves at once', async () => { Reflect.deleteProperty(Element.prototype, 'animate'); const then = vi.fn(door); await away(then); expect(then).toHaveBeenCalledTimes(1); expect(box()).toBeNull() })
  it('nothing is kept for a page that is not loaded anew', async () => { await away(door); expect(sessionStorage.getItem(KEY)).toBeNull() })
  it('out of Kids the page is loaded anew: it stays closed until the login page is there', async () => {
    me.value = FINN; document.querySelector('#app')!.innerHTML = '<main class="kids"></main>'; let was: Curtain | null = null; await away(() => { was = kept(); door() })
    expect(was).toMatchObject({ out: true, fade: true, face: '', back: COATS.violet.dark.sf, things: [] })
    box()?.remove(); sessionStorage.setItem(KEY, JSON.stringify(was)); boot(); expect(box()!.children[0]!.getAttribute('style')).not.toContain('clip-path')
    document.body.innerHTML = '<div id="app"><main class="door"></main></div>'; let gone = false; const done = raise().then(() => { gone = true }); await new Promise(r => setTimeout(r, 150)); expect(gone).toBe(false); door(); await done; expect(box()).toBeNull()
  })
})

describe('across, from the page of a child into its own', () => {
  it('closes into the figure, and is kept for the page that comes', async () => {
    const face = document.createElement('span'); document.body.append(face); vi.spyOn(face, 'getBoundingClientRect').mockReturnValue({ left: 60, top: 20, bottom: 60, width: 40, height: 40 } as DOMRect)
    await across(FINN, face); const c = kept()!; expect(c).toMatchObject({ x: 80, y: 40, r: 20, shape: 'sun', tint: '#ff8ccb', fade: false }); expect(c.out).toBeUndefined(); expect(box()).toBeInTheDocument()
    box()!.remove(); plays = []; boot(); document.body.innerHTML = '<div id="app"><main class="kids"></main></div>'; await raise(); expect(plays.filter(p => p.frames.clipPath)).toHaveLength(2); expect(box()).toBeNull()
  })
  it('nothing in the way when it cannot be kept', async () => { vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') }); await expect(across(FINN, null)).resolves.toBeUndefined(); expect(box()).toBeNull() })
})
