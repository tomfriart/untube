import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { duration } from '../lib/format'
import { CARD, sized } from '../lib/images'
import { Figure } from './Figure'
import { ofChild } from './looks'
import { Maker } from './Maker'
import './older.css'
import { Line } from './Parcel'
import { Pic } from './Pic'
import { calls, cards, failed, family, fresh, hill, isSeries, lost, mayPlay, more, ofChannel, only, show, showMore, STARS, touch, under, watch, words, type Film } from './state'

/** So long after the last letter it looks. */
const STOPPED = 300
const NEW = '?only=new', UNFINISHED = '?only=unfinished', LOOKS = '?q='
/** How far down the page was, and with what on it: there it is again after a video. */
let place = { of: '', top: 0 }

const Card = ({ f }: { f: Film }) => {
  const { colour, ink } = ofChannel(f.channel), w = words.value
  return (
    <button type="button" class="o-card" aria-label={f.series ? w.series(f.title, f.many!) : w.play(f.title)} style={{ '--c': colour, '--ink': ink }} onClick={() => watch(f)}>
      <span class="o-still">
        <img loading="lazy" src={sized(f.picture, CARD)} alt="" decoding="async" draggable={false} onError={e => { e.currentTarget.hidden = true }} />
        {f.sent && <span class="o-from">{w.from(calls(f.sent.name))}</span>}
        {f.star && <span class="o-star"><Pic name="star" size={16} /></span>}
        {f.series && <span class="o-long">{w.episodes(f.many!)}</span>}
        {f.duration > 0 && <span class="o-long">{duration(f.duration)}</span>}
        {f.time > 0 && f.duration > 0 && <i class="o-far" style={{ '--at': Math.min(1, f.time / f.duration) }} />}
      </span>
      <strong>{f.title}</strong>
    </button>
  )
}

