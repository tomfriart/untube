/** The games of a child, as who looks after it sees them: whether it has them, how long, how hard, and what it drew. */
import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { LEVELS } from '../../games/chance'
import { Badge, GAMES, type GameId } from '../../games/list'
import { WORDS } from '../../games/words'
import { api } from '../../lib/api'
import { count, onDay } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Amount } from '../../ui/Amount'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Loaded, Some } from '../../ui/Loaded'
import { Switch } from '../../ui/Switch'
import { Row, Section } from '../settings/Row'
import type { Child } from './Child'
import { HowItGoes } from './HowItGoes'
import { useKept } from './kept'
import { PuzzlePictures } from './PuzzlePictures'
import { language, msg } from '../../lib/words'

export interface GamesOf { games: boolean; games_time: 'together' | 'own' | 'free'; /** A day, when they have minutes of their own. */ games_minutes: number; /** Who looks after the child leaves the level to it, or says from which one each game goes on. A finished level opens the next either way. */ games_grow: boolean; /** A voice says what to do. */ games_aloud: boolean; /** Tools, animals and the end of a level can be heard. */ games_sounds: boolean; play: { /** Seconds today. */ played: number; /** With what was given for games alone. */ left: number | null; more?: number; drawings: number; games: Record<GameId, { level: number; on: boolean }> } }
interface Drawing { id: number; made: string; picture: string }
const STEP = 5, DAY = 24 * 60, MINUTES: [string, string] = [msg`minute`, msg`minutes`]
const TIME = [['together', msg`With the videos`], ['own', msg`Own minutes`], ['free', msg`No limit`]] as const, GROW = [['grow', msg`Grows by itself`], ['from', msg`From level`]] as const, OF_ALL: [string, string] = [msg`of ${LEVELS}`, msg`of ${LEVELS}`]
const GOOD_FOR: Record<GameId, string> = {
  puzzle: msg`Looking closely, fitting`, drawing: msg`Colours, a steady hand`, racing: msg`Reacting, colours, numbers`, building: msg`Looking closely, what comes first`, cooking: msg`Following a recipe, counting`, washing: msg`What goes with what, a steady hand`, shapes: msg`Circle, square, triangle`, train: msg`What belongs together`, pairs: msg`Remembering`,
  counting: msg`Numbers, small sums`, sums: msg`Adding up to 20, writing the answer`, shop: msg`Reading a list, counting coins`, dentist: msg`A steady hand, brushing teeth`, hairdresser: msg`A steady hand, colours in a row`, caring: msg`Caring for animals, what a vet does`, baby: msg`Caring for a baby, what it needs`, planets: msg`The planets, their row and how large they are`, dinos: msg`Dinosaurs: what they have, what they eat and their bones. Pictures by TotalDino and others, from Wikimedia Commons`, trash: msg`Which waste goes where, taking apart`, differences: msg`Looking closely, remembering`, dressing: msg`Clothes and weather, what goes on first`, tracing: msg`Lines, digits, capitals`, writing: msg`Letters, printed and joined-up`, numbers: msg`Writing 1 to 100`, name: msg`Writing their own name`, first: msg`Letters and sounds, first words`, next: msg`Seeing a pattern`, music: msg`Listening, repeating`, hiding: msg`Looking around`,
}
const HOW_LONG = { together: () => msg`together with the videos`, own: (c: Child) => msg`${count(c.games_minutes, ...MINUTES)} a day`, free: () => msg`without a limit` }
/** In a few words, for the row that leads here. */
export const howGames = (c: Child) => c.games ? msg`${GAMES.filter(g => c.play.games[g].on).length} of ${GAMES.length}, ${HOW_LONG[c.games_time](c)}` : msg`Off`

