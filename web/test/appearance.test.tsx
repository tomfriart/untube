import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'

const root = document.documentElement
let saved: Record<string, unknown>[], refuse: boolean, answer: () => void, slow: boolean
const START = { theme: 'auto', accent: 'blue', accent_custom: '', view_mode: 'grid', card_density: 'comfortable', thumbnail_size: 'medium', watched_style: 'dim', new_badge_days: 2, incognito: false }

async function open(hash = '#settings/appearance', settings: Record<string, unknown> = {}) {
  saved = []; refuse = false; slow = false; vi.resetModules(); history.replaceState(null, '', hash); fakeDevice(true)
  let now: Record<string, unknown> = { ...START, ...settings }
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const patch = JSON.parse(String(init.body)); saved.push(patch)
      if (slow) await new Promise<void>(ok => { answer = ok })
      if (refuse) return new Response('{"error":"Disk full"}', { status: 500 })
      now = { ...now, ...patch }
    }
    return new Response(JSON.stringify(now))
  }))
  const lib = await import('../src/data/library'), theme = await import('../src/theme/theme'), { App } = await import('../src/app')
  theme.initTheme(); await lib.loadSettings(new AbortController().signal, () => true)
  render(<App />); await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return { lib, theme }
}
const pick = (group: string, name: string) => userEvent.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name }))
const chosen = (group: string) => within(screen.getByRole('radiogroup', { name: group })).queryByRole('radio', { checked: true })?.textContent ?? null

beforeEach(() => { root.removeAttribute('style') })

describe('settings tabs', () => {
  it('are in the order of version 1, each with its own address', async () => {
    await open()
    const tabs = within(screen.getByRole('navigation', { name: 'Settings' })).getAllByRole('link')
    expect(tabs.map(t => [t.textContent, t.getAttribute('href')])).toEqual(['Downloads', 'Playback', 'Channels', 'Tags', 'Rules', 'Appearance', 'System'].map(t => [t, `#settings/${t.toLowerCase()}`]))
    expect(tabs[5]).toHaveAttribute('aria-current', 'page')
    await userEvent.click(tabs[6]!)
    await waitFor(() => expect(tabs[6]).toHaveAttribute('aria-current', 'page'))
    await waitFor(() => expect(document.querySelector('[data-at=look]')).toBeNull())
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBeNull()
  })
})