/** For who can read: more at once, a search, and the same night. */
export function Older({ who, onMe, onAsk, onGames }: { who: Me; onMe: () => void; onAsk: (words?: string) => void; onGames: () => void }) {
  const { channels, time } = hill.value!, guardians = family.value, w = words.value, key = only.value, all = cards.value, minutes = Math.ceil(time.left / 60), short = time.part === 'evening'
  const looked = key.startsWith(LOOKS) ? new URLSearchParams(key.slice(1)).get('q')! : ''
  const [typed, setTyped] = useState(looked), [picking, setPicking] = useState(false), page = useRef<HTMLDivElement>(null), box = useRef<HTMLInputElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const channel = channels.find(c => c.id === under(key)), stars = key === STARS

  useLayoutEffect(() => { page.current!.scrollTop = place.of === key ? place.top : 0 }, [key, picking])
  useEffect(() => () => clearTimeout(timer.current), [])
  const began = useRef(fresh.value)
  useEffect(() => { if (fresh.value !== began.current) { began.current = fresh.value; clear(); setPicking(false); page.current!.scrollTop = 0 } }, [fresh.value])

  const clear = () => { clearTimeout(timer.current); setTyped('') }
  /** Something else to see: what was typed is over, and it begins at the top. */
  const choose = (what: string) => { clear(); setPicking(false); place = { of: '', top: 0 }; page.current!.scrollTop = 0; void show(what) }
  const type = (text: string) => {
    setTyped(text); setPicking(false); clearTimeout(timer.current)
    timer.current = setTimeout(() => { const q = text.trim(); void show(q ? `${LOOKS}${encodeURIComponent(q)}` : key.startsWith(LOOKS) ? '' : only.peek()) }, STOPPED)
  }

  const chip = (name: string, on: boolean, act: () => void) => <button type="button" aria-pressed={on} onClick={act}>{name}</button>
  const tab = (name: string, pic: 'play' | 'star', here: boolean, what: string) => <button type="button" aria-current={here ? 'page' : undefined} onClick={() => choose(what)}><i><Pic name={pic} size={20} /></i>{name}</button>
  const none = failed.value ? <><p role="alert">{w.down}</p><button type="button" class="big" onClick={() => { void show(key) }}>{w.again}</button></>
    : looked ? <><p>{w.nothing(looked)}</p><button type="button" class="big" onClick={() => onAsk(looked)}><Pic name="hand" size={26} />{w.ask(guardians)}</button></>
    : <p>{stars ? short ? w.noShort : w.noStars : key === NEW ? w.noNew : key === UNFINISHED ? w.noUnfinished : w.empty}</p>

  return (
    <div class="older" onPointerDown={touch} onKeyDown={touch} onInput={touch}>
      <div class="o-page" ref={page} onScroll={e => { touch(); place = { of: key, top: e.currentTarget.scrollTop } }}>
        <header class="o-head">
          <button type="button" class="o-me" aria-label={who.name} onClick={onMe}><Figure look={ofChild(who)} mood={short ? 'sleepy' : 'awake'} /></button>
          <h1>{w.hi(who.name)}</h1>
          <span class={`o-left ${short || lost.value ? 'last' : ''}`} role="status">{lost.value ? w.lost : short ? w.oneMore : w.brief(minutes)}</span>
        </header>
        {stars ? <h2>{w.starsTab}</h2> : <>
          <div class="o-find">
            <Pic name="find" size={22} />
            <input ref={box} type="search" aria-label={w.find} placeholder={w.find} maxLength={80} enterKeyHint="search" autocomplete="off" spellcheck={false} value={typed} onInput={e => type(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
            {typed && <button type="button" aria-label={w.clear} onClick={() => { choose(''); box.current!.focus() }}><Pic name="cross" size={18} /></button>}
          </div>
          <div class="o-chips">
            {chip(w.all, !key && !picking, () => choose(''))}
            {chip(w.fresh, key === NEW && !picking, () => choose(NEW))}
            {chip(w.unfinished, key === UNFINISHED && !picking, () => choose(UNFINISHED))}
            {channels.length > 0 && chip(w.channels, picking || !!channel, () => { clear(); setPicking(true) })}
          </div>
        </>}
        {picking ? (
          <div class="o-makers">{channels.map(c => { const { colour, ink } = ofChannel(c.id); return <button type="button" key={c.id} style={{ '--c': colour, '--ink': ink }} onClick={() => choose(c.id)}><Maker of={c} /><span>{c.name}</span></button> })}</div>
        ) : <>
          {!key && <Line />}
          {channel && (isSeries(key) ? <div class="o-in"><button type="button" aria-label={w.return} onClick={() => choose(channel.id)}><Pic name="back" size={20} /></button><h2>{all[0]?.of ?? channel.name}</h2></div> : <h2>{channel.name}</h2>)}
          {short && all.length > 0 && <p class="o-note">{w.shortOnes}</p>}
          {all.length ? <div class="o-cards">{all.map(f => <Card key={f.id} f={f} />)}</div> : <div class="o-none">{none}</div>}
          {more.value && all.length > 0 && <End />}
        </>}
      </div>
      <nav class="o-bar">
        {tab(w.watchTab, 'play', !stars, '')}
        {tab(w.starsTab, 'star', stars, STARS)}
        {mayPlay(hill.value!.games) && <button type="button" onClick={onGames}><i><Pic name="puzzle" size={20} /></i>{w.games}</button>}
        <button type="button" aria-label={w.askFor} onClick={() => onAsk()}><i><Pic name="hand" size={20} /></i>{w.askTab}</button>
      </nav>
    </div>
  )
}

/** Loads more before one is there; the button is for when that did not work. */
function End() {
  const end = useRef<HTMLButtonElement>(null), so = cards.value.length
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const see = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) void showMore() }, { root: end.current!.closest('.o-page'), rootMargin: '0px 0px 900px 0px' })
    see.observe(end.current!)
    return () => see.disconnect()
  }, [so])
  return <button type="button" class="o-more" ref={end} onClick={() => { void showMore() }}>{words.value.further}</button>
}
