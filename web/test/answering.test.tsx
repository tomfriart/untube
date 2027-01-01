/** Answering a child that asks for more time: on whatever page one is, with a choice of minutes. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { FINN, ROBIN } from './finn'
import { video, type Answer } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, row } from './settingsServer'

const MORE = { id: 7, kind: 'time', who: FINN, made: new Date(Date.now() - 60_000).toISOString(), subject: '2026-12-27', watched: 3600, most: 3600, closes: '19:00' }, TRAINS = { id: 8, kind: 'subject', who: FINN, made: MORE.made, subject: 'trains' }
const toast = (text: string) => screen.findByText(text)
const card = () => screen.queryByRole('region', { name: 'Finn asks for more time' })
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

async function open(hash = '#feed', waiting: object[] = [MORE], answers: Record<string, Answer> = {}, me: object = ROBIN) {
  localStorage.setItem('untube_me', JSON.stringify(me)); const now = { waiting }
  const s = await openApp([video('x')], hash, { answers: { 'GET /api/me': () => me, 'GET /api/children/wishes': () => ({ waiting: now.waiting, answered: [] }), 'POST /api/children/wishes/7': () => { now.waiting = []; return { done: true } }, ...answers } })
  const hear = (list: object[], sign: string) => act(() => { now.waiting = list; s.lib.wishCounts.value = list.length ? { 4: list.length } : {}; s.lib.topics.value = { ...s.lib.topics.value, asked: sign } as typeof s.lib.topics.value })
  hear(waiting, 'first')
  return Object.assign(s, { hear })
}

describe('a question for more time', () => {
  it('comes up on another page, and is answered there', async () => {
    const s = await open(); await waitFor(() => expect(card()).toBeInTheDocument()); const c = within(card()!)
    expect(c.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Later', 'No', '15 minutes', '30 minutes', '60 minutes'])
    await userEvent.click(c.getByRole('button', { name: '30 minutes' })); await toast('Finn has 30 minutes more'); expect(s.sent('POST', '/api/children/wishes/7').map(x => x.body)).toEqual([{ answer: 'more', minutes: 30 }]); await waitFor(() => expect(card()).toBeNull())
  })
  it('only for games, where the child has them', async () => {
    const s = await open('#feed', [{ ...MORE, games: true }]); await waitFor(() => expect(card()).toBeInTheDocument()); await userEvent.click(within(card()!).getByRole('button', { name: '15 minutes, only for games' }))
    await toast('Finn may play games for 15 minutes more'); expect(s.sent('POST', '/api/children/wishes/7').map(x => x.body)).toEqual([{ answer: 'games', minutes: 15 }])
  })
  it('later: away until there is another one', async () => {
    const s = await open(); await waitFor(() => expect(card()).toBeInTheDocument()); await userEvent.click(within(card()!).getByRole('button', { name: 'Later' })); expect(card()).toBeNull(); expect(s.sent('POST', '/api/children/wishes/7')).toHaveLength(0)
    s.hear([MORE, { ...MORE, id: 9 }], 'second'); await waitFor(() => expect(card()).toBeInTheDocument())
  })
  it('is gone when somebody else answered', async () => { const s = await open(); await waitFor(() => expect(card()).toBeInTheDocument()); s.hear([], 'second'); await waitFor(() => expect(card()).toBeNull()) })
  it('something to see can wait', async () => { const s = await open('#feed', [TRAINS]); await waitFor(() => expect(s.sent('GET', '/api/children/wishes').length).toBeGreaterThan(0)); expect(document.querySelector('.ask')).toBeNull() })
  it('stands once where the questions stand already', async () => { await open('#admin/requests', [MORE], { 'GET /api/admin/requests': () => ({ waiting: [], answered: [] }) }); await waitFor(() => expect(card()).toBeInTheDocument()); expect(document.querySelectorAll('.ask')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Later' })).toBeNull() })
  it('nothing is asked while nothing waits', async () => { const s = await open('#feed', []); await screen.findByRole('heading', { level: 1 }); expect(s.sent('GET', '/api/children/wishes')).toHaveLength(0) })
})

describe('whether the buttons of a message come through', () => {
  const settings = (answers: string) => open('#admin/system', [], { ...ANSWERS, 'GET /api/admin/settings': () => DEFAULTS, 'GET /api/admin/people': () => [], 'GET /api/admin/answers': () => ({ answers }) })
  it('says it when something in front of UnTube keeps them out', async () => { await settings('kept out'); await waitFor(() => expect(row('app_url')).toHaveTextContent('A page to sign in stands before UnTube at this address and keeps the answers out. Messages have no buttons until it lets everything under /api/answer/ through.')) })
  it('says that all below the path has to pass, with the star of Pangolin', async () => { await settings('kept out'); await waitFor(() => expect(row('app_url')).toHaveTextContent('until it lets everything under /api/answer/ through. In Pangolin that is the path /api/answer/*.')) })
  it('and in Dutch', async () => {
    await settings('kept out'); await waitFor(() => expect(row('app_url')).toHaveTextContent('keeps the answers out'))
    const { speak } = await import('../src/lib/words'), { default: DUTCH } = await import('../src/words/nl'), { settings: all } = await import('../src/data/library')
    act(() => { speak('nl', DUTCH); all.value = { ...all.value } }); expect(row('app_url')).toHaveTextContent('tot die alles onder /api/answer/ doorlaat. In Pangolin is dat het pad /api/answer/*.')
  })
  it('and nothing when all is well', async () => { const s = await settings('fine'); await waitFor(() => expect(s.sent('GET', '/api/admin/answers').length).toBeGreaterThan(0)); expect(row('app_url')).not.toHaveTextContent('keeps the answers out') })
})
