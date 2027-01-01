/** A letter and its word: tap the picture that begins with it, the letter that is missing, or all letters of a word. */
import { useRef, useState } from 'preact/hooks'
import { make, type Ask, type First } from './first'
import { say } from '../kids/sound'
import type { Game, Playing } from './game'
import { grid, inside, sides, type Area } from './lay'
import { itemsOf, type Item } from './letters'
import { at, Hand, useLater } from './parts'
import { useNow } from './keep'
import { Monsters } from './PlayMonster'
import { Written } from './pens'
import { Thing } from './Thing'
import type { ThingName } from './things'

/** So long one sees what was right, and so long the next question waits at most for the voice. */
const LOOK = 1100, MOST = 3500, TOP = 20, RED = '#d63a24', PALE = '#c3cfe6'
const word = (text: string): Item[] => itemsOf([...text].map(sign => ({ sign, mark: '' })), 'print')

const Play = (p: Playing<First>) => p.round.feast ? <Monsters {...p} feast={p.round.feast} /> : <Riddle {...p} />
function Riddle({ round: { what, asks }, box, w, hint, onGood, onMiss, onSign, onDone, onTurn }: Playing<First>) {
  const [turn, , setTurn] = useNow(0, 'turn'), [filled, , setFilled] = useNow(0, 'filled'), [right, setRight] = useState(false), [said, , setSaid] = useNow<ThingName[]>([], 'said'), [no, setNo] = useState(''), [used, , setUsed] = useNow<number[]>([], 'used'), later = useLater(), rests = useRef(false), [, told, setTold] = useNow('', 'told')
  const ask: Ask = asks[turn]!, { thing, pictures, letter, gaps = [], choices = [] } = ask, [board, tray] = sides({ w: box.w, h: box.h - TOP }, box.w > box.h ? .4 : pictures ? .34 : .46).map(a => ({ ...a, y: a.y + TOP })) as [Area, Area]
  const tell = (sign: string, good: boolean) => { const which = `${turn}.${filled}`; if (told.current !== which && !hint) onSign(sign, 'know', good); setTold(which) }
  const wrong = (id: string) => { setNo(''); requestAnimationFrame(() => setNo(id)); later.after(500, () => setNo(''), true); onMiss() }
  const whole = () => {
    rests.current = true; setRight(true); onGood()
    const last = turn === asks.length - 1, since = Date.now()
    let gone = false, off = () => { /* nothing waits */ }
    const on = () => { if (gone) return; gone = true; off(); if (last) { onDone(); return } rests.current = false; setTurn(turn + 1); setFilled(0); setRight(false); setSaid([]); setUsed([]); onTurn(turn + 1) }, look = () => later.after(Math.max(0, (last ? LOOK * .5 : LOOK) - (Date.now() - since)), on)
    if (!letter) { look(); return }
    off = later.after(MOST, on); void say(w.isFor(letter, thing)).then(look)
  }
  const tapPicture = (p: ThingName) => { if (rests.current) return; if (letter) tell(letter, p === thing); if (p === thing) { whole(); return } setSaid([...said, p]); wrong(p) }
  const tapLetter = (i: number) => {
    if (rests.current || used.includes(i)) return
    tell(ask.word[gaps[filled]!]!, choices[i] === ask.word[gaps[filled]!])
    if (choices[i] !== ask.word[gaps[filled]!]) { wrong(`${i}`); return }
    // A single letter that is missing may be chosen again in the next word.
    setUsed([...used, i]); setFilled(filled + 1); if (filled + 1 === gaps.length) whole(); else onGood()
  }
  const lies = grid(pictures?.length ?? choices.length, tray, pictures ? .92 : 1), high = Math.min(lies.size * .94, pictures ? 300 : 150), wide = high * (pictures ? .92 : 1)
  const aim = pictures ? pictures.indexOf(thing) : choices.findIndex((c, i) => !used.includes(i) && c === ask.word[gaps[filled]!]), shows = (p: ThingName) => what === 'letter' || what === 'small' || said.includes(p) || (right && p === thing), textOf = (p: ThingName) => w.thing[p].toLowerCase()
  const card: Area = pictures ? inside(board, 1) : board, side = Math.min(card.w, card.h)
  const open = gaps.filter((_, i) => i >= filled), now = gaps[filled], letters = word(ask.word), low = Math.max(...letters.flatMap(i => i.glyph.strokes.flat().map(p => p[1]))), room = Math.max(...letters.map(i => i.glyph.wide))
  return (
    <>
      <p class="g-turns" aria-hidden="true">{asks.length > 1 && asks.map((_, i) => <i key={i} data-on={i < turn || (i === turn && right) || undefined} />)}</p>
      {pictures && letter ? (
        <div class="g-letter" role="img" aria-label={w.letter(letter)} style={at({ x: card.x + card.w / 2, y: card.y + card.h / 2 }, Math.min(side, 340))}><Written items={word(what === 'letter' ? letter.toUpperCase() + letter : letter)} thick={.17} /></div>
      ) : (
        <div class="g-riddle" role="img" aria-label={[...ask.word].map((l, i) => open.includes(i) ? '?' : l).join(' ')} style={{ left: `${card.x}px`, top: `${card.y}px`, width: `${card.w}px`, height: `${card.h}px` }}>
          <span class="g-shows"><Thing name={thing} /></span>
          <span class="g-boxes" style={{ '--n': ask.word.length }}>{[...ask.word].map((l, i) => <span key={i} data-empty={open.includes(i) || undefined} data-now={i === now && !right || undefined}>{!open.includes(i) && <Written items={word(l)} low={low} room={room} colour={gaps.includes(i) ? RED : undefined} />}</span>)}</span>
        </div>
      )}
      {pictures ? pictures.map((p, i) => (
        <button type="button" key={`${turn}${p}`} class={`g-word-card ${no === p ? 'g-no' : ''}`} data-right={right && p === thing || undefined} data-off={(right && p !== thing) || undefined} aria-label={w.thing[p]} style={{ ...at(lies.at(i), wide, high), '--h': `${high}px` }} onClick={() => tapPicture(p)}>
          <span class="g-shows"><Thing name={p} /></span>{shows(p) && <span class="g-reads"><Written items={word(textOf(p))} on={x => x.from === 0 && (what === 'letter' || p === thing && right) ? RED : undefined} thick={.16} /></span>}
        </button>
      )) : choices.map((c, i) => <button type="button" key={`${turn}${i}`} class={`g-choice ${no === `${i}` ? 'g-no' : ''}`} disabled={used.includes(i) || right} aria-label={w.letter(c)} style={at(lies.at(i), high)} onClick={() => tapLetter(i)}><Written items={word(c)} low={1.4} room={.6} colour={used.includes(i) ? PALE : undefined} thick={.17} /></button>)}
      {hint && !right && aim >= 0 && <Hand from={lies.at(aim)} />}
    </>
  )
}
export const first: Game<First> = { id: 'first', make, task: (r, w) => w.first[r.what], says: ({ asks, feast }, turn, w) => { const letter = asks[turn]?.letter; return (feast?.letters ?? (letter ? [letter] : [])).map(l => w.letter(l.toUpperCase())) }, end: w => w.reads, back: ['#ffe08a', '#ffe08a'], Play }
