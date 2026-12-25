import { toSent } from '../data/actions'
import { requestCount, sentCount, wishCounts } from '../data/library'
import { knock, me } from '../data/me'
import { api, saved } from '../lib/api'
import { useAct } from '../ui/act'
import { confirm } from '../ui/Confirm'
import { Face } from '../ui/Face'
import { Icon } from '../ui/Icon'
import { Menu, type MenuItem } from '../ui/Menu'
import { leaving } from './leaving'
import { go } from './router'

export const ROLE = { admin: 'Admin', member: 'Member', child: 'Kids' }

/** A video that plays saves its place when it stops, and everything has to arrive while it is still known whose it is. */
export async function finish() {
  const film = document.querySelector('video')
  if (film && !film.paused) await new Promise(done => { film.addEventListener('pause', done, { once: true }); film.pause(); setTimeout(done, 300) })
  await saved()
}

/** One's own picture with the menu. `wide` in the side menu, with the name next to it. */
export function Own({ wide }: { wide?: boolean }) {
  const who = me.value, { act } = useAct()
  if (!who) return null
  const out = (address: string, failed: string, gone: boolean) => act('out', failed, async () => { await finish(); const { at } = await api<{ at: 'who' | 'sign-in' }>(address, { method: 'POST' }); await leaving(() => knock(at, gone)) })
  const signOut = async () => { if (await confirm({ title: 'Sign out?', text: 'To come back on this device you need your name and password.', action: 'Sign out', icon: 'logout' })) await out('/api/door/sign-out', 'Not signed out', true) }
  const sent = sentCount.value, asked = who.role === 'admin' ? requestCount.value : 0, wishes = wishCounts.value, waiting = Object.values(wishes).reduce((a, b) => a + b, sent + asked)
  const items: MenuItem[] = [
    ...(sent ? [{ label: 'Sent to you', icon: 'inbox' as const, waiting: sent, onSelect: () => { toSent.value = true; go({ page: 'feed' }) } }] : []),
    ...(who.role === 'admin' ? [{ label: 'Admin', icon: 'shield_person' as const, waiting: asked, onSelect: () => go({ page: 'admin', tab: asked ? 'requests' : 'people' }) }] : []),
    ...(who.children ?? []).map(c => ({ label: c.name, face: <Face who={c} size={24} />, waiting: wishes[c.id], onSelect: () => go({ page: 'child', id: String(c.id) }) })),
    { label: 'My account', icon: 'person', onSelect: () => go({ page: 'settings', tab: 'you' }) },
    { label: 'Switch person', icon: 'swap_horiz', onSelect: () => { void out('/api/door/leave', 'Not switched', false) } },
    { label: 'Sign out', icon: 'logout', onSelect: () => { void signOut() } },
  ]
  return (
    <Menu label="Your menu" items={items} head={<><Face who={who} size={44} /><span><strong>{who.name}</strong><small>{ROLE[who.role]}</small></span></>}
      trigger={t => <button {...t} type="button" class={wide ? 'rail-me' : 'own'} aria-label={`${who.name}, your menu${waiting ? `, ${waiting} waiting` : ''}`}><span class="me-pic"><Face who={who} size={40} />{waiting > 0 && <span class="ct">{waiting}</span>}</span>{wide && <><span class="t1"><strong>{who.name}</strong><small>{ROLE[who.role]}</small></span><Icon name="expand_more" size={20} /></>}</button>} />
  )
}
