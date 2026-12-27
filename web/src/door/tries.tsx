import type { ComponentChildren } from 'preact'
import { useEffect, useId, useState } from 'preact/hooks'
import type { ApiError } from '../lib/api'
import { msg } from '../lib/words'
import './tries.css'

const some = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const ENGLISH = {
  tooMany: (s: number) => msg`Too many wrong tries. You can try again in ${s < 90 ? some(s, msg`second`) : some(Math.ceil(s / 60), msg`minute`)}.`,
  retry: msg`You can try again now.`,
  wrong: (message: string, left?: number) => left ? `${message} ${left === 1 ? msg`1 more try` : msg`${left} more tries`}.` : message,
}

interface Said { text: string; bad: boolean; /** Until when nothing is accepted. */ until: number }
export type Tries = ReturnType<typeof useTries>

/** What went wrong with the last try, how many are left, and how long to wait after too many. */
export function useTries({ tooMany, retry, wrong } = ENGLISH) {
  const [said, say] = useState<Said | null>(null), [, tick] = useState(0), id = useId(), until = said?.until ?? 0
  useEffect(() => {
    if (!until) return undefined
    const t = setInterval(() => { if (Date.now() < until) tick(n => n + 1); else say({ text: retry, bad: false, until: 0 }) }, 500)
    return () => clearInterval(t)
  }, [until])
  const left = until ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0
  return {
    /** Seconds to go, or 0. */
    left, bad: !!said?.bad, said: said?.text, now: left ? tooMany(left) : said?.text, id,
    clear: () => say(null),
    failed(e: unknown) {
      const { message, more } = e as ApiError
      if (more?.wait) say({ text: tooMany(more.wait), bad: true, until: Date.now() + more.wait * 1000 })
      else say({ text: wrong(message, more?.left), bad: true, until: 0 })
    },
  }
}

/** Seconds count down on the screen, but are read out once. */
export const Note = ({ tries: t, children }: { tries: Tries; children?: ComponentChildren }) => t.said
  ? <><p class={`door-note ${t.bad ? 'bad' : ''}`} aria-hidden="true">{t.now}</p><p class="sr" role="alert" id={t.id}>{t.said}</p></>
  : <p class="door-note mut">{children}</p>
