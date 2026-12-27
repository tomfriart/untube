/** Tells the server what plays here, so that the admins can see it at this moment. Nothing of it is kept there. */
import { me } from '../data/me'
import { api } from '../lib/api'

export interface Told { /** Its number. */ video: string; /** Where it is, in seconds. */ time: number; duration: number; paused: boolean; /** The height it is converted to; 0 when it comes as it is. */ made: number }

/** A moment after the last change, as several come together; and again while it plays, as the server forgets who says nothing. */
const SOON = 300, AGAIN = 15_000

export class Telling {
  readonly #tab = Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  readonly #what: () => Told | null
  #timer: ReturnType<typeof setTimeout> | undefined
  #said = false

  /** `what`: what plays now, null for nothing that others may see. */
  constructor(what: () => Told | null) { this.#what = what }

  #send(method: string, json?: Told) { void api(`/api/now/${this.#tab}`, { method, quiet: true, keepalive: true, ...(json && { json }) }).catch(() => { /* the next time */ }) }
  #tell = () => {
    const now = me.peek() ? this.#what() : null
    if (!now) { this.over(); return }
    this.#said = true
    this.#send('PUT', { ...now, time: Math.round(now.time * 10) / 10 })
    this.#timer = now.paused ? undefined : setTimeout(this.#tell, AGAIN)
  }
  /** Something else plays, or it plays differently. */
  changed = () => { clearTimeout(this.#timer); this.#timer = setTimeout(this.#tell, SOON) }
  /** Nobody watches any more. */
  over = () => {
    clearTimeout(this.#timer)
    if (this.#said) this.#send('DELETE')
    this.#said = false
  }
}
