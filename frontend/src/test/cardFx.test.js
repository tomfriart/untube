import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { animateCardChange, markArrivals, playArrival, takeArrival } from '../cardFx'

let animateSpy
let reduced = false

function grid(...ids) {
  const g = document.createElement('div')
  g.className = 'video-grid'
  for (const id of ids) g.appendChild(card(id))
  document.body.appendChild(g)
  return g
}

function card(id, extra = '') {
  const c = document.createElement('div')
  c.className = `video-card ${extra}`.trim()
  c.dataset.videoId = id
  c.innerHTML = '<div class="video-card-thumb"><img alt=""></div><div class="video-card-info"></div>'
  return c
}

const cardsIn = g => [...g.children].filter(c => c.dataset.videoId)
const clones = () => document.querySelectorAll('.card-fx-clone')

beforeEach(() => {
  reduced = false
  window.matchMedia = vi.fn(q => ({ matches: q.includes('reduce') && reduced, media: q }))
  animateSpy = vi.fn(function () { return { finished: Promise.resolve(), cancel() {} } })
  Element.prototype.animate = animateSpy
})

afterEach(() => {
  document.body.innerHTML = ''
  delete Element.prototype.animate
  vi.useRealTimers()
})

describe('animateCardChange', () => {
  it('runs the update and removes the clone when the card leaves', async () => {
    const g = grid('a', 'b', 'c')
    const update = vi.fn(() => cardsIn(g)[1].remove())
    await animateCardChange('b', 'reject', update)
    expect(update).toHaveBeenCalledTimes(1)
    expect(cardsIn(g).map(c => c.dataset.videoId)).toEqual(['a', 'c'])
    expect(clones()).toHaveLength(0)
    const onClone = animateSpy.mock.contexts.find(el => el.classList.contains('card-fx-clone'))
    expect(onClone).toBeTruthy()
    const frames = animateSpy.mock.calls[animateSpy.mock.contexts.indexOf(onClone)][0]
    expect(frames.at(-1).opacity).toBe(0)
  })

  it('morphs when the card is still there after the update', async () => {
    const g = grid('a', 'b')
    await animateCardChange('b', 'delete', () => cardsIn(g)[1].replaceWith(card('b', 'ghost')))
    const ghost = g.querySelector('.ghost')
    expect(animateSpy.mock.contexts.some(el => el === ghost || ghost.contains(el))).toBe(true)
    expect(animateSpy.mock.contexts.some(el => el.classList.contains('card-fx-clone'))).toBe(false)
    expect(clones()).toHaveLength(0)
  })

  it('the title never disappears while a card turns into a ghost', async () => {
    const g = grid('a')
    const ghost = card('a', 'ghost')
    ghost.querySelector('.video-card-info').innerHTML = '<div class="video-card-title">T</div><div class="video-card-meta">Deleted</div>'
    ghost.querySelector('.video-card-thumb').insertAdjacentHTML('beforeend', '<div class="ghost-overlay"></div>')
    await animateCardChange('a', 'delete', () => cardsIn(g)[0].replaceWith(ghost))
    const info = ghost.querySelector('.video-card-info')
    animateSpy.mock.contexts.forEach((el, i) => {
      if (info.contains(el)) expect(animateSpy.mock.calls[i][0][0].opacity).not.toBe(0)
    })
    expect(animateSpy.mock.contexts).toContain(ghost.querySelector('.ghost-overlay'))
  })

  it('animates every element with the id', async () => {
    const g1 = grid('a', 'b')
    const g2 = grid('b', 'c')
    await animateCardChange('b', 'reject', () => { cardsIn(g1)[1].remove(); cardsIn(g2)[0].remove() })
    const animatedClones = new Set(animateSpy.mock.contexts.filter(el => el.classList.contains('card-fx-clone')))
    expect(animatedClones.size).toBe(2)
    expect(clones()).toHaveLength(0)
  })

  it('decides leave or morph per grid when one copy stays', async () => {
    const row = grid('x')
    row.className = 'continue-row'
    row.prepend(card('b', 'in-row'))
    const g = grid('a', 'b', 'c')
    // Reject removes the feed copy only; the Continue watching copy stays.
    await animateCardChange('b', 'reject', () => cardsIn(g)[1].remove())
    const animatedClones = animateSpy.mock.contexts.filter(el => el.classList.contains('card-fx-clone'))
    expect(animatedClones).toHaveLength(1)
    expect(animatedClones[0].classList.contains('in-row')).toBe(false)
    expect(row.querySelector('[data-video-id="b"]')).not.toBeNull()
    expect(clones()).toHaveLength(0)
  })

  it('a removed copy leaves while a kept copy morphs', async () => {
    const row = document.createElement('div')
    row.className = 'continue-row'
    row.appendChild(card('b', 'in-row'))
    document.body.appendChild(row)
    const g = grid('a', 'b')
    await animateCardChange('b', 'delete', () => { cardsIn(row)[0].remove(); cardsIn(g)[1].replaceWith(card('b', 'ghost')) })
    const animatedClones = animateSpy.mock.contexts.filter(el => el.classList.contains('card-fx-clone'))
    expect(animatedClones).toHaveLength(1)
    expect(animatedClones[0].classList.contains('in-row')).toBe(true)
    const ghost = g.querySelector('.ghost')
    expect(animateSpy.mock.contexts.some(el => el === ghost)).toBe(true)
  })

  it('overlapping changes', async () => {
    const g = grid('a', 'b', 'c', 'd')
    const rm = id => () => cardsIn(g).find(c => c.dataset.videoId === id).remove()
    await Promise.all([animateCardChange('a', 'reject', rm('a')), animateCardChange('c', 'delete', rm('c'))])
    expect(cardsIn(g).map(c => c.dataset.videoId)).toEqual(['b', 'd'])
    expect(clones()).toHaveLength(0)
  })

  it('reduced motion uses opacity only', async () => {
    reduced = true
    const g = grid('a', 'b', 'c')
    await animateCardChange('a', 'delete', () => cardsIn(g)[0].remove())
    await animateCardChange('b', 'delete', () => cardsIn(g)[0].replaceWith(card('b', 'ghost')))
    expect(animateSpy).toHaveBeenCalled()
    for (const [frames] of animateSpy.mock.calls) {
      for (const f of frames) expect(Object.keys(f).filter(k => k !== 'offset' && k !== 'easing')).toEqual(['opacity'])
    }
  })

  it('no animate support', async () => {
    delete Element.prototype.animate
    const g = grid('a', 'b')
    await animateCardChange('a', 'reject', () => cardsIn(g)[0].remove())
    expect(cardsIn(g).map(c => c.dataset.videoId)).toEqual(['b'])
    expect(clones()).toHaveLength(0)
  })

  it('runs the update when no card is on screen', async () => {
    const update = vi.fn()
    await animateCardChange('zzz', 'delete', update)
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('removes the clones and rethrows when the update throws', async () => {
    grid('a')
    await expect(animateCardChange('a', 'reject', () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(clones()).toHaveLength(0)
  })
})

describe('arrivals', () => {
  it('arrivals are taken once and expire', () => {
    vi.useFakeTimers()
    markArrivals(['a', 'b'])
    expect(takeArrival('a')).toBe(true)
    expect(takeArrival('a')).toBe(false)
    vi.advanceTimersByTime(10001)
    expect(takeArrival('b')).toBe(false)
    expect(takeArrival('never')).toBe(false)
  })

  it('playArrival unblurs the thumbnail image', () => {
    const c = card('a')
    document.body.appendChild(c)
    playArrival(c)
    expect(animateSpy.mock.contexts[0]).toBe(c.querySelector('img'))
    const frames = animateSpy.mock.calls[0][0]
    expect(frames[0].filter).toContain('blur(12px)')
  })
})

describe('timings', () => {
  const durationsOn = pred => animateSpy.mock.contexts.map((el, i) => pred(el) ? animateSpy.mock.calls[i][1].duration : null).filter(Boolean)

  it('arrival unblurs over 1 second', () => {
    const c = card('a'); document.body.appendChild(c)
    playArrival(c)
    expect(animateSpy.mock.calls[0][1].duration).toBe(1000)
  })
  it('a rejected card leaves over 700 ms', async () => {
    const g = grid('a', 'b')
    await animateCardChange('a', 'reject', () => cardsIn(g)[0].remove())
    expect(durationsOn(el => el.classList.contains('card-fx-clone'))).toEqual([700])
  })
  it('a deleted card leaves over 600 ms', async () => {
    const g = grid('a', 'b')
    await animateCardChange('a', 'delete', () => cardsIn(g)[0].remove())
    expect(durationsOn(el => el.classList.contains('card-fx-clone'))).toEqual([600])
  })
  it('a deleted card turns grey over 800 ms', async () => {
    const g = grid('a')
    const ghost = card('a', 'ghost')
    await animateCardChange('a', 'delete', () => cardsIn(g)[0].replaceWith(ghost))
    expect(durationsOn(el => el === ghost)).toEqual([800])
  })
})
