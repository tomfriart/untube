/** Which channels a child has, and the new videos that a grown-up looks at first. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { choices, choose } from './choose'
import { CHILD, dialog, FINN, gone, openFinn, press, region, ROBIN, toast } from './finn'
import type { Answer } from './library'

const pick = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 2300, adult: false, there: false, waits: false, ...more })
const OF_TIDE = [pick('a', 'Kelp'), pick('b', 'Whales', { adult: true }), pick('c', 'Harbour')], OF_ORBIT = [pick('d', 'Moon', { there: true }), pick('e', 'Mars', { waits: true }), pick('f', 'Dust')]
const way = (name: string) => screen.findByRole('combobox', { name }), sent = (s: Awaited<ReturnType<typeof openFinn>>, method: string, path: string) => s.sent(method, `/api/children/4/channels/${path}`).map(c => c.body)
const ticks = (d: { getAllByRole: typeof screen.getAllByRole }) => d.getAllByRole<HTMLInputElement>('checkbox').map(b => b.checked)
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('three ways for a channel', () => {
  it('not shown, all at once, or I look first', async () => {
    await openFinn(); expect(await way('Slow Rails')).toHaveTextContent('All at once'); expect(await way('Tidewatch')).toHaveTextContent('Not shown'); expect(await way('Low Orbit')).toHaveTextContent('I look first'); expect(await choices(await way('Tidewatch'))).toEqual(['Not shown', 'All at once', 'I look first', 'Only what I pick'])
    screen.getByText('38 videos'); screen.getByText('2 of 3 channels')
  })
  it('all at once, and not any more', async () => {
    const s = await openFinn(); await choose(await way('Tidewatch'), 'All at once'); await waitFor(() => expect(sent(s, 'PUT', 'UCb')).toEqual([{ how: 'all' }])); await choose(await way('Slow Rails'), 'Not shown'); await waitFor(() => expect(sent(s, 'DELETE', 'UCa')).toHaveLength(1)); expect(await way('Slow Rails')).toHaveTextContent('Not shown'); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('I look first: one picks from what is there, none to start with', async () => {
    const s = await openFinn({ answers: { 'GET /api/children/4/channels/UCb/videos': () => OF_TIDE } }); await choose(await way('Tidewatch'), 'I look first'); const d = await dialog('Choose from Tidewatch'); d.getByText('What comes from now on waits until you looked at it.')
    expect(ticks(d)).toEqual([false, false, false]); d.getByText('18 and over'); await userEvent.click(d.getByRole('checkbox', { name: /Kelp/ })); await userEvent.click(d.getByRole('button', { name: 'Show 1 video' })); await gone(/Choose/); expect(sent(s, 'PUT', 'UCb')).toEqual([{ how: 'first', videos: ['a'] }]); expect(await way('Tidewatch')).toHaveTextContent('I look first')
  })
  it('all of them, or none', async () => {
    const s = await openFinn({ answers: { 'GET /api/children/4/channels/UCb/videos': () => OF_TIDE } }); await choose(await way('Tidewatch'), 'I look first'); const d = await dialog('Choose from Tidewatch'); await userEvent.click(d.getByRole('button', { name: 'All' })); expect(ticks(d)).toEqual([true, true, true]); d.getByRole('button', { name: 'Show 3 videos' })
    await userEvent.click(d.getByRole('button', { name: 'None' })); await userEvent.click(d.getByRole('button', { name: 'Show none' })); await waitFor(() => expect(sent(s, 'PUT', 'UCb')).toEqual([{ how: 'first', videos: [] }]))
  })
  it('Cancel changes nothing', async () => { const s = await openFinn({ answers: { 'GET /api/children/4/channels/UCb/videos': () => OF_TIDE } }); await choose(await way('Tidewatch'), 'I look first'); await userEvent.click((await dialog('Choose from Tidewatch')).getByRole('button', { name: 'Cancel' })); await gone(/Choose/); expect(await way('Tidewatch')).toHaveTextContent('Not shown'); expect(sent(s, 'PUT', 'UCb')).toEqual([]) })
  it('nothing to pick from: no list', async () => { const s = await openFinn(); await choose(await way('Tidewatch'), 'I look first'); await waitFor(() => expect(sent(s, 'PUT', 'UCb')).toEqual([{ how: 'first', videos: [] }])); expect(screen.queryByRole('dialog')).toBeNull() })
  it('from all at once only what comes changes', async () => { const s = await openFinn(); await choose(await way('Slow Rails'), 'I look first'); await waitFor(() => expect(sent(s, 'PUT', 'UCa')).toEqual([{ how: 'first' }])); expect(screen.queryByRole('dialog')).toBeNull(); expect(s.sent('GET', '/api/children/4/channels/UCa/videos')).toHaveLength(0) })
  it('what was picked is not lost by a slip', async () => {
    const s = await openFinn(); await choose(await way('Low Orbit'), 'Not shown'); const d = await dialog('Not show Low Orbit any more?'); d.getByText('Finn loses the 6 videos you chose.'); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(sent(s, 'DELETE', 'UCc')).toEqual([]); expect(await way('Low Orbit')).toHaveTextContent('I look first')
    await choose(await way('Low Orbit'), 'Not shown'); await userEvent.click((await dialog('Not show Low Orbit any more?')).getByRole('button', { name: 'Not shown' })); await waitFor(() => expect(sent(s, 'DELETE', 'UCc')).toHaveLength(1))
  })
  it('refused: says why and shows what it was', async () => { await openFinn({ answers: { 'PUT /api/children/4/channels/UCb': () => new Error('Not found') } }); await choose(await way('Tidewatch'), 'All at once'); await toast(/Not saved/); expect(await way('Tidewatch')).toHaveTextContent('Not shown') })
  it('no channels', async () => { await openFinn({ child: { channels: [] } }); await screen.findByText('Add channels to your own list first. Then you can choose from them here.') })
})

describe('the options of a channel', () => {
  it('only of one the child has', async () => { await openFinn(); await screen.findByRole('button', { name: 'Options for Slow Rails' }); expect(screen.queryByRole('button', { name: 'Options for Tidewatch' })).toBeNull() })
  it('the list opens again, with what it has', async () => {
    const s = await openFinn({ answers: { 'GET /api/children/4/channels/UCc/videos': () => OF_ORBIT } }); await press('Options for Low Orbit'); await userEvent.click((await dialog('Low Orbit')).getByRole('button', { name: 'Choose videos' })); const d = await dialog('Choose from Low Orbit'); expect(ticks(d)).toEqual([true, false, false]); d.getByText('Waits for you')
    expect([...document.querySelectorAll('.picklist img')].map(i => i.getAttribute('src'))).toEqual(['/api/children/4/videos/d/thumb?w=360', '/api/children/4/videos/e/thumb?w=360', '/api/videos/f/thumb?w=360']); await userEvent.click(d.getByRole('checkbox', { name: /Dust/ })); await userEvent.click(d.getByRole('button', { name: 'Show 2 videos' })); await waitFor(() => expect(sent(s, 'PUT', 'UCc/videos')).toEqual([{ videos: ['d', 'f'] }]))
  })
  it('how many to keep, and how much space', async () => {
    const s = await openFinn(); await press('Options for Slow Rails'); const d = await dialog('Slow Rails'), type = async (name: string, text: string) => { const f = d.getByRole('spinbutton', { name }); await userEvent.clear(f); await userEvent.type(f, `${text}{Enter}`) }
    expect(d.queryByRole('switch', { name: 'Skip Shorts' })).toBeNull(); expect(d.getByRole('spinbutton', { name: 'Keep the newest' })).toHaveValue('All'); await type('Keep the newest', '20'); await type('Most space', '5'); await waitFor(() => expect(sent(s, 'PUT', 'UCa/options')).toEqual([{ keep_last_n: 20 }, { max_storage_gb: 5 }])); await userEvent.click(d.getByRole('button', { name: 'Done' })); await gone('Slow Rails'); await screen.findByText('38 videos, keeps 20')
  })
})

describe('the Shorts of a channel', () => {
  it('the child can go without them, when they are not skipped for everybody', async () => {
    const s = await openFinn(); await press('Options for Slow Rails'); const d = await dialog('Slow Rails'); act(() => { s.lib.settings.value = { ...s.lib.settings.value, skip_shorts: false } }); const flip = d.getByRole('switch', { name: 'Skip Shorts' }); expect(flip).not.toBeChecked(); await userEvent.click(flip); await waitFor(() => expect(sent(s, 'PUT', 'UCa/options')).toEqual([{ skip_shorts: true }]))
  })
  it('not where one picks each video', async () => { const s = await openFinn({ child: { channels: [{ ...CHILD.channels[0]!, how: 'only' }] } }); act(() => { s.lib.settings.value = { ...s.lib.settings.value, skip_shorts: false } }); await press('Options for Slow Rails'); expect((await dialog('Slow Rails')).queryByRole('switch', { name: 'Skip Shorts' })).toBeNull() })
})

describe('the space of the child', () => {
  it('is full: says so, and what helps', async () => { await openFinn({ child: { space: { used: 20 * 1024 ** 3, most: 20, full: true } } }); await screen.findByText('Finn’s space is full'); expect(screen.getByRole('link', { name: 'Give more' })).toHaveAttribute('href', '#admin/people?at=4') })
  it('a member asks an admin', async () => { await openFinn({ me: { ...ROBIN, role: 'member' }, child: { space: { used: 20 * 1024 ** 3, most: 20, full: true } } }); await screen.findByText(/An admin can give more\./); expect(screen.queryByRole('link', { name: 'Give more' })).toBeNull() })
  it('is not: nothing', async () => { await openFinn(); await way('Slow Rails'); expect(screen.queryByText(/is full/)).toBeNull() })
})

describe('a new video to look at', () => {
  const NEW = { id: 'abc', kind: 'new', who: FINN, made: new Date().toISOString(), title: 'The last steam depot', channel: 'Slow Rails', duration: 2300, file: 'Slow Rails/The last #1.mp4', adult: false }
  const open = (judge: Answer = () => ({ done: true }), more: object = {}) => openFinn({ child: { wishes: [{ ...NEW, ...more }] }, answers: { 'POST /api/children/4/videos/abc': judge } })
  it('what it is, and three answers', async () => {
    await open(); const card = await region('New for Finn: The last steam depot'); card.getByText('New in Slow Rails, 38:20'); expect(card.getAllByRole('button').map(b => b.textContent)).toEqual(['Skip', 'Look first', 'Show it']); expect(document.querySelector('.ask img')).toHaveAttribute('src', '/api/children/4/videos/abc/thumb?w=360'); expect(card.queryByText('18 and over')).toBeNull()
  })
  it('for 18 and over: that is why', async () => { await open(undefined, { adult: true }); (await region('New for Finn: The last steam depot')).getByText('18 and over') })
  it.each([['Show it', 'show', 'Finn has it now'], ['Skip', 'skip', 'Finn does not get it']])('%s', async (name, answer, says) => { const s = await open(c => { s.now.child = { ...CHILD }; return { done: !!c } }); await press(name); await toast(says); expect(s.sent('POST', '/api/children/4/videos/abc').map(c => c.body)).toEqual([{ answer }]); await waitFor(() => expect(screen.queryByRole('heading', { name: 'Waiting for you' })).toBeNull()) })
  it('looks first, in a window, and answers there', async () => {
    const s = await open(); await press('Look first'); const d = await dialog('The last steam depot'), film = document.querySelector('dialog video')!; expect(film).toHaveAttribute('src', '/media/Slow%20Rails/The%20last%20%231.mp4'); expect(film).toHaveAttribute('controls'); await userEvent.click(d.getByRole('button', { name: 'Show it' })); await toast('Finn has it now'); await gone('The last steam depot'); expect(s.sent('POST', '/api/children/4/videos/abc')).toHaveLength(1)
  })
  it('closed without an answer it still waits', async () => { const s = await open(); await press('Look first'); await userEvent.click((await dialog('The last steam depot')).getByRole('button', { name: 'Not yet' })); await gone('The last steam depot'); expect(s.sent('POST', '/api/children/4/videos/abc')).toHaveLength(0); await region('New for Finn: The last steam depot') })
  it('it can not be played', async () => { await open(); await press('Look first'); const d = await dialog('The last steam depot'); document.querySelector('dialog video')!.dispatchEvent(new Event('error')); await d.findByText('This video can not be played here.') })
  it('somebody was first', async () => { await open(() => ({ done: false })); await press('Show it'); await toast('Somebody answered this already') })
  it('many: the first ten, and the rest when wanted', async () => { await openFinn({ child: { wishes: Array.from({ length: 14 }, (_, i) => ({ ...NEW, id: `v${i}`, title: `Film ${i}` })) } }); await region('New for Finn: Film 0'); expect(document.querySelectorAll('.ask')).toHaveLength(10); await press('Show all 14'); expect(document.querySelectorAll('.ask')).toHaveLength(14) })
  it('stands with the questions for an admin too, and what was said', async () => {
    const answered = (id: number, answer: string, more: object = {}) => ({ id, kind: 'new', subject: 'x', who: FINN, made: NEW.made, title: 'Kelp', channel: 'Tidewatch', answer, answered: NEW.made, by: { ...FINN, id: 2, name: 'Noor' }, ...more })
    await openFinn({ hash: '#admin/requests', answers: { 'GET /api/admin/requests': () => ({ waiting: [], answered: [] }), 'GET /api/children/wishes': () => ({ waiting: [NEW], answered: [answered(1, 'show'), answered(2, 'skip', { by: { ...FINN, id: 1 } }), answered(3, 'late', { by: null }), { ...answered(4, 'sent'), kind: 'words', subject: 'trains in the snow' }] }) } })
    ;(await region('New for Finn: The last steam depot')).getByText('For Finn'); const rows = await waitFor(() => { const all = [...document.querySelectorAll('[data-at=answered] .opt-text')].map(e => e.textContent!); expect(all).toHaveLength(4); return all })
    expect(rows[0]).toMatch(/^Kelp, for FinnNoor showed it/); expect(rows[1]).toMatch(/^Kelp, for FinnYou skipped it/); expect(rows[2]).toMatch(/^Kelp, for FinnNobody looked at it in time/); expect(rows[3]).toMatch(/^“trains in the snow”, for FinnNoor sent something/)
  })
})

describe('something in its own words', () => {
  const WORDS = { id: 9, kind: 'words', subject: 'trains in the snow', who: FINN, made: new Date().toISOString() }
  it('leads to finding something, with those words', async () => {
    const s = await openFinn({ child: { wishes: [WORDS] }, answers: { 'GET /api/children/4/find': () => [], 'GET /api/children/4/find/youtube': () => [] } }), card = await region('Finn would like: “trains in the snow”'); await userEvent.click(card.getByRole('link', { name: 'Find something' }))
    expect(await screen.findByRole('textbox', { name: 'Find something for Finn' })).toHaveValue('trains in the snow'); await waitFor(() => expect(s.sent('GET', '/api/children/4/find').map(c => c.query)).toEqual([{ q: 'trains in the snow' }])); screen.getByText('Finn asked for this. What you send is the answer.')
  })
  it('or not now', async () => { const s = await openFinn({ child: { wishes: [WORDS] }, answers: { 'POST /api/children/wishes/9': () => ({ done: true }) } }); await userEvent.click(within(await screen.findByRole('region', { name: /would like/ })).getByRole('button', { name: 'Not now' })); await toast('You said not now'); expect(s.sent('POST', '/api/children/wishes/9')[0]!.body).toEqual({ answer: 'no' }) })
})
