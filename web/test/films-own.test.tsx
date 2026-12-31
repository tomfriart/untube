/** One window to say which film it is, and to give it a title, a text and a poster of one's own. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { heading, NIGHT, open } from './cinema'
import { toast } from './finn'
import type { Answer } from './library'

vi.mock('../src/lib/photo', () => ({ fitted: async () => new Blob(['small'], { type: 'image/jpeg' }) }))
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const OWN = { name: 'The night train', year: 2018, key: true, tmdb: 7, chosen: false, own: {}, poster: false }, AT = '/api/films/title/1'
const HITS = [{ id: 8, title: 'Night train', year: 1999, text: 'Another train.', poster: 'night.jpg' }, { id: 9, title: 'The night train', year: null, text: '', poster: '' }]
const start = async (own: object = {}, answers: Record<string, Answer> = {}) => {
  const now = { film: NIGHT as object, own: { ...OWN, ...own } as object }
  const s = await open('#films/1', { answers: { [`GET ${AT}`]: () => now.film, [`GET ${AT}/own`]: () => now.own, [`GET ${AT}/which`]: () => HITS, [`GET ${AT}/posters`]: () => ['a.jpg', 'b.jpg'], [`PUT ${AT}`]: () => ({ ok: true }), [`PUT ${AT}/poster`]: () => ({ ok: true }), ...answers } })
  await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Correct' })); const d = within(await screen.findByRole('dialog', { name: 'Correct The night train' })); return { s, now, d, part: async (name: string) => { await userEvent.click(await d.findByRole('radio', { name })) } }
}
const sent = (s: Awaited<ReturnType<typeof start>>['s']) => s.sent('PUT', AT).map(c => c.body)

describe('which one it is', () => {
  it('searches with what the files say, and shows what there is', async () => {
    const { s, d } = await start(); const list = await d.findByRole('list', { name: 'What themoviedb.org has' }); expect(s.sent('GET', `${AT}/which`).map(c => c.query)).toEqual([{ q: 'The night train', year: '2018' }])
    expect([...list.querySelectorAll('li')].map(l => [l.querySelector('.t2')!.textContent, l.querySelector('.mut')?.textContent ?? '', l.querySelector('img')?.getAttribute('src') ?? ''])).toEqual([['Night train', '1999', '/api/films/posters/night.jpg'], ['The night train', '', '']]); d.getByText('Another train.')
  })
  it('the one that is tapped is it', async () => {
    const { s, now, d } = await start(); now.film = { ...NIGHT, title: 'Night train', year: 1999 }; await userEvent.click(await d.findByRole('button', { name: 'Night train, 1999' })); await waitFor(() => expect(sent(s)).toEqual([{ which: 8 }])); await toast('Night train it is'); await heading('Night train'); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('searches for something else', async () => {
    const { s, d } = await start(); const box = await d.findByRole('textbox', { name: 'Title' }); await userEvent.clear(box); await userEvent.type(box, 'moon'); await userEvent.clear(d.getByRole('textbox', { name: 'Year' })); await userEvent.click(d.getByRole('button', { name: 'Search' })); await waitFor(() => expect(s.sent('GET', `${AT}/which`).at(-1)!.query).toEqual({ q: 'moon' }))
  })
  it('none of these', async () => { const { s, d } = await start(); await userEvent.click(await d.findByRole('button', { name: 'None of these' })); await waitFor(() => expect(sent(s)).toEqual([{ which: null }])) })
  it('UnTube finds it itself again, only after somebody chose', async () => { const { s, d } = await start({ chosen: true }); await userEvent.click(await d.findByRole('button', { name: 'Let UnTube find it' })); await waitFor(() => expect(sent(s)).toEqual([{ which: 'auto' }])) })
  it('not before', async () => { const { d } = await start(); await d.findByRole('button', { name: 'None of these' }); expect(d.queryByRole('button', { name: 'Let UnTube find it' })).toBeNull() })
  it('without a key it says so, and begins with your own', async () => { const { s, d } = await start({ key: false, tmdb: null }); await d.findByRole('textbox', { name: 'Description' }); await userEvent.click(d.getByRole('radio', { name: 'Which one' })); d.getByText(/needs a key of themoviedb.org/); expect(s.sent('GET', `${AT}/which`)).toEqual([]) })
  it('nothing found, and no answer', async () => {
    const { d } = await start({}, { [`GET ${AT}/which`]: () => [] }); await d.findByText('themoviedb.org knows nothing by this name.')
  })
  it('by a number or a link, and it says so when there is none', async () => {
    const { s, d } = await start({}, { [`GET ${AT}/which`]: () => [] }); d.getByText('The number or the link of its page on themoviedb.org works too.'); const box = await d.findByRole('textbox', { name: 'Title' })
    for (const said of ['290953', 'https://www.themoviedb.org/movie/290953-night']) {
      await userEvent.clear(box); await userEvent.type(box, said); await userEvent.click(d.getByRole('button', { name: 'Search' })); await waitFor(() => expect(s.sent('GET', `${AT}/which`).at(-1)!.query).toEqual({ q: said, year: '2018' })); await d.findByText('themoviedb.org has no film with this number.')
    }
  })
  it('a title that is a number is a title', async () => { const { d } = await start({ name: '1917' }, { [`GET ${AT}/which`]: () => [] }); await d.findByText('themoviedb.org knows nothing by this name.') })
  it('says what is for adults', async () => {
    const { d } = await start({}, { [`GET ${AT}/which`]: () => [{ ...HITS[0]!, adult: false }, { id: 10, title: 'Velvet train', year: 2025, text: '', poster: '', adult: true }] }); const one = await d.findByRole('button', { name: 'Velvet train, 2025, 18 and up' }); expect(one.querySelector('.mut')).toHaveTextContent('2025, 18 and up'); expect(one.querySelector('img')).toBeNull()
    expect(d.getByRole('button', { name: 'Night train, 1999' }).querySelector('.mut')).toHaveTextContent('1999')
  })
  it('says what went wrong', async () => { const { d } = await start({}, { [`PUT ${AT}`]: () => new Error('themoviedb.org is too busy.') }); await userEvent.click(await d.findByRole('button', { name: 'Night train, 1999' })); await d.findByText('themoviedb.org is too busy.'); expect(d.getByRole('button', { name: 'Night train, 1999' })).toBeEnabled() })
})

describe('a title and a text of your own', () => {
  it('sends only what changed', async () => {
    const { s, now, d, part } = await start({ own: { year: 2017 } }); await part('Title and text'); const name = d.getByRole('textbox', { name: 'Title' }); expect(name).toHaveValue(''); expect(name).toHaveAttribute('placeholder', 'The night train'); expect(d.getByRole('textbox', { name: 'Year' })).toHaveValue('2017')
    expect(d.getByRole('button', { name: 'Save' })).toBeDisabled(); await userEvent.type(name, 'Our train'); await userEvent.type(d.getByRole('textbox', { name: 'Description' }), 'It leaves.'); now.film = { ...NIGHT, title: 'Our train' }; await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(sent(s)).toEqual([{ own: { title: 'Our train', text: 'It leaves.' } }])); await heading('Our train')
  })
  it('what is emptied goes back', async () => { const { s, d, part } = await start({ own: { title: 'Our train', year: 2017 } }); await part('Title and text'); await userEvent.clear(d.getByRole('textbox', { name: 'Title' })); await userEvent.clear(d.getByRole('textbox', { name: 'Year' })); await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(sent(s)).toEqual([{ own: { title: '', year: null } }])) })
  it('a year is four numbers', async () => { const { d, part } = await start(); await part('Title and text'); await userEvent.type(d.getByRole('textbox', { name: 'Year' }), '19'); expect(d.getByRole('button', { name: 'Save' })).toBeDisabled(); await userEvent.type(d.getByRole('textbox', { name: 'Year' }), 'x99'); expect(d.getByRole('textbox', { name: 'Year' })).toHaveValue('1999'); expect(d.getByRole('button', { name: 'Save' })).toBeEnabled() })
})

describe('the poster', () => {
  it('another one from there', async () => { const { s, d, part } = await start(); await part('Poster'); const all = await d.findAllByRole('button', { name: /^Poster \d/ }); expect(all.map(b => b.querySelector('img')!.getAttribute('src'))).toEqual(['/api/films/posters/a.jpg', '/api/films/posters/b.jpg']); await userEvent.click(all[1]!); await waitFor(() => expect(sent(s)).toEqual([{ poster: 'b.jpg' }])); expect(d.queryByRole('button', { name: 'The usual poster' })).toBeNull() })
  it('a picture of your own', async () => { const { s, d, part } = await start(); await part('Poster'); await userEvent.upload(await d.findByLabelText('Use a picture of your own'), new File(['x'], 'x.png', { type: 'image/png' })); await waitFor(() => expect(s.sent('PUT', `${AT}/poster`)).toHaveLength(1)); await toast('The poster is changed'); const { file } = s.sent('PUT', `${AT}/poster`)[0]!.body as { file: File }; expect([file.name, file.size, file.type]).toEqual(['poster.jpg', 'small'.length, 'image/jpeg']) })
  it('and back', async () => { const { s, d, part } = await start({ poster: true }); await part('Poster'); await userEvent.click(await d.findByRole('button', { name: 'The usual poster' })); await waitFor(() => expect(sent(s)).toEqual([{ poster: '' }])) })
  it('of what themoviedb.org does not know only your own', async () => { const { s, d, part } = await start({ tmdb: null }); await part('Poster'); await d.findByLabelText('Use a picture of your own'); expect(s.sent('GET', `${AT}/posters`)).toEqual([]) })
})

it('a series says series', async () => { const s = await open('#series/3', { answers: { 'GET /api/films/title/3/own': () => ({ ...OWN, name: 'Tidewatch' }), 'GET /api/films/title/3/which': () => HITS } }); await heading('Tidewatch'); await userEvent.click(screen.getByRole('button', { name: 'Correct' })); await screen.findByRole('dialog', { name: 'Correct Tidewatch' }); await waitFor(() => expect(s.sent('GET', '/api/films/title/3/which')).toHaveLength(1)) })
