import { beforeEach, describe, expect, it, vi } from 'vitest'

const NOOR = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [], language: 'auto' }
const device = (...all: string[]) => vi.spyOn(navigator, 'languages', 'get').mockReturnValue(all)
const NL = { 'Mark as seen': 'Markeer als gezien', '{0} of {1} seen': '{0} van {1} gezien', '{1} before {0}': '{0} na {1}', '{0} left': (n: string) => n === '1' ? 'nog 1' : `nog ${n} over`, 'Not now': 'Niet nu', 'Not saved: {0}': 'Niet bewaard: {0}', '{0} is in use by {1}.': '{0} is in gebruik bij {1}.', 'There is no such film.': 'Die film is er niet.', film: 'film', films: 'films' }
async function open(stored: Record<string, unknown> = {}, words?: object) {
  for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, JSON.stringify(v))
  vi.resetModules(); const w = await import('../src/lib/words'), who = await import('../src/data/me'), { page } = await import('../src/data/update'), format = await import('../src/lib/format')
  page.reload = vi.fn(); if (words) w.speak('nl', words as never); return { ...w, who, page, format }
}
beforeEach(() => { vi.restoreAllMocks(); device('en-GB', 'nl') })

describe('what is said', () => {
  it('is what stands there, in English', async () => {
    const { msg, tr, said } = await open()
    expect([msg`Mark as seen`, msg`${3} of ${'12'} seen`, tr('Mark as seen'), said('There is no such film.')]).toEqual(['Mark as seen', '3 of 12 seen', 'Mark as seen', 'There is no such film.'])
  })
  it('leaves out what is not there, as a page does', async () => { const { msg } = await open(); expect(msg`Seen${false}${null}${undefined}${''}${0}`).toBe('Seen0') })
  it('has its Dutch from the list, with what is in it in the order of that language', async () => {
    const { msg, tr } = await open({}, NL)
    expect([msg`Mark as seen`, tr('Not now'), msg`${3} of ${12} seen`, msg`${'a'} left`, msg`${1} left`]).toEqual(['Markeer als gezien', 'Niet nu', '3 van 12 gezien', 'nog a over', 'nog 1'])
  })
  it('puts in what somebody typed as it is', async () => { const { msg } = await open({}, NL); expect(msg`${'$& {1}'} of ${'x'} seen`).toBe('$& {1} van x gezien') })
  it('stays English where the list has nothing', async () => { const { msg, tr, said } = await open({}, NL); expect([msg`New ${'x'}`, tr('toString'), said('constructor')]).toEqual(['New x', 'toString', 'constructor']) })
  it('finds what the server says, also with something in it', async () => {
    const { said } = await open({}, NL)
    expect([said('There is no such film.'), said('Name 12 is in use by Sam.'), said('Something else happened')]).toEqual(['Die film is er niet.', 'Name 12 is in gebruik bij Sam.', 'Something else happened'])
  })
})

describe('numbers and days', () => {
  it('as in English', async () => { const { format: f } = await open(); expect([f.count(1200, 'film', 'films'), f.day('20260603'), f.views(1200)]).toEqual(['1,200 films', '3 June 2026', '1.2K views']) })
  it('as in Dutch', async () => {
    const w = await open(); w.speak('nl', NL as never); vi.resetModules()
    const again = await import('../src/lib/words'); again.speak('nl', NL as never); const f = await import('../src/lib/format')
    expect([f.count(1200, 'film', 'films'), f.day('20260603'), f.bytes(1536)]).toEqual(['1.200 films', '3 juni 2026', '1,5 KB'])
  })
})

describe('which language', () => {
  it('that of the device, if it is one there is', async () => {
    expect((await open()).start()).toBe('en'); device('nl-BE', 'en'); expect((await open()).start()).toBe('nl'); device('fr-BE', 'nl-BE', 'en'); expect((await open()).start()).toBe('nl'); device('fr'); expect((await open()).start()).toBe('en')
  })
  it('what somebody chose goes before that', async () => { expect((await open({ untube_me: { ...NOOR, language: 'nl' } })).start()).toBe('nl'); device('nl'); expect((await open({ untube_me: { ...NOOR, language: 'en' } })).start()).toBe('en') })
  it('without anybody it is the last one chosen here', async () => expect((await open({ untube_language: 'nl' })).start()).toBe('nl'))
  it('something else that was stored counts for nothing', async () => { for (const bad of ['de', 3, null, {}]) expect((await open({ untube_language: bad, untube_me: { ...NOOR, language: bad } })).start()).toBe('en') })
})

describe('another language', () => {
  it('loads the page anew, once', async () => {
    const w = await open({ untube_me: NOOR }); w.who.known({ ...NOOR, language: 'nl' } as never); expect(w.page.reload).toHaveBeenCalledOnce(); expect((await open()).start()).toBe('nl')
  })
  it('not when it is the one that is there', async () => { const w = await open({ untube_me: NOOR }); w.who.known({ ...NOOR, language: 'en' } as never); w.who.known({ ...NOOR, language: undefined } as never); expect(w.page.reload).not.toHaveBeenCalled() })
  it('of a child is not that of the login screen afterwards', async () => {
    const w = await open({ untube_me: NOOR }); w.who.known({ ...NOOR, id: 5, role: 'child', language: 'nl' } as never); expect((await open()).start()).toBe('nl')
    localStorage.removeItem('untube_me'); expect((await open()).start()).toBe('en')
  })
  it('of a grown-up is', async () => { const w = await open({ untube_me: NOOR }); w.who.known({ ...NOOR, language: 'nl' } as never); localStorage.removeItem('untube_me'); expect((await open()).start()).toBe('nl') })
  it('is not tried over and over when nothing can be stored', async () => {
    const w = await open(); vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') }); w.who.known({ ...NOOR, language: 'nl' } as never); expect(w.page.reload).not.toHaveBeenCalled()
  })
  it('while nobody signs in it comes from the settings', async () => { const w = await open(); w.who.alone('nl'); expect(w.page.reload).toHaveBeenCalledOnce(); expect((await open()).start()).toBe('nl') })
  it('and with somebody in, those of the settings say nothing', async () => { const w = await open({ untube_me: NOOR }); w.who.alone('nl'); expect(w.page.reload).not.toHaveBeenCalled() })
})
