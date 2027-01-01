import { act, cleanup, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'
import type { Channel, Playlist } from '../src/data/types'

const channel = (id: string, name: string, latest: string, enabled = true) => ({ id, name, latest_upload: latest, enabled, thumbnail: '', url: '' }) as Channel
const playlist = (id: string, name: string, video_count: number) => ({ id, name, video_count }) as Playlist

async function open(hash = '#feed', { phone = false, empty = false } = {}) {
  vi.resetModules(); history.replaceState(null, '', hash); fakeDevice(true, phone)
  const lib = await import('../src/data/library'), pages = await import('../src/shell/pages'), { App } = await import('../src/app')
  if (!empty) {
    lib.channels.value = [channel('uncategorized', 'Uncategorized', '20261222'), channel('a', 'Slow Rails', '20261201'), channel('b', 'Tidewatch', '20261220'), channel('c', '', '20261101', false)]
    lib.playlists.value = [playlist('p1', 'Train journeys', 5), playlist('p2', '', 0)]
    lib.newCounts.value = { b: 2 }; lib.laterCount.value = 3; lib.rejectedCount.value = 1
  }
  lib.loaded.value = true
  render(<App />)
  await screen.findByRole('heading', { level: 1 })
  return { lib, pages }
}
const menu = () => screen.getByRole('navigation', { name: 'Main' })
const links = () => within(menu()).getAllByRole('link').map(l => l.textContent)
const current = () => menu().querySelectorAll('[aria-current]')

beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 }))) })

describe('side menu', () => {
  it('shows pages, playlists and channels with their numbers', async () => {
    await open()
    expect(links()).toEqual(['UnTube', 'Dashboard', 'Feed', 'Watch Later 3 videos', 'Rejected 1 video', 'Settings',
      'Train journeys 5 videos', 'p2', 'TTidewatch 2 new', 'SSlow Rails', 'Cc paused', 'UUncategorized'])
    expect(within(menu()).getByRole('link', { name: 'Tidewatch 2 new' })).toHaveAttribute('href', '#feed/b')
    expect(within(menu()).getByRole('link', { name: 'c paused' })).toHaveClass('off')
    expect(within(menu()).getAllByRole('heading').map(h => h.textContent)).toEqual(['Playlists', 'Channels'])
  })
  it.each([['#feed', 'Feed'], ['#feed/b', 'Tidewatch 2 new'], ['#playlist/p1', 'Train journeys 5 videos'], ['#watch-later', 'Watch Later 3 videos'], ['#settings/system', 'Settings']])('marks %s as the current page', async (hash, name) => {
    await open(hash)
    expect(current()).toHaveLength(1)
    expect(within(menu()).getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  })
  it('says so when there are no playlists or channels', async () => {
    await open('#feed', { empty: true })
    expect(menu()).toHaveTextContent('No playlists yet'); expect(menu()).toHaveTextContent('No channels yet')
  })
  it('collapses, keeps its names and remembers it', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }))
    expect(menu()).toHaveClass('mini'); expect(localStorage.getItem('sb_collapsed')).toBe('true')
    expect(within(menu()).getByRole('link', { name: 'Tidewatch 2 new' })).toHaveAttribute('title', 'Tidewatch')
    await userEvent.click(screen.getByRole('button', { name: 'Expand the menu' }))
    expect(menu()).not.toHaveClass('mini'); expect(localStorage.getItem('sb_collapsed')).toBe('false')
  })
  it('starts as version 1 left it', async () => {
    localStorage.setItem('sb_collapsed', 'true'); await open(); expect(menu()).toHaveClass('mini')
  })
  it('starts collapsed on the video page without changing the saved choice', async () => {
    await open('#watch/x'); expect(menu()).toHaveClass('mini')
    await userEvent.click(screen.getByRole('button', { name: 'Expand the menu' })); expect(menu()).not.toHaveClass('mini')
    expect(localStorage.getItem('sb_collapsed')).toBeNull()
  })
})

it.each(['#feed/b', '#playlist/p1', '#rejected', '#browse/b'])('%s has no arrow beside the side menu', async hash => { await open(hash); expect(screen.queryByRole('button', { name: 'Back' })).toBeNull() })

