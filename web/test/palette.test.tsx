import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { video, type Answer } from './library'
import { openApp } from './open'

const FILMS = [video('t1', { title: 'The night train' }), video('t2', { title: 'A train at noon' }), video('s1', { title: 'Sea' })]
const open = (answers: Record<string, Answer> = {}) => openApp(FILMS, '#rejected', { answers, settings: { check_interval: 60 } })
const keys = () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
const palette = () => screen.findByRole('dialog', { name: 'Search and commands' }), box = () => screen.getByRole('combobox')
const options = () => screen.queryAllByRole('option').map(o => o.querySelector('strong')!.textContent), active = () => document.getElementById(box().getAttribute('aria-activedescendant')!)?.querySelector('strong')?.textContent

describe('the command palette', () => {
  it('opens with Ctrl K or Cmd K, and closes with the same or Escape', async () => {
    await open(); expect(keys()).toBe(false); await palette(); expect(box()).toHaveFocus(); keys(); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); fireEvent.keyDown(document.body, { key: 'K', metaKey: true }); await palette()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('starts with everything one can do', async () => { await open(); keys(); await palette(); expect(options()).toEqual(['Dashboard', 'Feed', 'Watch Later', 'Rejected', 'Settings', 'Add a channel', 'Download a video', 'Check for new videos']); expect(active()).toBe('Dashboard') })
  it('goes through them with the arrows and opens with Enter', async () => {
    await open(); keys(); await palette(); await userEvent.keyboard('{ArrowDown}{ArrowDown}'); expect(active()).toBe('Watch Later'); await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}'); expect(active()).toBe('Check for new videos'); await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}'); await waitFor(() => expect(location.hash).toBe('#feed')); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('finds channels, videos and settings', async () => {
    const s = await open(); keys(); await palette(); await userEvent.type(box(), 'train'); await waitFor(() => expect(options()).toEqual(['The night train', 'A train at noon'])); expect(s.feeds().at(-1)!.query).toMatchObject({ q: 'train', per_page: '6', ghosts: '0' })
    await userEvent.clear(box()); await userEvent.type(box(), 'rails'); await waitFor(() => expect(options()).toEqual(['Slow Rails'])); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(location.hash).toBe('#feed/a'))
    keys(); await palette(); await userEvent.type(box(), 'quiet hours'); await waitFor(() => expect(options()[0]).toBe('Quiet hours')); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(location.hash).toBe('#settings/downloads?at=quiet_hours_enabled'))
  })
  it('opens a video with the mouse', async () => { await open({ 'GET /api/videos/t1': () => ({ ...FILMS[0], description: '', playlists: [] }) }); keys(); await palette(); await userEvent.type(box(), 'night'); await userEvent.click(await screen.findByRole('option', { name: /The night train/ })); await waitFor(() => expect(location.hash).toBe('#watch/t1')) })
  it('does things', async () => {
    const s = await open(); keys(); await palette(); await userEvent.click(screen.getByRole('option', { name: /Check for new videos/ })); await waitFor(() => expect(s.sent('POST', '/api/check-now')).toHaveLength(1)); keys(); await palette(); await userEvent.click(screen.getByRole('option', { name: /Add a channel/ })); expect(await screen.findByRole('dialog', { name: 'Add a channel' })).toBeInTheDocument()
  })
  it('a member can not check for new videos', async () => { localStorage.setItem('untube_me', JSON.stringify({ id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] })); try { await open(); keys(); await palette(); expect(options()).toContain('Add a channel'); expect(options()).not.toContain('Check for new videos') } finally { localStorage.removeItem('untube_me') } })
  it('stays away while another dialog is open', async () => { await open(); keys(); await palette(); await userEvent.click(screen.getByRole('option', { name: /Download a video/ })); await screen.findByRole('dialog', { name: 'Download a video' }); keys(); await new Promise(r => setTimeout(r, 60)); expect(screen.getAllByRole('dialog')).toHaveLength(1); expect(screen.queryByRole('combobox')).toBeNull() })
  it('says when nothing matches', async () => { await open(); keys(); await palette(); await userEvent.type(box(), 'zzzz'); expect(await screen.findByText('Nothing found')).toBeInTheDocument(); await userEvent.keyboard('{Enter}'); expect(within(screen.getByRole('dialog')).getByRole('combobox')).toHaveValue('zzzz') })
  it('shows only the answer to what was typed last', async () => {
    const waiting: ((v: unknown) => void)[] = []; await open({ 'GET /api/feed': ({ query }) => query.q ? new Promise(ok => waiting.push(() => ok({ videos: [video(query.q!, { title: `Found ${query.q}` })], total: 1, page: 1, pages: 1, ghosts: 0, unwatched: 1 }))) : { videos: [], total: 0, page: 1, pages: 0, ghosts: 0, unwatched: 0 } }); keys(); await palette(); await userEvent.type(box(), 'zza'); await waitFor(() => expect(waiting).toHaveLength(1)); await userEvent.type(box(), 'b'); await waitFor(() => expect(waiting).toHaveLength(2)); waiting[1]!(0); await screen.findByText('Found zzab'); waiting[0]!(0); await new Promise(r => setTimeout(r, 30)); expect(options()).toEqual(['Found zzab'])
  })
})
