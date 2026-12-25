import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WORDS } from '../src/kids/words'
import { hill, openKids, time } from './kids'
import { refuse } from './library'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const pick = async (name: string | RegExp) => { await userEvent.click(await screen.findByRole('radio', { name })) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
beforeEach(() => { sessionStorage.clear() })

/** The server, which knows what was asked. */
const asking = (what = hill(), time = '') => {
  const asks = { time, subjects: [] as string[] }
  return openKids({ ...what, asks }, { answers: { 'POST /api/kids/ask': ({ body }) => { const b = body as { subject?: string; time?: boolean }; if (b.time) asks.time = 'asked'; else asks.subjects = [...asks.subjects, b.subject!]; return { asks: { ...asks }, sign: 'asked' } } } })
}

describe('asking for something to see', () => {
  it('pick, ask, and somebody knows', async () => {
    clock(); const s = await asking(); await press('Ask for something'); await screen.findByRole('heading', { name: 'What would you like to see?' })
    const all = within(screen.getByRole('radiogroup', { name: 'What would you like to see?' })).getAllByRole('radio'); expect(all.map(r => r.textContent)).toEqual(['Trains', 'The sea', 'Space', 'Boats', 'Bikes', 'Plants', 'Music', 'Cooking', 'Surprise!'])
    expect(await button('Ask Robin')).toBeDisabled(); await pick('Trains'); expect(screen.getByRole('radio', { name: 'Trains' })).toBeChecked(); await pick('The sea'); expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1)
    await press('Ask Robin'); await screen.findByRole('heading', { name: 'Robin knows now!' }); expect(s.sent('POST', '/api/kids/ask').map(c => c.body)).toEqual([{ subject: 'sea' }])
    await later(5000); await button('Watch The night train')
  })
  it('what waits can not be asked again', async () => {
    clock(); const s = await asking(); await press('Ask for something'); await pick('Trains'); await press('Ask Robin'); await later(5000); await press('Ask for something')
    const trains = await screen.findByRole('radio', { name: 'Trains: asked' }); expect(trains).toBeDisabled(); await pick('Space'); await press('Ask Robin'); expect(s.sent('POST', '/api/kids/ask')).toHaveLength(2)
  })
  it('two who look after the child', async () => {
    await asking(hill({ guardians: ['Robin', 'Noor'] })); await press('Ask for something'); await pick('Surprise!'); await press('Ask'); await screen.findByRole('heading', { name: 'Robin and Noor know now!' }); await press('Back to all videos'); await button('Watch The night train')
  })
  it('calls them as the child does', async () => { await asking(hill({ language: 'nl', guardians: ['Robin'], called: { Robin: 'dad' } })); await press('Vraag iets'); await pick('Treinen'); await press('Vraag het aan papa'); await screen.findByRole('heading', { name: 'Papa weet het nu!' }) })
  it('it did not work: says so, and it can be asked again', async () => {
    let down = true; await openKids(hill(), { answers: { 'POST /api/kids/ask': () => down ? refuse(502, {}) : { asks: { time: '', subjects: ['sea'] }, sign: 'x' } } })
    await press('Ask for something'); await pick('The sea'); await press('Ask Robin'); expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Try again.'); down = false; await press('Ask Robin'); await screen.findByRole('heading', { name: 'Robin knows now!' })
  })
  it('nobody touched it: back to the videos', async () => { clock(); await asking(); await press('Ask for something'); await screen.findByRole('radio', { name: 'Trains' }); await later(61_000); await button('Watch The night train') })
  it('in Dutch', async () => {
    await asking(hill({ language: 'nl' })); await press('Vraag iets'); await screen.findByRole('heading', { name: 'Wat wil je graag zien?' }); await pick('De zee'); await press('Vraag het aan Robin'); await screen.findByRole('heading', { name: 'Robin weet het nu!' })
    expect(Object.keys(WORDS.nl.subjects)).toEqual(Object.keys(WORDS.en.subjects)); for (const [k, v] of Object.entries(WORDS.nl.subjects)) expect(v).not.toBe(WORDS.en.subjects[k as 'sea'])
  })
})