describe('phone', () => {
  it('has a bottom bar instead of the side menu', async () => {
    await open('#watch-later', { phone: true })
    expect(links()).toEqual(['Feed', 'Dashboard', 'Later', 'Library', 'Settings'])
    expect(within(menu()).getByRole('link', { name: 'Later' })).toHaveAttribute('aria-current', 'page')
  })
  it('keeps Library marked on the pages reached through it', async () => {
    await open('#rejected', { phone: true })
    expect(within(menu()).getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'true')
  })
  it.each([['#feed/b', 'Tidewatch'], ['#playlist/p1', 'Train journeys'], ['#rejected', 'Rejected'], ['#browse/b', 'Tidewatch']])('%s has an arrow to where one came from', async (hash, name) => {
    await open('#library', { phone: true }); const { go, parse } = await import('../src/shell/router'); act(() => go(parse(hash))); const head = (await screen.findByRole('heading', { level: 1, name })).closest<HTMLElement>('.head')!, back = vi.spyOn(history, 'back')
    await userEvent.click(within(head).getByRole('button', { name: 'Back' })); expect(back).toHaveBeenCalledTimes(1); back.mockRestore()
  })
  it.each([['#feed/b', '#feed'], ['#playlist/p1', '#library'], ['#rejected', '#library'], ['#browse/b', '#library']])('%s opened by itself leads to %s', async (hash, to) => { await open(hash, { phone: true }); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe(to)) })
  it.each(['#feed', '#watch-later', '#library', '#dashboard'])('%s stands in the bar and has no arrow', async hash => { await open(hash, { phone: true }); expect(screen.queryByRole('button', { name: 'Back' })).toBeNull() })
  it('Library lists playlists, channels and Rejected', async () => {
    await open('#library', { phone: true })
    const main = within(screen.getByRole('main'))
    expect(main.getByRole('link', { name: /Train journeys/ })).toHaveAttribute('href', '#playlist/p1')
    expect(main.getByRole('link', { name: /Tidewatch/ })).toHaveAttribute('href', '#feed/b')
    expect(main.getByRole('link', { name: /Rejected/ })).toHaveAttribute('href', '#rejected')
  })
})

describe('changing page', () => {
  it('moves focus to the heading and names the browser tab', async () => {
    await open('#feed'); expect(document.title).toBe('Feed - UnTube')
    expect(document.body).toHaveFocus() // the first page does not take focus
    await userEvent.click(within(menu()).getByRole('link', { name: 'Watch Later 3 videos' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Watch Later' })).toHaveFocus())
    expect(document.title).toBe('Watch Later - UnTube')
    await userEvent.click(within(menu()).getByRole('link', { name: 'Tidewatch 2 new' }))
    await waitFor(() => expect(document.title).toBe('Tidewatch - UnTube'))
  })
  it('the menu keeps working when a page breaks', async () => {
    const noise = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { pages } = await open('#feed')
    pages.PAGES.library = async () => () => { throw new Error('boom') }
    act(() => { location.hash = '#library' })
    expect(await screen.findByRole('heading', { level: 1, name: 'This page stopped working' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    await userEvent.click(within(menu()).getByRole('link', { name: 'Dashboard' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    noise.mockRestore()
  })
  it('says so when a page cannot be fetched, and the next page works', async () => {
    const { pages } = await open('#feed')
    pages.PAGES.library = () => Promise.reject(new Error('404'))
    act(() => { location.hash = '#library' })
    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be loaded' })).toBeInTheDocument()
    await userEvent.click(within(menu()).getByRole('link', { name: 'Dashboard' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })
  it('the last of two quick clicks wins', async () => {
    const { pages } = await open('#feed'); const real = pages.PAGES.library
    let late = () => {}
    pages.PAGES.library = () => new Promise(ok => { late = () => void real().then(ok) })
    act(() => { location.hash = '#library' }); await waitFor(() => expect(late.length).toBe(0))
    act(() => { location.hash = '#dashboard' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dashboard'))
    late(); await new Promise(r => setTimeout(r, 30))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dashboard')
  })
  it('keeps the page in place when only a tab changes', async () => {
    await open('#settings/downloads'); const box = () => screen.getByRole('main').firstElementChild!, settings = box()
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Settings' })).getByRole('link', { name: 'System' }))
    await waitFor(() => expect(screen.getByRole('link', { name: 'System' })).toHaveAttribute('aria-current', 'page')); expect(box()).toBe(settings)
    await userEvent.click(within(menu()).getByRole('link', { name: 'Dashboard' })); await waitFor(() => expect(box()).toHaveTextContent('Dashboard')); expect(box()).not.toBe(settings)
  })
  it('says that incognito is on, and leads to the switch', async () => {
    for (const phone of [false, true]) {
      const { lib } = await open('#feed', { phone }); expect(screen.queryByRole('link', { name: 'Incognito' })).toBeNull()
      act(() => { lib.settings.value = { ...lib.settings.value, incognito: true } }); expect(screen.getAllByRole('link', { name: 'Incognito' })).toHaveLength(1); expect(screen.getByRole('link', { name: 'Incognito' })).toHaveAttribute('href', '#settings/appearance?at=incognito'); cleanup()
    }
  })
  it('has a way to skip the menu', async () => {
    await open('#feed'); await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Skip to the page' })).toHaveFocus()
    await userEvent.keyboard('{Enter}'); expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(location.hash).toBe('#feed')
  })
})
