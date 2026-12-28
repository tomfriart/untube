/** What tells a visitor what this is: a question at the start, and a small tab at the side that brings it back. */
import { signal } from '@preact/signals'
import { render } from 'preact'
import { change, me, type Card, type Me } from '../src/data/me'
import { api } from '../src/lib/api'
import { language } from '../src/lib/words'
import { Button } from '../src/ui/Button'
import { Dialog } from '../src/ui/Dialog'
import { Face } from '../src/ui/Face'
import { toast } from '../src/ui/Toast'
import './guide.css'

const SAYS = {
  en: {
    tab: 'Demo', title: 'Try UnTube', what: 'This is the real app, only without a server. The people, videos and films are made up, and what you change stays in this tab.', who: 'Who do you want to be?',
    Robin: 'Runs UnTube: channels, Cinema, settings and two children', Sam: 'Has a list of their own, without the admin pages', Finn: 'A child, with videos, games and a present to open', Lou: 'A child too, in Dutch',
    not: 'Not in here, because it needs a server: downloading, and adding real channels.', again: 'Start over', close: 'Close', pin: 'Any PIN works in this demo', password: 'Any password works in this demo', youtube: 'These videos are made up, so YouTube does not have them.', file: 'This is a demo without a server, so there is no file to download.',
  },
  nl: {
    tab: 'Demo', title: 'Probeer UnTube', what: 'Dit is de echte app, alleen zonder server. De mensen, video\'s en films zijn verzonnen, en wat je verandert blijft in dit tabblad.', who: 'Wie wil je zijn?',
    Robin: 'Beheert UnTube: kanalen, Cinema, instellingen en twee kinderen', Sam: 'Heeft een eigen lijst, zonder de beheerpagina\'s', Finn: 'Een kind, met video\'s, spelletjes en een cadeau om open te maken', Lou: 'Ook een kind, in het Nederlands',
    not: 'Niet hier, want daar is een server voor nodig: downloaden, en echte kanalen toevoegen.', again: 'Opnieuw beginnen', close: 'Sluiten', pin: 'Elke pincode werkt in deze demo', password: 'Elk wachtwoord werkt in deze demo', youtube: 'Deze video\'s zijn verzonnen, dus YouTube heeft ze niet.', file: 'Dit is een demo zonder server, dus er is geen bestand om te downloaden.',
  },
}
type Named = 'Robin' | 'Sam' | 'Finn' | 'Lou'
const open = signal(false), people = signal<Card[]>([]), chosen = signal(0)

async function be(person: Card) {
  if (me.peek()?.id === person.id) { open.value = false; return }
  if (chosen.peek()) return
  chosen.value = person.id
  await api('/api/door/open', { method: 'POST', json: { person: person.id } })
  change(await api<Me>('/api/me'), '#feed')
}

function Guide({ clear }: { clear: () => void }) {
  const w = SAYS[language], close = () => { open.value = false }
  const again = () => { clear(); history.replaceState(null, '', location.pathname); location.reload() }
  return <>
    <button type="button" class="demo-tab" aria-haspopup="dialog" onClick={() => { open.value = true }}><span>{w.tab}</span></button>
    <p class="demo-hint" data-of="pin">{w.pin}</p>
    <p class="demo-hint" data-of="password">{w.password}</p>
    <Dialog open={open.value} title={w.title} onClose={close} broad>
      <p>{w.what}</p>
      <h3 class="demo-ask">{w.who}</h3>
      <ul class="demo-who">
        {people.value.map((p, i) => (
          <li key={p.id}><button type="button" data-first={i ? undefined : ''} aria-current={me.value?.id === p.id ? 'true' : undefined} disabled={!!chosen.value} onClick={() => void be(p)}>
            <Face who={p} size={48} /><span><b>{p.name}</b><span class="mut">{w[p.name as Named]}</span></span>
          </button></li>
        ))}
      </ul>
      <p class="mut">{w.not}</p>
      <div class="dlg-acts"><a class="btn text" href="https://github.com/tomfriart/untube" target="_blank" rel="noopener">GitHub</a><Button kind="text" onClick={again}>{w.again}</Button><Button kind="fill" onClick={close}>{w.close}</Button></div>
    </Dialog>
  </>
}

/** Links that lead to a server, or to a video that YouTube does not have, say so instead. */
function links(e: MouseEvent) {
  const to = (e.target as Element).closest?.('a')?.getAttribute('href') ?? ''
  if (!/^\/api\/|^https:\/\/www\.youtube\.com\/watch/.test(to)) return
  e.preventDefault(); e.stopPropagation()
  toast(SAYS[language][to.startsWith('/') ? 'file' : 'youtube'])
}

export function show({ first, clear }: { first: boolean; clear: () => void }) {
  document.addEventListener('click', links, true)
  const at = document.body.appendChild(document.createElement('div'))
  at.className = 'demo'
  void api<{ people: Card[] }>('/api/door').then(d => { people.value = d.people.filter(p => p.name in SAYS.en); open.value = first })
  render(<Guide clear={clear} />, at)
}