describe('in its own words', () => {
  const words = (w: string[] = [], more: object = {}) => ({ asks: { time: '', subjects: [], words: w }, look: 'older', ...more }), box = () => screen.findByRole('textbox', { name: 'Or in your own words' })
  const older = (w: string[] = [], more: object = {}) => { const asks = { time: '', subjects: [] as string[], words: w }; return openKids(hill(words(w, more)), { answers: { 'POST /api/kids/ask': ({ body }) => { asks.words = [...asks.words, (body as { words: string }).words]; return { asks: { ...asks }, sign: 'x' } } } }) }
  it('asks, and marks it until somebody answered', async () => {
    clock(); const s = await older(); await press('Ask for something'); await userEvent.type(await box(), '  how a clock works '); await press('Ask Robin'); await screen.findByRole('heading', { name: 'Robin knows now!' }); expect(s.sent('POST', '/api/kids/ask').map(c => c.body)).toEqual([{ words: 'how a clock works' }])
    await later(5000); await press('Ask for something'); await screen.findByText('how a clock works'); expect(await box()).toHaveValue(''); s.now.hill = hill(words([], { sign: 'two' })); await later(16_000); await waitFor(() => expect(screen.queryByText('how a clock works')).toBeNull())
  })
  it('a picture or words, not both', async () => {
    await older(); await press('Ask for something'); await pick('Trains'); await userEvent.type(await box(), 'owls'); expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0); await pick('Space'); expect(await box()).toHaveValue(''); expect(await box()).toHaveAttribute('maxlength', '80')
  })
  it('so many wait already', async () => { await older(['a', 'b', 'c', 'd', 'e']); await press('Ask for something'); await screen.findByText('Five of your questions wait already.'); expect(screen.queryByRole('textbox')).toBeNull(); await pick('Trains'); expect(await button('Ask Robin')).toBeEnabled() })
  it('only in the older look', async () => { await asking(); await press('Ask for something'); await screen.findByRole('radio', { name: 'Trains' }); expect(screen.queryByRole('textbox')).toBeNull() })
  it('who types does not lose it', async () => { clock(); await older(); await press('Ask for something'); const t = await box(); for (let i = 0; i < 3; i++) { await later(40_000); await act(() => { t.dispatchEvent(new Event('input', { bubbles: true })) }) } await box() })
})

describe('asking for more time', () => {
  const night = (more: object = {}) => hill({ time: time(0), videos: [], ...more })
  it('once, and then it says who knows', async () => {
    const s = await asking(night(), 'may'); await press('Ask for more time'); await screen.findByText('Robin knows that you asked.'); expect(screen.queryByRole('button', { name: 'Ask for more time' })).toBeNull(); expect(s.sent('POST', '/api/kids/ask').map(c => c.body)).toEqual([{ time: true }])
  })
  it('more time comes within seconds', async () => {
    clock(); const s = await asking(night(), 'may'); await press('Ask for more time'); await screen.findByText('Robin knows that you asked.'); s.now.hill = hill({ sign: 'more', time: time(15) }); await later(6000); await button('Watch The night train')
  })
  it('after "No" it stops for today', async () => {
    clock(); const s = await asking(night(), 'asked'); await screen.findByText('Robin knows that you asked.'); s.now.hill = night({ sign: 'no', asks: { time: 'no', subjects: [] } }); await later(6000); await screen.findByText('Not today any more. Sleep well!'); expect(screen.queryByRole('button', { name: /Ask/ })).toBeNull()
  })
  it('nothing to ask in the morning, or when somebody stopped it', async () => { await asking(night({ time: time(0, { why: 'stopped' }) })); await screen.findByRole('heading', { name: 'All done for today' }); expect(screen.queryByRole('button', { name: 'Ask for more time' })).toBeNull() })
  it('it did not work: the button is there again', async () => {
    await openKids(night({ asks: { time: 'may', subjects: [] } }), { answers: { 'POST /api/kids/ask': () => refuse(502, {}) } }); await press('Ask for more time'); expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Try again.'); await waitFor(async () => expect(await button('Ask for more time')).toBeEnabled())
  })
  it('in Dutch', async () => { await asking(night({ language: 'nl', guardians: ['Robin', 'Noor'] }), 'may'); await press('Vraag om meer tijd'); await screen.findByText('Robin en Noor weten dat je het vroeg.') })
  it('by what the child calls them', async () => { await asking(night({ language: 'nl', guardians: ['Robin', 'Noor'], called: { Robin: 'mom', Noor: 'sister' } }), 'may'); await press('Vraag om meer tijd'); await screen.findByText('Mama en je zus Noor weten dat je het vroeg.') })
})
