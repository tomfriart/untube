/** Of which videos the child gets the picture in the puzzle: what it likes best makes it want to puzzle. */
import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { msg } from '../../lib/words'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import { Search } from '../../ui/Search'
import { PickList } from '../../video/PickList'
import { Row, Section } from '../settings/Row'

interface Picture { id: string; title: string; thumbnail: string; chosen: boolean }
/** So many at a time: they are large, so that one sees what is on them. With more than that one can also look for them by name. */
const FEW = 12

export function PuzzlePictures({ name, at }: { name: string; at: string }) {
  const got = useGet<{ pictures: Picture[] }>(at), [open, setOpen] = useState(false), { act, busy } = useAct(), all = got.data.value?.pictures ?? [], chosen = all.filter(p => p.chosen)
  const save = (videos: string[]) => act('save', msg`Not saved`, async () => { await api(at, { method: 'PUT', json: { videos } }); await got.reload(); setOpen(false) })
  return (
    <Section title={msg`Pictures in the puzzle`} acts={chosen.length > 0 && <Button onClick={() => setOpen(true)}>{msg`Choose`}</Button>}>
      <Loaded got={got} what={msg`The pictures`}>{() => !all.length ? <Row title={msg`No videos yet`} text={msg`Once ${name} has videos you choose from their pictures here.`} />
        : !chosen.length ? <Row title={msg`Drawings and videos by turns`} text={msg`Choose what ${name} likes best, and every puzzle shows a picture of that.`}><Button onClick={() => setOpen(true)}>{msg`Choose`}</Button></Row>
          : <div class="opt full"><div class="opt-text"><p class="mut">{chosen.length > 1 ? msg`Every puzzle shows one of these, another one at each level.` : msg`Every puzzle shows this one.`}</p></div><div class="drawn">{chosen.map(p => <img loading="lazy" key={p.id} src={p.thumbnail} alt={p.title} />)}</div></div>}</Loaded>
      {open && <Choosing name={name} all={all} busy={busy('save')} onDone={videos => { void save(videos) }} onClose={() => setOpen(false)} />}
    </Section>
  )
}

function Choosing({ name, all, busy, onDone, onClose }: { name: string; all: Picture[]; busy: boolean; onDone: (videos: string[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(all.filter(p => p.chosen).map(p => p.id))), [text, setText] = useState(''), [most, setMost] = useState(FEW), [there] = useState(() => [...all.filter(p => p.chosen), ...all.filter(p => !p.chosen)])
  const flip = (id: string) => setPicked(was => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now }), words = text.trim().toLowerCase(), found = there.filter(p => p.title.toLowerCase().includes(words)), shown = found.slice(0, most)
  return (
    <Dialog open broad title={msg`Pictures in the puzzle`} onClose={onClose}>
      {all.length > FEW && <Search label={msg`Search the videos of ${name}`} value={text} onChange={text => { setText(text); setMost(FEW) }} />}
      {shown.length ? <PickList pictures label={msg`Pictures in the puzzle`} videos={shown} picked={picked} flip={flip} end={found.length > shown.length && <Button onClick={() => setMost(most + FEW)}>{msg`Show more`}</Button>} /> : <p class="mut">{msg`Nothing found`}</p>}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" disabled={busy} onClick={() => onDone(all.filter(p => picked.has(p.id)).map(p => p.id))}>{picked.size ? msg`Use ${count(picked.size, msg`picture`, msg`pictures`)}` : msg`Use none`}</Button></div>
    </Dialog>
  )
}
