/** When an intro or an ending is skipped, and when not. */
import { beforeEach, describe, expect, it } from 'vitest'
import { Intro, type How, type Part } from '../src/player/intro'

const INTRO: Part = { kind: 'intro', from: 60, to: 105 }, END: Part = { kind: 'ending', from: 1380, to: 1500 }
let i: Intro, how: How, t = 0
/** Plays on for so many seconds, as the player tells it: four times a second. Gives where it went. */
const run = (seconds: number, rate = 1) => { for (let n = 0; n < seconds * 4; n++) { t += .25 * rate; const to = i.reach(t, rate); if (to !== undefined) { t = to; return to } } return undefined }
const jump = (to: number) => { i.jumped(); t = to }
beforeEach(() => { how = '5'; t = 0; i = new Intro(() => how); i.open([INTRO, END]) })

describe('an intro', () => {
  it('counts down from five, and is skipped', () => {
    expect(run(59.75)).toBeUndefined(); expect(i.now.value).toBeNull(); run(.25); expect([i.now.value, i.left.value]).toEqual([INTRO, 5]); run(1); expect(i.left.value).toBe(4); run(3.5); expect(i.left.value).toBe(1)
    expect(run(2)).toBe(105); expect([i.now.value, i.left.value, i.last.value]).toEqual([null, null, INTRO])
  })
  it('from three', () => { how = '3'; run(60); expect(i.left.value).toBe(3); expect(run(3.25)).toBe(105) })
  it('counts seconds of who watches, not of the film', () => { t = 40; run(10, 2); expect(i.left.value).toBe(5); run(2, 2); expect(i.left.value).toBe(3); expect(run(3.25, 2)).toBe(105) })
  it('at once', () => { how = 'now'; expect(run(61)).toBe(105); expect(i.last.value).toEqual(INTRO) })
  it('only with the button', () => { how = 'button'; expect(run(70)).toBeUndefined(); expect([i.now.value, i.left.value]).toEqual([INTRO, null]); expect(i.skip()).toBe(105); expect(run(40)).toBeUndefined() })
  it('not at all', () => { how = 'off'; expect(run(120)).toBeUndefined(); expect(i.now.value).toBeNull() })
  it('somebody wants to see it: the count stops, and the button goes', () => { run(62); i.keep(); expect([i.now.value, i.left.value]).toEqual([null, null]); expect(run(60)).toBeUndefined() })
  it('the button goes with the intro', () => { how = 'button'; run(104.25); expect(i.now.value).toEqual(INTRO); run(.5); expect(i.now.value).toBeNull() })
  it('at the very beginning', () => { i.open([{ kind: 'intro', from: 0, to: 40 }]); t = 0; run(.25); expect(i.left.value).toBe(5); expect(run(5.25)).toBe(40) })
  it('that is nearly over is only offered', () => { i.open([{ kind: 'intro', from: 60, to: 65 }]); run(61); expect([i.now.value?.to, i.left.value]).toEqual([65, null]) })
})

describe('who chooses the moment', () => {
  it('jumps into it, and only gets the button', () => { run(1); jump(70); run(.25); expect([i.now.value, i.left.value]).toEqual([INTRO, null]); expect(run(20)).toBeUndefined() })
  it('goes on in the middle of it, where one was', () => { t = 80; run(.25); expect([i.now.value, i.left.value]).toEqual([INTRO, null]) })
  it('jumps to before it, and it counts', () => { run(1); jump(55); run(5); expect(i.left.value).toBe(5) })
  it('jumps while it counts: that stops', () => { run(61); jump(75); run(.25); expect([i.now.value, i.left.value]).toEqual([INTRO, null]) })
  it('brings it back, and it stays', () => { how = 'now'; run(61); expect(i.undo()).toBe(60); jump(60); run(.25); expect(i.now.value).toEqual(INTRO); expect(run(50)).toBeUndefined(); expect(i.last.value).toBeNull() })
  it('sees it again another time', () => { run(62); i.keep(); run(60); jump(50); run(10); expect(i.left.value).toBe(5) })
})

it('each has its own choice', () => { i = new Intro(kind => kind === 'intro' ? 'off' : 'now'); i.open([INTRO, END]); expect(run(200)).toBeUndefined(); jump(1370); expect(run(20)).toBe(1500) })
it('nothing of the last one stays', () => { run(62); i.open([]); expect([i.now.value, i.left.value, i.last.value]).toEqual([null, null, null]); expect(run(30)).toBeUndefined() })
