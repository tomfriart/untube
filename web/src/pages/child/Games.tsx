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
import { useKept } from './kept'

export interface GamesOf { games: boolean; games_time: 'together' | 'own' | 'free'; /** A day, when they have minutes of their own. */ games_minutes: number; /** A finished level opens the next. */ games_grow: boolean; /** A voice says what to do. */ games_aloud: boolean; play: { /** Seconds today. */ played: number; left: number | null; drawings: number; games: Record<GameId, { level: number; on: boolean }> } }
interface Drawing { id: number; made: string; picture: string }
const STEP = 5, DAY = 24 * 60, MINUTES: [string, string] = ['minute', 'minutes']
const TIME = [['together', 'With the videos'], ['own', 'Own minutes'], ['free', 'No limit']] as const, GROW = [['grow', 'Grows by itself'], ['choose', 'I choose']] as const
const GOOD_FOR: Record<GameId, string> = {
  puzzle: 'Looking closely, fitting', drawing: 'Colours, a steady hand', racing: 'Reacting, colours, numbers', building: 'Looking closely, what comes first', cooking: 'Following a recipe, counting', shapes: 'Circle, square, triangle', train: 'What belongs together', pairs: 'Remembering',
  counting: 'Numbers, small sums', tracing: 'Lines, digits, capitals', writing: 'Letters, printed and joined-up', numbers: 'Writing 1 to 100', name: 'Writing their own name', first: 'Letters and sounds, first words', next: 'Seeing a pattern', music: 'Listening, repeating', hiding: 'Looking around',
}
const HOW_LONG = { together: () => 'together with the videos', own: (c: Child) => `${count(c.games_minutes, ...MINUTES)} a day`, free: () => 'without a limit' }
/** In a few words, for the row that leads here. */
export const howGames = (c: Child) => c.games ? `${GAMES.filter(g => c.play.games[g].on).length} of ${GAMES.length}, ${HOW_LONG[c.games_time](c)}` : 'Off'

export function ChildGames({ child: got, reload }: { child: Child; reload: () => Promise<unknown> }) {
  const { at, child, save } = useKept(got, reload), { name, games_time: time, games_grow: grows } = child
  const change = (id: GameId, patch: { on?: boolean; level?: number }) => { void save({ play: { ...child.play, games: { ...child.play.games, [id]: { ...child.play.games[id], ...patch } } } }, () => api<Child>(`${at}/games/${id}`, { method: 'PUT', json: patch })) }
  return (
    <div class="about-child">
      <div class="opts"><Row title="Games" text={`${child.look === 'younger' ? `A button on ${name}’s hill` : `A tab at the bottom of ${name}’s screen`}. All in ${child.language === 'nl' ? 'Dutch' : 'English'}, the language of the profile.`}><Switch label="Games" checked={child.games} onChange={games => { void save({ games }) }} /></Row></div>
      {child.games && <>
        <div class="opts"><Row title="Read aloud" text={`In ${child.language === 'nl' ? 'Dutch' : 'English'}, a voice names the letter or number when a level begins, and says “${WORDS[child.language].isFor('n', 'nose')}” after the right picture. ${name} can also turn it off in the game, with the loudspeaker.`}><Switch label="Read aloud" checked={child.games_aloud} onChange={games_aloud => { void save({ games_aloud }) }} /></Row></div>
        <Section title="Time">
          <Row wide title="How long" text={{ together: 'Playing uses the same minutes as watching: one sun for both.', own: 'When these are used up the games close, and the videos keep theirs.', free: 'Also when the watching time is over.' }[time] + (time === 'together' ? '' : ' “Only between” and “Stop for today” count for games too.')}><ButtonGroup label="How long" value={time} options={TIME} onChange={games_time => { void save({ games_time }) }} /></Row>
          {time === 'own' && <Row title="Minutes for games" text="Every day."><Amount label="Minutes for games" value={child.games_minutes} max={DAY} step={STEP} unit={MINUTES} none="No time" onChange={games_minutes => { void save({ games_minutes }) }} /></Row>}
        </Section>
        <Section title="Level">
          <Row wide title="How hard" text={grows ? 'A finished level opens the next. Easier ones can always be played again.' : `You say below how far each game is open. ${name} can play every level up to there.`}><ButtonGroup label="How hard" value={grows ? 'grow' : 'choose'} options={GROW} onChange={how => { void save({ games_grow: how === 'grow' }) }} /></Row>
        </Section>
        <Section title="Which games">
          {GAMES.map(id => { const { level, on } = child.play.games[id], called = WORDS.en.names[id]; return (
            <Row key={id} lead={<span class="one-game"><Badge of={id} /></span>} title={called} text={grows ? `Level ${level} of ${LEVELS}. ${GOOD_FOR[id]}` : GOOD_FOR[id]}>
              {!grows && on && <Amount label={`Level of ${called}`} value={level} min={1} max={LEVELS} unit={[`of ${LEVELS}`, `of ${LEVELS}`]} onChange={level => change(id, { level })} />}
              <Switch label={called} checked={on} onChange={on => change(id, { on })} />
            </Row>
          ) })}
        </Section>
        <Drawings child={child} at={`${at}/drawings`} reload={reload} />
      </>}
    </div>
  )
}

function Drawings({ child: { name }, at, reload }: { child: Child; at: string; reload: () => Promise<unknown> }) {
  const got = useGet<{ drawings: Drawing[] }>(at), [large, setLarge] = useState<Drawing | null>(null), { act, busy } = useAct(), called = (d: Drawing) => `Drawing of ${onDay(d.made)}`
  const drop = async (d: Drawing) => {
    if (await confirm({ title: 'Delete this drawing?', text: `It also goes from ${name}’s room.`, action: 'Delete', danger: true })) await act('drop', 'Not deleted', async () => { await api(`${at}/${d.id}`, { method: 'DELETE' }); setLarge(null); await got.reload(); void reload() })
  }
  return (
    <Section title="Drawings"><Loaded got={got} what="The drawings">{({ drawings }) => drawings.length
      ? <div class="opt full"><div class="drawn"><Some all={drawings} first={12}>{d => <button key={d.id} class="state" aria-label={called(d)} onClick={() => setLarge(d)}><img src={d.picture} alt="" loading="lazy" /></button>}</Some></div></div>
      : <Row title="None yet" text={`What ${name} hangs up in Drawing stands here.`} />}</Loaded>
      <Dialog open={!!large} title={large ? called(large) : ''} onClose={() => setLarge(null)} broad>{large && <><img class="drawn-large" src={large.picture} alt={called(large)} /><div class="dlg-acts"><Button kind="text" disabled={busy('drop')} onClick={() => { void drop(large) }}>Delete</Button><Button kind="fill" data-first onClick={() => setLarge(null)}>Close</Button></div></>}</Dialog>
    </Section>
  )
}
