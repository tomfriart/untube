import { expect, it } from 'vitest'
import { WORDS } from '../src/kids/words'

const { en, nl } = WORDS
it('says the same things in both languages', () => { expect(Object.keys(nl).sort()).toEqual(Object.keys(en).sort()); for (const [k, v] of Object.entries(en)) expect(typeof nl[k as keyof typeof nl], k).toBe(typeof v) })
it('no word was left in the other language', () => { for (const [k, v] of Object.entries(en)) if (typeof v === 'string' && !['ok'].includes(k)) expect(nl[k as keyof typeof nl], k).not.toBe(v) })

it.each([
  [{ days: 1, weekday: 4, at: '07:00' }, 'The sun is back tomorrow morning at\u00a07.', 'Morgenochtend om 7\u00a0uur is de zon er weer.'],
  [{ days: 1, weekday: 4, at: '14:30' }, 'The sun is back tomorrow afternoon at\u00a02:30.', 'Morgenmiddag om 2.30\u00a0uur is de zon er weer.'],
  [{ days: 1, weekday: 4, at: '18:00' }, 'The sun is back tomorrow evening at\u00a06.', 'Morgenavond om 6\u00a0uur is de zon er weer.'],
  [{ days: 1, weekday: 4, at: '' }, 'The sun is back tomorrow.', 'Morgen is de zon er weer.'],
  [{ days: 2, weekday: 5, at: '09:05' }, 'The sun is back on Saturday morning at\u00a09:05.', 'Zaterdagochtend om 9.05\u00a0uur is de zon er weer.'],
  [{ days: 7, weekday: 6, at: '' }, 'The sun is back on Sunday.', 'Zondag is de zon er weer.'],
  [null, 'Ask a grown-up when you can watch again.', 'Vraag een groot mens wanneer je weer mag kijken.'],
])('when the sun is back: %o', (back, english, dutch) => { expect([en.back(back), nl.back(back)]).toEqual([english, dutch]) })
it.each([['07:00', 'The sun comes up at\u00a07.', 'Om 7\u00a0uur komt de zon op.'], ['13:00', 'The sun comes up at\u00a01 in the afternoon.', 'Om 1\u00a0uur ’s middags komt de zon op.'], ['00:00', 'The sun comes up at\u00a012 at night.', 'Om 12\u00a0uur ’s nachts komt de zon op.']])('today at %s', (at, english, dutch) => { expect([en.early(at), nl.early(at)]).toEqual([english, dutch]) })
it.each([[1, '1 minute', '1 minuut'], [59, '59 minutes', '59 minuten'], [99, '99 minutes', '99 minuten'], [100, '2 hours', '2 uur'], [180, '3 hours', '3 uur']])('%i minutes', (n, english, dutch) => { expect([en.left(n), nl.left(n)]).toEqual([english, dutch]) })
