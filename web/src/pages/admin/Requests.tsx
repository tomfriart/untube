/** What people who ask first want. The first answer of an admin counts. */
import { useGet, useNews } from '../../data/get'
import { me } from '../../data/me'
import { outcome, SAID, takes, type Answer, type Question } from '../../data/questions'
import { refreshNow } from '../../data/sync'
import { answerOf, isWish, thing, type Granted, type Wish } from '../../data/wishes'
import { Portrait } from '../../kids/Portrait'
import { api } from '../../lib/api'
import { since } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Avatar } from '../../ui/Avatar'
import { Button } from '../../ui/Button'
import { Empty } from '../../ui/Empty'
import { Face } from '../../ui/Face'
import { Loaded, Some } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { OneWish } from '../child/Wishes'
import { Row, Section } from '../settings/Row'
import '../questions.css'

const Picture = ({ q, size }: { q: Question; size: number }) => <Avatar id={q.subject} name={q.name} src={q.picture} size={size} />
const NAMES: Record<Answer, string> = { no: 'No', all: 'All', new: 'Only new', yes: 'Yes' }
/** The last one is what costs little, or what was asked. */
const answersTo = (q: Question): Answer[] => q.kind === 'video' ? ['no', 'yes'] : q.older ? ['no', 'all'] : ['no', 'all', 'new']
const wish = (q: Question) => `${q.who.name} wants ${q.kind === 'video' ? 'to add a video' : q.older ? 'the older videos of a channel' : 'to add a channel'}`

function One({ q, after }: { q: Question; after: () => Promise<void> }) {
  const { act, busy } = useAct(after), all = answersTo(q), sending = all.find(busy), text = takes(q)
  const what = <><Picture q={q} size={44} /><div><strong>{q.name}</strong>{text && <span class="mut takes">{text}</span>}</div></>
  const say = (answer: Answer) => { void act(answer, 'Not answered', async () => { await api(`/api/admin/requests/${q.id}`, { method: 'POST', json: { answer } }); refreshNow() }, `You said ${SAID[answer]}`) }
  return (
    <section class="ask" aria-label={wish(q)}>
      <div class="with"><Face who={q.who} size={44} /><div><strong>{wish(q)}</strong><span class="mut">{since(q.made)}</span></div></div>
      {q.url ? <a class="with" href={q.url} target="_blank" rel="noreferrer noopener">{what}</a> : <div class="with">{what}</div>}
      <div class="acts-row">{all.map((a, i) => <Button key={a} kind={i === all.length - 1 ? 'fill' : 'soft'} busy={sending === a} disabled={!!sending} onClick={() => say(a)}>{NAMES[a]}</Button>)}</div>
    </section>
  )
}

export function Requests() {
  const got = useGet<{ waiting: Question[]; answered: Question[] }>('/api/admin/requests')
  // Those of one's own children stand here too: whoever answers is in one place.
  const theirs = useGet<{ waiting: Wish[]; answered: Granted[] }>(me.value?.children?.length ? '/api/children/wishes' : null), wishes = theirs.data.value ?? { waiting: [], answered: [] }
  useNews(got, 'asked'); useNews(theirs, 'asked')
  return (
    <div class="two"><div class="two-main">
      <Loaded got={got} what="The questions">{({ waiting, answered }) => { const all = wishes.answered.length ? [...answered, ...wishes.answered].sort((a, b) => Date.parse(b.answered) - Date.parse(a.answered)) : answered; return <>
        {waiting.length + wishes.waiting.length ? <div class="questions">{wishes.waiting.map(w => <OneWish key={`${w.who.id} ${w.id}`} named w={w} after={theirs.reload} />)}{waiting.map(q => <One key={q.id} q={q} after={got.reload} />)}</div>
          : <Empty icon={MORE.check_circle} title="Nothing to answer" text="Whoever has to ask first gets an answer here. You choose who that is under People."><Button href={href({ page: 'admin', tab: 'people' })}>People</Button></Empty>}
        {all.length > 0 && <Section name="answered"><Some all={all}>{q => isWish(q) ? <Row key={`c${q.id}`} lead={<Portrait who={q.who} size={40} />} title={`${thing(q)}, for ${q.who.name}`} text={answerOf(q)} /> : <Row key={q.id} lead={<Picture q={q} size={40} />} title={`${q.older ? 'All videos of ' : ''}${q.name}, for ${q.who.name}`} text={outcome(q)} />}</Some></Section>}
      </> }}</Loaded>
    </div></div>
  )
}
