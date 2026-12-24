/** What draws itself differently in Glass and Dot, and how they are chosen. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'

const root = document.documentElement
beforeEach(() => { for (const a of [...root.attributes]) root.removeAttribute(a.name); fakeDevice(true); vi.resetModules(); vi.doUnmock('../src/skins/dot') })

async function pieces(skin: 'expressive' | 'glass' | 'dot') {
  const theme = await import('../src/theme/theme'); await theme.initTheme(); await theme.setSkin(skin)
  return { theme, ...await import('../src/ui/Icon'), ...await import('../src/ui/Progress') }
}

describe('icons', () => {
  it('every icon has an outline for Glass and Dot', async () => {
    const { OUTLINES } = await import('../src/skins/outline'), all = [...Object.keys((await import('../src/ui/icons')).ICONS), ...Object.values((await import('../src/ui/more')).MORE), ...Object.values((await import('../src/player/icons')).ICONS)]
    expect(all.length).toBeGreaterThan(60); expect(all.filter(i => !OUTLINES.get(i))).toEqual([])
  })
  it('change with the theme, also those already on screen', async () => {
    const { theme, Icon } = await pieces('expressive'); const { container } = render(<Icon name="home" size={20} />), svg = () => container.querySelector('svg')!
    expect(svg().getAttribute('viewBox')).toBe('0 -960 960 960'); await act(async () => { await theme.setSkin('dot') })
    expect([svg().getAttribute('viewBox'), svg().getAttribute('width'), svg().getAttribute('aria-hidden')]).toEqual(['0 0 24 24', '20', 'true']); expect(svg().querySelector('path')).not.toBeNull()
  })
})

describe.each(['expressive', 'glass', 'dot'] as const)('progress in %s', skin => {
  it('says how far it is', async () => {
    const { Wave, Ring } = await pieces(skin); render(<><Wave value={40} label="Watched" /><Wave value={55} running label="Download" /><Ring value={70} label="Ring" /></>)
    const now = (name: string) => screen.getByRole('progressbar', { name }).getAttribute('aria-valuenow'); expect([now('Watched'), now('Download'), now('Ring')]).toEqual(['40', '55', '70'])
  })
  it('without a name it is only for the eye, and odd values do no harm', async () => {
    const { Wave, Ring } = await pieces(skin); const { container } = render(<><Wave value={NaN} /><Wave value={400} running /><Ring value={0} /><Ring value={-5} busy="asks" /><Ring value={100} busy="ends" /></>)
    expect(screen.queryByRole('progressbar')).toBeNull(); expect(container.querySelectorAll('[aria-hidden=true]').length).toBeGreaterThanOrEqual(5); expect(container.innerHTML).not.toMatch(/NaN|undefined/)
  })
})

describe('Settings, Appearance', () => {
  let saved: Record<string, unknown>[]
  async function open(settings: Record<string, unknown> = {}) {
    saved = []; history.replaceState(null, '', '#settings/appearance')
    let now: Record<string, unknown> = { theme: 'auto', accent: 'blue', accent_custom: '', skin: 'expressive', glass_tint: 55, glass_colours: true, glass_strength: 60, dot_accent: 'none', dot_mono: false, ...settings }
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { if (init?.method === 'PUT') { const patch = JSON.parse(String(init.body)); saved.push(patch); now = { ...now, ...patch } } return new Response(JSON.stringify(now)) }))
    const lib = await import('../src/data/library'), theme = await import('../src/theme/theme'), { App } = await import('../src/app')
    await theme.initTheme(); await lib.loadSettings(new AbortController().signal, () => true); render(<App />)
    const themes = await screen.findByRole('radiogroup', { name: 'Theme' }); await waitFor(() => expect(theme.skin.value).toBe(settings.skin ?? 'expressive')); return { theme, themes }
  }
  const pick = (group: string, name: string) => userEvent.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name }))

  it('shows and saves the theme', async () => {
    const { themes } = await open(); expect(within(themes).getAllByRole('radio').map(r => r.textContent)).toEqual(['Expressive', 'Glass', 'Dot']); expect(within(themes).getByRole('radio', { checked: true })).toHaveTextContent('Expressive')
    await pick('Theme', 'Glass'); await waitFor(() => expect(saved).toEqual([{ skin: 'glass' }])); expect(root.dataset.skin).toBe('glass'); expect(within(themes).getByRole('radio', { checked: true })).toHaveTextContent('Glass')
  })
  it('light or dark is a setting of its own', async () => { await open(); await pick('Light or dark', 'Light'); expect(saved).toEqual([{ theme: 'light' }]) })
  it('says so when a theme cannot be loaded, and stays as it was', async () => {
    vi.doMock('../src/skins/dot', () => { throw new Error('offline') }); await open(); await pick('Theme', 'Dot')
    expect(await screen.findByRole('alert')).toHaveTextContent('This theme could not be loaded'); expect([root.dataset.skin, saved]).toEqual(['expressive', []])
  })
  it('the glass slider is there in Glass only, follows the finger and saves once', async () => {
    await open({ skin: 'glass' }); const s = await screen.findByRole('slider', { name: 'Glass' }); expect(s).toHaveValue('55')
    fireEvent.input(s, { target: { value: '30' } }); fireEvent.input(s, { target: { value: '20' } }); expect(root.style.getPropertyValue('--tint')).toBe('20'); expect(saved).toEqual([])
    fireEvent.change(s); await waitFor(() => expect(saved).toEqual([{ glass_tint: 20 }])); expect(screen.queryByRole('radiogroup', { name: 'Pictures' })).toBeNull()
    await pick('Theme', 'Dot'); await waitFor(() => expect(screen.queryByRole('slider', { name: 'Glass' })).toBeNull())
  })
  it('the colours of the videos can be turned off, and made stronger while they are on', async () => {
    const { theme } = await open({ skin: 'glass' }); const s = await screen.findByRole('slider', { name: 'Strength of the colours' }); expect(s).toHaveValue('60')
    fireEvent.input(s, { target: { value: '80' } }); expect([theme.glassStrength.value, saved]).toEqual([80, []]); fireEvent.change(s); await waitFor(() => expect(saved).toEqual([{ glass_strength: 80 }]))
    await userEvent.click(screen.getByRole('switch', { name: 'Colours of your videos' })); await waitFor(() => expect(theme.glassColours.value).toBe(false)); expect(saved.at(-1)).toEqual({ glass_colours: false })
    await waitFor(() => expect(screen.queryByRole('slider', { name: 'Strength of the colours' })).toBeNull())
  })
  it.each([['expressive', 'expressive_colours'], ['dot', 'dot_colours']])('%s can have them as well, with a switch of its own', async (skin, key) => {
    const { theme } = await open({ skin, expressive_colours: false, dot_colours: false }); const s = await screen.findByRole('switch', { name: 'Colours of your videos' }); expect(s).not.toBeChecked(); expect(screen.queryByRole('slider', { name: 'Strength of the colours' })).toBeNull()
    await userEvent.click(s); await waitFor(() => expect(theme.colours.value).toBe(true)); expect(saved).toEqual([{ [key]: true }]); expect(await screen.findByRole('slider', { name: 'Strength of the colours' })).toHaveValue('60'); expect(theme.coloured.glass.value).toBe(true)
  })
  it('pictures and colour of Dot', async () => {
    await open({ skin: 'dot' }); await screen.findByRole('radiogroup', { name: 'Pictures' }); await pick('Pictures', 'Black and white'); expect(root.dataset.mono).toBe('')
    expect(within(screen.getByRole('radiogroup', { name: 'Colour' })).getByRole('radio', { checked: true })).toHaveTextContent('None'); await pick('Colour', 'Green'); expect(root.dataset.accent).toBe('green')
    await waitFor(() => expect(saved).toEqual([{ dot_mono: true }, { dot_accent: 'green' }]))
  })
})
