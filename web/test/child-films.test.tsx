/** Which films and series a child may see: chosen on its page or on that of a film, and what happens when one is too long. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { NIGHT, open, ROBIN as WITH_CINEMA } from './cinema'
import { CHILD, FINN, openFinn, press, region, toast } from './finn'
import { href, parse } from '../src/shell/router'

const item = (id: number, title: string, more: object = {}) => ({ id, kind: 'film', title, also: [] as string[], year: 2019, age: 6 as number | null, minutes: 84 as number | null, videos: 1, seasons: 0, poster: '', on: false, ...more })
const ALL = [item(6, 'Late show', { age: 16 }), item(1, 'The night train', { on: true, also: ['De nachttrein'], poster: 'w500-1.jpg' }), item(2, 'Kelp forest', { age: 0, minutes: 78 }), item(3, 'Tidewatch', { kind: 'series', age: 0, seasons: 5, minutes: null, videos: 40 }),
  item(4, 'Storm', { age: 9 }), item(5, 'Boats', { kind: 'series', age: null, minutes: null, videos: 12 })]
const AT = '/api/children/4/films'
const choose = async (group: string, name: string) => { await userEvent.click(within(await screen.findByRole('radiogroup', { name: group })).getByRole('radio', { name })) }
const page = (titles: object[] = ALL, { child = {}, answers = {} } = {}) => openFinn({ hash: '#child/4/films', child: { films: { given: 1 }, films_over: 'tomorrow', ...child }, answers: { [`GET ${AT}`]: () => ({ may: true, titles }), ...answers } })
const rows = async () => { await region('What Finn may see'); return [...document.querySelectorAll('.may-see .opt')].map(r => [r.querySelector('strong')!.textContent, r.querySelector('p')?.textContent]) }
const names = async () => (await rows()).map(r => r[0])

describe('on the page of the child', () => {
  it('has an address', () => { expect(parse('#child/4/films')).toEqual({ page: 'child', id: '4', films: true }); expect(href({ page: 'child', id: '4', films: true })).toBe('#child/4/films') })
  it.each([[0, 'Nothing chosen yet'], [1, '1 chosen'], [12, '12 chosen']])('says how many: %i', async (given, text) => {
    await openFinn({ child: { films: { given }, films_over: 'tomorrow' } }); const link = (await region('Cinema')).getByRole('link'); expect(link).toHaveAttribute('href', '#child/4/films'); expect(link).toHaveTextContent(`Films and series${text}`)
  })
  it('not without folders with films, and not for who has no Cinema', async () => { await openFinn({ child: { films: null } }); await region('Playing'); expect(screen.queryByRole('region', { name: 'Cinema' })).toBeNull() })
})

describe('choosing', () => {
  it('begins with what is for its age, by name, and what nobody says an age of after it', async () => {
    await page(); expect(await rows()).toEqual([['Kelp forest', 'all ages, 1 h 18 min'], ['The night train', '6 and up, 1 h 24 min'], ['Tidewatch', 'all ages, 5 seasons'], ['Boats', '12 episodes']])
    expect(screen.getByRole('heading', { level: 1, name: 'Films and series' })).toBeInTheDocument(); expect(screen.getByText('1 of 6')).toBeInTheDocument(); expect(within(await screen.findByRole('group', { name: 'Age not known' })).getAllByRole('switch')).toHaveLength(1)
    expect(document.querySelector('.may-see img')).toHaveAttribute('src', '/api/films/pictures/small/w500-1.jpg'); expect(screen.getByRole('switch', { name: 'The night train' })).toBeChecked()
  })
  it('other ages', async () => { await page(); await names(); await choose('Age', 'Up to 9'); expect(await names()).toEqual(['Kelp forest', 'The night train', 'Storm', 'Tidewatch', 'Boats']); await choose('Age', 'Every age'); expect(await names()).toEqual(['Boats', 'Kelp forest', 'Late show', 'The night train', 'Storm', 'Tidewatch']) })
  it('an older child begins with more', async () => { await page(ALL, { child: { look: 'older' } }); expect(await names()).toContain('Storm') })
  it('only films, only series, and only what was chosen, whatever its age', async () => {
    await page([...ALL, item(7, 'Old one', { age: 12, on: true })]); await names(); await choose('What', 'Films'); expect(await names()).toEqual(['Kelp forest', 'The night train']); await choose('What', 'Series'); expect(await names()).toEqual(['Tidewatch', 'Boats'])
    await choose('What', 'Chosen'); expect(await names()).toEqual(['The night train', 'Old one'])
  })
  it('what is switched off there stays until one comes back', async () => {
    await page(ALL, { answers: { [`PUT ${AT}/1`]: () => ({ on: false, given: 0 }) } }); await names(); await choose('What', 'Chosen'); await userEvent.click(screen.getByRole('switch', { name: 'The night train' })); await screen.findByText('0 of 6'); expect(await names()).toEqual(['The night train'])
    await choose('What', 'All'); await choose('What', 'Chosen'); await screen.findByText('Nothing chosen yet')
  })
  it('looks for a name among all ages', async () => {
    await page(); await names(); const find = screen.getByRole('textbox', { name: 'Find a film or series' }); await userEvent.type(find, 'late'); await waitFor(async () => expect(await names()).toEqual(['Late show'])); await userEvent.clear(find); await userEvent.type(find, 'nacht'); await waitFor(async () => expect(await names()).toEqual(['The night train']))
    await userEvent.type(find, 'xx'); await screen.findByText('Nothing fits.')
  })
  it('puts one on and off, and it stays where it is', async () => {
    let given = 1; const s = await page(ALL, { answers: { [`PUT ${AT}/2`]: ({ body }: { body: unknown }) => { const { on } = body as { on: boolean }; given += on ? 1 : -1; return { on, given } } } }); await names(); const one = screen.getByRole('switch', { name: 'Kelp forest' })
    await userEvent.click(one); await screen.findByText('2 of 6'); expect(one).toBeChecked(); expect((await names())[0]).toBe('Kelp forest'); await userEvent.click(one); await screen.findByText('1 of 6'); expect(s.sent('PUT', `${AT}/2`).map(c => c.body)).toEqual([{ on: true }, { on: false }])
  })
  it('is as it was when that did not work', async () => { await page(ALL, { answers: { [`PUT ${AT}/2`]: () => new Error('No.') } }); await names(); const one = screen.getByRole('switch', { name: 'Kelp forest' }); await userEvent.click(one); await toast(/Not saved/); await waitFor(() => expect(one).not.toBeChecked()); expect(screen.getByText('1 of 6')).toBeInTheDocument() })
  it('a long list comes in parts', async () => { await page(Array.from({ length: 90 }, (_, i) => item(i + 1, `Film ${String(i).padStart(2, '0')}`))); expect(await names()).toHaveLength(60); await press('Show more'); expect(await names()).toHaveLength(90); expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull() })
  it('says that nothing shows by itself', async () => { await page(); await screen.findByText(/New ones stay hidden until you switch them on/) })
})

describe('a film that takes longer than the day has', () => {
  it('goes on tomorrow, may finish, or asks', async () => {
    const s = await page(); await region('When the time is over'); await screen.findByText(/Tomorrow it goes on where it stopped/); await choose('In the middle of a film', 'May finish'); await screen.findByText(/to its end, however long/); await choose('In the middle of a film', 'Ask me'); await screen.findByText(/You get the question/)
    expect(s.sent('PUT', '/api/children/4').map(c => c.body)).toEqual([{ films_over: 'finish' }, { films_over: 'ask' }])
  })
  it('says that the last half hour finishes, when that is so', async () => { await page(); await screen.findByText(/With less than half an hour to go it finishes/) })
  it('and not when it is not', async () => { await page(ALL, { child: { finish: false } }); await screen.findByText(/Tomorrow it goes on/); expect(screen.queryByText(/half an hour/)).toBeNull() })
})

describe('the question about the end', () => {
  const w = { id: 9, kind: 'time', who: FINN, made: new Date().toISOString(), subject: '2026-12-26', watched: 3600, most: 3600, closes: '', film: 'The night train', left: 24 }
  it('names the film, and lets it finish', async () => {
    const s = await openFinn({ child: { wishes: [w] }, answers: { 'POST /api/children/wishes/9': () => ({ done: true }) } }); const r = await region('Finn is in the middle of a film'); expect(r.getByText('The night train, 24 minutes to go')).toBeInTheDocument(); expect(r.getAllByRole('button').map(b => b.textContent)).toEqual(['No', '15 min', 'To the end'])
    await userEvent.click(r.getByRole('button', { name: 'To the end' })); await toast('Finn may see the end'); expect(s.sent('POST', '/api/children/wishes/9')[0]!.body).toEqual({ answer: 'end' })
  })
})

describe('on the page of a film', () => {
  const who = { ...WITH_CINEMA, children: [FINN] }
  it('a switch for each child', async () => {
    const LOU = { ...FINN, id: 5, name: 'Lou' }, s = await open('#films/1', { who, answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, children: [{ ...FINN, on: false }, { ...LOU, on: true }] }), [`PUT ${AT}/1`]: () => ({ on: true, given: 3 }) } }); const r = await region('For the children')
    expect(r.getAllByRole('switch').map(b => [b.getAttribute('aria-label') ?? b.textContent, b.getAttribute('aria-checked')])).toEqual([['Finn may see it', 'false'], ['Lou may see it', 'true']]); await userEvent.click(r.getByRole('switch', { name: 'Finn may see it' }))
    await waitFor(() => expect(s.sent('PUT', `${AT}/1`).map(c => c.body)).toEqual([{ on: true }])); expect(r.getByRole('switch', { name: 'Finn may see it' })).toBeChecked(); expect(r.getAllByText('Sees it under “Films”')).toHaveLength(2)
  })
  it('is as it was when that did not work', async () => { await open('#films/1', { who, answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, children: [{ ...FINN, on: false }] }), [`PUT ${AT}/1`]: () => new Error('No.') } }); const one = (await region('For the children')).getByRole('switch'); await userEvent.click(one); await toast(/Not saved/); await waitFor(() => expect(one).not.toBeChecked()) })
  it('nothing about children where there are none', async () => { await open('#films/1', { answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, children: [] }) } }); await screen.findByRole('heading', { level: 1 }); expect(screen.queryByRole('region', { name: 'For the children' })).toBeNull() })
})

describe('what it watched', () => {
  it('films have a picture of their own', async () => {
    await openFinn({ answers: { 'GET /api/children/4/watched': () => [{ id: 'f1', title: 'The night train', at: new Date().toISOString(), time: 1200, duration: 5400, film: true }] } }); const r = await region('Watched this week'); await r.findByText('The night train'); expect(r.getByText(/20 of 90 minutes/)).toBeInTheDocument()
    expect(document.querySelector('.week img')).toHaveAttribute('src', '/api/children/4/films/f1/picture?w=360'); expect(CHILD.id).toBe(4)
  })
})
