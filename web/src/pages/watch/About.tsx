import { useEffect, useState } from 'preact/hooks'
import { saveSettings, settings } from '../../data/library'
import type { VideoDetails } from '../../data/types'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { clock, piecesOf, span, SPONSORS } from '../../player/logic'
import type { Playback } from '../../player/playback'
import { Button } from '../../ui/Button'
import { msg, NUMBERS } from '../../lib/words'

const FOLD = 280, FOLDED_LINES = 4

export function About({ v, p }: { v: VideoDetails; p: Playback }) {
  const [open, setOpen] = useState(false), text = (v.description ?? '').trim(), long = text.length > FOLD || text.split('\n', FOLDED_LINES + 1).length > FOLDED_LINES
  // Folded, only the beginning is drawn: some descriptions are very long.
  const shown = open || !long ? text : text.slice(0, FOLD * 2).split('\n').slice(0, FOLDED_LINES).join('\n')
  return (
    <section class="box about-box" aria-label={msg`About this video`}>
      <h2>{msg`About this video`}</h2>
      {text ? <p class={`desc ${open || !long ? '' : 'folded'}`}>{piecesOf(shown, p.duration.value || v.duration).map((x, i) => typeof x === 'string' ? x
        : 'url' in x ? <a key={i} href={x.url} target="_blank" rel="noreferrer noopener">{x.url}</a>
        : <button key={i} type="button" onClick={() => p.playFrom(x.time)}>{x.text}</button>)}</p> : <p class="mut">{msg`This video has no description.`}</p>}
      <div class="box-acts">
        {long && <Button kind="text" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? msg`Show less` : msg`Show more`}</Button>}
        <a class="btn text" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noreferrer noopener">{msg`Open on YouTube`}</a>
      </div>
      {settings.value.comments_enabled && <Statistics key={v.id} id={v.id} />}
    </section>
  )
}

/** Likes and dislikes, fetched from another service, so only when switched on. */
function Statistics({ id }: { id: string }) {
  const [lines, setLines] = useState<string[] | null>(null)
  useEffect(() => {
    let wanted = true
    api<{ comments?: { text: string }[] }>(`/api/comments/${encodeURIComponent(id)}`).then(d => d.comments ?? [], () => []).then(all => { if (wanted) setLines(all.map(c => tidy(c.text))) })
    return () => { wanted = false }
  }, [id])
  return <div class="stats"><h3>{msg`Statistics`}</h3>{lines === null ? <p class="mut">{msg`Loading`}</p> : lines.length ? lines.map(l => <p key={l}>{l}</p>) : <p class="mut">{msg`No statistics available.`}</p>}</div>
}
const tidy = (text: string) => text.replace(/\p{Extended_Pictographic}\s*/gu, '').replace(/\s*·\s*/g, ', ').replace(/\d{4,}/g, n => Number(n).toLocaleString(NUMBERS))

export function SponsorBox({ p }: { p: Playback }) {
  const [open, setOpen] = useState(false), s = p.sponsor, all = s.segments.value, on = s.on.value, done = s.done.value, skippable = s.skippable.value
  if (!all.length) return null
  const length = (list: typeof all) => span(list.reduce((sum, { segment: [a, b] }) => sum + b - a, 0)), skipped = skippable.filter(x => done.has(x.segment[0]))
  return (
    <section class={`box sponsor-box ${on ? 'on' : ''}`} aria-label={msg`Sponsor segments`}>
      <h2>{msg`Sponsor segments`}</h2>
      <p>{!on ? msg`${count(all.length, msg`segment`, msg`segments`)}, not skipped` : skipped.length ? msg`${skipped.length} of ${skippable.length} skipped, saving ${length(skipped)}` : skippable.length ? msg`${count(skippable.length, msg`segment`, msg`segments`)} to skip, ${length(skippable)}` : msg`None of the kinds you skip`}</p>
      {open && <ul class="segs">{all.map(({ category, segment: [from, to] }) => <li key={`${category}${from}`}><button type="button" onClick={() => p.playFrom(from)}>{msg`${clock(from)} to ${clock(to)}`}</button><span>{SPONSORS[category]?.[0] ?? category}{s.kinds.value.includes(category) ? '' : msg`, not skipped`}</span></li>)}</ul>}
      <div class="box-acts">
        <Button kind="fill" aria-pressed={on} onClick={() => { void saveSettings({ sponsorblock_enabled: !on }) }}>{on ? msg`Skipping is on` : msg`Skipping is off`}</Button>
        <Button kind="text" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? msg`Hide list` : msg`Show list`}</Button>
      </div>
    </section>
  )
}

export function Chapters({ p }: { p: Playback }) {
  const all = p.chapters.value, now = p.chapter.value
  return (
    <section aria-label={msg`Chapters`}><h2>{msg`Chapters`}</h2>
      <ol class="list chapters">{all.map((c, i) => <li key={c.time} data-now={i === now ? '' : undefined}><button type="button" aria-current={i === now ? 'true' : undefined} onClick={() => p.playFrom(c.time)}><span>{clock(c.time)}</span>{c.label}</button></li>)}</ol>
    </section>
  )
}