export function ChildGames({ child: got, reload }: { child: Child; reload: () => Promise<unknown> }) {
  const { at, child, save } = useKept(got, reload), { name, games_time: time, games_grow: grows } = child, [all, setAll] = useState<number | null>(null)
  const change = (id: GameId, patch: { on?: boolean; level?: number }) => { void save({ play: { ...child.play, games: { ...child.play.games, [id]: { ...child.play.games[id], ...patch } } } }, () => api<Child>(`${at}/games/${id}`, { method: 'PUT', json: patch })) }
  return (
    <div class="about-child">
      <div class="opts"><Row title={msg`Games`} text={msg`${child.look === 'younger' ? msg`A button on ${name}’s hill` : msg`A tab at the bottom of ${name}’s screen`}. All in ${child.language === 'nl' ? msg`Dutch` : msg`English`}, the language of the profile.`}><Switch label={msg`Games`} checked={child.games} onChange={games => { void save({ games }) }} /></Row></div>
      {child.games && <>
        <div class="opts"><Row title={msg`Read aloud`} text={msg`In ${child.language === 'nl' ? msg`Dutch` : msg`English`}, a voice names the letter or number when a level begins, says “${WORDS[child.language].isFor('n', 'nose')}” after the right picture, which planet or dinosaur it is, and something about that dinosaur at the end. ${name} can also turn it off in the game, with the loudspeaker.`}><Switch label={msg`Read aloud`} checked={child.games_aloud} onChange={games_aloud => { void save({ games_aloud }) }} /></Row>
          <Row title={msg`Sounds`} text={msg`A beep at the till, the hair dryer, what the animals and figures say, and a tune when a level is done. The loudspeaker in the game turns these off too.`}><Switch label={msg`Sounds`} checked={child.games_sounds} onChange={games_sounds => { void save({ games_sounds }) }} /></Row></div>
        <HowItGoes name={name} at={at} />
        <Section title={msg`Time`}>
          <Row wide title={msg`How long`} text={{ together: msg`Playing uses the same minutes as watching: one sun for both.`, own: msg`When these are used up the games close, and the videos keep theirs.`, free: msg`Also when the watching time is over.` }[time] + (time === 'together' ? '' : msg` “Only between” and “Stop for today” count for games too.`)}><ButtonGroup label={msg`How long`} value={time} options={TIME} onChange={games_time => { void save({ games_time }) }} /></Row>
          {time === 'own' && <Row title={msg`Minutes for games`} text={msg`Every day.`}><Amount label={msg`Minutes for games`} value={child.games_minutes} max={DAY} step={STEP} unit={MINUTES} none={msg`No time`} onChange={games_minutes => { void save({ games_minutes }) }} /></Row>}
        </Section>
        <Section title={msg`Level`}>
          <Row wide title={msg`How hard`} text={grows ? msg`A finished level opens the next. Easier ones can always be played again.` : msg`Say below from which level each game goes on. A finished level opens the next, and easier ones can always be played again.`}><ButtonGroup label={msg`How hard`} value={grows ? 'grow' : 'from'} options={GROW} onChange={how => { void save({ games_grow: how === 'grow' }) }} /></Row>
          {!grows && <Row title={msg`All games`} text={msg`From the same level, in one go.`}><Button aria-label={msg`Choose for all games`} onClick={() => setAll(1)}>{msg`Choose`}</Button></Row>}
          <Dialog open={all !== null} title={msg`All games from level`} onClose={() => setAll(null)}>
            <p>{msg`Every game goes on from here, also where ${name} is further now.`}</p>
            <div class="pair"><span class="lbl">{msg`Level`}</span><Amount label={msg`Level`} value={all ?? 1} min={1} max={LEVELS} unit={OF_ALL} onChange={setAll} /></div>
            <div class="dlg-acts"><Button kind="text" onClick={() => setAll(null)}>{msg`Cancel`}</Button><Button kind="fill" onClick={() => { const level = all ?? 1; setAll(null); void save({ play: { ...child.play, games: Object.fromEntries(Object.entries(child.play.games).map(([g, v]) => [g, { ...v, level }])) as typeof child.play.games } }, () => api<Child>(`${at}/games`, { method: 'PUT', json: { level } })) }}>{msg`Use for all games`}</Button></div>
          </Dialog>
        </Section>
        <Section title={msg`Which games`}>
          {GAMES.map(id => { const { level, on } = child.play.games[id], called = WORDS[language].names[id]; return (
            <Row key={id} lead={<span class="one-game"><Badge of={id} /></span>} title={called} text={!grows ? GOOD_FOR[id] : level > LEVELS ? msg`All ${LEVELS} levels are done. ${GOOD_FOR[id]}` : msg`Level ${level} of ${LEVELS}. ${GOOD_FOR[id]}`}>
              {!grows && on && <Amount label={msg`Level of ${called}`} value={Math.min(LEVELS, level)} min={1} max={LEVELS} unit={OF_ALL} onChange={level => change(id, { level })} />}
              <Switch label={called} checked={on} onChange={on => change(id, { on })} />
            </Row>
          ) })}
        </Section>
        {child.play.games.puzzle.on && <PuzzlePictures name={name} at={`${at}/puzzle`} />}
        <Drawings child={child} at={`${at}/drawings`} reload={reload} />
      </>}
    </div>
  )
}

function Drawings({ child: { name }, at, reload }: { child: Child; at: string; reload: () => Promise<unknown> }) {
  const got = useGet<{ drawings: Drawing[] }>(at), [large, setLarge] = useState<Drawing | null>(null), { act, busy } = useAct(), called = (d: Drawing) => msg`Drawing of ${onDay(d.made)}`
  const drop = async (d: Drawing) => {
    if (await confirm({ title: msg`Delete this drawing?`, text: msg`It also goes from ${name}’s room.`, action: msg`Delete`, danger: true })) await act('drop', msg`Not deleted`, async () => { await api(`${at}/${d.id}`, { method: 'DELETE' }); setLarge(null); await got.reload(); void reload() })
  }
  return (
    <Section title={msg`Drawings`}><Loaded got={got} what={msg`The drawings`}>{({ drawings }) => drawings.length
      ? <div class="opt full"><div class="drawn"><Some all={drawings} first={12}>{d => <button key={d.id} class="state" aria-label={called(d)} onClick={() => setLarge(d)}><img loading="lazy" src={d.picture} alt="" /></button>}</Some></div></div>
      : <Row title={msg`None yet`} text={msg`What ${name} hangs up in Drawing stands here.`} />}</Loaded>
      <Dialog open={!!large} title={large ? called(large) : ''} onClose={() => setLarge(null)} broad>{large && <><img class="drawn-large" src={large.picture} alt={called(large)} /><div class="dlg-acts"><Button kind="text" disabled={busy('drop')} onClick={() => { void drop(large) }}>{msg`Delete`}</Button><Button kind="fill" data-first onClick={() => setLarge(null)}>{msg`Close`}</Button></div></>}</Dialog>
    </Section>
  )
}
