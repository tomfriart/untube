import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'

const root = document.documentElement
const load = async () => { vi.resetModules(); const m = await import('../src/theme/theme'); m.initTheme(); return m }
const shown = () => [root.dataset.theme, root.dataset.accent]

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="">'
  root.removeAttribute('data-theme'); root.removeAttribute('data-accent'); root.removeAttribute('style')
  fakeDevice(true)
})

describe('theme', () => {
  it('starts on Auto and blue', async () => {
    const m = await load()
    expect([m.theme.value, m.accent.value, ...shown()]).toEqual(['auto', 'blue', 'dark', 'blue'])
  })
  it('starts on Auto and blue when storage holds rubbish', async () => {
    for (const bad of ['{', '"x"', 'null', '{"theme":"neon","accent":7,"vars":{"dark":{"p":"red;}"}}}', '[]']) {
      localStorage.setItem('untube_theme', bad)
      const m = await load()
      expect([m.theme.value, m.accent.value], bad).toEqual(['auto', 'blue'])
    }
  })
  it('works when storage is blocked', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    const m = await load()
    m.setTheme('light')
    expect(shown()).toEqual(['light', 'blue'])
    get.mockRestore(); set.mockRestore()
  })
  it('follows the device only on Auto', async () => {
    const device = fakeDevice(true); const m = await load()
    device.set(false); expect(root.dataset.theme).toBe('light')
    m.setTheme('dark'); device.set(true); device.set(false)
    expect(root.dataset.theme).toBe('dark')
  })
  it('remembers the choice', async () => {
    (await load()).setTheme('light'); (await load())
    const m = await load(); m.setAccent('teal')
    root.removeAttribute('data-accent')
    const again = await load()
    expect([again.theme.value, again.accent.value, ...shown()]).toEqual(['light', 'teal', 'light', 'teal'])
  })
  it('a custom colour is worked out once and then only read', async () => {
    const m = await load()
    await m.setAccent('custom', '#3366FF')
    const p = root.style.getPropertyValue('--p')
    expect(p).toMatch(/^#[0-9a-f]{6}$/)
    expect(m.customColour.value).toBe('#3366ff')
    root.removeAttribute('style')
    vi.doMock('../src/theme/custom', () => { throw new Error('must not load') })
    await load()
    expect(root.style.getPropertyValue('--p')).toBe(p)
    vi.doUnmock('../src/theme/custom')
  })
  it('a custom colour has its own light and dark version, and leaves no trace', async () => {
    const device = fakeDevice(true); const m = await load()
    await m.setAccent('custom', '#3366ff')
    const dark = root.style.getPropertyValue('--sf')
    device.set(false)
    expect(root.style.getPropertyValue('--sf')).not.toBe(dark)
    await m.setAccent('green')
    expect(root.style.getPropertyValue('--sf')).toBe('')
  })
  it('the last of two quick custom colours wins', async () => {
    const m = await load()
    await Promise.all([m.setAccent('custom', '#ff0000'), m.setAccent('custom', '#0000ff'), m.setAccent('pink')])
    expect([m.accent.value, root.dataset.accent, root.style.getPropertyValue('--p')]).toEqual(['pink', 'pink', ''])
  })
  it('server settings win over the stored copy', async () => {
    const m = await load(); m.setTheme('light')
    await m.adoptSettings({ theme: 'dark', accent: 'violet', accent_custom: '' })
    expect([m.theme.value, ...shown()]).toEqual(['dark', 'dark', 'violet'])
    await m.adoptSettings({ theme: 'nope', accent: undefined, accent_custom: 'red' } as never)
    expect(shown()).toEqual(['dark', 'violet'])
  })
  it('colours the browser bar', async () => {
    const m = await load(); m.setTheme('dark')
    const dark = document.querySelector('meta[name=theme-color]')!.getAttribute('content')
    m.setTheme('light')
    expect(dark).toMatch(/^#/)
    expect(document.querySelector('meta[name=theme-color]')!.getAttribute('content')).not.toBe(dark)
  })
})

describe('the script in index.html', () => {
  const html = readFileSync('index.html', 'utf8')
  const boot = () => { root.removeAttribute('data-theme'); root.removeAttribute('data-accent'); root.removeAttribute('style'); new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(html)![1]!)() }

  it('paints what the app last showed', async () => {
    const m = await load(); m.setTheme('light'); await m.setAccent('teal'); boot()
    expect(shown()).toEqual(['light', 'teal'])
    await m.setAccent('custom', '#3366ff')
    const p = root.style.getPropertyValue('--p'); boot()
    expect(root.style.getPropertyValue('--p')).toBe(p)
  })
  it('survives rubbish and blocked storage', () => {
    for (const bad of ['{', 'null', '7', '"x"', '{"theme":7,"accent":"<b>","vars":3}', '{"accent":"custom","vars":{"dark":{"p":"red;}"}}}']) {
      localStorage.setItem('untube_theme', bad); boot()
      expect(root.dataset.theme, bad).toBe('dark')
      expect(root.style.getPropertyValue('--p')).toBe('')
    }
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    boot(); get.mockRestore()
    expect(shown()).toEqual(['dark', 'blue'])
  })
})
