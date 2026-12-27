/** The one who asked for it eats it, bite by bite, until the plate is empty. */
import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { inside, near, type Area, type Box, type Point } from './lay'
import { Hand, useLater } from './parts'
import { Carry, Friend, useNow } from './scene'
import type { Words } from './words'

const BITES = 6, CHEWS = 700, LOOKS = 1500
/** `whole`: how it looks when nothing is eaten yet, on a plate of so many pixels. A pizza goes piece by piece, a soup by the spoon. */
export function Meal({ box, w, who, dish, idle, whole, broth = '', onGood, onSay, onDone }: { box: Box; w: Words; who: number; dish: 'soup' | 'pizza'; idle: boolean; whole: (size: number) => ComponentChildren; broth?: string; onGood: () => void; onSay: (text: string) => void; onDone: () => void }) {
  const [left, leftNow, setLeft] = useNow(BITES), [near_, setNear] = useState(false), [chews, setChews] = useState(0), later = useLater(), beside = box.w > box.h, pizza = dish === 'pizza'
  const area: Area = beside ? { x: 14, y: 14, w: box.w * .58 - 14, h: box.h - 28 } : { x: 14, y: box.h * .4, w: box.w - 28, h: box.h * .6 - 14 }, plate = inside(area, 1), size = plate.w, mid: Point = { x: plate.x + size / 2, y: plate.y + size / 2 }
  const big = Math.min(beside ? box.w * .3 : box.w * .5, box.h * (beside ? .62 : .32), 300), friend: Point = beside ? { x: box.w * .8, y: box.h * .5 } : { x: box.w / 2, y: 14 + big / 2 }, close = (p: Point) => near(p, friend) < big * .75
  const eat = () => { if (!leftNow.current) return; const n = leftNow.current - 1; setLeft(n); setNear(false); setChews(CHEWS); later.stop(); later.after(CHEWS, () => setChews(0)); onGood(); if (!n) { onSay(w.cooking.gone); later.after(LOOKS, onDone) } }
  const turn = 360 / BITES, cut = (from: number, to: number) => `conic-gradient(from ${from}deg, #000 ${to - from}deg, transparent 0)`, part = left / BITES
  return (
    <div class="act-all act-meal" data-left={left}>
      <span class="act-eats" data-chews={chews ? '' : undefined} style={{ left: `${friend.x - big / 2}px`, top: `${friend.y - big / 2}px`, width: `${big}px`, height: `${big}px` }}><Friend n={who} size={big} glad={near_ || !!chews || !left} /></span>
      <span class="act-plate-round" aria-hidden="true" style={{ left: `${plate.x}px`, top: `${plate.y}px`, width: `${size}px`, height: `${size}px` }} />
      {pizza ? left > 1 && <div class="act-rest" aria-hidden="true" style={{ left: `${plate.x}px`, top: `${plate.y}px`, width: `${size}px`, height: `${size}px`, maskImage: cut(0, turn * (left - 1)), WebkitMaskImage: cut(0, turn * (left - 1)) }}>{whole(size)}</div>
        : <svg class="act-rest" viewBox="0 0 200 200" aria-hidden="true" style={{ left: `${plate.x}px`, top: `${plate.y}px`, width: `${size}px`, height: `${size}px` }}><circle cx="100" cy="100" r="76" fill="#c23a26" /><circle cx="100" cy="100" r="68" fill="#ffe9dc" /><g style={{ transform: `scale(${left ? .45 + .55 * part : 0})` }} class="act-broth"><circle cx="100" cy="100" r="68" fill={broth} />{whole(left)}</g></svg>}
      {left > 0 && <Carry key={left} at={mid} size={size} label={w.cooking.bite} kind="act-bite" onMove={p => setNear(!!p && close(p))} onTap={eat} onDrop={p => { if (close(p)) eat() }}>{pizza ? <span class="act-slice" style={{ maskImage: cut(turn * (left - 1), turn * left), WebkitMaskImage: cut(turn * (left - 1), turn * left) }}>{whole(size)}</span> : <svg viewBox="0 0 200 200" aria-hidden="true"><path d="M112 96 186 30" stroke="#8a96b8" stroke-width="11" stroke-linecap="round" /><ellipse cx="96" cy="110" rx="27" ry="20" transform="rotate(-42 96 110)" fill="#cfd7ea" /><ellipse cx="96" cy="109" rx="19" ry="13" transform="rotate(-42 96 109)" fill={broth} /></svg>}</Carry>}
      {idle && left > 0 && <Hand from={mid} to={friend} />}
    </div>
  )
}
