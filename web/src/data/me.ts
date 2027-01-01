/** Who has UnTube open here. While nobody has to sign in, `me` is null and nothing of this happens. */
import { batch, effect, signal } from '@preact/signals'
import { forgetPictures } from '../lib/images'
import { forget, read, remove, write } from '../lib/storage'
import { follow } from '../lib/words'
import { page } from './update'

export interface Card { id: number; name: string; role: 'admin' | 'member' | 'child'; shape: string; tint: number; /** 0: none. */ photo: number; /** What the figure of a child has, as in crown/grin/ball. */ wears?: string }
export interface Me extends Card {
  /** How many digits the PIN has; 0 without one. */
  pin: number; asks: boolean; password_at: string; shared: boolean; others: Card[]
  /** Who is always in on this device: a child for whom it opens by itself, or a grown-up who is not asked. */
  /** After how many minutes without use this device asks who is watching, and what only admins can do asks for the password again; 0: never. */
  idle?: number; again?: number
  always?: number | null; /** Whether one may add a Kids profile. */ may_look?: boolean
  /** 'auto': that of the device. */
  language?: string
  /** The server has folders with films, and Cinema is open for who asks. */
  films?: boolean; /** Folders of it with a place of their own in the menu. */ shelves?: { folder: string; name: string }[]
  /** Whom one looks after. Not there in what version 3.0 stored. */
  children?: Card[]
  /** The service people can sign in with, and who one is there. Not there while there is none. */
  outside?: { name: string; as: string | null; since: string | null; /** Nothing else signs them in: an admin switched name and password off. */ only?: boolean }
}
type At = 'who' | 'sign-in'

/** What this browser keeps of a person. The theme and the narrow menu belong to the device. */
const OWN = ['untube_view', 'feed_ghosts', 'untube_glass_colours', 'untube_api_key', 'untube_direct', 'untube_sky']
const ME = 'untube_me', DOOR = 'untube_door', HERE = 'untube_here'

const isMe = (v: unknown): v is Me => !!v && typeof (v as Me).id === 'number' && typeof (v as Me).name === 'string'
const isAt = (v: unknown): v is At => v === 'who' || v === 'sign-in'

/** Whether a shared device opens UnTube anew: not when a page is loaded again, nor for a link from UnTube itself.
    Without storage nobody could ever get past the question, so then it is not asked. */
function opened(): boolean {
  try {
    if (sessionStorage.getItem(HERE)) return false
    sessionStorage.setItem(HERE, ''); sessionStorage.removeItem(HERE)
    return !document.referrer || new URL(document.referrer).origin !== location.origin
  } catch { return false }
}
const stay = () => { try { sessionStorage.setItem(HERE, '1') } catch { /* asked again next time */ } }

/** As this browser last knew it, until the server says otherwise. */
export const me = signal<Me | null>(read<Me | null>(ME, null, isMe))
/** Looking for new videos by hand is for admins: YouTube blocks who asks too often. */
export const mayCheck = () => !me.value || me.value.role === 'admin'
/** What one may do. While nobody signs in everybody may do everything. `asks`: what is not here yet comes when an admin says yes. `all`: having all videos of a channel fetched. `cinema`: watching films and series. */
export const rights = () => { const who = me.value, admin = who?.role === 'admin'; return { several: !!who, admin, all: !who || admin, asks: !!who?.asks && !admin, kids: !!who?.may_look, cinema: !who || admin || !!who.films } }
/** Whom one can send a video to. */
export const others = () => [...me.value?.others.filter(p => p.role !== 'child') ?? [], ...me.value?.children ?? []]
/** Where the settings begin. */
export const firstTab = () => me.value ? 'you' as const : 'downloads' as const
/** Whether this device asks who is watching, or opens for a child, when it is opened anew. Not while that child is in. */
export const asks = (who: Me | null) => who?.always ? who.always !== who.id : !!who?.shared
const left = read<'' | At>(DOOR, '', isAt)
let isNew = (!!left || asks(me.peek())) && opened()
/** The page to show instead of the app, if any. */
export const door = signal<'' | At>(left || (isNew ? 'who' : ''))
/** Whether UnTube was opened anew: then the door may open for a child by itself, and for the server somebody may still be in. */
export const anew = () => isNew

/** Shows the door. Every way through it loads the page anew. `gone`: whoever had it open signed out, so nothing of them stays. */
export function knock(at: At, gone = at === 'sign-in') {
  // The look of a child lies over that of the device: only a new page is free of it.
  const child = me.peek()?.role === 'child' && !door.peek()
  batch(() => {
    if (gone && me.peek()) {
      forget(ME, ...OWN); forgetPictures()
      history.replaceState(null, '', '#feed')
      me.value = null
    }
    write(DOOR, at)
    if (child && read<'' | At>(DOOR, '', isAt) === at) page.reload(); else door.value = at
  })
}

/** What the server says about who has it open; null when nobody signs in. */
export function known(next: Me | null) {
  const last = me.peek()
  if (!next) { if (last) remove(ME); me.value = null; return }
  if (JSON.stringify(last) !== JSON.stringify(next)) { write(ME, next); me.value = next }
  if (follow(next.language, next.role !== 'child')) page.reload()
  if (!last && asks(next) && opened()) { isNew = true; door.value = 'who' } else if (!door.peek()) stay()
}

/** The language in the settings counts only while nobody signs in. */
export function alone(language: unknown) { if (!me.peek() && !door.peek() && follow(language)) page.reload() }

let leaving = false
/** Loads the page anew, for `next`. Of somebody else nothing stays behind. `at`: where they begin. */
export function change(next?: { id: number } | Me, at?: string) {
  if (leaving) return
  leaving = true
  const last = me.peek()
  if (!next || next.id !== last?.id) {
    if (last) history.replaceState(null, '', '#feed')
    forget(...OWN)
    if (isMe(next)) write(ME, next); else forget(ME)
  }
  if (at) history.replaceState(null, '', at)
  forget(DOOR)
  stay()
  page.reload()
}

let used = Date.now()
/** For how many seconds nothing was touched and no video played. */
export const idle = () => Math.floor((Date.now() - used) / 1000)
// A video tells no element around it, so everything is listened to on its way down.
const USE = ['pointerdown', 'keydown', 'wheel', 'scroll', 'timeupdate']

export function startMe(): () => void {
  const now = () => { used = Date.now() }
  // The server would say so as well, but a moment later: until then the page of the last one would show.
  const shown = () => {
    const most = me.peek()?.idle ?? 30
    if (document.visibilityState === 'hidden' || !asks(me.peek()) || door.peek() || !most || idle() < most * 60) return
    isNew = !!me.peek()!.always // as if it was opened anew: for that child
    knock('who')
  }
  document.addEventListener('visibilitychange', shown)
  const stop = effect(() => {
    if (!me.value) return undefined
    for (const e of USE) document.addEventListener(e, now, { capture: true, passive: true })
    return () => { for (const e of USE) document.removeEventListener(e, now, { capture: true }) }
  })
  return () => { stop(); document.removeEventListener('visibilitychange', shown) }
}
