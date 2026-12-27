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
import { Button, IconButton } from '../../ui/Button'
import { Empty } from '../../ui/Empty'
import { Face } from '../../ui/Face'
import { Loaded, Some } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { useLook } from '../child/LookFirst'
import { OneWish } from '../child/Wishes'
import { Row, Section } from '../settings/Row'
import '../questions.css'
import { msg } from '../../lib/words'

const Picture = ({ q, size }: { q: Question; size: number }) => <Avatar id={q.subject} name={q.name} src={q.picture} size={size} />
const NAMES: Record<Answer, string> = { no: msg`No`, all: msg`All`, new: msg`Only new`, yes: msg`Yes` }
/** The last one is what costs little, or what was asked. */
const answersTo = (q: Question): Answer[] => q.kind === 'video' ? ['no', 'yes'] : q.older ? ['no', 'all'] : ['no', 'all', 'new']
const wish = (q: Question) => msg`${q.who.name} wants ${q.kind === 'video' ? msg`to add a video` : q.older ? msg`the older videos of a channel` : msg`to add a channel`}`

function One({ q, look, after }: { q: Question; look: (q: Question) => void; after: () => Promise<void> }) {
  const { act, busy } = useAct(after), all = answersTo(q), sending = all.find(busy), text = takes(q)
  const what = <><Picture q={q} size={44} /><div><strong>{q.name}</strong>{text && <span class="mut takes">{text}</span>}</div></>
  const say = (answer: Answer) => { void act(answer, msg`Not answered`, async () => { await api(`/api/admin/requests/${q.id}`, { method: 'POST', json: { answer } }); refreshNow() }, msg`You said ${SAID[answer]}`) }
  return (
    <section class="ask" aria-label={wish(q)}>
      <div class="with"><Face who={q.who} size={44} /><div><strong>{wish(q)}</strong><span class="mut">{since(q.made)}</span></div></div>
      <div class="ask-what">{q.url ? <a class="with" href={q.url} target="_blank" rel="noreferrer noopener">{what}</a> : <div class="with">{what}</div>}
        {q.kind === 'video' && <IconButton icon="play_arrow" label={msg`Watch ${q.name}`} onClick={() => look(q)} />}</div>
      <div class="acts-row">{all.map((a, i) => <Button key={a} kind={i === all.length - 1 ? 'fill' : 'soft'} busy={sending === a} disabled={!!sending} onClick={() => say(a)}>{NAMES[a]}</Button>)}</div>
    </section>
  )
}

export function Requests() {
  const got = useGet<{ waiting: Question[]; answered: Question[] }>('/api/admin/requests')
  // Those of one's own children stand here too: whoever answers is in one place.
  const theirs = useGet<{ waiting: Wish[]; answered: Granted[] }>(me.value?.children?.length ? '/api/children/wishes' : null), wishes = theirs.data.value ?? { waiting: [], answered: [] }
  const { look, box } = useLook((q: Question) => ({ title: q.name, tube: q.subject, picture: q.picture }))
  useNews(got, 'asked'); useNews(theirs, 'asked')
  return (
    <div class="two"><div class="two-main">
      <Loaded got={got} what={msg`The questions`}>{({ waiting, answered }) => { const all = wishes.answered.length ? [...answered, ...wishes.answered].sort((a, b) => Date.parse(b.answered) - Date.parse(a.answered)) : answered; return <>
        {waiting.length + wishes.waiting.length ? <div class="questions">{wishes.waiting.map(w => <OneWish key={`${w.who.id} ${w.id}`} named w={w} after={theirs.reload} />)}{waiting.map(q => <One key={q.id} q={q} look={look} after={got.reload} />)}</div>
          : <Empty icon={MORE.check_circle} title={msg`Nothing to answer`} text={msg`Whoever has to ask first gets an answer here. You choose who that is under People.`}><Button href={href({ page: 'admin', tab: 'people' })}>{msg`People`}</Button></Empty>}
        {all.length > 0 && <Section name="answered"><Some all={all}>{q => isWish(q) ? <Row key={`c${q.id}`} lead={<Portrait who={q.who} size={40} />} title={msg`${thing(q)}, for ${q.who.name}`} text={answerOf(q)} /> : <Row key={q.id} lead={<Picture q={q} size={40} />} title={q.older ? msg`All videos of ${q.name}, for ${q.who.name}` : msg`${q.name}, for ${q.who.name}`} text={outcome(q)} />}</Some></Section>}
      </> }}</Loaded>{box}
    </div></div>
  )
}
