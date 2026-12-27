/** A made-up Cinema, as the server describes it. */
import { screen, waitFor } from '@testing-library/preact'
import { expect } from 'vitest'
import { film } from './film'
import { video, type Answer } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import type { Playlist } from '../src/data/types'
import type { Card, Fresh, Part, Title } from '../src/films/list'

export const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] as object[], films: true, shelves: [] as object[] }
export const title = (id: number, name: string, more: Partial<Title> = {}): Title => ({ id, kind: 'film', title: name, also: [], year: 2019, age: 12, poster: `w500-${id}.jpg`, backdrop: '', genres: ['Drama'], minutes: 112, added: '2026-01-01T00:00:00+00:00', videos: 1, seasons: 0, folder: 'films', quality: 1080, seen: false, begun: false, ...more })
export const part = (id: string, season: number | null, episode: number, name: string, more: Partial<Part> = {}): Part => ({ id, season, part: '', episode, until: episode, title: name, text: '', date: '', minutes: 44, still: `${id}.1`, time: 0, duration: 2640, seen: false, ...more })
export const card = (id: string, name: string, more: Partial<Card> = {}): Card => ({ id, of: 1, name, kind: 'film', year: 2019, folder: 'films', poster: 'w500-1.jpg', backdrop: 'w1280-1.jpg', season: null, part: '', episode: 0, until: 0, title: name, still: `${id}.1`, time: 0, duration: 6720, ...more })

export const TRAIN = title(1, 'The night train'), KELP = title(2, 'A kelp forest', { year: 2021, poster: '', added: '2026-03-01T00:00:00+00:00', minutes: 80, genres: ['Documentary'], seen: true })
export const TIDE = title(3, 'Tidewatch', { kind: 'series', minutes: null, to: 2022, ended: true, videos: 5, seasons: 2, folder: 'series' })
export const FRESH: Fresh = { id: 3, title: 'Tidewatch', folder: 'series', poster: '', backdrop: 'w1280-3.jpg', new: 2, seasons: [{ season: 2, from: 1, to: 2, all: false }] }
export const GOING = [card('f2', 'Tidewatch', { of: 3, kind: 'series', folder: 'series', season: 1, episode: 2, until: 2, title: 'Storm', time: 1380, duration: 2640 }), card('f1', 'The night train', { time: 600, duration: 6720 })]
export const HOME = { going: GOING, genres: [], many: { films: 1204, series: 186 }, rows: [{ is: 'episodes', shows: 'episodes', items: [FRESH] }, { is: 'films', shows: 'titles', items: [KELP, TRAIN] }, { is: 'folder', shows: 'videos', folder: 'children', name: 'Kids videos', many: { titles: 3, videos: 60 }, items: [card('f9', 'Songs', { of: 7, kind: 'series', folder: 'children', episode: 2, title: 'Wind' })] }] }
export const NIGHT = { ...TRAIN, text: 'A train leaves.', known: true, videos: [part('f1', null, 0, '')], go: { id: 'f1', time: 0 } }
export const WATCH = { ...TIDE, text: 'Two sisters.', known: true, go: { id: 'f2', time: 0 }, videos: [part('f2', 1, 1, 'Kelp', { text: 'Low tide.' }), part('f3', 1, 2, 'Storm', { until: 3 }), part('f4', 2, 1, ''), part('f5', 0, 1, 'Making of'), part('f6', null, 1, 'Loose', { part: 'More' })] }
export const SHELF = [{ folder: 'children', name: 'Kids videos' }]

export async function open(hash = '#cinema', { who = ROBIN as object | null, shelves = [] as { folder: string; name: string }[], phone = false, answers = {} as Record<string, Answer>, videos = [video('x')], playlists = [] as Playlist[] } = {}) {
  if (who) localStorage.setItem('untube_me', JSON.stringify({ ...who, shelves })); HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const media = fakeMedia(5400)
  const s = await openApp(videos, hash, { phone, playlists, settings: who ? {} : { films: true, shelves }, answers: {
    'GET /api/me': () => ({ ...who, shelves }), 'GET /api/films/home': () => HOME, 'GET /api/films/titles': ({ query }) => query.kind === 'series' ? [TIDE] : [TRAIN, KELP], 'GET /api/films/title/1': () => NIGHT, 'GET /api/films/title/3': () => WATCH,
    'GET /api/films/f1': () => film(), 'GET /api/films/f2': () => film({ id: 'f2', of: 3, title: 'Kelp', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1 }), 'PUT /api/films/seen': () => ({ ok: true }), 'PUT /api/films/f1/progress': () => ({ ok: true }), 'PUT /api/films/f2/progress': () => ({ ok: true }), 'DELETE /api/films/going/3': () => ({ ok: true }), ...answers } })
  return Object.assign(s, { media })
}
/** The page is there, and the one before it is gone. */
export const heading = (name: string) => waitFor(() => { const all = screen.getAllByRole('heading', { level: 1 }); expect(all.map(h => h.textContent)).toEqual([name]); return all[0]! })
