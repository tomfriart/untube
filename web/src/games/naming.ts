/** The voice says who it is, once a child got it right: a planet or a dinosaur. */
import { useRef } from 'preact/hooks'
import { say } from '../kids/sound'
import { useLater } from './parts'

/** So long what comes next waits at most for the voice. */
const MOST = 3500

export function useNaming() {
  const later = useLater(), said = useRef<Promise<void>>(Promise.resolve())
  return useRef({
    /** Only the last one is heard to the end. `wait`: so long something else is heard first. */
    name: (line: string, wait = 0) => { said.current = wait ? new Promise(over => later.after(wait, () => { void say(line).then(over) }, true)) : say(line) },
    /** After so long, but not through the name that was said last. `newest`: no other one was said since. `most`: so long it waits for something longer than a name. `aside`: it is only to hear. */
    then: (ms: number, f: (newest: boolean) => void, most = MOST, aside = false) => {
      const mine = said.current, since = Date.now(); let gone = false
      const on = () => { if (gone) return; gone = true; f(mine === said.current); off() }, off = later.after(Math.max(ms, most), on, aside)
      void mine.then(() => { if (!gone) later.after(Math.max(0, ms - (Date.now() - since)), on, aside) })
    },
  }).current
}