describe('theme and colour', () => {
  it('saves light or dark', async () => {
    await open(); expect(chosen('Light or dark')).toBe('Auto')
    await pick('Light or dark', 'Light'); expect(root.dataset.theme).toBe('light'); expect(saved).toEqual([{ theme: 'light' }])
  })
  it('shows a colour before the server has answered', async () => {
    await open(); slow = true
    const group = screen.getByRole('radiogroup', { name: 'Colour' })
    expect(within(group).getAllByRole('radio').map(r => r.textContent)).toEqual(['Blue', 'Red', 'Teal', 'Amber', 'Violet', 'Green', 'Pink', 'None'])
    await pick('Colour', 'Teal')
    expect([root.dataset.accent, chosen('Colour')]).toEqual(['teal', 'Teal']); expect(saved).toEqual([{ accent: 'teal' }])
    act(() => answer())
  })
  it('colours can be chosen with the arrow keys', async () => {
    await open(); within(screen.getByRole('radiogroup', { name: 'Colour' })).getByRole('radio', { name: 'Blue' }).focus()
    await userEvent.keyboard('{ArrowRight}'); expect(root.dataset.accent).toBe('red')
  })
  const slide = (name: string, value: number) => fireEvent.input(screen.getByRole('slider', { name }), { target: { value: String(value) } })
  const custom = async () => { await userEvent.click(screen.getByRole('button', { name: 'Custom colour' })); return within(screen.getByRole('dialog', { name: 'Custom colour' })) }
  it('a custom colour is shown while picking and saved with Save', async () => {
    await open(); const d = await custom(); slide('Colour', 120); slide('Colour', 220); slide('Strength', 80)
    await waitFor(() => expect(root.dataset.accent).toBe('custom')); expect(root.style.getPropertyValue('--p')).toMatch(/^#/); expect(saved).toEqual([]); const code = (d.getByRole('textbox', { name: 'Code' }) as HTMLInputElement).value; expect(code).toMatch(/^#[0-9a-f]{6}$/)
    await userEvent.click(d.getByRole('button', { name: 'Save' })); expect(saved).toEqual([{ accent: 'custom', accent_custom: code }]); expect(screen.queryByRole('dialog')).toBeNull(); expect(chosen('Colour')).toBeNull()
    await pick('Colour', 'Pink'); expect(root.style.getPropertyValue('--p')).toBe('')
  })
  it('settings that come in meanwhile leave the colour alone, and it is stored only by Save', async () => {
    const { lib } = await open(), stored = () => JSON.parse(localStorage.getItem('untube_theme') ?? '{}').accent; const d = await custom(); slide('Colour', 300); await waitFor(() => expect(root.dataset.accent).toBe('custom')); expect(stored()).not.toBe('custom')
    await act(async () => { await lib.loadSettings(new AbortController().signal, () => true) }); await new Promise(r => setTimeout(r, 50)); expect(root.dataset.accent).toBe('custom')
    await userEvent.click(d.getByRole('button', { name: 'Save' })); expect(stored()).toBe('custom'); expect(root.dataset.accent).toBe('custom')
  })
  it('a colour can be typed or pasted', async () => {
    await open(); const d = await custom(), code = d.getByRole('textbox', { name: 'Code' }); await userEvent.clear(code); await userEvent.type(code, '36'); expect(d.getByRole('button', { name: 'Save' })).toBeDisabled(); await userEvent.type(code, 'F{Enter}'); expect(saved).toEqual([{ accent: 'custom', accent_custom: '#3366ff' }])
  })
  it.each(['Cancel', 'another page'])('goes back to the colour before with %s', async way => {
    await open(undefined, { accent: 'teal' }); await waitFor(() => expect(root.dataset.accent).toBe('teal')); const d = await custom(); slide('Colour', 300); await waitFor(() => expect(root.dataset.accent).toBe('custom'))
    if (way === 'Cancel') await userEvent.click(d.getByRole('button', { name: way })); else { act(() => { location.hash = '#library' }); await screen.findByRole('heading', { level: 1, name: 'Library' }) }
    await waitFor(() => expect(root.dataset.accent).toBe('teal')); expect(root.style.getPropertyValue('--p')).toBe(''); expect(saved).toEqual([])
  })
  it('a refused change goes back and says so', async () => {
    await open(); refuse = true; await pick('Colour', 'Amber')
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: Disk full')
    expect([root.dataset.accent, chosen('Colour')]).toEqual(['blue', 'Blue'])
  })
})

describe('the language', () => {
  const other = async (name: string) => { await userEvent.click(screen.getByRole('combobox', { name: 'Language of UnTube' })); await userEvent.click(await screen.findByRole('option', { name })) }
  it('is that of the device until one chooses, and then the page is loaded anew in it', async () => {
    await open(); const { page } = await import('../src/data/update'), reload = vi.spyOn(page, 'reload').mockImplementation(() => {})
    expect(screen.getByRole('combobox', { name: 'Language of UnTube' })).toHaveTextContent('As this device')
    await other('Nederlands'); await waitFor(() => expect(reload).toHaveBeenCalledOnce()); expect(saved).toEqual([{ language: 'nl' }]); expect(localStorage.getItem('untube_language')).toBe('"nl"')
  })
  it('stays when the server does not keep it', async () => {
    await open(); const { page } = await import('../src/data/update'), reload = vi.spyOn(page, 'reload').mockImplementation(() => {})
    refuse = true; await other('Nederlands'); await screen.findByText('Not saved: Disk full'); expect(reload).not.toHaveBeenCalled()
  })
})

describe('video cards and privacy', () => {
  it.each([
    ['Layout', 'List', { view_mode: 'list' }], ['Spacing', 'Compact', { card_density: 'compact' }], ['Spacing', 'Spacious', { card_density: 'spacious' }],
    ['Thumbnail size', 'Large', { thumbnail_size: 'large' }], ['Watched videos', 'Strike out', { watched_style: 'strikethrough' }], ['Watched videos', 'Normal', { watched_style: 'normal' }],
  ])('%s, %s', async (group, name, patch) => {
    await open(); await pick(group, name); expect(saved).toEqual([patch]); expect(chosen(group)).toBe(name)
  })
  it('counts the days of the New badge up and down within 0 and 30', async () => {
    await open(undefined, { new_badge_days: 1 })
    const less = screen.getByRole('button', { name: 'New badge: less' }), more = screen.getByRole('button', { name: 'New badge: more' })
    const days = screen.getByRole('spinbutton', { name: 'New badge' }); expect(days).toHaveValue('1 day')
    await userEvent.click(less); expect(days).toHaveValue('Off'); expect(less).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(less); await userEvent.click(more); await userEvent.click(more)
    expect(saved).toEqual([{ new_badge_days: 0 }, { new_badge_days: 1 }, { new_badge_days: 2 }])
  })
  it('leaves a longer time set in version 1 alone until it is changed', async () => {
    await open(undefined, { new_badge_days: 45 }); expect(screen.getByRole('spinbutton', { name: 'New badge' })).toHaveValue('45 days')
    await userEvent.click(screen.getByRole('button', { name: 'New badge: more' })); expect(saved).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'New badge: less' })); expect(saved).toEqual([{ new_badge_days: 44 }])
  })
  it('incognito', async () => {
    await open(); await userEvent.click(screen.getByRole('switch', { name: 'Incognito' })); expect(saved).toEqual([{ incognito: true }])
  })
})
