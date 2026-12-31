/** What still waits in the present of a child, for who looks after it. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { since } from '../src/lib/format'
import { CHILD, NOOR, openFinn, press, region, toast } from './finn'

const AT = '/api/children/4', ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const inIt = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: `https://i.ytimg.com/vi/${id}/mq.jpg`, duration: 300, by: 1, at: ago(2), asked: false, ...more })
const TWO = [inIt('kelp', 'What lives under a kelp forest'), inIt('train', 'The night train', { by: 2, asked: true, at: ago(26) })]
const TITLE = 'Waiting to be opened', guardians = [...CHILD.guardians, NOOR]

describe('what waits in the present', () => {
  it('stands on the page of the child, with who sent it', async () => {
    await openFinn({ child: { present: [...TWO, inIt('old', 'Boats', { by: null })], wraps: true, guardians } }); const all = await region(TITLE), rows = [...document.querySelectorAll('.coming')].map(r => [r.querySelector('strong')!.textContent, r.querySelector('p')!.textContent])
    expect(rows).toEqual([['What lives under a kelp forest', 'From you, 2 hours ago'], ['The night train', `From Noor, ${since(ago(26))}. Finn asked for it.`], ['Boats', '2 hours ago']]); expect(all.getByRole('button', { name: 'Show now' })).toBeInTheDocument()
    expect(document.querySelector('.coming img')).toHaveAttribute('src', `${AT}/videos/kelp/thumb?w=360`)
  })
  it('nothing in it: nothing about it', async () => { await openFinn({ child: { present: [], wraps: true } }); await region('Watching time'); expect(screen.queryByRole('region', { name: TITLE })).toBeNull() })
  it('can be shown now', async () => {
    const s: Awaited<ReturnType<typeof openFinn>> = await openFinn({ child: { present: TWO, wraps: true }, answers: { [`POST ${AT}/present`]: () => (s.now.child = { ...s.now.child, present: [] } as never) } }); await region(TITLE); await press('Show now')
    await waitFor(() => expect(screen.queryByRole('region', { name: TITLE })).toBeNull()); expect(s.sent('POST', `${AT}/present`)).toHaveLength(1); await toast('Finn sees them now')
  })
  it('that did not work', async () => { await openFinn({ child: { present: TWO, wraps: true }, answers: { [`POST ${AT}/present`]: () => new Error('No.') } }); await region(TITLE); await press('Show now'); await toast(/Not shown/); await region(TITLE) })
  it('of many the first ones', async () => { await openFinn({ child: { present: Array.from({ length: 9 }, (_, i) => inIt(`v${i}`, `Video ${i}`)), wraps: true } }); await region(TITLE); expect(document.querySelectorAll('.coming')).toHaveLength(5) })
})

describe('without presents', () => {
  it('is a switch', async () => {
    const s = await openFinn({ child: { present: [], wraps: true } }), one = (await region('How it looks')).getByRole('switch', { name: 'Videos in a present' }); expect(one).toBeChecked(); await userEvent.click(one)
    await waitFor(() => expect(s.sent('PUT', AT).map(c => c.body)).toEqual([{ wraps: false }])); expect(one).not.toBeChecked()
  })
})

describe('among the single videos', () => {
  it('it says so', async () => {
    await openFinn({ hash: '#child/4/videos', child: { present: TWO, wraps: true }, answers: { [`GET ${AT}/videos`]: () => ({ videos: [{ id: 'kelp', title: 'Kelp', thumbnail: '', duration: 300, channel: 'Tidewatch', state: 'active', watched: false, wrapped: true }, { id: 'x', title: 'Boat', thumbnail: '', duration: 300, channel: '', state: 'active', watched: false, wrapped: false }] }) } })
    await screen.findByText('Kelp'); expect(within(document.querySelector<HTMLElement>('.finds')!).getAllByRole('listitem').map(l => l.querySelector('.mut')?.textContent)).toEqual(['Tidewatch, 5:00, still in the present', '5:00'])
  })
})
