/** How the child's UnTube looks, on which device it opens by itself, and who looks after the child. */
import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { CHILD, dialog, FINN, gone, NOOR, openFinn, press, region, ROBIN, SAM } from './finn'
import { refuse } from './library'

const me = { ...ROBIN }, R = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('two looks', () => {
  it('as pictures to choose from', async () => {
    const s = await openFinn(), young = await screen.findByRole('radio', { name: /Younger/ }), old = screen.getByRole('radio', { name: /Older/ }); expect(young).toHaveAttribute('aria-checked', 'true'); expect(young).toHaveTextContent('YoungerPictures, no reading'); expect(old).toHaveTextContent('OlderMore at once, search'); screen.getByRole('switch', { name: 'Read titles aloud' })
    await userEvent.click(old); await waitFor(() => expect(s.sent('PUT', '/api/children/4').map(c => c.body)).toEqual([{ look: 'older' }])); expect(old).toHaveAttribute('aria-checked', 'true'); expect(screen.queryByRole('switch', { name: 'Read titles aloud' })).toBeNull()
  })
})

describe('always open as the child', () => {
  beforeEach(() => { sessionStorage.setItem('untube_here', '1') }) // opened before, else it opens for the child at once
  it('on this device, and not any more', async () => {
    const s = await openFinn({ answers: { 'PUT /api/door/always': () => ({ ok: true }) } }), on = await screen.findByRole('switch', { name: 'Always open as Finn' }); expect(on).toHaveAttribute('aria-checked', 'false'); await userEvent.click(on); await waitFor(() => expect(on).toHaveAttribute('aria-checked', 'true')); await userEvent.click(on); await waitFor(() => expect(on).toHaveAttribute('aria-checked', 'false'))
    expect(s.sent('PUT', '/api/door/always').map(c => c.body)).toEqual([{ person: 4 }, { person: null }])
  })
  it('of another child it is off here', async () => { await openFinn({ me: { ...me, always: 5 } }); expect(await screen.findByRole('switch', { name: 'Always open as Finn' })).toHaveAttribute('aria-checked', 'false') })
  it('what the child opens with knows it, so it is not asked again and again', async () => { const s = await openFinn({ me: { ...me, always: 4 }, answers: { 'POST /api/door/open': () => ({ ok: true, person: 4, look: {} }) } }); await press('Open as Finn'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(JSON.parse(localStorage.getItem('untube_me')!)).toMatchObject({ id: 4, always: 4 }) })
})

describe('who looks after it', () => {
  const both = { guardians: [NOOR, R], could: [SAM] }
  it('somebody else took it away while the page is open: the page says so, also when it is opened again', async () => {
    let mine = true; const me = () => ({ ...ROBIN, children: mine ? [FINN] : [], others: [] }); await openFinn({ answers: { 'GET /api/me': () => me(), 'GET /api/children/4': () => mine ? CHILD : refuse(404, { error: 'Not found' }) } }); await region('Looked after by')
    mine = false; const { me: who } = await import('../src/data/me'); act(() => { who.value = me() as never }); await screen.findByText('You do not look after this child'); expect(screen.queryByRole('region', { name: 'Looked after by' })).toBeNull()
    act(() => { location.hash = '#feed' }); await screen.findByRole('heading', { level: 1, name: 'Feed' }); act(() => { location.hash = '#child/4' }); await screen.findByText('You do not look after this child')
  })
  it('alone, and nobody else may', async () => { await openFinn(); const box = await region('Looked after by'); box.getByText('You'); box.getByText('You get the questions. An admin chooses who else may look after children.'); expect(box.queryByRole('button')).toBeNull() })
  it('two', async () => { await openFinn({ child: both }); const box = await region('Looked after by'); box.getByText('Noor and you'); box.getByText('Both get the questions.') })
  it('three', async () => { await openFinn({ child: { guardians: [NOOR, R, SAM] } }); const box = await region('Looked after by'); box.getByText('Noor, Sam and you'); box.getByText('All get the questions.') })
  it('somebody more', async () => {
    const s = await openFinn({ child: { could: [NOOR, SAM] }, answers: { 'PUT /api/children/4/guardians': () => (s.now.child = { ...s.now.child, guardians: [R, NOOR] as never, could: [SAM] }) } }); await press('Change'); const d = await dialog('Who looks after Finn?'); expect(d.getAllByRole<HTMLInputElement>('checkbox').map(b => b.checked)).toEqual([true, false, false])
    await userEvent.click(d.getByRole('checkbox', { name: 'Noor' })); await userEvent.click(d.getByRole('button', { name: 'Save' })); await gone(/looks after/); expect(s.sent('PUT', '/api/children/4/guardians').map(c => c.body)).toEqual([{ people: [1, 2] }]); (await region('Looked after by')).getByText('Noor and you')
  })
  it('never nobody', async () => { await openFinn({ child: both }); await press('Change'); const d = await dialog('Who looks after Finn?'); for (const b of d.getAllByRole<HTMLInputElement>('checkbox')) if (b.checked) await userEvent.click(b); expect(d.getByRole('button', { name: 'Save' })).toBeDisabled(); d.getByText('At least one person looks after Finn.') })
  it('not oneself any more: only after a question, and then the page is left', async () => {
    const s = await openFinn({ child: both, answers: { 'PUT /api/children/4/guardians': () => ({ mine: false }) } }); await press('Change'); const d = await dialog('Who looks after Finn?'); await userEvent.click(d.getByRole('checkbox', { name: 'You' })); await userEvent.click(d.getByRole('button', { name: 'Save' })); const q = await dialog('Not look after Finn any more?'); q.getByText('Only Noor can change that back.')
    await userEvent.click(q.getByRole('button', { name: 'Cancel' })); expect(s.sent('PUT', '/api/children/4/guardians')).toHaveLength(0); await userEvent.click((await dialog('Who looks after Finn?')).getByRole('button', { name: 'Save' })); await userEvent.click((await dialog('Not look after Finn any more?')).getByRole('button', { name: 'Stop' }))
    await waitFor(() => expect(location.hash).toBe('#feed')); expect(s.sent('PUT', '/api/children/4/guardians').map(c => c.body)).toEqual([{ people: [2] }])
  })
})
