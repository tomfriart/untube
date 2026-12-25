/** What a child calls who looks after it. */
import { describe, expect, it } from 'vitest'
import { callsFor, FAMILY } from '../src/kids/family'
import { WORDS } from '../src/kids/words'

describe('what a child calls somebody', () => {
  it('is the name, until a grown-up chooses a word', () => { expect(callsFor('Robin', {}, 'nl')).toBe('Robin'); expect(callsFor('Robin', { Noor: 'mom' }, 'en')).toBe('Robin') })
  it.each([['dad', 'Dad', 'papa'], ['mom', 'Mom', 'mama'], ['grandpa', 'Grandpa', 'opa'], ['grandma', 'Grandma', 'oma'], ['brother', 'your brother Sam', 'je broer Sam'], ['sister', 'your sister Sam', 'je zus Sam'], ['uncle', 'Uncle Sam', 'nonkel Sam'], ['aunt', 'Aunt Sam', 'tante Sam']])('%s is %s, and %s in Dutch', (called, en, nl) => { expect([callsFor('Sam', { Sam: called }, 'en'), callsFor('Sam', { Sam: called }, 'nl')]).toEqual([en, nl]) })
  it('has a word for all of them', () => { for (const l of ['en', 'nl'] as const) expect(Object.keys(WORDS[l].family).sort()).toEqual([...FAMILY].sort()) })
  it('is a word of their own, as it was typed', () => { expect(callsFor('Robin', { Robin: 'Moemoe' }, 'nl')).toBe('Moemoe'); expect(callsFor('Robin', { Robin: 'constructor' }, 'nl')).toBe('constructor'); expect(callsFor('constructor', {}, 'nl')).toBe('constructor') })
  it('says the name too when two have the same word', () => { const two = { Robin: 'mom', Noor: 'mom', Sam: 'grandpa' }; expect(['Robin', 'Noor', 'Sam'].map(n => callsFor(n, two, 'nl'))).toEqual(['mama Robin', 'mama Noor', 'opa']) })
  it('begins a sentence with a capital', () => {
    const { nl, en } = WORDS; expect(nl.knows(['papa', 'je broer Sam'])).toBe('Papa en je broer Sam weten het nu!'); expect(nl.asked(['mama'])).toBe('Mama weet dat je het vroeg.'); expect(nl.sees(['oma'])).toBe('Oma kan zien wat je kijkt.'); expect(en.knows(['your sister Noor'])).toBe('Your sister Noor knows now!')
    expect(nl.ask(['papa'])).toBe('Vraag het aan papa'); expect(nl.from('mama')).toBe('Van mama'); expect(nl.coming(1, ['papa'])).toBe('Er is een filmpje van papa onderweg')
  })
})
