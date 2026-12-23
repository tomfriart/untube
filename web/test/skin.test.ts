/** The themes Expressive, Glass and Dot: choosing, loading and remembering. */
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'

const root = document.documentElement, html = readFileSync('index.html', 'utf8')
const load = async () => { vi.resetModules(); const m = await import('../src/theme/theme'); await m.initTheme(); return m }
const boot = () => { for (const a of [...root.attributes]) root.removeAttribute(a.name); new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(html)![1]!)() }
const bar = () => document.querySelector('meta[name=theme-color]')!.getAttribute('content')
const shown = () => [root.dataset.skin, root.dataset.accent]

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="">'
  for (const a of [...root.attributes]) root.removeAttribute(a.name)
  fakeDevice(true); vi.doUnmock('../src/skins/glass'); vi.doUnmock('../src/skins/dot')
})

describe('themes', () => {
  it('start with Expressive, at once', async () => {
    vi.resetModules(); const m = await import('../src/theme/theme')
    expect(m.initTheme()).toBeUndefined()
    expect([m.skin.value, m.outlines.value, ...shown()]).toEqual(['expressive', null, 'expressive', 'blue'])
  })
  it('are shown with their icons and remembered', async () => {
    const m = await load()
    expect(await m.setSkin('glass')).toBe('shown')
    expect([m.skin.value, root.dataset.skin]).toEqual(['glass', 'glass']); expect(m.outlines.value!.get('home')).toMatch(/^</)
    const again = await load(); expect([again.skin.value, !!again.outlines.value]).toEqual(['glass', true])
    await again.setSkin('expressive'); expect([again.outlines.value, root.dataset.skin]).toEqual([null, 'expressive'])
  })
  it('the last of two quick choices wins', async () => {
    const m = await load()
    expect(await Promise.all([m.setSkin('glass'), m.setSkin('dot')])).toEqual(['late', 'shown']); expect(root.dataset.skin).toBe('dot')
    expect(await Promise.all([m.setSkin('glass'), m.setSkin('expressive')])).toEqual(['late', 'shown']); expect([m.skin.value, m.outlines.value]).toEqual(['expressive', null])
  })
  it('without a connection the app opens in Expressive and keeps the choice', async () => {
    await (await load()).setSkin('dot'); boot(); expect(root.dataset.skin).toBe('dot')
    vi.doMock('../src/skins/dot', () => { throw new Error('offline') })
    const m = await load(); expect([m.skin.value, ...shown()]).toEqual(['expressive', 'expressive', 'blue'])
    expect(await m.setSkin('dot')).toBe('failed'); expect(root.dataset.skin).toBe('expressive')
    vi.doUnmock('../src/skins/dot'); expect((await load()).skin.value).toBe('dot')
  })
  it('settings from the server win; those of an older server change nothing', async () => {
    const m = await load(); await m.adoptSettings({ theme: 'dark', accent: 'teal' }); expect(shown()).toEqual(['expressive', 'teal'])
    await m.adoptSettings({ skin: 'glass', glass_tint: 20, dot_accent: 'none', dot_mono: true }); expect([m.skin.value, m.glassTint.value, m.mono.value]).toEqual(['glass', 20, true])
    await m.adoptSettings({ skin: 'neon', glass_tint: 'x', dot_accent: 7 }); expect([m.skin.value, m.glassTint.value]).toEqual(['glass', 20])
  })
  it('Dot has a colour of its own, which starts at none', async () => {
    const m = await load(); await m.setAccent('teal'); await m.setSkin('dot')
    expect([m.accent.value, m.accentSetting(), ...shown()]).toEqual(['none', 'dot_accent', 'dot', 'none'])
    await m.setAccent('green'); expect(shown()).toEqual(['dot', 'green'])
    await m.setSkin('glass'); expect([m.accent.value, m.accentSetting(), ...shown()]).toEqual(['teal', 'accent', 'glass', 'teal'])
    const again = await load(); await again.setSkin('dot'); expect(again.accent.value).toBe('green')
  })
  it('one custom colour serves all themes and only shows where it is chosen', async () => {
    const m = await load(); await m.adoptSettings({ accent: 'blue', dot_accent: 'custom', accent_custom: '#3366ff' })
    expect(root.style.getPropertyValue('--p')).toBe('')
    await m.setSkin('dot'); const p = root.style.getPropertyValue('--p'); expect(p).toMatch(/^#/); boot(); expect([root.style.getPropertyValue('--p'), ...shown()]).toEqual([p, 'dot', 'custom'])
    await m.setSkin('glass'); expect(root.style.getPropertyValue('--p')).toBe(''); boot(); expect([root.style.getPropertyValue('--p'), ...shown()]).toEqual(['', 'glass', 'blue'])
  })
  it('sets how see-through the glass is, within 0 and 100', async () => {
    const m = await load(); await m.setSkin('glass'); expect(root.style.getPropertyValue('--tint')).toBe('55')
    m.setTint(400); expect([m.glassTint.value, root.style.getPropertyValue('--tint')]).toEqual([100, '100']); m.setTint(10); boot(); expect(root.style.getPropertyValue('--tint')).toBe('10')
    expect((await load()).glassTint.value).toBe(10)
    m.setStrength(-5); m.setColours(false); const again = await load(); expect([again.glassColours.value, again.glassStrength.value]).toEqual([false, 0]); again.setStrength(900); expect(again.glassStrength.value).toBe(100)
  })
  it('black and white pictures only in Dot', async () => {
    const m = await load(); m.setMono(true); expect(root.dataset.mono).toBeUndefined()
    await m.setSkin('dot'); expect(root.dataset.mono).toBe(''); boot(); expect(root.dataset.mono).toBe('')
    await m.setSkin('glass'); expect(root.dataset.mono).toBeUndefined(); boot(); expect(root.dataset.mono).toBeUndefined()
  })
  it('the bar of the browser has the colour of the theme', async () => {
    const m = await load(); m.setTheme('dark'); await m.setSkin('glass'); expect(bar()).toBe('#000000'); m.setTheme('light'); expect(bar()).toBe('#f2f2f7')
    await m.setSkin('dot'); expect(bar()).toBe('#efefed'); await m.setSkin('expressive'); expect(bar()).not.toBe('#efefed')
  })
  it('what was stored before there were themes, or is rubbish, still opens', async () => {
    localStorage.setItem('untube_theme', '{"theme":"light","accent":"teal","hex":"","vars":null}'); boot(); expect(root.dataset.skin).toBe('expressive')
    let m = await load(); expect([m.theme.value, m.accent.value, m.skin.value, m.glassTint.value]).toEqual(['light', 'teal', 'expressive', 55])
    localStorage.setItem('untube_theme', '{"theme":"light","accent":"teal","skin":"<b>","tint":"x;}","dot":9,"mono":4}'); boot(); expect([root.dataset.skin, root.style.getPropertyValue('--tint')]).toEqual(['expressive', ''])
    m = await load(); expect([m.accent.value, m.skin.value, m.glassTint.value, m.mono.value]).toEqual(['teal', 'expressive', 55, false])
  })
})
